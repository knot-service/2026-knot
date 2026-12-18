import type { Readable, Writable } from "node:stream";

/**
 * ACP가 쓰는 JSON-RPC 2.0이에요. 한 줄에 메시지 하나씩, 표준 입출력으로 오가요.
 *
 * ACP는 양쪽이 서로 요청을 보내요. arche가 에이전트에 `session/prompt`를 묻는 동안
 * 에이전트도 arche에 `session/request_permission`을 물어요. 그래서 보내는 쪽과 받는 쪽을 함께 둬요.
 */

type Id = number | string;

interface RpcError {
  code: number;
  message: string;
  data?: unknown;
}

type Incoming =
  | { jsonrpc: "2.0"; id: Id; method: string; params?: unknown }
  | { jsonrpc: "2.0"; method: string; params?: unknown }
  | { jsonrpc: "2.0"; id: Id; result: unknown }
  | { jsonrpc: "2.0"; id: Id; error: RpcError };

export class RpcRequestError extends Error {
  readonly code: number;
  readonly data: unknown;

  constructor(error: RpcError) {
    super(error.message);
    this.name = "RpcRequestError";
    this.code = error.code;
    this.data = error.data;
  }
}

/** JSON-RPC가 정한 오류 번호예요 */
export const RPC_ERROR = {
  parse: -32700,
  methodNotFound: -32601,
  internal: -32603,
} as const;

export interface RpcHandlers {
  /** 상대가 보낸 요청이에요. 돌려준 값이 응답이 돼요. 없으면 모르는 메서드라고 답해요 */
  onRequest?: (method: string, params: unknown) => Promise<unknown>;
  onNotification?: (method: string, params: unknown) => void;
  /** 읽을 수 없는 줄이나 처리 중 생긴 오류예요. 연결은 그대로 둬요 */
  onError?: (error: Error) => void;
}

interface Pending {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
}

export interface RpcConnection {
  request: <Result>(method: string, params?: unknown) => Promise<Result>;
  notify: (method: string, params?: unknown) => void;
  /** 남은 요청을 모두 실패로 끝내요. 에이전트가 꺼졌을 때 불러요 */
  close: (reason: Error) => void;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

export function connectRpc(
  input: Readable,
  output: Writable,
  handlers: RpcHandlers,
): RpcConnection {
  let nextId = 1;
  let isClosed = false;
  const pending = new Map<Id, Pending>();

  const write = (message: object) => {
    if (isClosed) return;
    output.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
  };

  const respond = async (id: Id, method: string, params: unknown) => {
    try {
      if (!handlers.onRequest)
        throw new RpcRequestError({
          code: RPC_ERROR.methodNotFound,
          message: `${method}를 받지 않아요`,
        });
      const result = await handlers.onRequest(method, params);
      write({ id, result: result ?? null });
    } catch (error) {
      const rpcError =
        error instanceof RpcRequestError
          ? { code: error.code, message: error.message }
          : {
              code: RPC_ERROR.internal,
              message: error instanceof Error ? error.message : String(error),
            };
      write({ id, error: rpcError });
    }
  };

  const handleMessage = (message: Incoming) => {
    if ("method" in message) {
      if ("id" in message) {
        void respond(message.id, message.method, message.params);

        return;
      }
      handlers.onNotification?.(message.method, message.params);

      return;
    }

    const waiting = pending.get(message.id);
    if (!waiting) return;

    pending.delete(message.id);
    if ("error" in message) waiting.reject(new RpcRequestError(message.error));
    else waiting.resolve(message.result);
  };

  let buffer = "";
  input.setEncoding("utf8");
  input.on("data", (chunk: string) => {
    buffer += chunk;
    let newline = buffer.indexOf("\n");

    while (newline !== -1) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      newline = buffer.indexOf("\n");
      if (!line) continue;

      try {
        const parsed: unknown = JSON.parse(line);
        if (isObject(parsed) && parsed.jsonrpc === "2.0")
          handleMessage(parsed as Incoming);
      } catch {
        // 에이전트가 표준 출력에 로그를 섞어도 대화는 이어가요
        handlers.onError?.(
          new Error(`읽을 수 없는 줄을 건너뛰었어요: ${line.slice(0, 120)}`),
        );
      }
    }
  });

  return {
    request: <Result>(method: string, params?: unknown) =>
      new Promise<Result>((resolve, reject) => {
        if (isClosed) {
          reject(new Error("에이전트와 연결이 끊겼어요"));

          return;
        }

        const id = nextId++;
        pending.set(id, {
          resolve: (value) => resolve(value as Result),
          reject,
        });
        write({ id, method, params });
      }),
    notify: (method, params) => write({ method, params }),
    close: (reason) => {
      isClosed = true;
      pending.forEach(({ reject }) => reject(reason));
      pending.clear();
    },
  };
}
