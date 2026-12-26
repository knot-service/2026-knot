import type { ChatInline } from "../types/chatMarkdown";

/** 새 창으로 열어도 되는 주소. `javascript:`나 `data:` 주소가 링크가 되지 않게 이 목록만 허용해요 */
const SAFE_PROTOCOLS = ["http:", "https:", "mailto:"];

/** 꾸밈을 겹쳐 읽는 최대 깊이. 기호만 길게 이어진 글이 와도 호출이 끝없이 깊어지지 않게 해요 */
const MAX_DEPTH = 6;

const ESCAPABLE_PATTERN = /[\\`*_{}[\]()#+\-.!~>|]/;
const ASCII_WORD_PATTERN = /[A-Za-z0-9_]/;
const SPACE_PATTERN = /\s/;
const LINK_PATTERN = /!?\[([^[\]\n]+)\]\(([^()\s]+(?:\([^()\s]*\))?[^()\s]*)(?:\s+"[^"\n]*")?\)/y;
// 주소 뒤에 조사가 바로 붙는 한국어 문장(`https://knot.team에서`)이 있어 영문 주소에 쓰는 글자만 받아요
const BARE_URL_PATTERN = /https?:\/\/[A-Za-z0-9\-._~:/?#@!$&+,;=%]+/y;

const toSafeHref = (url: string) => {
  try {
    const { protocol, href } = new URL(url);

    return SAFE_PROTOCOLS.includes(protocol) ? href : null;
  } catch {
    return null;
  }
};

interface MatchAtParams {
  pattern: RegExp;
  text: string;
  index: number;
}

/** 정한 자리에서 바로 시작하는 짝만 찾아요 */
const matchAt = ({ pattern, text, index }: MatchAtParams) => {
  pattern.lastIndex = index;

  return pattern.exec(text);
};

interface FindClosingParams {
  text: string;
  /** 여는 기호 바로 다음 자리 */
  from: number;
  marker: string;
}

/**
 * 꾸밈을 닫는 기호의 자리를 찾아요. 없으면 `-1`이에요.
 *
 * 표준 Markdown은 `**부담:**은`처럼 문장 부호 뒤에서 닫고 바로 글자가 이어지면 굵게로 보지 않아요.
 * 한국어는 조사가 붙어 이런 글이 흔해서, 여기서는 기호 안쪽에 공백이 없는지만 봐요.
 */
const findClosing = ({ text, from, marker }: FindClosingParams) => {
  if (from >= text.length || SPACE_PATTERN.test(text[from])) return -1;

  const isSingle = marker.length === 1;
  let index = text.indexOf(marker, from + 1);

  while (index !== -1) {
    const isPartOfDouble =
      isSingle && (text[index + 1] === marker || text[index - 1] === marker);

    if (isPartOfDouble) {
      index = text.indexOf(marker, index + 2);
      continue;
    }

    if (!SPACE_PATTERN.test(text[index - 1])) {
      // `***굵은 기울임***`은 안쪽 기울임이 먼저 닫히도록 굵게를 한 칸 뒤에서 닫아요
      return !isSingle && text[index + 2] === marker[0] ? index + 1 : index;
    }

    index = text.indexOf(marker, index + marker.length);
  }

  return -1;
};

interface CanOpenEmphasisParams {
  text: string;
  index: number;
  marker: string;
}

/** `snake_case`나 `3*4*5`처럼 낱말 안에 든 기호를 꾸밈으로 읽지 않게 해요 */
const canOpenEmphasis = ({ text, index, marker }: CanOpenEmphasisParams) => {
  if (marker === "**") return true;

  return !(index > 0 && ASCII_WORD_PATTERN.test(text[index - 1]));
};

/**
 * 한 문단의 글을 굵게, 기울임, 코드, 링크 조각으로 나눠요.
 *
 * 짝이 맞지 않는 기호는 글자 그대로 남겨요. HTML은 해석하지 않아 글자 조각에 들어가고, React가 글자로 그려요.
 *
 * @example
 * parseChatInlines("**부담:**은");
 * // [{ type: "bold", children: [{ type: "text", value: "부담:" }] }, { type: "text", value: "은" }]
 */
export const parseChatInlines = (text: string, depth = 0): ChatInline[] => {
  const inlines: ChatInline[] = [];
  let buffer = "";
  let index = 0;

  const push = (inline: ChatInline) => {
    if (buffer !== "") inlines.push({ type: "text", value: buffer });
    buffer = "";
    inlines.push(inline);
  };

  while (index < text.length) {
    const char = text[index];

    if (char === "\n") {
      push({ type: "lineBreak" });
      index += 1;
      continue;
    }

    if (char === "\\" && ESCAPABLE_PATTERN.test(text[index + 1] ?? "")) {
      buffer += text[index + 1];
      index += 2;
      continue;
    }

    if (char === "`") {
      const marker = /^`+/.exec(text.slice(index, index + 8))?.[0] ?? "`";
      const contentStart = index + marker.length;
      const end = text.indexOf(marker, contentStart);

      if (end > contentStart) {
        push({ type: "code", value: text.slice(contentStart, end).trim() });
        index = end + marker.length;
        continue;
      }

      buffer += marker;
      index = contentStart;
      continue;
    }

    if ((char === "*" || char === "_") && depth < MAX_DEPTH) {
      const marker = text[index + 1] === char ? char + char : char;
      const contentStart = index + marker.length;
      const end = canOpenEmphasis({ text, index, marker })
        ? findClosing({ text, from: contentStart, marker })
        : -1;
      const isClosedInWord =
        char === "_" && ASCII_WORD_PATTERN.test(text[end + marker.length] ?? "");

      if (end !== -1 && !isClosedInWord) {
        push({
          type: marker.length === 2 ? "bold" : "italic",
          children: parseChatInlines(text.slice(contentStart, end), depth + 1),
        });
        index = end + marker.length;
        continue;
      }

      buffer += marker;
      index = contentStart;
      continue;
    }

    if ((char === "[" || char === "!") && depth < MAX_DEPTH) {
      const link = matchAt({ pattern: LINK_PATTERN, text, index });

      if (link) {
        const [source, label, url] = link;
        const href = toSafeHref(url);

        if (href === null) {
          buffer += label;
        } else {
          push({ type: "link", href, children: parseChatInlines(label, depth + 1) });
        }
        index += source.length;
        continue;
      }
    }

    if (char === "h") {
      // 문장 끝의 마침표나 쉼표는 주소가 아니라 글이에요
      const url = matchAt({ pattern: BARE_URL_PATTERN, text, index })?.[0].replace(
        /[.,;:!?]+$/,
        "",
      );
      const href = url === undefined ? null : toSafeHref(url);

      if (url !== undefined && href !== null) {
        push({ type: "link", href, children: [{ type: "text", value: url }] });
        index += url.length;
        continue;
      }
    }

    buffer += char;
    index += 1;
  }

  if (buffer !== "") inlines.push({ type: "text", value: buffer });

  return inlines;
};
