import { unwrapMessage, type FrameToShellMessage } from "@arche/protocol";
import { useEffect, useRef } from "react";

/** 모든 frame이 보내는 메시지를 한곳에서 받아요. 보낸 iframe도 함께 넘겨요 */
export default function useFrameMessages(
  onMessage: (
    message: FrameToShellMessage,
    source: MessageEventSource | null,
  ) => void,
) {
  const handlerRef = useRef(onMessage);
  handlerRef.current = onMessage;

  useEffect(() => {
    const handleMessage = (event: MessageEvent<unknown>) => {
      if (event.origin !== window.location.origin) return;

      const message = unwrapMessage<FrameToShellMessage>(event.data);
      if (message) handlerRef.current(message, event.source);
    };

    window.addEventListener("message", handleMessage);

    return () => window.removeEventListener("message", handleMessage);
  }, []);
}
