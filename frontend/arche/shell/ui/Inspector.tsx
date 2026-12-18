import type { PickedElement } from "@arche/protocol";
import { useState, type Ref } from "react";

import SourcePath from "./SourcePath";

interface InspectorProps {
  element: PickedElement;
  stateName: string;
  /** 고르기 전 미리 보는 중이면 흐리게 그려요 */
  isPreview: boolean;
  onClose: () => void;
  /** 고른 요소를 채팅에 붙여요. 에이전트와 이어질 수 없으면 없어요 */
  onAttach?: () => void;
  ref?: Ref<HTMLElement>;
}

const toSourceLink = (filePath: string, line: number) => `${filePath}:${line}`;

/** 고른 요소가 어느 코드에서 왔는지예요. 위치, styled 정의, 그려진 값과 테마 이름을 보여요 */
export default function Inspector({
  element,
  stateName,
  isPreview,
  onClose,
  onAttach,
  ref,
}: InspectorProps) {
  const [isCopied, setIsCopied] = useState(false);
  const source = toSourceLink(element.filePath, element.line);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(source);
    setIsCopied(true);
    window.setTimeout(() => setIsCopied(false), 1200);
  };

  return (
    <aside
      ref={ref}
      className={`a-inspector${isPreview ? " a-inspector--preview" : ""}`}
      aria-label="고른 요소"
      key={element.sourceId}
    >
      <header className="a-inspector__header">
        <p className="a-eyebrow">{stateName}</p>
        <button
          type="button"
          className="a-icon-button"
          aria-label="닫기"
          onClick={onClose}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <path d="M3.5 3.5l7 7M10.5 3.5l-7 7" />
          </svg>
        </button>
      </header>

      <h2 className="a-inspector__name">
        {element.elementName}
        {element.elementName !== element.tagName && (
          <span className="a-inspector__tag">{element.tagName}</span>
        )}
      </h2>
      <p className="a-inspector__owner">
        <span className="a-inspector__owner-label">그린 컴포넌트</span>{" "}
        {element.componentName}
      </p>

      <button
        type="button"
        className="a-source a-source--action"
        onClick={handleCopy}
        title="경로 복사"
      >
        <span className="a-source__point" aria-hidden="true" />
        <SourcePath path={element.filePath} line={element.line} />
        <span className="a-source__hint">{isCopied ? "복사함" : "복사"}</span>
      </button>

      {onAttach && (
        <button
          type="button"
          className="a-button a-inspector__attach"
          onClick={onAttach}
        >
          <span className="a-source__point" aria-hidden="true" />
          채팅에 붙이기
        </button>
      )}

      {element.styled && (
        <p className="a-inspector__styled">
          <span className="a-id">styled.{element.styled.htmlTag}</span>{" "}
          {element.styled.name}
          <span className="a-inspector__line">:{element.styled.line}</span>
        </p>
      )}

      {element.tokens.length > 0 && (
        <dl className="a-token-list">
          {element.tokens.map((token) => (
            <div key={token.property} className="a-token-list__row">
              <dt>{token.property}</dt>
              <dd>
                {token.value.startsWith("#") && (
                  <span
                    className="a-swatch"
                    style={{ background: token.value }}
                    aria-hidden="true"
                  />
                )}
                {token.token ? (
                  <span className="a-token">{token.token}</span>
                ) : (
                  <span className="a-token a-token--raw">{token.value}</span>
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </aside>
  );
}
