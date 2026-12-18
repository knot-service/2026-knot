import type { DraftSummary } from "@arche/protocol";

import SourcePath from "./SourcePath";

interface ProposalPanelProps {
  draft: DraftSummary;
  /** knot에 있는 모든 시안이에요. 둘 이상이면 고를 수 있어요 */
  drafts: DraftSummary[];
  focusedStateId: string | null;
  onStateSelect: (stateId: string) => void;
  onDraftSelect: (draftId: string) => void;
}

/** 시안이 무엇을 지키는지예요. 요구사항과 상태를 코드에 적힌 그대로 보여요 */
export default function ProposalPanel({
  draft,
  drafts,
  focusedStateId,
  onStateSelect,
  onDraftSelect,
}: ProposalPanelProps) {
  return (
    <div className="a-panel">
      {drafts.length > 1 && (
        <nav className="a-panel__section" aria-label="시안 목록">
          <p className="a-eyebrow">
            시안 <span className="a-count">{drafts.length}</span>
          </p>
          <ul className="a-draft-list">
            {drafts.map((candidate) => (
              <li key={candidate.id}>
                <button
                  type="button"
                  className="a-draft-list__item"
                  aria-current={candidate.id === draft.id ? "true" : undefined}
                  onClick={() => onDraftSelect(candidate.id)}
                >
                  <span className="a-draft-list__title">{candidate.title}</span>
                  <span className="a-id">{candidate.id}</span>
                </button>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <section className="a-panel__section">
        <p className="a-eyebrow">시안</p>
        <h1 className="a-panel__title">{draft.title}</h1>
        <p className="a-source" title={draft.sourcePath}>
          <span className="a-source__point" aria-hidden="true" />
          <SourcePath path={draft.sourcePath} />
        </p>
      </section>

      <section className="a-panel__section">
        <p className="a-eyebrow">
          상태 <span className="a-count">{draft.states.length}</span>
        </p>
        <ol className="a-state-list">
          {draft.states.map((state, index) => (
            <li key={state.id}>
              <button
                type="button"
                className="a-state-list__item"
                aria-current={state.id === focusedStateId ? "true" : undefined}
                onClick={() => onStateSelect(state.id)}
              >
                <span className="a-state-list__index">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="a-state-list__body">
                  <span className="a-state-list__name">{state.name}</span>
                  <span className="a-state-list__description">
                    {state.description}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </section>

      <section className="a-panel__section">
        <p className="a-eyebrow">
          요구사항 <span className="a-count">{draft.requirements.length}</span>
        </p>
        <ul className="a-requirement-list">
          {draft.requirements.map((requirement) => (
            <li key={requirement.id} className="a-requirement-list__item">
              <span className="a-id">{requirement.id}</span>
              <span>{requirement.summary}</span>
            </li>
          ))}
        </ul>
      </section>

      <p className="a-panel__footnote">
        이 화면의 모든 픽셀은 knot 코드에서 그려져요.
      </p>
    </div>
  );
}
