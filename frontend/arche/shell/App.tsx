import {
  isTypingTarget,
  wrapMessage,
  type DraftSummary,
  type FrameToShellMessage,
  type PickedElement,
  type ShellToFrameMessage,
} from "@arche/protocol";
import type { ElementReference } from "@arche/protocol/agent";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { toReference } from "./model/chat";
import { layoutFrames } from "./model/layout";
import useCamera from "./model/useCamera";
import useFrameMessages from "./model/useFrameMessages";
import useArcheServer, { type BuildResult } from "./model/useArcheServer";
import useMediaQuery, { SHELL_QUERY } from "./model/useMediaQuery";
import { findViewport, VIEWPORTS, type ViewportId } from "./model/viewports";
import BuildErrors from "./ui/BuildErrors";
import Canvas from "./ui/Canvas";
import ChatPanel from "./ui/ChatPanel";
import Inspector from "./ui/Inspector";
import JourneyStrip from "./ui/JourneyStrip";
import ProposalPanel from "./ui/ProposalPanel";
import TopBar from "./ui/TopBar";
import TraceLine from "./ui/TraceLine";

interface Selection {
  stateId: string;
  element: PickedElement;
}

type CompactTab = "canvas" | "proposal" | "chat" | "inspect";
type SidebarTab = "proposal" | "chat";

const CATALOG_URL = "/frame.html";

/**
 * arche의 바깥 화면(shell)이에요. knot 코드는 import하지 않고, frame과 메시지로만 이야기해요.
 */
