interface BuildErrorsProps {
  errors: string[];
}

/** 시안 코드를 빌드하지 못했어요. 캔버스는 마지막으로 그려진 화면을 그대로 둬요 */
export default function BuildErrors({ errors }: BuildErrorsProps) {
  return (
    <details className="a-build-errors" role="alert">
      <summary>
        <span className="a-build-errors__dot" aria-hidden="true" />
        빌드하지 못했어요. 고치면 다시 그려요
        <span className="a-count">{errors.length}</span>
      </summary>
      <pre className="a-build-errors__body">{errors.join("\n\n")}</pre>
    </details>
  );
}
