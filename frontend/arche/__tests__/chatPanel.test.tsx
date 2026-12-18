import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { ChatEntry, ElementReference } from "@arche/protocol/agent";

import type { ChatState } from "../shell/model/chat";
import ChatPanel from "../shell/ui/ChatPanel";

const reference: ElementReference = {
  componentName: "ProfileMenu",
  elementName: "MenuItem",
  filePath: "src/ProfileMenu.tsx",
  line: 12,
  column: 7,
  draftId: "logout",
  stateId: "open",
  stateName: "메뉴 열림",
};

const chatWith = (patch: Partial<ChatState> = {}): ChatState => ({
  status: "online",
  serverId: "s1",
  connection: { state: "ready", command: "agent", agentName: "Claude Code" },
  turn: "idle",
  entries: [],
  ...patch,
});

const renderPanel = (
  chat: ChatState,
  attachment: ElementReference | null = null,
) => {
  const handlers = {
    onDetach: vi.fn(),
    onSend: vi.fn(async () => undefined),
    onCancel: vi.fn(async () => undefined),
    onAnswer: vi.fn(async () => undefined),
    onReset: vi.fn(async () => undefined),
  };
  render(<ChatPanel chat={chat} attachment={attachment} {...handlers} />);

  return handlers;
};

describe("ChatPanel", () => {
  it("Enter로 첨부와 함께 보내고, 한글을 조합하는 중의 Enter는 보내지 않아요", async () => {
    const { onSend, onDetach } = renderPanel(chatWith(), reference);
    const input = screen.getByLabelText("에이전트에게 보낼 메시지");

    fireEvent.change(input, { target: { value: "글자를 줄여 줘" } });
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    expect(onSend).not.toHaveBeenCalled();

    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSend).toHaveBeenCalledWith("글자를 줄여 줘", reference);
    await vi.waitFor(() => expect(onDetach).toHaveBeenCalled());
  });

  it("Shift Enter는 줄을 바꿀 뿐 보내지 않아요", () => {
    const { onSend } = renderPanel(chatWith());
    const input = screen.getByLabelText("에이전트에게 보낼 메시지");

    fireEvent.change(input, { target: { value: "한 줄" } });
    fireEvent.keyDown(input, { key: "Enter", shiftKey: true });

    expect(onSend).not.toHaveBeenCalled();
  });

  it("답하는 중에는 멈추기 버튼을 보여요", () => {
    const { onCancel } = renderPanel(chatWith({ turn: "running" }));

    fireEvent.click(screen.getByRole("button", { name: "멈추기" }));

    expect(onCancel).toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("답하는 중");
  });

  it("허락을 구하면 선택지를 누르게 하고, 답한 뒤에는 고른 답만 보여요", () => {
    const permission: ChatEntry = {
      kind: "permission",
      id: "permission-1",
      title: "logout.draft.tsx 고치기",
      choices: [
        { optionId: "yes", name: "허락", kind: "allow_once" },
        { optionId: "no", name: "거절", kind: "reject_once" },
      ],
      at: 0,
    };
    const { onAnswer } = renderPanel(chatWith({ entries: [permission] }));

    fireEvent.click(screen.getByRole("button", { name: "허락" }));
    expect(onAnswer).toHaveBeenCalledWith("permission-1", "yes");
  });

  it("바뀐 파일과 줄 수를 보여요", () => {
    renderPanel(
      chatWith({
        entries: [
          {
            kind: "tool",
            id: "tool-1",
            title: "고치기",
            toolKind: "edit",
            status: "completed",
            changes: [{ path: "src/a.draft.tsx", added: 3, removed: 1 }],
            at: 0,
          },
        ],
      }),
    );

    expect(screen.getByText("+3")).toBeInTheDocument();
    expect(screen.getByText("-1")).toBeInTheDocument();
  });

  it("에이전트를 띄우지 못하면 이유와 바꾸는 방법을 알려요", () => {
    renderPanel(
      chatWith({
        connection: {
          state: "failed",
          command: "npx agent",
          reason: "command not found",
        },
      }),
    );

    expect(screen.getByText("command not found")).toBeInTheDocument();
    expect(screen.getByText("ARCHE_AGENT")).toBeInTheDocument();
  });

  it("arche 서버가 없으면 여는 방법을 알려요", () => {
    renderPanel(chatWith({ status: "offline" }));

    expect(screen.getByText(/Node 22\.18 이상/)).toBeInTheDocument();
    expect(screen.queryByLabelText("에이전트에게 보낼 메시지")).toBeNull();
  });
});
