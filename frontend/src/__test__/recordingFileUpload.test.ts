import { PostRecordingFileUploadCompleteResponseDto } from "@api/dto/recording";
import { recordingFileUploadCompleteResponse } from "@api/mock/responses/recording";
import { workspacesResponse } from "@api/mock/responses/workspace";
import { TOAST_MESSAGES } from "@constants/toastMessages";
import { expect, test, type Page } from "@playwright/test";

/**
 * 녹음 파일 올리기 E2E(STT-R56~R59, R61).
 *
 * 홈에서 파일을 골라 문서 정리 중 화면까지 가는 플로우와, 올리는 중의 취소, 화면 이동, 워크스페이스 전환, 로그아웃, 실패와 다시 시도를 확인해요.
 * 요청은 dev 서버 mock이 받고, 저장소에 올리는 요청(PUT)만 붙잡거나 실패시켜 중간 모습을 봐요.
 * 7가지 형식이 실제로 글로 옮겨지는지와 서버의 파일 확인처럼 실제 서버가 있어야 보이는 것은 다루지 않아요.
 */

const HOME_PATH = "/workspace/1";
const OTHER_WORKSPACE = workspacesResponse.workspaces[1];
const STORAGE_REQUEST_PATH = "/recordings/file-uploads/";
const { recordingId } = new PostRecordingFileUploadCompleteResponseDto(
  recordingFileUploadCompleteResponse,
);
const RECORDING_DOCUMENTS_URL = new RegExp(`/workspace/1/.*${recordingId}.*`);

const UPLOADING = "파일을 올리고 있어요";
const FAILED = "파일을 올리지 못했어요";
const REJECTED = "이 파일은 올릴 수 없어요";
const LOGOUT_DIALOG_NAME = "파일 올리기를 멈추고 로그아웃할까요?";

/** 저장소 요청 조절기가 페이지에 남기는 값 */
type StorageControlWindow = Window & {
  __storageMode: "hold" | "fail" | "pass";
  __heldSends: (() => void)[];
};

type StorageRequest = XMLHttpRequest & { __isStorage?: boolean };

/** `seconds` 길이의 무음 WAV. 브라우저가 길이를 실제로 읽을 수 있는 파일이에요 */
const createWav = (seconds = 1) => {
  // 2시간이 넘는 파일도 작게 만들도록 1초를 3000byte로 담아요
  const sampleRate = 3000;
  const dataSize = sampleRate * seconds;
  const wav = Buffer.alloc(44 + dataSize, 128);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + dataSize, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate, 28);
  wav.writeUInt16LE(1, 32);
  wav.writeUInt16LE(8, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(dataSize, 40);

  return wav;
};

const MP3_FILE = {
  name: "주간 회의.mp3",
  mimeType: "audio/mpeg",
  buffer: createWav(),
};

const uploadButton = (page: Page) =>
  page.getByRole("button", { name: "파일 올리기" });
const uploadCard = (page: Page) =>
  page.getByRole("region", { name: "녹음 파일 올리기" });
const inCard = (page: Page, name: string) =>
  uploadCard(page).getByRole("button", { name });

/** 저장소에 올리는 요청을 붙잡거나 실패시켜요. mock 워커가 먼저 받는 요청은 page.route가 잡지 못해 보내는 쪽(XHR)에서 조절해요 */
const controlStorage = (page: Page, mode: "hold" | "fail") =>
  page.addInitScript(
    ({ path, initialMode }) => {
      const control = window as unknown as StorageControlWindow;
      control.__storageMode = initialMode;
      control.__heldSends = [];
      const { open, send } = XMLHttpRequest.prototype;

      XMLHttpRequest.prototype.open = function (
        this: StorageRequest,
        method: string,
        url: string | URL,
        ...rest: [boolean, string?, string?]
      ) {
        this.__isStorage = method === "PUT" && String(url).includes(path);
        const isFailing = this.__isStorage && control.__storageMode === "fail";

        return open.call(
          this,
          method,
          isFailing ? "http://127.0.0.1:1/" : url,
          ...rest,
        );
      } as typeof XMLHttpRequest.prototype.open;

      XMLHttpRequest.prototype.send = function (
        this: StorageRequest,
        body?: Document | XMLHttpRequestBodyInit | null,
      ) {
        if (this.__isStorage && control.__storageMode === "hold") {
          control.__heldSends.push(() => send.call(this, body));

          return;
        }

        send.call(this, body);
      };
    },
    { path: STORAGE_REQUEST_PATH, initialMode: mode },
  );

