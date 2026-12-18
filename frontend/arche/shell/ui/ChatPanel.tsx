import type {
  AgentConnection,
  ChatEntry,
  ElementReference,
} from "@arche/protocol/agent";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";

import { isStreamingEntry, type ChatState } from "../model/chat";
import AgentText from "./AgentText";
import SourcePath from "./SourcePath";

interface ChatPanelProps {
  chat: ChatState;
  attachment: ElementReference | null;
  onDetach: () => void;
  onSend: (text: string, reference?: ElementReference) => Promise<void>;
  onCancel: () => Promise<void>;
  onAnswer: (entryId: string, optionId: string) => Promise<void>;
  onReset: () => Promise<void>;
}

const describeConnection = (connection: AgentConnection | null) => {
  switch (connection?.state) {
    case "ready":
      return `${connection.agentName}와 이어졌어요`;
    case "starting":
      return "에이전트를 띄우는 중";
    case "failed":
      return "에이전트와 이어지지 못했어요";
    default:
      return "첫 메시지를 보내면 에이전트를 띄워요";
  }
};

const TOOL_STATUS_LABEL = {
  pending: "준비",
  in_progress: "하는 중",
  completed: "끝남",
  failed: "실패",
} as const;

function ReferenceChip({
  reference,
  onRemove,
}: {
  reference: ElementReference;
  onRemove?: () => void;
}) {
  return (
    <span className="a-chat-reference">
      <span className="a-source__point" aria-hidden="true" />
      <span className="a-chat-reference__name">
        {reference.elementName}
        <span className="a-chat-reference__owner">
          {" "}
          {reference.componentName}
        </span>
      </span>
      <span className="a-chat-reference__state">{reference.stateName}</span>
      {onRemove && (
        <button
          type="button"
          className="a-chat-reference__remove"
          aria-label="첨부 빼기"
          onClick={onRemove}
        >
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
            <path d="M2.5 2.5l5 5M7.5 2.5l-5 5" />
          </svg>
        </button>
      )}
    </span>
  );
}

