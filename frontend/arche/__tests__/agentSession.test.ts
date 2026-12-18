import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { ChatEntry, ServerEvent } from "@arche/protocol/agent";

import { AgentSession, countLineChanges } from "../server/agentSession.ts";

const FAKE_AGENT = join(__dirname, "fixtures", "fakeAgent.mjs");

const waitFor = async (check: () => boolean, timeout = 5_000) => {
  const startedAt = Date.now();
  while (!check()) {
    if (Date.now() - startedAt > timeout) throw new Error("기다리다 지쳤어요");
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

describe("countLineChanges", () => {
  it.each([
    ["", "a\nb", { added: 2, removed: 0 }],
    ["a\nb", "", { added: 0, removed: 2 }],
    ["a\nb", "a\nc\nd", { added: 2, removed: 1 }],
    ["a\na\nb", "a\nb", { added: 0, removed: 1 }],
    ["same", "same", { added: 0, removed: 0 }],
  ])("%j 를 %j 로 바꾸면 %j", (oldText, newText, expected) => {
    expect(countLineChanges(oldText, newText)).toEqual(expected);
  });
});

describe("AgentSession", () => {
  let workspace: string;
  let session: AgentSession;
  let events: ServerEvent[];

  const entries = () => {
    const snapshot = session.snapshot("test");

    return snapshot.type === "snapshot" ? snapshot.entries : [];
  };
  const entriesOf = <Kind extends ChatEntry["kind"]>(kind: Kind) =>
    entries().filter(
      (entry): entry is Extract<ChatEntry, { kind: Kind }> =>
        entry.kind === kind,
    );
  const connection = () => {
    const snapshot = session.snapshot("test");

    return snapshot.type === "snapshot" ? snapshot.connection : null;
  };

  beforeEach(() => {
    workspace = mkdtempSync(join(tmpdir(), "arche-agent-"));
    mkdirSync(join(workspace, "frontend"));
    events = [];
    session = new AgentSession({
      command: "가짜 에이전트",
      workspaceRoot: workspace,
      displayRoot: join(workspace, "frontend"),
      spawnAgent: (_, cwd) =>
        spawn(process.execPath, [FAKE_AGENT], {
          cwd,
          stdio: ["pipe", "pipe", "pipe"],
        }),
    });
    session.subscribe((event) => events.push(event));
  });

  afterEach(() => {
    session.dispose();
    rmSync(workspace, { recursive: true, force: true });
  });

  it("첫 메시지에서 에이전트를 띄우고 이어 받은 말을 한 줄로 쌓아요", async () => {
    await session.prompt({ text: "hello" });

    expect(connection()).toMatchObject({
      state: "ready",
      agentName: "가짜 에이전트",
    });
    expect(entries().map((entry) => entry.kind)).toEqual([
      "user",
      "thought",
      "agent",
    ]);
    // 첫 메시지에는 arche가 에이전트에게 주는 안내가 앞에 붙어요
    expect(entriesOf("agent")[0].text).toBe("블록 2개를받았어요");
    expect(session.isRunning()).toBe(false);
    expect(events).toContainEqual({ type: "turn", turn: "running" });
    expect(events[events.length - 1]).toEqual({ type: "turn", turn: "idle" });
  });

  it("두 번째 메시지에는 안내를 다시 붙이지 않아요", async () => {
    await session.prompt({ text: "hello" });
    await session.prompt({ text: "hello" });

    expect(entriesOf("agent").map((entry) => entry.text)).toEqual([
      "블록 2개를받았어요",
      "블록 1개를받았어요",
    ]);
  });

  it("고른 요소를 붙이면 설명과 파일 링크를 함께 보내요", async () => {
    await session.prompt({
      text: "hello",
      reference: {
        componentName: "ProfileMenu",
        elementName: "MenuItem",
        filePath: "src/a.tsx",
        line: 3,
        column: 5,
        draftId: "logout",
        stateId: "open",
        stateName: "열림",
      },
    });

    expect(entriesOf("agent")[0].text).toBe("블록 4개를받았어요");
    expect(entriesOf("user")[0].reference?.filePath).toBe("src/a.tsx");
  });

  it("허락을 구하면 답할 때까지 기다리고, 바뀐 줄 수를 frontend 기준 경로로 보여요", async () => {
    const turn = session.prompt({ text: "edit" });
    await waitFor(() => entriesOf("permission").length === 1);

    const [permission] = entriesOf("permission");
    expect(permission.choices.map((choice) => choice.optionId)).toEqual([
      "yes",
      "no",
    ]);
    expect(session.answerPermission(permission.id, "모르는 답")).toBe(false);
    expect(session.answerPermission(permission.id, "yes")).toBe(true);
    await turn;

    expect(entriesOf("permission")[0].chosen).toBe("yes");
    expect(entriesOf("tool")[0]).toMatchObject({
      title: "logout.draft.tsx 고치기",
      toolKind: "edit",
      status: "completed",
      changes: [{ path: "src/a.draft.tsx", added: 2, removed: 1 }],
    });
    expect(entriesOf("agent")[0].text).toBe("고쳤어요");
  });

  it("멈추면 기다리던 허락을 닫고 멈췄다고 알려요", async () => {
    const turn = session.prompt({ text: "edit" });
    await waitFor(() => entriesOf("permission").length === 1);

    session.cancel();
    await turn;

    expect(entriesOf("permission")[0].closed).toBe(true);
    expect(entriesOf("tool")[0].status).toBe("failed");
    expect(entriesOf("notice")[0]).toMatchObject({
      tone: "info",
      text: "멈췄어요",
    });
  });

  it("로그인이 필요하면 무엇을 하면 되는지 알려요", async () => {
    await session.prompt({ text: "login" });

    expect(entriesOf("notice")[0].text).toContain("로그인해야 해요");
    expect(session.isRunning()).toBe(false);
  });

  it("에이전트가 끝나 버리면 이유와 표준 오류 끝부분을 보여 주고 다음 메시지에서 다시 띄워요", async () => {
    await session.prompt({ text: "crash" });

    expect(connection()).toMatchObject({ state: "failed" });
    const failed = connection();
    expect(failed?.state === "failed" && failed.reason).toContain("boom");
    expect(entriesOf("notice")[0].tone).toBe("error");

    await session.prompt({ text: "hello" });
    expect(connection()).toMatchObject({ state: "ready" });
  });

  it("띄울 수 없는 명령이면 실패로 남겨요", async () => {
    const broken = new AgentSession({
      command: "없는 명령",
      workspaceRoot: workspace,
      displayRoot: join(workspace, "frontend"),
      spawnAgent: (_, cwd) =>
        spawn("arche-no-such-agent-command", [], {
          cwd,
          stdio: ["pipe", "pipe", "pipe"],
        }),
    });

    await broken.prompt({ text: "hello" });

    const snapshot = broken.snapshot("test");
    expect(snapshot.type === "snapshot" && snapshot.connection.state).toBe(
      "failed",
    );
    broken.dispose();
  });

  it("새 대화는 기록을 지우고 에이전트를 내려요", async () => {
    await session.prompt({ text: "hello" });
    session.reset();

    expect(entries()).toEqual([]);
    expect(connection()).toMatchObject({ state: "idle" });
    expect(events[events.length - 1]).toEqual({ type: "cleared" });
  });
});
