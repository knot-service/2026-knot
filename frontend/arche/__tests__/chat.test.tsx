import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { DraftSummary, PickedElement } from "@arche/protocol";
import type { ChatEntry } from "@arche/protocol/agent";

import {
  initialChat,
  isStreamingEntry,
  reduceChat,
  toReference,
} from "../shell/model/chat";
import AgentText from "../shell/ui/AgentText";

const agent = (id: string, text: string): ChatEntry => ({
  kind: "agent",
  id,
  text,
  at: 0,
});

describe("reduceChat", () => {
  const online = reduceChat(initialChat, {
    type: "snapshot",
    serverId: "s1",
    connection: { state: "idle", command: "agent" },
    turn: "idle",
    entries: [agent("agent-1", "안녕")],
  });

  it("스냅숏으로 대화를 통째로 받아요", () => {
    expect(online).toMatchObject({
      status: "online",
      serverId: "s1",
      entries: [{ id: "agent-1" }],
    });
  });

  it("같은 id의 줄은 바꾸고 새 줄은 뒤에 붙여요", () => {
    const changed = reduceChat(online, {
      type: "entry",
      entry: agent("agent-1", "안녕하세요"),
    });
    const appended = reduceChat(changed, {
      type: "entry",
      entry: agent("agent-2", "또"),
    });

    expect(
      appended.entries.map((entry) => entry.kind === "agent" && entry.text),
    ).toEqual(["안녕하세요", "또"]);
  });

  it("새 대화면 기록을 비워요", () => {
    expect(reduceChat(online, { type: "cleared" }).entries).toEqual([]);
  });

  it("처음부터 서버가 없을 때만 없다고 해요", () => {
    expect(reduceChat(initialChat, { type: "offline" }).status).toBe("offline");
    expect(reduceChat(online, { type: "offline" }).status).toBe("online");
  });

  it("답하는 중인 마지막 말에만 커서를 붙여요", () => {
    const running = reduceChat(
      reduceChat(online, { type: "entry", entry: agent("agent-2", "쓰는 중") }),
      { type: "turn", turn: "running" },
    );

    expect(isStreamingEntry(running, running.entries[1])).toBe(true);
    expect(isStreamingEntry(running, running.entries[0])).toBe(false);
    expect(isStreamingEntry(online, online.entries[0])).toBe(false);
  });
});

describe("toReference", () => {
  it("고른 요소를 시안과 상태 이름이 담긴 첨부로 바꿔요", () => {
    const draft = {
      id: "logout",
      title: "로그아웃",
      sourcePath: "src/a.draft.tsx",
      requirements: [],
      states: [{ id: "open", name: "메뉴 열림", description: "" }],
    } satisfies DraftSummary;
    const element = {
      sourceId: "x",
      tagName: "button",
      componentName: "ProfileMenu",
      elementName: "MenuItem",
      filePath: "src/ProfileMenu.tsx",
      line: 12,
      column: 7,
      tokens: [],
      rect: { x: 0, y: 0, width: 1, height: 1 },
    } satisfies PickedElement;

    expect(toReference(draft, "open", element)).toEqual({
      componentName: "ProfileMenu",
      elementName: "MenuItem",
      filePath: "src/ProfileMenu.tsx",
      line: 12,
      column: 7,
      draftId: "logout",
      stateId: "open",
      stateName: "메뉴 열림",
    });
  });
});

describe("AgentText", () => {
  it("코드 블록과 인라인 코드만 나누고 HTML은 글자 그대로 둬요", () => {
    const { container } = render(
      <AgentText
        text={
          "`Avatar`를 바꿨어요\n```tsx\n<img onerror=alert(1)>\n```\n끝<b>이에요</b>"
        }
      />,
    );

    expect(container.querySelector("code.a-chat-code")?.textContent).toBe(
      "Avatar",
    );
    expect(container.querySelector("pre code")?.textContent).toBe(
      "<img onerror=alert(1)>",
    );
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("b")).toBeNull();
    expect(container.textContent).toContain("끝<b>이에요</b>");
  });

  it("닫지 않은 코드 블록도 끝까지 코드로 그려요", () => {
    const { container } = render(
      <AgentText text={"고칠게요\n```ts\nconst a = 1"} />,
    );

    expect(container.querySelector("pre code")?.textContent).toBe(
      "const a = 1",
    );
  });
});