function Entry({
  entry,
  isStreaming,
  onAnswer,
}: {
  entry: ChatEntry;
  isStreaming: boolean;
  onAnswer: (entryId: string, optionId: string) => void;
}) {
  switch (entry.kind) {
    case "user":
      return (
        <li className="a-chat-entry a-chat-entry--user">
          {entry.reference && <ReferenceChip reference={entry.reference} />}
          <p className="a-chat-bubble">{entry.text}</p>
        </li>
      );
    case "agent":
      return (
        <li className="a-chat-entry a-chat-entry--agent">
          <div className="a-chat-agent">
            <AgentText text={entry.text} />
            {isStreaming && (
              <span className="a-chat-caret" aria-hidden="true" />
            )}
          </div>
        </li>
      );
    case "thought":
      return (
        <li className="a-chat-entry">
          <details className="a-chat-thought" open={isStreaming}>
            <summary>{isStreaming ? "생각하는 중" : "생각"}</summary>
            <p>{entry.text}</p>
          </details>
        </li>
      );
    case "tool":
      return (
        <li className="a-chat-entry">
          <div className={`a-chat-tool a-chat-tool--${entry.status}`}>
            <span
              className="a-chat-tool__status"
              aria-label={TOOL_STATUS_LABEL[entry.status]}
            />
            <span className="a-chat-tool__title">{entry.title}</span>
            {entry.changes.length > 0 && (
              <ul className="a-chat-changes">
                {entry.changes.map((change) => (
                  <li key={change.path} className="a-chat-changes__row">
                    <SourcePath path={change.path} />
                    <span className="a-chat-changes__count">
                      <span className="a-chat-changes__added">
                        +{change.added}
                      </span>{" "}
                      <span className="a-chat-changes__removed">
                        -{change.removed}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </li>
      );
    case "permission": {
      const chosen = entry.choices.find(
        (choice) => choice.optionId === entry.chosen,
      );

      return (
        <li className="a-chat-entry">
          <div className="a-chat-permission">
            <p className="a-eyebrow">허락을 구해요</p>
            <p className="a-chat-permission__title">{entry.title}</p>
            {chosen ? (
              <p className="a-chat-permission__answer">{chosen.name}</p>
            ) : entry.closed ? (
              <p className="a-chat-permission__answer">답하기 전에 멈췄어요</p>
            ) : (
              <div className="a-chat-permission__choices">
                {entry.choices.map((choice) => (
                  <button
                    key={choice.optionId}
                    type="button"
                    className={`a-button${choice.kind.startsWith("allow") ? " a-button--primary" : ""}`}
                    onClick={() => onAnswer(entry.id, choice.optionId)}
                  >
                    {choice.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        </li>
      );
    }
    case "notice":
      return (
        <li className="a-chat-entry">
          <p className={`a-chat-notice a-chat-notice--${entry.tone}`}>
            {entry.text}
          </p>
        </li>
      );
    default:
      return null;
  }
}

/**
 * 내 에이전트와 이야기하며 시안을 고치는 곳이에요. arche는 AI를 직접 부르지 않고,
 * 서버가 띄운 에이전트의 말과 작업을 그대로 보여 줘요. 고친 코드는 저장소에 남아요.
 */
export default function ChatPanel({
  chat,
  attachment,
  onDetach,
  onSend,
  onCancel,
  onAnswer,
  onReset,
}: ChatPanelProps) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const isPinnedRef = useRef(true);

  const isRunning = chat.turn === "running";
  const canSend = chat.status === "online" && !isRunning && draft.trim() !== "";

  // 맨 아래를 보고 있을 때만 새 줄을 따라 내려가요. 위로 올려 읽는 중이면 그대로 둬요
  useLayoutEffect(() => {
    const list = listRef.current;
    if (list && isPinnedRef.current) list.scrollTop = list.scrollHeight;
  }, [chat.entries]);

  useEffect(() => {
    if (attachment) inputRef.current?.focus();
  }, [attachment]);

  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = "auto";
    input.style.height = `${Math.min(input.scrollHeight, 180)}px`;
  }, [draft]);

  const run = (action: () => Promise<void>) => {
    setError(null);
    action().catch((reason: unknown) =>
      setError(reason instanceof Error ? reason.message : String(reason)),
    );
  };

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (!canSend) return;

    const text = draft.trim();
    isPinnedRef.current = true;
    setError(null);
    onSend(text, attachment ?? undefined)
      .then(() => {
        setDraft("");
        onDetach();
      })
      .catch((reason: unknown) =>
        setError(reason instanceof Error ? reason.message : String(reason)),
      );
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // 한글을 조합하는 중에 누른 Enter는 글자를 끝내는 키예요. 보내지 않아요
    if (
      event.key !== "Enter" ||
      event.shiftKey ||
      event.nativeEvent.isComposing
    )
      return;
    event.preventDefault();
    submit();
  };

  if (chat.status === "offline") {
    return (
      <div className="a-chat a-chat--offline">
        <p className="a-empty">
          채팅은 arche 서버와 함께 열려요. Node 22.18 이상에서{" "}
          <code className="a-chat-code">pnpm arche</code>로 열어 주세요.
        </p>
      </div>
    );
  }

  const connection = chat.connection;

  return (
    <div className="a-chat">
      <header className="a-chat__header">
        <p
          className={`a-chat-status a-chat-status--${connection?.state ?? "idle"}`}
        >
          <span className="a-chat-status__dot" aria-hidden="true" />
          {describeConnection(connection)}
        </p>
        {chat.entries.length > 0 && (
          <button
            type="button"
            className="a-text-button"
            onClick={() => run(onReset)}
            disabled={chat.status !== "online"}
          >
            새 대화
          </button>
        )}
      </header>

      <div
        ref={listRef}
        className="a-chat__scroll"
        onScroll={(event) => {
          const list = event.currentTarget;
          isPinnedRef.current =
            list.scrollHeight - list.scrollTop - list.clientHeight < 48;
        }}
      >
        {connection?.state === "failed" && (
          <div className="a-chat-notice a-chat-notice--error">
            <p>{connection.reason}</p>
            <p className="a-chat-notice__hint">
              띄운 명령{" "}
              <code className="a-chat-code">{connection.command}</code>
              <br />
              다른 에이전트를 쓰려면{" "}
              <code className="a-chat-code">ARCHE_AGENT</code>에 명령을 적고
              다시 열어 주세요.
            </p>
          </div>
        )}

        {chat.entries.length === 0 ? (
          <div className="a-chat-intro">
            <p className="a-chat-intro__title">무엇을 바꿔 볼까요</p>
            <p className="a-chat-intro__body">
              말로 기획을 구체화하면 에이전트가 시안 코드를 고치고, 캔버스가
              바로 다시 그려져요. 캔버스에서 요소를 골라 붙이면 어느 코드를
              말하는지 함께 보내요.
            </p>
          </div>
        ) : (
          <ol className="a-chat__list" aria-live="polite">
            {chat.entries.map((entry) => (
              <Entry
                key={entry.id}
                entry={entry}
                isStreaming={isStreamingEntry(chat, entry)}
                onAnswer={(entryId, optionId) =>
                  run(() => onAnswer(entryId, optionId))
                }
              />
            ))}
          </ol>
        )}

        {isRunning && (
          <p className="a-chat-working" role="status">
            <span className="a-chat-working__dot" aria-hidden="true" />
            답하는 중
          </p>
        )}
      </div>

      <form className="a-chat-composer" onSubmit={submit}>
        {attachment && (
          <ReferenceChip reference={attachment} onRemove={onDetach} />
        )}
        <textarea
          ref={inputRef}
          className="a-chat-composer__input"
          rows={1}
          value={draft}
          placeholder={
            attachment ? "이 요소를 어떻게 바꿀까요" : "에이전트에게 말하기"
          }
          aria-label="에이전트에게 보낼 메시지"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDown}
        />
        <div className="a-chat-composer__bar">
          {error ? (
            <span className="a-chat-composer__error" role="alert">
              {error}
            </span>
          ) : (
            <span className="a-chat-composer__hint">
              <kbd>Enter</kbd> 보내기 <kbd>Shift</kbd> <kbd>Enter</kbd> 줄바꿈
            </span>
          )}
          {isRunning ? (
            <button
              type="button"
              className="a-button"
              onClick={() => run(onCancel)}
            >
              멈추기
            </button>
          ) : (
            <button
              type="submit"
              className="a-button a-button--primary"
              disabled={!canSend}
            >
              보내기
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
