import { Fragment } from "react";

interface AgentTextProps {
  text: string;
}

const FENCE = /```[^\n]*\n?([\s\S]*?)(?:```|$)/;

const renderInline = (text: string) =>
  text.split(/(`[^`\n]+`)/g).map((part, index) =>
    part.length > 2 && part.startsWith("`") && part.endsWith("`") ? (
      <code key={index} className="a-chat-code">
        {part.slice(1, -1)}
      </code>
    ) : (
      <Fragment key={index}>{part}</Fragment>
    ),
  );

/**
 * 에이전트의 말을 그려요. 코드 블록과 인라인 코드만 나눠 보여 주고, 나머지는 글자 그대로 둬요.
 * HTML로 해석하지 않아서 에이전트가 무엇을 보내도 화면에 그대로 적힐 뿐이에요.
 */
export default function AgentText({ text }: AgentTextProps) {
  const blocks: { kind: "text" | "code"; value: string }[] = [];
  let cursor = 0;

  const fence = new RegExp(FENCE.source, "g");
  for (let match = fence.exec(text); match; match = fence.exec(text)) {
    const start = match.index;
    if (start > cursor)
      blocks.push({ kind: "text", value: text.slice(cursor, start) });
    blocks.push({ kind: "code", value: match[1].replace(/\n$/, "") });
    cursor = start + match[0].length;
  }
  if (cursor < text.length)
    blocks.push({ kind: "text", value: text.slice(cursor) });

  return (
    <>
      {blocks.map((block, index) =>
        block.kind === "code" ? (
          <pre key={index} className="a-chat-pre">
            <code>{block.value}</code>
          </pre>
        ) : (
          <span key={index} className="a-chat-text">
            {renderInline(block.value.replace(/^\n+|\n+$/g, ""))}
          </span>
        ),
      )}
    </>
  );
}
