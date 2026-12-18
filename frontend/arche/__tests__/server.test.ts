import { createServer, request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { PassThrough } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AGENT_API } from "@arche/protocol/agent";

import { connectRpc, RpcRequestError } from "../server/acp/rpc.ts";
import type { AgentSession } from "../server/agentSession.ts";
import {
  createArcheServer,
  isTrustedRequest,
  parsePromptBody,
} from "../server/http.ts";
import { tidyBuildError } from "../server/index.ts";

describe("isTrustedRequest", () => {
  const json = { "content-type": "application/json" };

  it.each([
    ["GET", { host: "localhost:3600" }, true],
    ["GET", { host: "127.0.0.1:3600", origin: "http://127.0.0.1:3600" }, true],
    [
      "POST",
      { host: "localhost:3600", origin: "http://localhost:3600", ...json },
      true,
    ],
    // 다른 사이트가 사용자의 브라우저로 보낸 요청이에요
    [
      "POST",
      { host: "localhost:3600", origin: "https://evil.example", ...json },
      false,
    ],
    ["GET", { host: "localhost:3600", origin: "https://evil.example" }, false],
    // 출처를 숨긴 POST와 폼으로 보낸 POST는 받지 않아요
    ["POST", { host: "localhost:3600", ...json }, false],
    [
      "POST",
      {
        host: "localhost:3600",
        origin: "http://localhost:3600",
        "content-type": "text/plain",
      },
      false,
    ],
    // 다른 이름으로 이 컴퓨터를 가리키게 한 요청이에요
    ["GET", { host: "evil.example:3600" }, false],
    ["GET", {}, false],
  ])("%s %j 는 %s", (method, headers, expected) => {
    expect(isTrustedRequest({ method, headers })).toBe(expected);
  });
});

describe("parsePromptBody", () => {
  const reference = {
    componentName: "ProfileMenu",
    elementName: "MenuItem",
    filePath: "src/a.tsx",
    line: 3,
    column: 5,
    draftId: "logout",
    stateId: "open",
    stateName: "열림",
  };

  it("앞뒤 공백을 지운 글과 첨부를 읽어요", () => {
    expect(parsePromptBody({ text: "  버튼 줄여 줘 ", reference })).toEqual({
      text: "버튼 줄여 줘",
      reference,
    });
  });

  it.each([
    null,
    {},
    { text: "   " },
    { text: 3 },
    { text: "a".repeat(20_001) },
    { text: "ok", reference: { ...reference, filePath: "/etc/passwd" } },
    { text: "ok", reference: { ...reference, filePath: "src/../../secret" } },
    { text: "ok", reference: { ...reference, line: "3" } },
  ])("읽을 수 없는 몸통이면 null이에요 (%#)", (body) => {
    expect(parsePromptBody(body)).toBeNull();
  });
});

describe("connectRpc", () => {
  const pair = () => {
    const toClient = new PassThrough();
    const fromClient = new PassThrough();
    const sent: unknown[] = [];
    fromClient.on("data", (chunk: Buffer) =>
      chunk
        .toString()
        .split("\n")
        .filter(Boolean)
        .forEach((line) => sent.push(JSON.parse(line))),
    );

    return { toClient, fromClient, sent };
  };

  it("요청에 짝이 맞는 응답을 돌려주고 줄이 쪼개져 와도 읽어요", async () => {
    const { toClient, fromClient, sent } = pair();
    const rpc = connectRpc(toClient, fromClient, {});

    const result = rpc.request<{ ok: boolean }>("ping", { a: 1 });
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    const { id } = sent[0] as { id: number };

    toClient.write(`{"jsonrpc":"2.0","id":${id},`);
    toClient.write(`"result":{"ok":true}}\n`);

    await expect(result).resolves.toEqual({ ok: true });
  });

  it("오류 응답은 코드를 가진 오류로 거절해요", async () => {
    const { toClient, fromClient, sent } = pair();
    const rpc = connectRpc(toClient, fromClient, {});

    const result = rpc.request("ping");
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    const { id } = sent[0] as { id: number };
    toClient.write(
      `${JSON.stringify({ jsonrpc: "2.0", id, error: { code: -32000, message: "로그인" } })}\n`,
    );

    await expect(result).rejects.toMatchObject({ code: -32000 });
    await expect(result).rejects.toBeInstanceOf(RpcRequestError);
  });

  it("상대의 요청에 답하고, 처리하다 난 오류는 JSON-RPC 오류로 보내요", async () => {
    const { toClient, fromClient, sent } = pair();
    const onError = vi.fn();
    connectRpc(toClient, fromClient, {
      onRequest: async (method) => {
        if (method === "ok") return { done: true };
        throw new RpcRequestError({ code: -32601, message: "없어요" });
      },
      onError,
    });

    toClient.write("로그 한 줄\n");
    toClient.write(
      `${JSON.stringify({ jsonrpc: "2.0", id: 7, method: "ok" })}\n`,
    );
    toClient.write(
      `${JSON.stringify({ jsonrpc: "2.0", id: 8, method: "nope" })}\n`,
    );

    await vi.waitFor(() => expect(sent).toHaveLength(2));
    expect(sent).toContainEqual({
      jsonrpc: "2.0",
      id: 7,
      result: { done: true },
    });
    expect(sent).toContainEqual(
      expect.objectContaining({
        id: 8,
        error: expect.objectContaining({ code: -32601 }),
      }),
    );
    expect(onError).toHaveBeenCalledOnce();
  });

  it("닫으면 기다리던 요청을 모두 거절해요", async () => {
    const { toClient, fromClient } = pair();
    const rpc = connectRpc(toClient, fromClient, {});

    const result = rpc.request("ping");
    rpc.close(new Error("끝"));

    await expect(result).rejects.toThrow("끝");
  });
});

