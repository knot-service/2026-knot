/**
 * 테스트용 가짜 에이전트예요. ACP를 아주 조금만 말해요.
 * 보낸 글자에 따라 답, 허락 요청, 로그인 오류, 갑작스러운 종료를 흉내 내요.
 */
import { createInterface } from "node:readline";

let nextId = 1000;
const waiting = new Map();
let cancelPrompt = null;

const send = (message) =>
  process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
const update = (sessionId, value) =>
  send({ method: "session/update", params: { sessionId, update: value } });
const ask = (method, params) =>
  new Promise((resolve) => {
    const id = nextId++;
    waiting.set(id, resolve);
    send({ id, method, params });
  });

// 표준 출력에 로그가 섞여도 클라이언트가 버텨야 해요
process.stdout.write("fake agent booting\n");

const handlePrompt = async (id, { sessionId, prompt }) => {
  const text = prompt.map((block) => block.text ?? "").join("\n");

  if (text.includes("crash")) {
    process.stderr.write("boom\n");
    process.exit(3);
  }
  if (text.includes("login")) {
    send({ id, error: { code: -32000, message: "Authentication required" } });

    return;
  }
  if (text.includes("edit")) {
    update(sessionId, {
      sessionUpdate: "tool_call",
      toolCallId: "t1",
      title: "logout.draft.tsx 고치기",
      kind: "edit",
      status: "pending",
    });
    const cancelled = new Promise((resolve) => {
      cancelPrompt = resolve;
    });
    const answer = await Promise.race([
      ask("session/request_permission", {
        sessionId,
        toolCall: { toolCallId: "t1" },
        options: [
          { optionId: "yes", name: "허락", kind: "allow_once" },
          { optionId: "no", name: "거절", kind: "reject_once" },
        ],
      }),
      cancelled.then(() => ({ outcome: { outcome: "cancelled" } })),
    ]);
    if (
      answer.outcome.outcome !== "selected" ||
      answer.outcome.optionId !== "yes"
    ) {
      update(sessionId, {
        sessionUpdate: "tool_call_update",
        toolCallId: "t1",
        status: "failed",
      });
      send({ id, result: { stopReason: "cancelled" } });

      return;
    }
    update(sessionId, {
      sessionUpdate: "tool_call_update",
      toolCallId: "t1",
      status: "completed",
      content: [
        {
          type: "diff",
          path: `${process.cwd()}/frontend/src/a.draft.tsx`,
          oldText: "a\nb",
          newText: "a\nc\nd",
        },
      ],
    });
    update(sessionId, {
      sessionUpdate: "agent_message_chunk",
      content: { type: "text", text: "고쳤어요" },
    });
    send({ id, result: { stopReason: "end_turn" } });

    return;
  }

  update(sessionId, {
    sessionUpdate: "agent_thought_chunk",
    content: { type: "text", text: "생각" },
  });
  update(sessionId, {
    sessionUpdate: "agent_message_chunk",
    content: { type: "text", text: `블록 ${prompt.length}개를` },
  });
  update(sessionId, {
    sessionUpdate: "agent_message_chunk",
    content: { type: "text", text: "받았어요" },
  });
  send({ id, result: { stopReason: "end_turn" } });
};

createInterface({ input: process.stdin }).on("line", (line) => {
  const message = JSON.parse(line);

  if (message.id !== undefined && !message.method) {
    waiting.get(message.id)?.(message.result);
    waiting.delete(message.id);

    return;
  }

  switch (message.method) {
    case "initialize":
      send({
        id: message.id,
        result: {
          protocolVersion: 1,
          agentCapabilities: {},
          agentInfo: { name: "fake", title: "가짜 에이전트", version: "0.0.0" },
          authMethods: [],
        },
      });
      break;
    case "session/new":
      send({ id: message.id, result: { sessionId: "s1" } });
      break;
    case "session/prompt":
      void handlePrompt(message.id, message.params);
      break;
    case "session/cancel":
      cancelPrompt?.();
      break;
    default:
      if (message.id !== undefined)
        send({
          id: message.id,
          error: { code: -32601, message: "없는 메서드" },
        });
  }
});
