import Wordmark from "../brand/Wordmark";
import { VIEWPORTS, type ViewportId } from "../model/viewports";

interface TopBarProps {
  draftTitle: string | null;
  isLive: boolean;
  viewportId: ViewportId;
  onViewportChange: (id: ViewportId) => void;
  isPicking: boolean;
  onPickToggle: () => void;
  zoom: number;
  onFit: () => void;
  isCompact: boolean;
  /** 태블릿 폭에서 왼쪽 제안 패널을 여닫아요. 넓은 화면에서는 없어요 */
  onPanelToggle?: () => void;
}

export default function TopBar({
  draftTitle,
  isLive,
  viewportId,
  onViewportChange,
  isPicking,
  onPickToggle,
  zoom,
  onFit,
  isCompact,
  onPanelToggle,
}: TopBarProps) {
  return (
    <header className="a-topbar">
      <div className="a-topbar__start">
        {onPanelToggle && (
          <button
            type="button"
            className="a-icon-button"
            aria-label="제안 패널"
            onClick={onPanelToggle}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M2.5 4h11M2.5 8h11M2.5 12h7" />
            </svg>
          </button>
        )}
        <a className="a-topbar__brand" href="/" aria-label="arche 처음으로">
          {isCompact ? (
            <Wordmark isPointOnly height={20} />
          ) : (
            <Wordmark height={17} />
          )}
        </a>
        <span className="a-topbar__divider" aria-hidden="true" />
        <nav className="a-crumbs" aria-label="위치">
          {!isCompact && <span className="a-crumbs__project">knot</span>}
          {!isCompact && (
            <span className="a-crumbs__slash" aria-hidden="true">
              /
            </span>
          )}
          <span className="a-crumbs__current">
            {draftTitle ?? "시안을 찾는 중"}
          </span>
        </nav>
        {!isCompact && (
          <span className={`a-pill${isLive ? " a-pill--live" : ""}`}>
            <span className="a-pill__dot" aria-hidden="true" />
            {isLive ? "코드와 연결됨" : "연결하는 중"}
          </span>
        )}
      </div>

      <div className="a-segmented" role="radiogroup" aria-label="화면 폭">
        {VIEWPORTS.map((viewport) => (
          <button
            key={viewport.id}
            type="button"
            role="radio"
            aria-checked={viewport.id === viewportId}
            className="a-segmented__option"
            onClick={() => onViewportChange(viewport.id)}
          >
            {viewport.label}
            {!isCompact && (
              <span className="a-segmented__meta">{viewport.width}</span>
            )}
          </button>
        ))}
      </div>

      <div className="a-topbar__end">
        <button
          type="button"
          className="a-tool"
          aria-pressed={isPicking}
          onClick={onPickToggle}
          title="요소 고르기 (V)"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <circle cx="8" cy="8" r="5.25" />
            <circle className="a-tool__core" cx="8" cy="8" r="1.5" />
            <path d="M8 0.75v2.5M8 12.75v2.5M0.75 8h2.5M12.75 8h2.5" />
          </svg>
          {!isCompact && <span>고르기</span>}
          {!isCompact && <kbd>V</kbd>}
        </button>
        {!isCompact && (
          <button
            type="button"
            className="a-zoom"
            onClick={onFit}
            title="모두 보기 (0)"
          >
            {Math.round(zoom * 100)}%
          </button>
        )}
      </div>
    </header>
  );
}