describe("createArcheServer", () => {
  let server: Server;
  let port: number;
  let session: {
    snapshot: ReturnType<typeof vi.fn>;
    subscribe: ReturnType<typeof vi.fn>;
    isRunning: ReturnType<typeof vi.fn>;
    prompt: ReturnType<typeof vi.fn>;
    cancel: ReturnType<typeof vi.fn>;
    answerPermission: ReturnType<typeof vi.fn>;
    reset: ReturnType<typeof vi.fn>;
    dispose: ReturnType<typeof vi.fn>;
  };
  let arche: ReturnType<typeof createArcheServer>;

  const call = (
    method: string,
    path: string,
    headers: Record<string, string>,
    body?: object,
  ) =>
    new Promise<{ status: number; text: string }>((resolve, reject) => {
      const outgoing = request(
        { host: "127.0.0.1", port, method, path, headers },
        (response) => {
          let text = "";
          response.setEncoding("utf8");
          response.on("data", (chunk: string) => {
            text += chunk;
            // 이벤트 길은 닫히지 않아서 첫 이벤트를 받으면 끊어요
            if (path === AGENT_API.events && text.includes("\n\n")) {
              response.destroy();
              resolve({ status: response.statusCode ?? 0, text });
            }
          });
          response.on("end", () =>
            resolve({ status: response.statusCode ?? 0, text }),
          );
        },
      );
      outgoing.on("error", reject);
      outgoing.end(body ? JSON.stringify(body) : undefined);
    });

  const trusted = () => ({
    host: `localhost:${port}`,
    origin: `http://localhost:${port}`,
    "content-type": "application/json",
  });

  beforeEach(async () => {
    session = {
      snapshot: vi.fn((serverId: string) => ({
        type: "snapshot",
        serverId,
        connection: { state: "idle", command: "agent" },
        turn: "idle",
        entries: [],
      })),
      subscribe: vi.fn(() => () => undefined),
      isRunning: vi.fn(() => false),
      prompt: vi.fn(async () => undefined),
      cancel: vi.fn(),
      answerPermission: vi.fn(() => true),
      reset: vi.fn(),
      dispose: vi.fn(),
    };
    arche = createArcheServer(session as unknown as AgentSession);
    server = createServer((incoming, outgoing) =>
      arche.handle(incoming, outgoing, () => {
        outgoing.statusCode = 404;
        outgoing.end();
      }),
    );
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    port = (server.address() as AddressInfo).port;
  });

  afterEach(async () => {
    arche.close();
    await new Promise((resolve) => server.close(resolve));
  });

  it("이어지면 지금까지의 대화를 먼저 보내요", async () => {
    const { status, text } = await call("GET", AGENT_API.events, {
      host: `localhost:${port}`,
    });

    expect(status).toBe(200);
    const event = JSON.parse(text.replace(/^data: /, "").trim());
    expect(event).toMatchObject({ type: "snapshot", turn: "idle" });
    expect(typeof event.serverId).toBe("string");
  });

  it("보낸 메시지를 에이전트에 넘기고 바로 답해요", async () => {
    const { status } = await call("POST", AGENT_API.prompt, trusted(), {
      text: "버튼 줄여 줘",
    });

    expect(status).toBe(202);
    expect(session.prompt).toHaveBeenCalledWith({
      text: "버튼 줄여 줘",
      reference: undefined,
    });
  });

  it("답하는 중에는 새 메시지를 받지 않아요", async () => {
    session.isRunning.mockReturnValue(true);

    const { status } = await call("POST", AGENT_API.prompt, trusted(), {
      text: "또",
    });

    expect(status).toBe(409);
    expect(session.prompt).not.toHaveBeenCalled();
  });

  it("다른 출처에서 온 요청은 막아요", async () => {
    const { status } = await call(
      "POST",
      AGENT_API.prompt,
      { ...trusted(), origin: "https://evil.example" },
      { text: "rm -rf" },
    );

    expect(status).toBe(403);
    expect(session.prompt).not.toHaveBeenCalled();
  });

  it("모르는 허락 답은 404예요", async () => {
    session.answerPermission.mockReturnValue(false);

    const { status } = await call("POST", AGENT_API.permission, trusted(), {
      entryId: "permission-1",
      optionId: "yes",
    });

    expect(status).toBe(404);
  });

  it("arche 길이 아니면 다음 미들웨어로 넘겨요", async () => {
    const { status } = await call("GET", "/frame.html", {
      host: `localhost:${port}`,
    });

    expect(status).toBe(404);
  });
});

describe("tidyBuildError", () => {
  it("색 코드와 호출 기록을 빼고 경로를 frontend 기준으로 줄여요", () => {
    const message = [
      "\u001b[31mModule build failed\u001b[39m",
      "SyntaxError: /repo/frontend/src/a.draft.tsx: Unexpected token (3:6)",
      "    at constructor (file:///repo/frontend/node_modules/parser.js:1:1)",
      "> 3 | const = ;",
    ].join("\n");

    expect(tidyBuildError(message, "/repo/frontend")).toBe(
      [
        "Module build failed",
        "SyntaxError: src/a.draft.tsx: Unexpected token (3:6)",
        "> 3 | const = ;",
      ].join("\n"),
    );
  });
});