/** 붙잡은 저장소 요청을 보내고, 다음 요청부터는 그대로 보내요 */
const releaseStorage = (page: Page) =>
  page.evaluate(() => {
    const control = window as unknown as StorageControlWindow;
    control.__storageMode = "pass";
    control.__heldSends.splice(0).forEach((sendHeld) => sendHeld());
  });

const openHome = async (page: Page) => {
  await page.goto(HOME_PATH);
  await expect(uploadButton(page)).toBeEnabled();
};

const selectFile = (page: Page, file = MP3_FILE) =>
  page.getByLabel("올릴 녹음 파일").setInputFiles(file);

const goToChat = async (page: Page) => {
  await page
    .getByRole("navigation", { name: "워크스페이스 화면 이동" })
    .getByRole("button", { name: "탐색" })
    .click();
  await expect(page).toHaveURL(/\/chat$/);
};

test.describe("녹음 파일 올리기", () => {
  test("[STT-R56, STT-R61] 홈에서 mp3 파일을 올리면 문서 정리 중 화면으로 감 @core", async ({
    page,
  }) => {
    await openHome(page);

    const chooserPromise = page.waitForEvent("filechooser");
    await uploadButton(page).click();
    const chooser = await chooserPromise;
    expect(chooser.isMultiple()).toBe(false);
    await chooser.setFiles(MP3_FILE);

    await expect(page).toHaveURL(RECORDING_DOCUMENTS_URL);
    await expect(uploadCard(page)).toBeHidden();
  });

  for (const status of ["recording", "paused"]) {
    test(`[STT-R56] 내 녹음이 ${status}이면 「파일 올리기」를 누를 수 없음`, async ({
      page,
    }) => {
      await page.goto(`${HOME_PATH}?mock.currentRecording=${status}`);

      await expect(uploadButton(page)).toBeDisabled();
    });
  }

  test("[STT-R58] 받지 않는 형식을 고르면 이유를 알리고 다른 파일을 다시 고를 수 있음", async ({
    page,
  }) => {
    await openHome(page);

    await selectFile(page, {
      name: "회의록.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("글"),
    });
    await expect(uploadCard(page)).toContainText(REJECTED);
    await expect(uploadCard(page)).toContainText(
      "mp3, m4a, aac, wav, ogg, flac, webm",
    );

    await selectFile(page);
    await expect(page).toHaveURL(RECORDING_DOCUMENTS_URL);
  });

  test("[STT-R57, STT-R58] 2시간을 넘는 파일은 올리지 않고 한도를 알림", async ({
    page,
  }) => {
    await openHome(page);

    await selectFile(page, {
      name: "긴 회의.wav",
      mimeType: "audio/wav",
      buffer: createWav(2 * 60 * 60 + 60),
    });

    await expect(uploadCard(page)).toContainText(REJECTED);
    await expect(uploadCard(page)).toContainText("2시간까지");
  });

  test("[STT-R59] 올리는 동안 진행을 보여 주고, 취소하면 카드가 사라지고 다시 올릴 수 있음", async ({
    page,
  }) => {
    await controlStorage(page, "hold");
    await openHome(page);
    await selectFile(page);

    await expect(uploadCard(page)).toContainText(UPLOADING);
    await expect(uploadCard(page)).toContainText(MP3_FILE.name);
    await expect(uploadCard(page).getByRole("progressbar")).toBeVisible();
    await expect(uploadButton(page)).toBeDisabled();

    await inCard(page, "취소").click();

    await expect(uploadCard(page)).toBeHidden();
    await expect(uploadButton(page)).toBeEnabled();
    await expect(page).toHaveURL(new RegExp(`${HOME_PATH}$`));
  });

  test("[STT-R59] 올리는 중에 새로고침하려 하면 브라우저 확인 창이 뜨고, 취소하면 이어짐", async ({
    page,
  }) => {
    await controlStorage(page, "hold");
    await openHome(page);
    await selectFile(page);
    await expect(uploadCard(page)).toContainText(UPLOADING);
    // 브라우저는 사용자가 화면을 만진 적이 있어야 확인 창을 띄워요
    await uploadCard(page).getByText(MP3_FILE.name).click();

    const dialogPromise = page.waitForEvent("dialog");
    void page.reload().catch(() => {});
    const dialog = await dialogPromise;
    expect(dialog.type()).toBe("beforeunload");
    await dialog.dismiss();

    await expect(uploadCard(page)).toContainText(UPLOADING);
  });

  test("[STT-R59, STT-R61] 올리는 중에 다른 화면으로 옮겨도 이어지고, 끝나도 보던 화면에 머묾", async ({
    page,
  }) => {
    await controlStorage(page, "hold");
    await openHome(page);
    await selectFile(page);
    await expect(uploadCard(page)).toContainText(UPLOADING);

    await goToChat(page);
    await expect(uploadCard(page)).toContainText(UPLOADING);
    await releaseStorage(page);

    await expect(
      page.getByText(TOAST_MESSAGES.RECORDING_FILE_UPLOADED.message),
    ).toBeVisible();
    await expect(uploadCard(page)).toBeHidden();
    await expect(page).toHaveURL(/\/chat$/);
  });

  test("[STT-R59] 올리는 중에 워크스페이스를 바꿔도 처음 고른 워크스페이스에 올라감", async ({
    page,
  }) => {
    await controlStorage(page, "hold");
    await openHome(page);
    await selectFile(page);
    await expect(uploadCard(page)).toContainText(UPLOADING);

    await page.getByRole("button", { name: "사이드바" }).click();
    await page.getByRole("button", { name: "워크스페이스 메뉴" }).click();
    await page
      .getByRole("region", { name: "워크스페이스 메뉴" })
      .getByRole("button", { name: OTHER_WORKSPACE.name })
      .click();
    await expect(page).toHaveURL(
      new RegExp(`/workspace/${OTHER_WORKSPACE.id}`),
    );
    await expect(uploadCard(page)).toContainText(UPLOADING);

    const completeRequest = page.waitForRequest((request) =>
      request.url().endsWith("/complete"),
    );
    await releaseStorage(page);

    expect((await completeRequest).url()).toContain("/workspaces/1/");
    await expect(
      page.getByText(TOAST_MESSAGES.RECORDING_FILE_UPLOADED.message),
    ).toBeVisible();
    await expect(page).toHaveURL(
      new RegExp(`/workspace/${OTHER_WORKSPACE.id}`),
    );
  });

  test("[STT-R59] 다른 화면에서 실패해도 그 화면에서 다시 시도할 수 있음", async ({
    page,
  }) => {
    await controlStorage(page, "fail");
    await openHome(page);
    await selectFile(page);
    await expect(uploadCard(page)).toContainText(FAILED);

    await goToChat(page);
    await expect(uploadCard(page)).toContainText(FAILED);
    await releaseStorage(page);
    await inCard(page, "다시 시도").click();

    await expect(
      page.getByText(TOAST_MESSAGES.RECORDING_FILE_UPLOADED.message),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/chat$/);
  });

  test("[STT-R59] 올리는 중에 로그아웃하면 중단된다고 묻고, 취소하면 이어지고 확인하면 로그아웃됨", async ({
    page,
  }) => {
    await controlStorage(page, "hold");
    await openHome(page);
    await selectFile(page);
    await expect(uploadCard(page)).toContainText(UPLOADING);
    const dialog = page.getByRole("dialog", { name: LOGOUT_DIALOG_NAME });

    await page.getByRole("button", { name: "내 프로필" }).click();
    await page.getByRole("button", { name: "로그아웃", exact: true }).click();
    await dialog.getByRole("button", { name: "취소" }).click();
    await expect(dialog).toBeHidden();
    await expect(uploadCard(page)).toContainText(UPLOADING);

    await page.getByRole("button", { name: "로그아웃", exact: true }).click();
    await dialog.getByRole("button", { name: "멈추고 로그아웃" }).click();

    await expect(page).toHaveURL(/\/login$/);
    await expect(uploadCard(page)).toBeHidden();
  });
});
