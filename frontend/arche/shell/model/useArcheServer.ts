import {
  AGENT_API,
  type ElementReference,
  type ServerEvent,
} from "@arche/protocol/agent";
import { useCallback, useEffect, useReducer, useRef } from "react";

import { initialChat, reduceChat } from "./chat";

export interface BuildResult {
  errors: string[];
  /** 처음 이어졌을 때 받은 빌드예요. 화면이 이미 이 코드로 그려져 있어요 */
  isInitial: boolean;
}

interface UseArcheServerOptions {
  /** 시안 코드가 다시 빌드됐어요. 프레임을 다시 그릴 때예요 */
  onBuild: (build: BuildResult) => void;
}

const post = async (url: string, body: object = {}) => {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (response.ok) return;

  const result = (await response.json().catch(() => ({}))) as {
    error?: string;
  };
  throw new Error(result.error ?? `요청이 실패했어요 (${response.status})`);
};

/**
 * arche 서버와 이어지는 길이에요. 대화 이벤트를 쌓고, 빌드가 끝나면 알려요.
 *
 * 처음 받은 빌드는 지금 화면과 같은 코드라 기준으로만 삼아요. 그 뒤로 shell 코드가 바뀌었거나
 * 서버가 새로 떴으면 shell을 다시 불러요. 대화는 서버에 있어 다시 불러도 남아요.
 */
export default function useArcheServer({ onBuild }: UseArcheServerOptions) {
  const [chat, dispatch] = useReducer(reduceChat, initialChat);
  const onBuildRef = useRef(onBuild);
  onBuildRef.current = onBuild;

  useEffect(() => {
    const source = new EventSource(AGENT_API.events);
    let serverId: string | null = null;
    let lastBuildId: number | null = null;

    source.onmessage = (message: MessageEvent<string>) => {
      let event: ServerEvent;
      try {
        event = JSON.parse(message.data) as ServerEvent;
      } catch {
        return;
      }

      if (event.type === "snapshot") {
        if (serverId !== null && serverId !== event.serverId) {
          window.location.reload();

          return;
        }
        serverId = event.serverId;
      }

      if (event.type !== "build") {
        dispatch(event);

        return;
      }

      const isBaseline = lastBuildId === null;
      if (event.buildId === lastBuildId) return;
      lastBuildId = event.buildId;

      if (!isBaseline && event.reloadsShell && event.errors.length === 0) {
        window.location.reload();

        return;
      }
      onBuildRef.current({ errors: event.errors, isInitial: isBaseline });
    };

    source.onerror = () => {
      dispatch({ type: "offline" });
    };

    return () => source.close();
  }, []);

  const send = useCallback(
    (text: string, reference?: ElementReference) =>
      post(AGENT_API.prompt, { text, reference }),
    [],
  );
  const cancel = useCallback(() => post(AGENT_API.cancel), []);
  const answer = useCallback(
    (entryId: string, optionId: string) =>
      post(AGENT_API.permission, { entryId, optionId }),
    [],
  );
  const reset = useCallback(() => post(AGENT_API.reset), []);

  return { chat, send, cancel, answer, reset };
}
