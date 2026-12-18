import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";

import {
  upsertEntry,
  type AgentConnection,
  type ChatEntry,
  type ElementReference,
  type FileChange,
  type PromptRequestBody,
  type ServerEvent,
  type ToolKind,
  type ToolStatus,
  type TurnState,
} from "../protocol/agent.ts";
import {
  ACP_METHOD,
  ACP_PROTOCOL_VERSION,
  type ContentBlock,
  type InitializeResponse,
  type NewSessionResponse,
  type PromptResponse,
  type RequestPermissionRequest,
  type RequestPermissionResponse,
  type SessionNotification,
  type ToolCallFields,
} from "./acp/schema.ts";
import { connectRpc, RpcRequestError, type RpcConnection } from "./acp/rpc.ts";
import { AGENT_BRIEF } from "./brief.ts";

/** 아무것도 정하지 않았을 때 띄우는 에이전트예요. Claude Code를 ACP로 감싼 공식 어댑터예요 */
export const DEFAULT_AGENT_COMMAND =
  "npx -y @agentclientprotocol/claude-agent-acp";

const STDERR_TAIL = 2000;

const TOOL_KINDS: readonly ToolKind[] = [
  "read",
  "edit",
  "delete",
  "move",
  "search",
  "execute",
  "think",
  "fetch",
];
const TOOL_STATUSES: readonly ToolStatus[] = [
  "pending",
  "in_progress",
  "completed",
  "failed",
];

export interface AgentSessionOptions {
  /** 에이전트를 띄우는 명령이에요. 셸로 실행해요 */
  command: string;
  /** 에이전트가 일하는 곳이에요. knot 저장소 뿌리예요 */
  workspaceRoot: string;
  /** 파일 경로를 보여 줄 기준이에요. knot의 frontend 폴더예요 */
  displayRoot: string;
  /** 테스트에서 가짜 에이전트를 띄울 때 바꿔요 */
  spawnAgent?: (command: string, cwd: string) => ChildProcess;
  now?: () => number;
}

type Listener = (event: ServerEvent) => void;

/** 셸이 띄운 에이전트와 그 자식까지 한 번에 내리도록 프로세스 묶음을 따로 만들어요 */
const USES_PROCESS_GROUP = process.platform !== "win32";

const defaultSpawn = (command: string, cwd: string) =>
  spawn(command, {
    cwd,
    shell: true,
    detached: USES_PROCESS_GROUP,
    stdio: ["pipe", "pipe", "pipe"],
    env: process.env,
  });

const killAgent = (child: ChildProcess) => {
  if (child.exitCode !== null || child.signalCode !== null) return;

  if (USES_PROCESS_GROUP && child.pid !== undefined) {
    try {
      process.kill(-child.pid, "SIGTERM");

      return;
    } catch {
      // 묶음이 없으면(테스트에서 직접 띄운 경우) 그 프로세스만 내려요
    }
  }
  child.kill();
};

const toToolKind = (value: unknown): ToolKind =>
  TOOL_KINDS.find((kind) => kind === value) ?? "other";

const toToolStatus = (value: unknown): ToolStatus | null =>
  TOOL_STATUSES.find((status) => status === value) ?? null;

/** 같은 줄끼리 짝을 지우고 남은 줄을 세요. 화면에 +n -m으로만 보여서 이 정도면 충분해요 */
export function countLineChanges(oldText: string, newText: string) {
  const toLines = (text: string) => (text === "" ? [] : text.split("\n"));
  const remaining = new Map<string, number>();
  toLines(oldText).forEach((line) =>
    remaining.set(line, (remaining.get(line) ?? 0) + 1),
  );

  let added = 0;
  toLines(newText).forEach((line) => {
    const count = remaining.get(line) ?? 0;
    if (count > 0) remaining.set(line, count - 1);
    else added += 1;
  });

  let removed = 0;
  remaining.forEach((count) => {
    removed += count;
  });

  return { added, removed };
}

const describeReference = (reference: ElementReference) =>
  [
    "[고른 요소]",
    `- 요소: ${reference.componentName} 안의 <${reference.elementName}>`,
    `- 위치: ${reference.filePath}:${reference.line}:${reference.column}`,
    `- 화면: 시안 ${reference.draftId}의 「${reference.stateName}」 상태 (${reference.stateId})`,
  ].join("\n");

/**
 * 에이전트 하나와의 대화예요. 에이전트 프로세스를 띄우고 ACP로 이야기하며,
 * 그 흐름을 shell이 그릴 대화 기록으로 바꿔 쌓아요.
 *
 * 대화 기록은 서버에만 있고 저장하지 않아요. 서버를 끄면 사라지고, 바뀐 파일은 저장소에 남아요.
 */
