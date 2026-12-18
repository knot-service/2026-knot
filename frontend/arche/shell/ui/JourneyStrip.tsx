import type { DraftSummary } from "@arche/protocol";

interface JourneyStripProps {
  journey: NonNullable<DraftSummary["journey"]>;
  focusedStateId: string | null;
  onStepSelect: (stateId: string) => void;
}

/** 상태를 한 사람이 겪는 순서로 잇는 줄이에요. QA 시나리오 ID로 테스트와 이어져요 */
export default function JourneyStrip({
  journey,
  focusedStateId,
  onStepSelect,
}: JourneyStripProps) {
  return (
    <nav className="a-journey" aria-label="여정">
      <div className="a-journey__meta">
        <span className="a-id">{journey.scenarioId}</span>
        <span className="a-journey__title">{journey.title}</span>
      </div>
      <ol className="a-journey__steps">
        {journey.steps.map((step, index) => (
          <li key={step.stateId} className="a-journey__step">
            {index > 0 && (
              <span className="a-journey__link" aria-hidden="true" />
            )}
            <button
              type="button"
              className="a-journey__node"
              aria-current={
                step.stateId === focusedStateId ? "step" : undefined
              }
              onClick={() => onStepSelect(step.stateId)}
            >
              <span className="a-journey__dot" aria-hidden="true" />
              {step.caption}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
