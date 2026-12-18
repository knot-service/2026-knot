import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";

import { AgentSession, DEFAULT_AGENT_COMMAND } from "./agentSession.ts";
import { createArcheServer } from "./http.ts";

/** webpack-dev-server에서 arche가 쓰는 부분만 적었어요 */
interface DevServerLike {
  compiler: {
    modifiedFiles?: ReadonlySet<string>;
    hooks: {
      done: {
        tap: (
          name: string,
          callback: (stats: {
            hasErrors: () => boolean;
            toJson: (options: object) => { errors?: { message: string }[] };
          }) => void,
        ) => void;
      };
    };
  };
}

interface Middleware {
  name: string;
  middleware: (
    request: IncomingMessage,
    response: ServerResponse,
    next: (error?: unknown) => void,
  ) => void;
}

interface AttachOptions {
  /** knot의 frontend 폴더예요 */
  frontendRoot: string;
  /** frontend/arche 폴더예요 */
  archeRoot: string;
}

const MAX_ERROR_LENGTH = 1_500;
const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");

/** 빌드 오류를 읽기 좋게 줄여요. 색 코드와 로더 내부 호출 기록을 빼고, 경로는 frontend 기준으로 써요 */
export const tidyBuildError = (message: string, frontendRoot: string) =>
  message
    .replace(ANSI, "")
    .split("\n")
    .filter((line) => !/^\s+at /.test(line))
    .join("\n")
    .split(`${frontendRoot}${path.sep}`)
    .join("")
    .trim()
    .slice(0, MAX_ERROR_LENGTH);

/**
 * 개발 서버에 arche 서버를 붙여요. 미들웨어 목록 맨 앞에 에이전트 대화 길을 더하고,
 * 빌드가 끝날 때마다 shell에 알려요.
 *
 * 에이전트는 `ARCHE_AGENT`에 적은 명령으로 띄워요. 적지 않으면 Claude Code 어댑터를 써요.
 */
export function attachArche(
  middlewares: Middleware[],
  devServer: DevServerLike,
  { frontendRoot, archeRoot }: AttachOptions,
) {
  const command = process.env.ARCHE_AGENT?.trim() || DEFAULT_AGENT_COMMAND;
  const session = new AgentSession({
    command,
    workspaceRoot: path.resolve(frontendRoot, ".."),
    displayRoot: frontendRoot,
  });
  const server = createArcheServer(session);

  // shell이나 protocol이 바뀌면 shell을 다시 불러야 해요. 시안만 바뀌면 프레임만 다시 그려요
  const shellRoots = [
    path.join(archeRoot, "shell") + path.sep,
    path.join(archeRoot, "protocol") + path.sep,
  ];

  devServer.compiler.hooks.done.tap("arche", (stats) => {
    const changed = [...(devServer.compiler.modifiedFiles ?? [])];
    const reloadsShell = changed.some((file) =>
      shellRoots.some((root) => file.startsWith(root)),
    );
    const errors = stats.hasErrors()
      ? (stats.toJson({ all: false, errors: true }).errors ?? []).map((error) =>
          tidyBuildError(error.message, frontendRoot),
        )
      : [];

    server.notifyBuild({ reloadsShell, errors });
  });

  // 개발 서버가 신호를 받아 끝낼 때 process.exit을 불러요. 그때 에이전트도 함께 내려요
  process.once("exit", () => server.close());

  return [{ name: "arche", middleware: server.handle }, ...middlewares];
}