export class AgentSession {
  private readonly options: Required<AgentSessionOptions>;
  private readonly listeners = new Set<Listener>();

  private connection: AgentConnection;
  private turn: TurnState = "idle";
  private entries: ChatEntry[] = [];

  private child: ChildProcess | null = null;
  private rpc: RpcConnection | null = null;
  private sessionId: string | null = null;
  private starting: Promise<void> | null = null;
  private hasBriefed = false;
  private stderrTail = "";

  private sequence = 0;
  /** 이어 붙이는 중인 말과 생각의 줄이에요. 도구를 부르면 끊고 새 줄을 시작해요 */
  private openText: { kind: "agent" | "thought"; id: string } | null = null;
  private readonly pendingPermissions = new Map<
    string,
    (response: RequestPermissionResponse) => void
  >();

  constructor(options: AgentSessionOptions) {
    this.options = {
      spawnAgent: defaultSpawn,
      now: Date.now,
      ...options,
    };
    this.connection = { state: "idle", command: options.command };
  }

  subscribe(listener: Listener) {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  }

  snapshot(serverId: string): ServerEvent {
    return {
      type: "snapshot",
      serverId,
      connection: this.connection,
      turn: this.turn,
      entries: this.entries,
    };
  }

  isRunning() {
    return this.turn === "running";
  }

  async prompt({ text, reference }: PromptRequestBody) {
    if (this.isRunning()) throw new Error("에이전트가 아직 답하는 중이에요");

    this.closeText();
    this.pushEntry({
      kind: "user",
      id: this.nextId("user"),
      text,
      reference,
      at: this.options.now(),
    });
    this.setTurn("running");

    try {
      await this.ensureStarted();
      const rpc = this.rpc;
      const sessionId = this.sessionId;
      if (!rpc || !sessionId) throw new Error("에이전트 세션이 없어요");

      const prompt: ContentBlock[] = [];
      if (!this.hasBriefed) {
        prompt.push({ type: "text", text: AGENT_BRIEF });
        this.hasBriefed = true;
      }
      prompt.push({ type: "text", text });
      if (reference) {
        prompt.push({ type: "text", text: describeReference(reference) });
        prompt.push({
          type: "resource_link",
          uri: pathToFileURL(
            path.resolve(this.options.displayRoot, reference.filePath),
          ).href,
          name: path.basename(reference.filePath),
          description: `${reference.componentName}의 ${reference.line}번째 줄`,
        });
      }

      const response = await rpc.request<PromptResponse>(
        ACP_METHOD.sessionPrompt,
        { sessionId, prompt },
      );
      this.noteStopReason(response.stopReason);
    } catch (error) {
      this.notice("error", this.explain(error));
    } finally {
      this.closeText();
      this.setTurn("idle");
    }
  }

  cancel() {
    if (!this.isRunning()) return;

    this.answerAllPermissions({ outcome: { outcome: "cancelled" } });
    if (this.rpc && this.sessionId)
      this.rpc.notify(ACP_METHOD.sessionCancel, { sessionId: this.sessionId });
  }

  answerPermission(entryId: string, optionId: string) {
    const resolve = this.pendingPermissions.get(entryId);
    const entry = this.entries.find((candidate) => candidate.id === entryId);
    if (!resolve || entry?.kind !== "permission") return false;
    if (!entry.choices.some((choice) => choice.optionId === optionId))
      return false;

    this.pendingPermissions.delete(entryId);
    this.pushEntry({ ...entry, chosen: optionId });
    resolve({ outcome: { outcome: "selected", optionId } });

    return true;
  }

  /** 대화를 지우고 에이전트를 내려요. 다음 메시지에서 새 세션으로 시작해요 */
  reset() {
    this.answerAllPermissions({ outcome: { outcome: "cancelled" } });
    this.stopAgent(new Error("대화를 새로 시작했어요"));
    this.entries = [];
    this.openText = null;
    this.hasBriefed = false;
    this.setTurn("idle");
    this.setConnection({ state: "idle", command: this.options.command });
    this.emit({ type: "cleared" });
  }

  dispose() {
    this.answerAllPermissions({ outcome: { outcome: "cancelled" } });
    this.stopAgent(new Error("arche를 껐어요"));
    this.listeners.clear();
  }

  private ensureStarted() {
    if (this.rpc && this.sessionId) return Promise.resolve();
    this.starting ??= this.start()
      .catch((error: unknown) => {
        const reason =
          error instanceof Error ? error : new Error(String(error));
        this.stopAgent(reason);
        this.setConnection({
          state: "failed",
          command: this.options.command,
          reason: reason.message,
        });
        throw reason;
      })
      .finally(() => {
        this.starting = null;
      });

    return this.starting;
  }

