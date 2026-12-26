import type { ChatBlock, ChatHeadingLevel } from "../types/chatMarkdown";

/** 목록과 인용을 겹쳐 읽는 최대 깊이. 넘으면 문단으로 그려, 기호만 길게 이어진 글에도 멈추지 않아요 */
const MAX_DEPTH = 6;

const FENCE_PATTERN = /^\s{0,3}(`{3,}|~{3,})[^`]*$/;
const HEADING_PATTERN = /^\s{0,3}(#{1,6})\s+(\S.*)$/;
const DIVIDER_PATTERN = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;
const QUOTE_PATTERN = /^\s{0,3}>\s?(.*)$/;
const LIST_ITEM_PATTERN = /^(\s*)([-*+•]|\d{1,9}[.)])(\s+)(\S.*)$/;

const isBlank = (line: string) => line.trim() === "";

const getIndent = (line: string) => line.length - line.trimStart().length;

const toHeadingLevel = (count: number): ChatHeadingLevel => {
  if (count === 1) return 1;

  return count === 2 ? 2 : 3;
};

const toListItem = (line: string) => {
  // `- - -`처럼 목록 기호로도 읽히는 줄은 구분선이에요
  if (DIVIDER_PATTERN.test(line)) return null;

  const match = LIST_ITEM_PATTERN.exec(line);
  if (!match) return null;

  const [, indent, marker, gap, text] = match;

  return {
    indent: indent.length,
    /** 이 항목의 글이 시작하는 칸. 이만큼 들여 쓴 줄은 항목 안의 내용이에요 */
    contentIndent: indent.length + marker.length + gap.length,
    isOrdered: /\d/.test(marker),
    number: Number.parseInt(marker, 10),
    text,
  };
};

const startsBlock = (line: string) =>
  FENCE_PATTERN.test(line) ||
  HEADING_PATTERN.test(line) ||
  DIVIDER_PATTERN.test(line) ||
  QUOTE_PATTERN.test(line) ||
  toListItem(line) !== null;

interface ReadBlockParams {
  lines: string[];
  /** 읽기 시작할 줄 */
  from: number;
  depth: number;
}

/** 닫는 줄을 아직 받지 못했으면 끝까지 코드로 읽어, 받는 중에도 코드가 본문으로 풀어지지 않아요 */
const readCodeBlock = ({ lines, from }: Omit<ReadBlockParams, "depth">) => {
  const marker = FENCE_PATTERN.exec(lines[from])?.[1] ?? "```";
  const isClosing = (line: string) => {
    const text = line.trim();

    return text.length >= marker.length && text === marker[0].repeat(text.length);
  };

  let end = from + 1;
  while (end < lines.length && !isClosing(lines[end])) end += 1;

  return {
    block: {
      type: "codeBlock",
      code: lines.slice(from + 1, end).join("\n"),
    } satisfies ChatBlock,
    next: end + 1,
  };
};

const readQuote = ({ lines, from, depth }: ReadBlockParams) => {
  const quoted: string[] = [];
  let index = from;

  for (; index < lines.length; index += 1) {
    const match = QUOTE_PATTERN.exec(lines[index]);
    if (!match) break;
    quoted.push(match[1]);
  }

  return {
    block: {
      type: "quote",
      blocks: parseLines(quoted, depth + 1),
    } satisfies ChatBlock,
    next: index,
  };
};

/**
 * 같은 종류의 항목이 이어진 목록 하나를 읽어요.
 *
 * 항목 사이의 빈 줄과 두 칸 넘게 들여 쓴 줄은 목록 안의 내용으로 봐요. LLM이 항목마다 빈 줄을 넣거나
 * 하위 목록을 2칸으로도 4칸으로도 들여 쓰기 때문이에요.
 */
const readList = ({ lines, from, depth }: ReadBlockParams) => {
  const first = toListItem(lines[from]);
  const base = first?.indent ?? 0;
  const isOrdered = first?.isOrdered ?? false;
  const itemLines: string[][] = [];
  let contentIndent = first?.contentIndent ?? 0;
  let index = from;

  while (index < lines.length) {
    const line = lines[index];

    if (isBlank(line)) {
      const nextLine = lines.slice(index + 1).find((next) => !isBlank(next));
      const nextItem = nextLine === undefined ? null : toListItem(nextLine);
      const isContinued =
        nextLine !== undefined &&
        (getIndent(nextLine) > base + 1 || nextItem?.isOrdered === isOrdered);
      if (!isContinued) break;

      itemLines[itemLines.length - 1]?.push("");
      index += 1;
      continue;
    }

    const item = toListItem(line);

    if (item && item.indent <= base + 1) {
      if (item.isOrdered !== isOrdered) break;

      itemLines.push([item.text]);
      contentIndent = item.contentIndent;
      index += 1;
      continue;
    }

    const isNested = getIndent(line) > base + 1;
    // 들여 쓰지 않은 줄은 앞줄에 바로 이어진 글일 때만 항목 안에 남겨요
    if (!isNested && (startsBlock(line) || isBlank(lines[index - 1]))) break;

    itemLines[itemLines.length - 1]?.push(line.slice(Math.min(getIndent(line), contentIndent)));
    index += 1;
  }

  return {
    block: {
      type: "list",
      isOrdered,
      start: isOrdered ? (first?.number ?? 1) : 1,
      items: itemLines.map((item) => parseLines(item, depth + 1)),
    } satisfies ChatBlock,
    next: index,
  };
};

const parseLines = (lines: string[], depth: number): ChatBlock[] => {
  const blocks: ChatBlock[] = [];
  const canNest = depth < MAX_DEPTH;
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];

    if (isBlank(line)) {
      index += 1;
      continue;
    }

    if (FENCE_PATTERN.test(line)) {
      const { block, next } = readCodeBlock({ lines, from: index });
      blocks.push(block);
      index = next;
      continue;
    }

    const heading = HEADING_PATTERN.exec(line);
    if (heading) {
      blocks.push({
        type: "heading",
        level: toHeadingLevel(heading[1].length),
        text: heading[2].trimEnd(),
      });
      index += 1;
      continue;
    }

    if (DIVIDER_PATTERN.test(line)) {
      blocks.push({ type: "divider" });
      index += 1;
      continue;
    }

    if (canNest && QUOTE_PATTERN.test(line)) {
      const { block, next } = readQuote({ lines, from: index, depth });
      blocks.push(block);
      index = next;
      continue;
    }

    if (canNest && toListItem(line)) {
      const { block, next } = readList({ lines, from: index, depth });
      blocks.push(block);
      index = next;
      continue;
    }

    const paragraph = [line.trim()];
    index += 1;
    while (
      index < lines.length &&
      !isBlank(lines[index]) &&
      !(canNest && startsBlock(lines[index]))
    ) {
      paragraph.push(lines[index].trim());
      index += 1;
    }
    blocks.push({ type: "paragraph", text: paragraph.join("\n") });
  }

  return blocks;
};

/**
 * 답변 Markdown을 제목, 문단, 목록, 인용, 코드 블록, 구분선으로 나눠요. 그 밖의 문법(표, HTML)은 글자 그대로 문단이 돼요.
 *
 * @example
 * parseChatBlocks("- **담당:** 유월");
 * // [{ type: "list", isOrdered: false, start: 1, items: [[{ type: "paragraph", text: "**담당:** 유월" }]] }]
 */
export const parseChatBlocks = (content: string) =>
  parseLines(content.split(/\r?\n/), 0);
