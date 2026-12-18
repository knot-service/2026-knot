/**
 * arche가 쓰는 ACP(Agent Client Protocol) v1의 일부예요.
 *
 * 전체 스키마는 https://agentclientprotocol.com 에 있어요. 공식 SDK를 들이면 knot 의존성이
 * 늘어서, arche가 실제로 주고받는 메시지만 타입으로 옮겼어요. 모르는 필드와 모르는 갱신은 무시해요.
 */

export const ACP_PROTOCOL_VERSION = 1;

export const ACP_METHOD = {
  initialize: "initialize",
  sessionNew: "session/new",
  sessionPrompt: "session/prompt",
  sessionCancel: "session/cancel",
  sessionUpdate: "session/update",
  requestPermission: "session/request_permission",
} as const;

export interface InitializeResponse {
  protocolVersion: number;
  agentInfo?: { name?: string; title?: string; version?: string } | null;
  authMethods?: { id: string; name: string; description?: string | null }[];
}

export interface NewSessionResponse {
  sessionId: string;
}

export type StopReason =
  "end_turn" | "max_tokens" | "max_turn_requests" | "refusal" | "cancelled";

export interface PromptResponse {
  stopReason: StopReason;
}

export type ContentBlock =
  | { type: "text"; text: string }
  | {
      type: "resource_link";
      uri: string;
      name: string;
      description?: string;
    }
  | { type: string; [key: string]: unknown };

export type ToolCallContent =
  | { type: "content"; content: ContentBlock }
  | { type: "diff"; path: string; oldText?: string | null; newText: string }
  | { type: string; [key: string]: unknown };

export interface ToolCallFields {
  toolCallId: string;
  title?: string | null;
  kind?: string | null;
  status?: string | null;
  content?: ToolCallContent[] | null;
  locations?: { path: string; line?: number | null }[] | null;
}

export type SessionUpdate =
  | {
      sessionUpdate:
        "agent_message_chunk" | "agent_thought_chunk" | "user_message_chunk";
      content: ContentBlock;
      messageId?: string | null;
    }
  | ({ sessionUpdate: "tool_call" } & ToolCallFields)
  | ({ sessionUpdate: "tool_call_update" } & ToolCallFields)
  | { sessionUpdate: string; [key: string]: unknown };

export interface SessionNotification {
  sessionId: string;
  update: SessionUpdate;
}

export interface PermissionOption {
  optionId: string;
  name: string;
  kind: "allow_once" | "allow_always" | "reject_once" | "reject_always";
}

export interface RequestPermissionRequest {
  sessionId: string;
  toolCall: ToolCallFields;
  options: PermissionOption[];
}

export type RequestPermissionResponse = {
  outcome: { outcome: "cancelled" } | { outcome: "selected"; optionId: string };
};