  private async start() {
    const { command, workspaceRoot } = this.options;
    this.setConnection({ state: "starting", command });
    this.stderrTail = "";

    const child = this.options.spawnAgent(command, workspaceRoot);
    this.child = child;
    if (!child.stdin || !child.stdout)
      throw new Error("에이전트의 표준 입출력을 열지 못했어요");

    child.stderr?.setEncoding("utf8");
    child.stderr?.on("data", (chunk: string) => {
      this.stderrTail = (this.stderrTail + chunk).slice(-STDERR_TAIL);
    });

    const exited = new Promise<never>((_, reject) => {
      child.once("error", (error) => reject(error));
      child.once("exit", (code, signal) =>
        reject(new Error(this.describeExit(code, signal))),
      );
    });
    // 기다리는 쪽이 없을 때 꺼져도 처리되지 않은 거부로 남지 않게 해요
    exited.catch(() => undefined);

    child.once("exit", (code, signal) => {
      if (this.child !== child) return;
      this.handleAgentExit(new Error(this.describeExit(code, signal)));
    });

    this.rpc = connectRpc(child.stdout, child.stdin, {
      onRequest: (method, params) => this.handleAgentRequest(method, params),
      onNotification: (method, params) =>
        this.handleAgentNotification(method, params),
    });

    const initialized = await Promise.race([
      this.rpc.request<InitializeResponse>(ACP_METHOD.initialize, {
        protocolVersion: ACP_PROTOCOL_VERSION,
        // 파일은 에이전트가 직접 읽고 써요. arche는 편집기가 아니라 대신 열어 줄 버퍼가 없어요
        clientCapabilities: {
          fs: { readTextFile: false, writeTextFile: false },
          terminal: false,
        },
        clientInfo: { name: "arche", title: "arche", version: "0.2.0" },
      }),
      exited,
    ]);

    const session = await Promise.race([
      this.rpc.request<NewSessionResponse>(ACP_METHOD.sessionNew, {
        cwd: workspaceRoot,
        mcpServers: [],
      }),
      exited,
    ]);

    this.sessionId = session.sessionId;
    const agentName =
      initialized.agentInfo?.title ?? initialized.agentInfo?.name ?? "에이전트";
    this.setConnection({ state: "ready", command, agentName });
  }

  private describeExit(code: number | null, signal: NodeJS.Signals | null) {
    const tail = this.stderrTail.trim().split("\n").slice(-6).join("\n");
    const how = signal ? `신호 ${signal}` : `종료 코드 ${code}`;

    return tail
      ? `에이전트가 끝났어요 (${how})\n${tail}`
      : `에이전트가 끝났어요 (${how})`;
  }

  private handleAgentExit(reason: Error) {
    this.rpc?.close(reason);
    this.rpc = null;
    this.child = null;
    this.sessionId = null;
    this.hasBriefed = false;
    this.answerAllPermissions({ outcome: { outcome: "cancelled" } });
    this.setConnection({
      state: "failed",
      command: this.options.command,
      reason: reason.message,
    });
  }

  private stopAgent(reason: Error) {
    const child = this.child;
    this.child = null;
    this.rpc?.close(reason);
    this.rpc = null;
    this.sessionId = null;
    if (child) killAgent(child);
  }

  private async handleAgentRequest(method: string, params: unknown) {
    if (method === ACP_METHOD.requestPermission)
      return this.askPermission(params as RequestPermissionRequest);

    throw new RpcRequestError({
      code: -32601,
      message: `arche는 ${method}를 지원하지 않아요`,
    });
  }

  private handleAgentNotification(method: string, params: unknown) {
    if (method !== ACP_METHOD.sessionUpdate) return;

    const { update } = params as SessionNotification;
    switch (update.sessionUpdate) {
      case "agent_message_chunk":
      case "agent_thought_chunk": {
        const content = (update as { content: ContentBlock }).content;
        if (content.type !== "text" || typeof content.text !== "string") return;
        this.appendText(
          update.sessionUpdate === "agent_message_chunk" ? "agent" : "thought",
          content.text,
        );

        return;
      }
      case "tool_call":
      case "tool_call_update":
        this.closeText();
        this.upsertTool(update as ToolCallFields);

        return;
      default:
        // 계획, 사용량 같은 다른 갱신은 v0.2에서 그리지 않아요
        return;
    }
  }

