/** 글이 아직 오지 않은 목록, 제목, 인용, 코드 블록의 시작 기호만 있는 줄 */
const MARKER_ONLY_PATTERN =
  /^\s*(?:[-*+•]|\d{1,9}[.)]?|#{1,6}|>|`{1,3}|~{1,3}|[-*_]{2,})\s*$/;
const FENCE_PATTERN = /^\s{0,3}(`{3,}|~{3,})[^`]*$/;
const LINE_PREFIX_PATTERN = /^\s*(?:(?:[-*+•]|\d{1,9}[.)]|#{1,6}|>)\s+)*/;
/** 아직 닫히지 않은 링크. `[글`, `[글]`, `[글](주소`까지예요 */
const OPEN_LINK_PATTERN = /!?\[([^[\]\n]*)(?:\](?:\([^()\s]*)?)?$/;

/** 마지막 줄까지 읽었을 때 열려 있는 코드 블록의 시작 줄. 없으면 `null`이에요 */
const findOpenFence = (lines: string[]) => {
  let open: { marker: string; index: number } | null = null;

  lines.forEach((line, index) => {
    const marker = FENCE_PATTERN.exec(line)?.[1];
    if (marker === undefined) return;

    if (open === null) {
      open = { marker, index };
      return;
    }

    const isClosing =
      line.trim() === marker &&
      marker[0] === open.marker[0] &&
      marker.length >= open.marker.length;
    if (isClosing) open = null;
  });

  return open as { marker: string; index: number } | null;
};

const count = (text: string, pattern: RegExp) => text.match(pattern)?.length ?? 0;

/** 여는 기호만 온 꾸밈을 닫아요. 기호만 있고 글이 아직 없으면 기호를 숨겨요 */
const closeEmphasis = (text: string) => {
  const trimmed = text.trimEnd();
  const withoutCode = trimmed.replace(/`[^`]*`/g, "");
  const isBoldOpen = count(withoutCode, /\*\*/g) % 2 === 1;

  if (isBoldOpen) {
    if (trimmed.endsWith("**")) return trimmed.slice(0, -2);

    // 닫는 `**`의 첫 `*`만 도착한 순간이에요
    return `${trimmed.replace(/\*$/, "")}**`;
  }

  const singles = withoutCode.replace(/\*\*/g, "");
  if (count(singles, /\*/g) % 2 === 0) return text;
  if (trimmed.endsWith("*")) return trimmed.slice(0, -1);

  // `3 * 4`처럼 뒤에 공백이 오는 `*`는 꾸밈이 아니에요
  return /\*\S[^*]*$/.test(singles) ? `${trimmed}*` : text;
};

const stabilizeLine = (line: string) => {
  const prefix = LINE_PREFIX_PATTERN.exec(line)?.[0] ?? "";
  const text = line.slice(prefix.length).replace(OPEN_LINK_PATTERN, "$1");

  if (count(text, /`/g) % 2 === 1) {
    const isJustOpened = text.endsWith("`");

    return prefix + closeEmphasis(isJustOpened ? text.slice(0, -1) : `${text}\``);
  }

  return prefix + closeEmphasis(text);
};

/**
 * 받는 중인 Markdown의 마지막 줄을 지금까지 온 만큼으로 완성해요.
 *
 * `**굵`까지만 도착하면 기호가 글자로 보였다가 닫는 기호가 오는 순간 굵게로 바뀌어 깜빡여요.
 * 여는 기호가 오면 그때부터 꾸민 글로 그리고, 기호만 있고 글이 없으면 글이 올 때까지 숨겨요.
 * 앞줄은 이미 다 도착했으므로 건드리지 않아요. 다 받은 답변에는 쓰지 않아요.
 *
 * @example
 * stabilizeStreamingMarkdown("- **영어 준비"); // "- **영어 준비**"
 * stabilizeStreamingMarkdown("정리했어요.\n-"); // "정리했어요."
 */
export const stabilizeStreamingMarkdown = (content: string) => {
  const lines = content.split(/\r?\n/);
  const previousLines = lines.slice(0, -1);
  const lastLine = lines[lines.length - 1];
  const openFence = findOpenFence(lines);

  if (openFence) {
    const isWithoutCode = openFence.index === lines.length - 1;
    const isClosingArriving =
      lastLine.trim() !== "" &&
      openFence.marker.startsWith(lastLine.trim()) &&
      !isWithoutCode;

    return isWithoutCode || isClosingArriving
      ? previousLines.join("\n")
      : lines.join("\n");
  }

  // 열린 코드 블록이 없는데 마지막 줄이 코드 기호면 방금 닫은 줄이에요. 다듬으면 닫는 기호가 깨져 코드로 보여요
  if (FENCE_PATTERN.test(lastLine)) return content;

  if (MARKER_ONLY_PATTERN.test(lastLine)) return previousLines.join("\n");

  return [...previousLines, stabilizeLine(lastLine)].join("\n");
};
