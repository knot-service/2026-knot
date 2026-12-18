import { Fragment } from "react";

import { splitSourcePath } from "../model/sourcePath";

interface SourcePathProps {
  path: string;
  line?: number;
}

/** 경로는 "/" 뒤에서만 줄을 바꿔요. 이름 가운데서 끊기면 읽기 어려워요 */
const withBreaks = (text: string) =>
  text.split("/").map((segment, index, segments) => (
    <Fragment key={`${segment}-${index}`}>
      {segment}
      {index < segments.length - 1 && (
        <>
          /<wbr />
        </>
      )}
    </Fragment>
  ));

export default function SourcePath({ path, line }: SourcePathProps) {
  const { directory, tail } = splitSourcePath(path);

  return (
    <span className="a-source__path">
      <span className="a-source__dir">{withBreaks(directory)}</span>
      <span className="a-source__tail">
        {withBreaks(tail)}
        {line !== undefined && <span className="a-source__line">:{line}</span>}
      </span>
    </span>
  );
}