  private askPermission(request: RequestPermissionRequest) {
    this.closeText();
    const id = this.nextId("permission");
    const title =
      request.toolCall.title ??
      this.findToolTitle(request.toolCall.toolCallId) ??
      "에이전트가 허락을 구해요";

    this.pushEntry({
      kind: "permission",
      id,
      title,
      choices: request.options.map(({ optionId, name, kind }) => ({
        optionId,
        name,
        kind,
      })),
      at: this.options.now(),
    });

    return new Promise<RequestPermissionResponse>((resolve) => {
      this.pendingPermissions.set(id, resolve);
    });
  }

  private answerAllPermissions(response: RequestPermissionResponse) {
    this.pendingPermissions.forEach((resolve, entryId) => {
      const entry = this.entries.find((candidate) => candidate.id === entryId);
      if (entry?.kind === "permission")
        this.pushEntry({ ...entry, closed: true });
      resolve(response);
    });
    this.pendingPermissions.clear();
  }

  private findToolTitle(toolCallId: string) {
    const entry = this.entries.find(
      (candidate) => candidate.id === `tool-${toolCallId}`,
    );

    return entry?.kind === "tool" ? entry.title : null;
  }

  private upsertTool(fields: ToolCallFields) {
    const id = `tool-${fields.toolCallId}`;
    const existing = this.entries.find((candidate) => candidate.id === id);
    const previous = existing?.kind === "tool" ? existing : null;

    const diffs = (fields.content ?? []).flatMap((item) =>
      item.type === "diff" &&
      typeof item.path === "string" &&
      typeof item.newText === "string"
        ? [
            {
              path: this.toDisplayPath(item.path),
              ...countLineChanges(
                typeof item.oldText === "string" ? item.oldText : "",
                item.newText,
              ),
            } satisfies FileChange,
          ]
        : [],
    );

    this.pushEntry({
      kind: "tool",
      id,
      title: fields.title ?? previous?.title ?? "도구",
      toolKind: fields.kind
        ? toToolKind(fields.kind)
        : (previous?.toolKind ?? "other"),
      status: toToolStatus(fields.status) ?? previous?.status ?? "pending",
      changes: fields.content ? diffs : (previous?.changes ?? []),
      at: previous?.at ?? this.options.now(),
    });
  }

  private toDisplayPath(filePath: string) {
    const { displayRoot } = this.options;
    if (!path.isAbsolute(filePath)) return filePath;

    const relative = path.relative(displayRoot, filePath);

    return relative.startsWith("..")
      ? filePath
      : relative.split(path.sep).join("/");
  }

  private appendText(kind: "agent" | "thought", text: string) {
    if (this.openText?.kind !== kind) {
      this.openText = { kind, id: this.nextId(kind) };
    }

    const { id } = this.openText;
    const existing = this.entries.find((candidate) => candidate.id === id);
    const previous =
      existing && (existing.kind === "agent" || existing.kind === "thought")
        ? existing.text
        : "";

    this.pushEntry({
      kind,
      id,
      text: previous + text,
      at: existing?.at ?? this.options.now(),
    });
  }

  private closeText() {
    this.openText = null;
  }

  private noteStopReason(stopReason: string) {
    if (stopReason === "end_turn") return;

    const reasons: Record<string, string> = {
      cancelled: "멈췄어요",
      max_tokens: "답이 길어서 중간에 끊겼어요",
      max_turn_requests: "한 번에 할 수 있는 작업 수를 넘어서 멈췄어요",
      refusal: "에이전트가 이 요청을 이어 가지 않았어요",
    };
    this.notice("info", reasons[stopReason] ?? `멈춘 이유: ${stopReason}`);
  }

  private explain(error: unknown) {
    if (error instanceof RpcRequestError && error.code === -32000)
      return `에이전트에 로그인해야 해요. 터미널에서 에이전트에 로그인한 뒤 다시 보내 주세요.\n(${error.message})`;

    return error instanceof Error ? error.message : String(error);
  }

  private notice(tone: "info" | "error", text: string) {
    this.closeText();
    this.pushEntry({
      kind: "notice",
      id: this.nextId("notice"),
      tone,
      text,
      at: this.options.now(),
    });
  }

  private nextId(prefix: string) {
    this.sequence += 1;

    return `${prefix}-${this.sequence}`;
  }

  private pushEntry(entry: ChatEntry) {
    this.entries = upsertEntry(this.entries, entry);
    this.emit({ type: "entry", entry });
  }

  private setTurn(turn: TurnState) {
    if (this.turn === turn) return;
    this.turn = turn;
    this.emit({ type: "turn", turn });
  }

  private setConnection(connection: AgentConnection) {
    this.connection = connection;
    this.emit({ type: "connection", connection });
  }

  private emit(event: ServerEvent) {
    this.listeners.forEach((listener) => listener(event));
  }
}
