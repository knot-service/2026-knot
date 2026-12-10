import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { ThemeProvider } from "@emotion/react";
import { theme } from "@provider/themeProvider";
import { describe, expect, it, vi } from "vitest";
import AdminPage from ".";
import { load } from "./api";
vi.mock("./api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./api")>()),
  load: vi.fn(),
}));
describe("운영자 녹음 조회", () => {
  it("아직 음성이 없으면 재생 요청을 만들지 않고 요약과 문서를 독립적으로 펼친다", async () => {
    vi.mocked(load).mockResolvedValue({
      recordingId: 4,
      memberId: 1,
      nickname: "준호",
      workspaceId: 2,
      workspaceName: "개발",
      title: "회의",
      startedAt: "2026-12-02T00:00:00Z",
      documentStatus: "COMPLETED",
      documents: [{ documentId: 1, title: "결정", content: "검토 의견" }],
      summary: { status: "SUCCEEDED", content: "회의 요약 내용" },
      audioStatus: "NO_AUDIO",
    });
    render(
      <ThemeProvider theme={theme}>
        <MemoryRouter initialEntries={["/admin/recordings/4"]}>
          <AdminPage />
        </MemoryRouter>
      </ThemeProvider>,
    );
    expect(await screen.findByText("재생 가능한 음성 없음")).toBeVisible();
    expect(screen.getByText("검토 의견")).not.toBeVisible();
    expect(screen.getByText("회의 요약 내용")).not.toBeVisible();
    fireEvent.click(screen.getByText("문서", { selector: "summary" }));
    expect(screen.getByText("검토 의견")).toBeVisible();
    expect(screen.getByText("회의 요약 내용")).not.toBeVisible();
    fireEvent.click(screen.getByText("요약", { selector: "summary" }));
    expect(screen.getByText("회의 요약 내용")).toBeVisible();
    expect(screen.getByText("검토 의견")).toBeVisible();
    expect(document.querySelector("audio")).toBeNull();
  });
});
