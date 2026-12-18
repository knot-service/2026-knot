/**
 * shell과 arche 서버가 주고받는 약속이에요.
 *
 * arche는 AI를 직접 부르지 않아요. 팀원 각자의 에이전트(Claude Code 등)를 ACP로 띄우고,
 * 서버가 그 대화를 이 파일의 이벤트로 바꿔 shell에 흘려보내요.
 * shell은 ACP를 모르고, 서버는 shell 화면을 몰라요.
 *
 * 서버는 Node가 타입만 지우고 바로 실행해요. 그래서 이 파일은 다른 파일을 import하지 않고,
 * enum처럼 타입을 지우는 것만으로 사라지지 않는 문법을 쓰지 않아요.
 */

/** shell이 서버에 묻고 보내는 주소예요 */
export const AGENT_API = {
  events: "/__arche/events",
  prompt: "/__arche/agent/prompt",
  cancel: "/__arche/agent/cancel",
  permission: "/__arche/agent/permission",
  reset: "/__arche/agent/reset",
} as const;

/** 에이전트와 이어진 정도예요 */
export type AgentConnection =
  /** 아직 띄우지 않았어요. 첫 메시지를 보내면 띄워요 */
  | { state: "idle"; command: string }
  | { state: "starting"; command: string }
  | { state: "ready"; command: string; agentName: string }
  /** 띄우지 못했거나 도중에 끝났어요. 이유를 그대로 보여 줘요 */
  | { state: "failed"; command: string; reason: string };

export type ToolKind =
  | "read"
  | "edit"
  | "delete"
  | "move"
  | "search"
  | "execute"
  | "think"
  | "fetch"
  | "other";

export type ToolStatus = "pending" | "in_progress" | "completed" | "failed";

/** 에이전트가 바꾼 파일 하나예요. 줄 수만 세어 보여 주고 본문은 편집기에서 봐요 */
export interface FileChange {
  /** frontend 기준 경로예요. 밖의 파일이면 받은 그대로예요 */
  path: string;
  added: number;
  removed: number;
}

export interface PermissionChoice {
  optionId: string;
  name: string;
  kind: "allow_once" | "allow_always" | "reject_once" | "reject_always";
}

/** 사람이 첨부한 요소예요. 에이전트가 어느 코드를 말하는지 알게 해요 */
export interface ElementReference {
  componentName: string;
  elementName: string;
  filePath: string;
  line: number;
  column: number;
  /** 어느 시안의 어느 상태에서 골랐는지예요 */
  draftId: string;
  stateId: string;
  stateName: string;
}

/** 대화 기록의 한 줄이에요. 서버가 쌓고, shell은 받은 순서대로 그려요 */
export type ChatEntry =
  | {
      kind: "user";
      id: string;
      text: string;
      reference?: ElementReference;
      at: number;
    }
  | { kind: "agent"; id: string; text: string; at: number }
  | { kind: "thought"; id: string; text: string; at: number }
  | {
      kind: "tool";
      id: string;
      title: string;
      toolKind: ToolKind;
      status: ToolStatus;
      changes: FileChange[];
      at: number;
    }
  | {
      kind: "permission";
      id: string;
      title: string;
      choices: PermissionChoice[];
      /** 고른 선택지예요. 아직 고르지 않았으면 없어요 */
      chosen?: string;
      /** 고르기 전에 멈추거나 끝나서 더는 답할 수 없어요 */
      closed?: boolean;
      at: number;
    }
  | {
      kind: "notice";
      id: string;
      tone: "info" | "error";
      text: string;
      at: number;
    };

export type TurnState = "idle" | "running";

/**
 * 서버가 shell에 보내는 이벤트예요. Server-Sent Events 한 줄에 하나씩 JSON으로 실려요.
 *
 * 처음 이어지면 `snapshot`으로 지금까지의 대화를 모두 받아요. shell을 새로 고쳐도 대화가 남아요.
 */
export type ServerEvent =
  | {
      type: "snapshot";
      /** 서버를 띄울 때마다 바뀌어요. 바뀌면 shell 코드도 새로 받아야 해요 */
      serverId: string;
      connection: AgentConnection;
      turn: TurnState;
      entries: ChatEntry[];
    }
  | { type: "connection"; connection: AgentConnection }
  | { type: "turn"; turn: TurnState }
  /** 같은 id의 줄이 있으면 바꾸고, 없으면 뒤에 붙여요 */
  | { type: "entry"; entry: ChatEntry }
  | { type: "cleared" }
  /** 빌드가 끝났어요. 시안만 바뀌었으면 프레임만, shell이 바뀌었으면 shell을 다시 불러요 */
  | { type: "build"; buildId: number; reloadsShell: boolean; errors: string[] };

export interface PromptRequestBody {
  text: string;
  reference?: ElementReference;
}

export interface PermissionRequestBody {
  entryId: string;
  optionId: string;
}

/** 받은 이벤트를 대화 기록에 반영해요. 서버와 shell이 같은 규칙으로 쌓도록 여기 둬요 */
export function upsertEntry(entries: readonly ChatEntry[], entry: ChatEntry) {
  const index = entries.findIndex((candidate) => candidate.id === entry.id);
  if (index === -1) return [...entries, entry];

  const next = entries.slice();
  next[index] = entry;

  return next;
}
