import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

import {
  AGENT_API,
  type ElementReference,
  type PermissionRequestBody,
  type PromptRequestBody,
  type ServerEvent,
} from "../protocol/agent.ts";
import type { AgentSession } from "./agentSession.ts";

const MAX_BODY_BYTES = 64 * 1024;
const MAX_PROMPT_LENGTH = 20_000;
const HEARTBEAT_MS = 25_000;
const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

type Next = (error?: unknown) => void;

/**
 * 요청이 이 컴퓨터의 arche 화면에서 왔는지 봐요.
 *
 * 에이전트는 파일을 바꾸고 명령을 실행할 수 있어요. 다른 사이트가 사용자의 브라우저로
 * localhost에 요청을 보내 에이전트를 움직이지 못하게, 주소와 출처가 모두 이 서버인지 확인해요.
 */
export function isTrustedRequest(request: {
  method?: string;
  headers: IncomingMessage["headers"];
}) {
  const host = request.headers.host;
  if (!host) return false;

  const hostname = host.replace(/:\d+$/, "");
  if (!LOCAL_HOSTNAMES.has(hostname)) return false;

  const origin = request.headers.origin;
  if (request.method === "GET") return !origin || origin === `http://${host}`;

  const contentType = request.headers["content-type"] ?? "";

  return (
    origin === `http://${host}` && contentType.startsWith("application/json")
  );
}

const isString = (value: unknown, maxLength = 2_000): value is string =>
  typeof value === "string" && value.length <= maxLength;

const isReference = (value: unknown): value is ElementReference => {
  if (typeof value !== "object" || value === null) return false;
  const reference = value as Record<string, unknown>;

  return (
    isString(reference.componentName) &&
    isString(reference.elementName) &&
    isString(reference.filePath) &&
    // 첨부한 위치는 frontend 안의 상대 경로여야 해요
    !reference.filePath.startsWith("/") &&
    !reference.filePath.split("/").includes("..") &&
    Number.isInteger(reference.line) &&
    Number.isInteger(reference.column) &&
    isString(reference.draftId) &&
    isString(reference.stateId) &&
    isString(reference.stateName)
  );
};

export function parsePromptBody(value: unknown): PromptRequestBody | null {
  if (typeof value !== "object" || value === null) return null;
  const body = value as Record<string, unknown>;
  if (!isString(body.text, MAX_PROMPT_LENGTH) || body.text.trim() === "")
    return null;
  if (body.reference !== undefined && !isReference(body.reference)) return null;

  return {
    text: body.text.trim(),
    reference: body.reference as ElementReference | undefined,
  };
}

const parsePermissionBody = (value: unknown): PermissionRequestBody | null => {
  if (typeof value !== "object" || value === null) return null;
  const body = value as Record<string, unknown>;

  return isString(body.entryId) && isString(body.optionId)
    ? { entryId: body.entryId, optionId: body.optionId }
    : null;
};

const readJson = (request: IncomingMessage) =>
  new Promise<unknown>((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];

    request.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error("요청이 너무 커요"));
        request.destroy();

        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve(text ? JSON.parse(text) : {});
      } catch (error) {
        reject(error);
      }
    });
    request.on("error", reject);
  });

const sendJson = (response: ServerResponse, status: number, body: object) => {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(body));
};

export interface ArcheServer {
  /** webpack-dev-server의 미들웨어로 끼워요 */
  handle: (
    request: IncomingMessage,
    response: ServerResponse,
    next: Next,
  ) => void;
  /** 빌드가 끝날 때마다 불러요 */
  notifyBuild: (build: { reloadsShell: boolean; errors: string[] }) => void;
  close: () => void;
}

/**
 * arche의 로컬 서버예요. 에이전트와의 대화를 shell에 흘려보내고, 빌드가 끝났다고 알려요.
 * 서버와 DB를 따로 두지 않고 개발 서버 안에서만 돌아요.
 */
export function createArcheServer(session: AgentSession): ArcheServer {
  const serverId = randomUUID();
  const clients = new Set<ServerResponse>();
  let lastBuild: Extract<ServerEvent, { type: "build" }> | null = null;
  let buildId = 0;

  const write = (response: ServerResponse, event: ServerEvent) => {
    response.write(`data: ${JSON.stringify(event)}\n\n`);
  };
  const broadcast = (event: ServerEvent) =>
    clients.forEach((client) => write(client, event));

  const unsubscribe = session.subscribe(broadcast);
  const heartbeat = setInterval(() => {
    clients.forEach((client) => client.write(": 살아 있어요\n\n"));
  }, HEARTBEAT_MS);
  heartbeat.unref();

  const openEvents = (request: IncomingMessage, response: ServerResponse) => {
    response.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store",
      Connection: "keep-alive",
    });
    write(response, session.snapshot(serverId));
    if (lastBuild) write(response, { ...lastBuild, reloadsShell: false });

    clients.add(response);
    request.on("close", () => clients.delete(response));
  };

  const routes: Record<
    string,
    (body: unknown, response: ServerResponse) => void
  > = {
    [AGENT_API.prompt]: (body, response) => {
      const prompt = parsePromptBody(body);
      if (!prompt) {
        sendJson(response, 400, { error: "보낼 내용을 읽지 못했어요" });

        return;
      }
      if (session.isRunning()) {
        sendJson(response, 409, { error: "에이전트가 아직 답하는 중이에요" });

        return;
      }
      // 답은 이벤트로 흘러가요. 요청은 받은 즉시 끝내요
      void session.prompt(prompt);
      sendJson(response, 202, { ok: true });
    },
    [AGENT_API.cancel]: (_, response) => {
      session.cancel();
      sendJson(response, 200, { ok: true });
    },
    [AGENT_API.permission]: (body, response) => {
      const answer = parsePermissionBody(body);
      const isAnswered =
        answer !== null &&
        session.answerPermission(answer.entryId, answer.optionId);
      sendJson(response, isAnswered ? 200 : 404, { ok: isAnswered });
    },
    [AGENT_API.reset]: (_, response) => {
      session.reset();
      sendJson(response, 200, { ok: true });
    },
  };

  const handle = (
    request: IncomingMessage,
    response: ServerResponse,
    next: Next,
  ) => {
    const pathname = (request.url ?? "").split("?")[0];
    const isEvents = pathname === AGENT_API.events;
    const route = routes[pathname];
    if (!isEvents && !route) {
      next();

      return;
    }

    if (!isTrustedRequest(request)) {
      sendJson(response, 403, {
        error: "이 컴퓨터의 arche 화면에서만 쓸 수 있어요",
      });

      return;
    }

    if (isEvents) {
      if (request.method !== "GET") {
        sendJson(response, 405, { error: "GET만 받아요" });

        return;
      }
      openEvents(request, response);

      return;
    }

    if (request.method !== "POST") {
      sendJson(response, 405, { error: "POST만 받아요" });

      return;
    }

    readJson(request)
      .then((body) => route(body, response))
      .catch(() => sendJson(response, 400, { error: "JSON을 읽지 못했어요" }));
  };

  return {
    handle,
    notifyBuild: ({ reloadsShell, errors }) => {
      buildId += 1;
      lastBuild = { type: "build", buildId, reloadsShell, errors };
      broadcast(lastBuild);
    },
    close: () => {
      clearInterval(heartbeat);
      unsubscribe();
      clients.forEach((client) => client.end());
      clients.clear();
      session.dispose();
    },
  };
}