export default function App() {
  const [drafts, setDrafts] = useState<DraftSummary[] | null>(null);
  const [selectedDraftId, setSelectedDraftId] = useState<string | null>(null);
  /** 빌드가 끝날 때마다 늘어요. 프레임과 시안 목록을 새 코드로 다시 불러요 */
  const [buildKey, setBuildKey] = useState(0);
  const [loadedCatalogKey, setLoadedCatalogKey] = useState<number | null>(null);
  const [buildErrors, setBuildErrors] = useState<string[]>([]);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>("proposal");
  const [attachment, setAttachment] = useState<ElementReference | null>(null);
  const [viewportId, setViewportId] = useState<ViewportId>(() => {
    const requested = new URLSearchParams(window.location.search).get(
      "viewport",
    );

    return (
      VIEWPORTS.find((viewport) => viewport.id === requested)?.id ?? "desktop"
    );
  });
  const [isPicking, setIsPicking] = useState(false);
  const [hovered, setHovered] = useState<Selection | null>(null);
  const [picked, setPicked] = useState<Selection | null>(null);
  const [focusedStateId, setFocusedStateId] = useState<string | null>(null);
  const [renderedStateIds, setRenderedStateIds] = useState<ReadonlySet<string>>(
    new Set(),
  );
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const [compactTab, setCompactTab] = useState<CompactTab>("canvas");
  const [traceEnds, setTraceEnds] = useState<{
    from: { x: number; y: number };
    to: { x: number; y: number };
  } | null>(null);

  const isCompact = useMediaQuery(SHELL_QUERY.compact);
  const isMedium = useMediaQuery(SHELL_QUERY.medium);
  const { camera, isGliding, panBy, zoomAt, fitBox, glideTo } = useCamera();

  const frames = useRef(new Map<string, HTMLIFrameElement>());
  const inspectorRef = useRef<HTMLElement>(null);

  const draft =
    drafts?.find((candidate) => candidate.id === selectedDraftId) ??
    drafts?.[0] ??
    null;
  const baseViewport = findViewport(viewportId);
  // 좁은 shell에서는 프레임을 한 줄로 세워 손가락으로 내려 보게 해요
  const viewport = useMemo(
    () => (isCompact ? { ...baseViewport, columns: 1 } : baseViewport),
    [baseViewport, isCompact],
  );
  const layout = useMemo(
    () => layoutFrames(draft?.states.length ?? 0, viewport),
    [draft, viewport],
  );

  const sendToFrame = useCallback(
    (stateId: string, message: ShellToFrameMessage) => {
      frames.current
        .get(stateId)
        ?.contentWindow?.postMessage(
          wrapMessage(message),
          window.location.origin,
        );
    },
    [],
  );

  const broadcast = useCallback(
    (message: ShellToFrameMessage) => {
      frames.current.forEach((_, stateId) => sendToFrame(stateId, message));
    },
    [sendToFrame],
  );

  const findStateId = (source: MessageEventSource | null) => {
    for (const [stateId, frame] of frames.current) {
      if (frame.contentWindow === source) return stateId;
    }

    return null;
  };

  const handleShortcutRef = useRef<(key: string) => void>(() => {});

  useFrameMessages((message: FrameToShellMessage, source) => {
    if (message.type === "shortcut") {
      handleShortcutRef.current(message.key);

      return;
    }
    if (message.type === "ready") {
      setDrafts(message.drafts);
      setLoadedCatalogKey(buildKey);

      return;
    }

    const stateId = findStateId(source);
    if (!stateId) return;

    if (message.type === "rendered") {
      setRenderedStateIds((current) => new Set(current).add(stateId));
      // 늦게 뜬 프레임도 지금 고르는 중인지, 무엇을 골랐는지 알아야 해요
      sendToFrame(stateId, { type: "pickMode", isEnabled: isPicking });
      sendToFrame(stateId, {
        type: "highlight",
        sourceId: picked?.stateId === stateId ? picked.element.sourceId : null,
      });
    }
    if (message.type === "hovered") {
      setHovered(
        message.element ? { stateId, element: message.element } : null,
      );
    }
    if (message.type === "picked") {
      setPicked({ stateId, element: message.element });
      setHovered(null);
      setIsPicking(false);
      if (isCompact) setCompactTab("inspect");
    }
  });

  const handleBuild = useCallback(({ errors, isInitial }: BuildResult) => {
    setBuildErrors(errors);
    // 오류가 있으면 마지막으로 잘 그려진 화면을 그대로 둬요
    if (isInitial || errors.length > 0) return;

    setBuildKey((current) => current + 1);
    setRenderedStateIds(new Set());
    setHovered(null);
  }, []);

  const server = useArcheServer({ onBuild: handleBuild });

  const attachPicked = useCallback(() => {
    if (!picked || !draft) return;

    setAttachment(toReference(draft, picked.stateId, picked.element));
    setSidebarTab("chat");
    setIsPanelOpen(true);
    if (isCompact) setCompactTab("chat");
  }, [draft, isCompact, picked]);

  const selectDraft = useCallback((draftId: string) => {
    setSelectedDraftId(draftId);
    setPicked(null);
    setHovered(null);
    setFocusedStateId(null);
    setRenderedStateIds(new Set());
  }, []);

  const registerFrame = useCallback(
    (stateId: string, frame: HTMLIFrameElement | null) => {
      if (frame) frames.current.set(stateId, frame);
      else frames.current.delete(stateId);
    },
    [],
  );

  const fitAll = useCallback(() => {
    if (canvasSize.width === 0 || layout.boxes.length === 0) return;

    setFocusedStateId(null);
    fitBox({ x: 0, y: 0, ...layout.size }, canvasSize, 1);
  }, [canvasSize, fitBox, layout]);

  const focusState = useCallback(
    (stateId: string) => {
      const index =
        draft?.states.findIndex((state) => state.id === stateId) ?? -1;
      const box = layout.boxes[index];
      if (!box) return;

      setFocusedStateId(stateId);
      if (isCompact) setCompactTab("canvas");
      fitBox(box, canvasSize, 1);
    },
    [canvasSize, draft, fitBox, isCompact, layout],
  );

  // 처음 열었을 때와 화면 폭을 바꿨을 때 모든 프레임이 보이게 맞춰요
  const fittedKey = `${draft?.id}-${viewportId}-${isCompact}-${canvasSize.width > 0}`;
  const lastFittedKey = useRef("");
  useEffect(() => {
    if (!draft || canvasSize.width === 0 || lastFittedKey.current === fittedKey)
      return;

    lastFittedKey.current = fittedKey;
    if (isCompact) {
      // 좁은 화면은 폭에 맞추고 첫 프레임부터 보여요
      const zoom = Math.min(1, (canvasSize.width - 32) / viewport.width);
      fitBox(
        {
          x: 0,
          y: 0,
          width: viewport.width,
          height: (canvasSize.height - 32) / zoom,
        },
        canvasSize,
        zoom,
      );
    } else {
      fitAll();
    }
  }, [canvasSize, draft, fitAll, fitBox, fittedKey, isCompact, viewport.width]);

  useEffect(() => {
    broadcast({ type: "pickMode", isEnabled: isPicking });
  }, [broadcast, isPicking]);

  useEffect(() => {
    frames.current.forEach((_, stateId) =>
      sendToFrame(stateId, {
        type: "highlight",
        sourceId: picked?.stateId === stateId ? picked.element.sourceId : null,
      }),
    );
  }, [picked, sendToFrame]);

  const handleViewportChange = (id: ViewportId) => {
    setViewportId(id);
    setPicked(null);
    setHovered(null);
    setRenderedStateIds(new Set());
  };

  const clearSelection = useCallback(() => {
    setPicked(null);
    setHovered(null);
  }, []);

  handleShortcutRef.current = (key: string) => {
    if (key === "v" || key === "V") setIsPicking((current) => !current);
    if (key === "Escape") {
      if (isPicking) setIsPicking(false);
      else clearSelection();
    }
    if (key === "0") fitAll();
    const order = Number(key);
    if (draft && order >= 1 && order <= draft.states.length)
      focusState(draft.states[order - 1].id);
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        isTypingTarget(event.target)
      )
        return;

      handleShortcutRef.current(event.key);
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const shown = picked ?? hovered;
  const stateName =
    draft?.states.find((state) => state.id === shown?.stateId)?.name ?? "";

  // 고른 요소와 검사 카드를 잇는 선의 두 끝을 화면 좌표로 구해요. 캔버스가 미끄러지는 동안에는 그리지 않아요
  useEffect(() => {
    if (!picked || isGliding || isCompact) {
      setTraceEnds(null);

      return;
    }

    const frame = frames.current.get(picked.stateId);
    const inspector = inspectorRef.current;
    if (!frame || !inspector) return;

    const frameBounds = frame.getBoundingClientRect();
    const inspectorBounds = inspector.getBoundingClientRect();
    const { rect } = picked.element;
    const from = {
      x: frameBounds.left + (rect.x + rect.width) * camera.zoom,
      y: frameBounds.top + (rect.y + rect.height / 2) * camera.zoom,
    };

    // 고른 요소가 검사 카드에 가려지면 캔버스를 왼쪽으로 밀어 둘 사이에 선이 보이게 해요
    const overlap = from.x - (inspectorBounds.left - 96);
    if (overlap > 0) {
      setTraceEnds(null);
      glideTo({ ...camera, x: camera.x - overlap });

      return;
    }

    setTraceEnds({
      from,
      to: { x: inspectorBounds.left, y: inspectorBounds.top + 44 },
    });
  }, [camera, glideTo, isCompact, isGliding, picked]);

  const isLive = draft !== null && renderedStateIds.size > 0;
  const showsPanel = !isCompact && (!isMedium || isPanelOpen);

  const inspector = shown && (
    <Inspector
      ref={inspectorRef}
      element={shown.element}
      stateName={stateName}
      isPreview={!picked}
      onClose={clearSelection}
      onAttach={
        picked && server.chat.status === "online" ? attachPicked : undefined
      }
    />
  );

  const chatPanel = (
    <ChatPanel
      chat={server.chat}
      attachment={attachment}
      onDetach={() => setAttachment(null)}
      onSend={server.send}
      onCancel={server.cancel}
      onAnswer={server.answer}
      onReset={server.reset}
    />
  );

  return (
    <div
      className={[
        "a-app",
        isCompact && "a-app--compact",
        isMedium && "a-app--medium",
        isPanelOpen && "a-app--panel-open",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <TopBar
        draftTitle={draft?.title ?? null}
        isLive={isLive}
        viewportId={viewportId}
        onViewportChange={handleViewportChange}
        isPicking={isPicking}
        onPickToggle={() => setIsPicking((current) => !current)}
        zoom={camera.zoom}
        onFit={fitAll}
        isCompact={isCompact}
        onPanelToggle={
          isMedium && !isCompact
            ? () => setIsPanelOpen((current) => !current)
            : undefined
        }
      />

      <div className="a-body">
        {showsPanel && (draft || sidebarTab === "chat") && (
          <aside
            className={`a-sidebar${sidebarTab === "chat" ? " a-sidebar--chat" : ""}`}
            aria-label="제안과 채팅"
          >
            <div className="a-sidebar__tabs" role="tablist" aria-label="패널">
              {(
                [
                  ["proposal", "제안"],
                  ["chat", "채팅"],
                ] as const
              ).map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  className="a-sidebar__tab"
                  aria-selected={sidebarTab === tab}
                  onClick={() => setSidebarTab(tab)}
                >
                  {label}
                  {tab === "chat" && server.chat.turn === "running" && (
                    <span className="a-sidebar__pulse" aria-label="답하는 중" />
                  )}
                </button>
              ))}
            </div>
            {sidebarTab === "proposal" && draft && (
              <ProposalPanel
                draft={draft}
                drafts={drafts ?? []}
                focusedStateId={focusedStateId}
                onStateSelect={focusState}
                onDraftSelect={selectDraft}
              />
            )}
            {sidebarTab === "chat" && chatPanel}
          </aside>
        )}

        <main className="a-stage" hidden={isCompact && compactTab !== "canvas"}>
          {draft ? (
            <Canvas
              draft={draft}
              viewport={viewport}
              boxes={layout.boxes}
              camera={camera}
              isGliding={isGliding}
              isPicking={isPicking}
              renderedStateIds={renderedStateIds}
              focusedStateId={focusedStateId}
              pickedStateId={picked?.stateId ?? null}
              buildKey={buildKey}
              registerFrame={registerFrame}
              onPan={panBy}
              onZoom={zoomAt}
              onStateFocus={focusState}
              onResize={setCanvasSize}
            />
          ) : (
            <div className="a-origin" role="status">
              <span className="a-origin__point" aria-hidden="true" />
              <span className="a-origin__label">knot에서 시안을 찾는 중</span>
            </div>
          )}

          {buildErrors.length > 0 && <BuildErrors errors={buildErrors} />}

          {!isCompact && inspector && (
            <div className="a-inspector-dock">{inspector}</div>
          )}

          {isPicking && !isCompact && (
            <p className="a-hint" role="status">
              프레임 위 요소를 누르면 그린 코드로 이어져요 <kbd>Esc</kbd>
            </p>
          )}

          {draft?.journey && !isCompact && (
            <JourneyStrip
              journey={draft.journey}
              focusedStateId={focusedStateId}
              onStepSelect={focusState}
            />
          )}
        </main>

        {isCompact && draft && compactTab === "proposal" && (
          <section className="a-compact-page">
            <ProposalPanel
              draft={draft}
              drafts={drafts ?? []}
              focusedStateId={focusedStateId}
              onStateSelect={focusState}
              onDraftSelect={selectDraft}
            />
          </section>
        )}
        {isCompact && compactTab === "chat" && (
          <section className="a-compact-page a-compact-page--chat">
            {chatPanel}
          </section>
        )}
        {isCompact && compactTab === "inspect" && (
          <section className="a-compact-page">
            {inspector ?? (
              <p className="a-empty">
                캔버스에서 고르기를 켜고 요소를 누르면 그린 코드가 여기 보여요.
              </p>
            )}
          </section>
        )}
      </div>

      {isCompact && (
        <nav className="a-tabbar" aria-label="화면">
          {(
            [
              ["canvas", "캔버스"],
              ["proposal", "제안"],
              ["chat", "채팅"],
              ["inspect", "검사"],
            ] as const
          ).map(([tab, label]) => (
            <button
              key={tab}
              type="button"
              className="a-tabbar__tab"
              aria-current={compactTab === tab ? "page" : undefined}
              onClick={() => setCompactTab(tab)}
            >
              {label}
              {tab === "inspect" && picked && (
                <span className="a-tabbar__badge" aria-label="고른 요소 있음" />
              )}
            </button>
          ))}
        </nav>
      )}

      {traceEnds && <TraceLine from={traceEnds.from} to={traceEnds.to} />}

      {/* 시안 목록만 받아 오는 보이지 않는 frame이에요. 빌드가 끝날 때마다 다시 받아요 */}
      {loadedCatalogKey !== buildKey && (
        <iframe
          key={buildKey}
          className="a-catalog"
          title="시안 목록"
          src={CATALOG_URL}
          tabIndex={-1}
          aria-hidden="true"
        />
      )}
    </div>
  );
}
