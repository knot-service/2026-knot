import {
  GetDocumentRecordingsResponseDto,
  GetDocumentResponseDto,
} from "@api/dto/document";
import { GetWorkspacesResponseDto } from "@api/dto/workspace";
import {
  documentDetailsResponse,
  documentRecordingsResponse,
} from "@api/mock/responses/document";
import { workspacesResponse } from "@api/mock/responses/workspace";
import { expect, test, type Page } from "@playwright/test";

/**
 * 제목 고치기 E2E(TITLE-R1 · R2 · R4 · R5 · R7).
 *
 * 녹음 문서와 문서 보기에서 제목을 고치고, 그 제목이 상단 바, 복사한 글, 문서 탭, 홈에도 보이는지 확인해요.
 * 고친 제목은 dev 서버의 msw mock이 기억해요. 새로고침하면 지워져서, 화면은 앱 안의 버튼으로만 옮겨요.
 * 저장 중과 저장 실패, 저장할 수 없는 제목은 통합 테스트(`RecordingDocumentViewer/test.tsx`, `DocumentViewer/test.tsx`)에서도 봐요.
 */

const WORKSPACE_ID = new GetWorkspacesResponseDto(workspacesResponse)
  .workspaces[0].id;
const DOCUMENT = new GetDocumentResponseDto(documentDetailsResponse[0]);
const RECORDING = new GetDocumentRecordingsResponseDto(
  documentRecordingsResponse,
).items.find(({ recordingId }) => recordingId === DOCUMENT.recordingSessionId)!;
const DOCUMENT_PATH = `/workspace/${WORKSPACE_ID}/documents/${DOCUMENT.id}`;
const RECORDING_PATH = `/workspace/${WORKSPACE_ID}/recordings/${RECORDING.recordingId}/document`;
const NEW_TITLE = "3분기 온보딩 개편 회의";

/** 화면 제목(h2) */
const getTitle = (page: Page, name: string) =>
  page.getByRole("main").getByRole("heading", { level: 2, name, exact: true });

/** 복사한 글을 담아 두도록 클립보드를 대신해요. 브라우저마다 클립보드 권한이 달라 테스트가 흔들리지 않게 해요 */
const captureClipboard = (page: Page) =>
  page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          (window as unknown as { copiedText?: string }).copiedText = text;
        },
      },
    });
  });

/** 제목 줄의 「복사」를 누르고 복사된 글의 첫 줄을 읽어요 */
const copyFirstLine = async (page: Page) => {
  await page
    .getByRole("main")
    .getByRole("button", { name: "복사", exact: true })
    .first()
    .click();

  return page.evaluate(
    () =>
      (window as unknown as { copiedText?: string }).copiedText?.split("\n")[0],
  );
};

const openTab = (page: Page, name: "홈" | "문서") =>
  page
    .getByRole("navigation", { name: "워크스페이스 화면 이동" })
    .getByRole("button", { name })
    .click();

/** 연필 버튼으로 창을 열어 제목을 쓰고 버튼을 눌러요 */
const fillTitle = async (
  page: Page,
  { target, title, button }: { target: string; title: string; button: string },
) => {
  await page.getByRole("button", { name: `${target} 제목 고치기` }).click();
  const dialog = page.getByRole("dialog", { name: `${target} 제목 고치기` });
  await dialog.getByRole("textbox").fill(title);
  await dialog.getByRole("button", { name: button, exact: true }).click();
  await expect(dialog).toHaveCount(0);
};

test("[TITLE-R1, TITLE-R4, TITLE-R7] 녹음 문서에서 녹음 제목을 고치면 상단 바, 복사한 글, 문서 탭 「녹음별」, 홈에도 새 제목이 보인다 @core", async ({
  page,
}) => {
  await captureClipboard(page);
  await page.goto(RECORDING_PATH);
  await expect(getTitle(page, RECORDING.title)).toBeVisible();

  await fillTitle(page, {
    target: "녹음",
    title: `  ${NEW_TITLE.replace(" ", "   ")} `,
    button: "저장",
  });

  await expect(getTitle(page, NEW_TITLE)).toBeVisible();
  await expect(page.getByRole("group", { name: "지금 위치" })).toContainText(
    NEW_TITLE,
  );

  expect(await copyFirstLine(page)).toBe(`# ${NEW_TITLE}`);

  await openTab(page, "문서");
  const main = page.getByRole("main");
  await expect(
    main
      .getByRole("region", { name: NEW_TITLE })
      .getByRole("link", { name: /녹음 보기/ }),
  ).toBeVisible();

  await openTab(page, "홈");
  await expect(main.getByText(NEW_TITLE).first()).toBeVisible();
});

test("[TITLE-R2, TITLE-R7] 문서 보기에서 문서 제목을 고치면 녹음 제목은 그대로이고 상단 바, 복사한 글, 문서 탭에도 새 제목이 보인다 @core", async ({
  page,
}) => {
  await captureClipboard(page);
  await page.goto(DOCUMENT_PATH);
  await expect(getTitle(page, DOCUMENT.title)).toBeVisible();
  const sourceRecording = page.getByRole("region", {
    name: "이 문서가 나온 녹음",
  });
  await expect(sourceRecording).toBeVisible();

  await fillTitle(page, { target: "문서", title: NEW_TITLE, button: "저장" });

  await expect(getTitle(page, NEW_TITLE)).toBeVisible();
  await expect(page.getByRole("group", { name: "지금 위치" })).toContainText(
    NEW_TITLE,
  );
  // 녹음 제목은 문서 제목과 따로예요
  await expect(sourceRecording).toContainText(RECORDING.title);

  expect(await copyFirstLine(page)).toBe(`# ${NEW_TITLE}`);

  await openTab(page, "문서");
  await expect(
    page
      .getByRole("main")
      .getByRole("listitem")
      .getByRole("link", { name: NEW_TITLE }),
  ).toBeVisible();
});

test("[TITLE-R5] 취소하면 기존 제목이 그대로다", async ({ page }) => {
  await page.goto(RECORDING_PATH);

  await fillTitle(page, { target: "녹음", title: "버릴 제목", button: "취소" });

  await expect(getTitle(page, RECORDING.title)).toBeVisible();
  await expect(page.getByText("버릴 제목")).toHaveCount(0);
});

test("[TITLE-R1, TITLE-R4] 폭 390에서도 창이 화면 안에 들어오고, 100자가 넘으면 저장할 수 없다", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(RECORDING_PATH);
  await page.getByRole("button", { name: "녹음 제목 고치기" }).click();
  const dialog = page.getByRole("dialog", { name: "녹음 제목 고치기" });

  await dialog.getByRole("textbox").fill("가".repeat(101));

  await expect(
    dialog.getByText("제목은 1~100자로 입력해 주세요."),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "저장", exact: true }),
  ).toBeDisabled();
  await expect
    .poll(async () => {
      const box = await dialog.boundingBox();

      return box !== null && box.x >= 0 && box.x + box.width <= 390;
    })
    .toBe(true);
});
