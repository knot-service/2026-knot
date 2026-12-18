import {
  upsertEntry,
  type AgentConnection,
  type ChatEntry,
  type ElementReference,
  type ServerEvent,
  type TurnState,
} from "@arche/protocol/agent";
import type { DraftSummary, PickedElement } from "@arche/protocol";

/**
 * shell이 들고 있는 대화예요. 정본은 서버에 있고, shell은 받은 이벤트를 쌓기만 해요.
 *
 * `offline`은 arche 서버가 없을 때예요. 오래된 Node로 열면 채팅 없이 시안만 보여요.
 */
export interface ChatState {
  status: "connecting" | "online" | "offline";
  serverId: string | null;
  connection: AgentConnection | null;
  turn: TurnState;
  entries: ChatEntry[];
}

export const initialChat: ChatState = {
  status: "connecting",
  serverId: null,
  connection: null,
  turn: "idle",
  entries: [],
};

type ChatEvent = Exclude<ServerEvent, { type: "build" }> | { type: "offline" };

export function reduceChat(state: ChatState, event: ChatEvent): ChatState {
  switch (event.type) {
    case "snapshot":
      return {
        status: "online",
        serverId: event.serverId,
        connection: event.connection,
        turn: event.turn,
        entries: event.entries,
      };
    case "connection":
      return { ...state, connection: event.connection };
    case "turn":
      return { ...state, turn: event.turn };
    case "entry":
      return { ...state, entries: upsertEntry(state.entries, event.entry) };
    case "cleared":
      return { ...state, entries: [] };
    case "offline":
      // 한 번 이어졌던 서버는 끊겨도 다시 이어 붙어요. 처음부터 없을 때만 없다고 해요
      return state.status === "connecting"
        ? { ...state, status: "offline" }
        : state;
    default:
      return state;
  }
}

/** 고른 요소를 에이전트에게 보낼 첨부로 바꿔요 */
export function toReference(
  draft: DraftSummary,
  stateId: string,
  element: PickedElement,
): ElementReference {
  return {
    componentName: element.componentName,
    elementName: element.elementName,
    filePath: element.filePath,
    line: element.line,
    column: element.column,
    draftId: draft.id,
    stateId,
    stateName:
      draft.states.find((state) => state.id === stateId)?.name ?? stateId,
  };
}

/** 마지막 답이 진행 중인 줄인지예요. 답하는 동안 커서를 그 줄 끝에 붙여요 */
export const isStreamingEntry = (state: ChatState, entry: ChatEntry) =>
  state.turn === "running" &&
  state.entries[state.entries.length - 1]?.id === entry.id &&
  (entry.kind === "agent" || entry.kind === "thought");
