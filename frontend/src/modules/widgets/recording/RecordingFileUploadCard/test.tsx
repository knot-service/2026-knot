import {
  PostRecordingFileUploadCompleteResponseDto,
  PostRecordingFileUploadResponseDto,
} from "@api/dto/recording";
import { RECORDING_FILE_UPLOADS_API_PATH } from "@api/fetch/api/v1/workspaces/[workspaceId]/recordings/fileUploads";
import { RECORDING_FILE_UPLOAD_API_PATH } from "@api/fetch/api/v1/workspaces/[workspaceId]/recordings/fileUploads/[uploadId]";
import { RECORDING_FILE_UPLOAD_COMPLETE_API_PATH } from "@api/fetch/api/v1/workspaces/[workspaceId]/recordings/fileUploads/[uploadId]/complete";
import {
  recordingFileUploadCompleteResponse,
  recordingFileUploadResponse,
} from "@api/mock/responses/recording";
import { mockServer } from "@api/mock/server";
import { TOAST_MESSAGES } from "@constants/toastMessages";
import { ThemeProvider } from "@emotion/react";
import RecordingFileUploadButton from "@features/recording/RecordingFileUploadButton";
import { ToastProvider } from "@provider/context/toastContext";
import { theme } from "@provider/themeProvider";
import { getRouterPath, PATH_ROUTE } from "@routes/PATH_ROUTE";
import { useRecordingFileUploadStore } from "@store/recordingFileUploadStore";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { readAudioDuration } from "@utils/readAudioDuration";
import { delay, http, HttpResponse } from "msw";
import {
  createMemoryRouter,
  Outlet,
  RouterProvider,
  useParams,
} from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import RecordingFileUploadCard from ".";

vi.mock("@utils/readAudioDuration", () => ({ readAudioDuration: vi.fn() }));

const WORKSPACE_ID = 1;
const OTHER_WORKSPACE_ID = 2;
const homePath = (workspaceId: number) =>
  getRouterPath({
    routeKey: "WORKSPACE_HOME",
    params: { workspaceId: String(workspaceId) },
  });
const CHAT_PATH = getRouterPath({
  routeKey: "CHAT",
  params: { workspaceId: String(WORKSPACE_ID) },
});

const { uploadId, uploadUrl } = new PostRecordingFileUploadResponseDto(
  recordingFileUploadResponse,
);
const { recordingId } = new PostRecordingFileUploadCompleteResponseDto(
  recordingFileUploadCompleteResponse,
);
const START_URL = `*${RECORDING_FILE_UPLOADS_API_PATH(WORKSPACE_ID)}`;
const CANCEL_URL = `*${RECORDING_FILE_UPLOAD_API_PATH(WORKSPACE_ID, uploadId)}`;
const COMPLETE_URL = `*${RECORDING_FILE_UPLOAD_COMPLETE_API_PATH(WORKSPACE_ID, uploadId)}`;

const FILE = new File(["소리"], "주간 회의.mp3", { type: "audio/mp3" });
const DOCUMENTS_TEXT = `${WORKSPACE_ID}번 워크스페이스의 ${recordingId}번 녹음 문서 정리 중`;
const UPLOADING = "파일을 올리고 있어요";
const CONFIRMING = "파일을 확인하고 있어요";
const FAILED = "파일을 올리지 못했어요";
const REJECTED = "이 파일은 올릴 수 없어요";

function RecordingDocumentsStub() {
  const { workspaceId, recordingId: id } = useParams();

  return (
    <p>
      {workspaceId}번 워크스페이스의 {id}번 녹음 문서 정리 중
    </p>
  );
}

const renderCard = () => {
  const router = createMemoryRouter(
    [
      {
        element: (
          <ToastProvider>
            <Outlet />
            <RecordingFileUploadCard />
          </ToastProvider>
        ),
        children: [
          {
            path: PATH_ROUTE.WORKSPACE_HOME,
            element: <RecordingFileUploadButton isRecording={false} />,
          },
          { path: PATH_ROUTE.CHAT, element: <p>탐색 화면</p> },
          {
            path: PATH_ROUTE.RECORDING_DOCUMENTS,
            element: <RecordingDocumentsStub />,
          },
        ],
      },
    ],
    { initialEntries: [homePath(WORKSPACE_ID)] },
  );

  render(
    <ThemeProvider theme={theme}>
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </ThemeProvider>,
  );

  return { router };
};

const queryCard = () =>
  screen.queryByRole("region", { name: "녹음 파일 올리기" });
const getCard = () => screen.getByRole("region", { name: "녹음 파일 올리기" });
const getUploadButton = () =>
  screen.getByRole("button", { name: "파일 올리기" });
const getFileInput = () =>
  screen.getByLabelText<HTMLInputElement>("올릴 녹음 파일");
const selectFile = (file = FILE) =>
  fireEvent.change(getFileInput(), { target: { files: [file] } });
const pressInCard = (name: string) =>
  fireEvent.click(within(getCard()).getByRole("button", { name }));

/** 저장소가 응답을 미루게 하고, 부르면 다 받았다고 답하는 함수를 돌려줘요 */
const holdStorage = () => {
  let release = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  mockServer.use(
    http.put(uploadUrl, async () => {
      await released;

      return new HttpResponse(null);
    }),
  );

  return () => act(async () => release());
};

const failOnce = (method: "post" | "put", url: string, status = 500) =>
  mockServer.use(
    http[method](url, () => new HttpResponse(null, { status }), { once: true }),
  );

const respondCompleteError = (status: number, code: string) =>
  mockServer.use(
    http.post(COMPLETE_URL, () => HttpResponse.json({ code }, { status }), {
      once: true,
    }),
  );

/** 서버와 저장소로 나간 요청을 차례대로 모아요 */
const collectRequests = () => {
  const requests: Request[] = [];
  mockServer.events.on("request:start", ({ request }) => {
    requests.push(request.clone());
  });
  const matches = (request: Request, method: string, url: string) =>
    request.method === method && request.url.endsWith(url.replace(/^\*/, ""));

  return {
    of: (method: string, url: string) =>
      requests.filter((request) => matches(request, method, url)),
  };
};

describe("RecordingFileUploadCard", () => {
  beforeEach(() => {
    vi.mocked(readAudioDuration).mockResolvedValue(60_000);
  });

  afterEach(() => {
    // 전역 저장소라 테스트끼리 업로드가 새지 않도록 처음 상태로 되돌려요
    act(() => {
      useRecordingFileUploadStore.getState().discard();
      useRecordingFileUploadStore.getState().clearCompleted();
    });
    mockServer.events.removeAllListeners();
  });

  describe("올리기", () => {
    it("[STT-R56, STT-R61] 파일을 고르면 확장자의 형식과 크기로 올리고 문서 정리 중 화면으로 간다", async () => {
      const requests = collectRequests();
      renderCard();

      expect(queryCard()).not.toBeInTheDocument();
      selectFile();

      expect(await screen.findByText(DOCUMENTS_TEXT)).toBeInTheDocument();
      expect(queryCard()).not.toBeInTheDocument();
      const [start] = requests.of("POST", START_URL);
      await expect(start.json()).resolves.toEqual({
        requestId: expect.any(String),
        contentType: "audio/mpeg",
        contentLength: FILE.size,
      });
      const [put] = requests.of("PUT", uploadUrl);
      expect(put.headers.get("Content-Type")).toBe("audio/mpeg");
    });

    it("[STT-R59] 올리는 동안 파일 이름과 올린 비율을 보여 주고, 다 올리면 확인 중이라고 알린다", async () => {
      const release = holdStorage();
      mockServer.use(
        http.post(COMPLETE_URL, async () => {
          await delay("infinite");
        }),
      );
      renderCard();

      selectFile();

      expect(await screen.findByText(UPLOADING)).toBeInTheDocument();
      expect(within(getCard()).getByText(FILE.name)).toBeInTheDocument();
      expect(screen.getByRole("progressbar")).toBeInTheDocument();

      await release();

      expect(await screen.findByText(CONFIRMING)).toBeInTheDocument();
      expect(screen.getByRole("progressbar")).toHaveAttribute(
        "aria-valuenow",
        "100",
      );
    });

    it("[STT-R56] 한 번에 하나만 올려서, 올리는 동안 「파일 올리기」를 누를 수 없다", async () => {
      holdStorage();
      renderCard();

      expect(getFileInput()).not.toHaveAttribute("multiple");
      expect(getUploadButton()).toBeEnabled();
      selectFile();

      expect(getUploadButton()).toBeDisabled();
    });

    it("[STT-R59] 올리는 동안에만 새로고침과 탭 닫기를 확인한다", async () => {
      holdStorage();
      renderCard();
      const tryToLeave = () => {
        const event = new Event("beforeunload", { cancelable: true });
        window.dispatchEvent(event);

        return event.defaultPrevented;
      };

      expect(tryToLeave()).toBe(false);
      selectFile();
      expect(tryToLeave()).toBe(true);

      pressInCard("취소");
      expect(tryToLeave()).toBe(false);
    });
  });

  describe("화면 이동", () => {
    it("[STT-R59, STT-R61] 올리는 동안 다른 화면으로 옮기면 이어서 올리고, 끝나도 보던 화면에 토스트로만 알린다", async () => {
      const release = holdStorage();
      const { router } = renderCard();
      selectFile();

      await act(() => router.navigate(CHAT_PATH));
      expect(screen.getByText(UPLOADING)).toBeInTheDocument();
      await release();

      expect(
        await screen.findByText(TOAST_MESSAGES.RECORDING_FILE_UPLOADED.message),
      ).toBeInTheDocument();
      expect(router.state.location.pathname).toBe(CHAT_PATH);
      expect(queryCard()).not.toBeInTheDocument();
    });

    it("[STT-R59] 워크스페이스를 바꿔도 처음 고른 워크스페이스에 올린다", async () => {
      const release = holdStorage();
      const requests = collectRequests();
      const { router } = renderCard();
      selectFile();
      await screen.findByText(UPLOADING);

      await act(() => router.navigate(homePath(OTHER_WORKSPACE_ID)));
      await release();

      await screen.findByText(TOAST_MESSAGES.RECORDING_FILE_UPLOADED.message);
      expect(requests.of("POST", COMPLETE_URL)).toHaveLength(1);
      expect(router.state.location.pathname).toBe(homePath(OTHER_WORKSPACE_ID));
    });
  });

  describe("올릴 수 없는 파일", () => {
    it("[STT-R58] 형식이 맞지 않으면 요청하지 않고 이유를 알리며, 다시 고를 수 있다", async () => {
      const requests = collectRequests();
      renderCard();

      selectFile(new File(["글"], "회의록.pdf"));

      expect(await screen.findByText(REJECTED)).toBeInTheDocument();
      expect(screen.getByRole("alert")).toHaveTextContent(
        "mp3, m4a, aac, wav, ogg, flac, webm",
      );
      expect(requests.of("POST", START_URL)).toHaveLength(0);
      expect(
        screen.queryByRole("button", { name: "다시 시도" }),
      ).not.toBeInTheDocument();
      expect(getUploadButton()).toBeEnabled();

      pressInCard("확인");
      expect(queryCard()).not.toBeInTheDocument();
    });

    it.each([
      { code: "UNSUPPORTED_AUDIO_FORMAT", guide: /음성 파일만/ },
      { code: "AUDIO_FILE_TOO_LARGE", guide: /500MB까지/ },
      { code: "AUDIO_FILE_TOO_LONG", guide: /2시간까지/ },
      { code: "AUDIO_FILE_UNREADABLE", guide: /파일이 깨졌거나/ },
    ])(
      "[STT-R58] 다 올린 뒤 서버가 $code로 거절해도 이유를 알린다",
      async ({ code, guide }) => {
        respondCompleteError(400, code);
        renderCard();

        selectFile();

        expect(await screen.findByText(REJECTED)).toBeInTheDocument();
        expect(screen.getByRole("alert")).toHaveTextContent(guide);
      },
    );
  });

  describe("실패와 다시 시도", () => {
    it("[STT-R59] 파일을 올리다 실패하면 다시 고르지 않고 같은 요청 ID로 처음부터 다시 올린다", async () => {
      failOnce("put", uploadUrl);
      const requests = collectRequests();
      renderCard();

      selectFile();
      expect(await screen.findByText(FAILED)).toBeInTheDocument();
      pressInCard("다시 시도");

      expect(await screen.findByText(DOCUMENTS_TEXT)).toBeInTheDocument();
      const starts = await Promise.all(
        requests.of("POST", START_URL).map((request) => request.json()),
      );
      expect(starts).toHaveLength(2);
      expect(starts[1].requestId).toBe(starts[0].requestId);
      expect(requests.of("PUT", uploadUrl)).toHaveLength(2);
    });

    it("[STT-R59] 다 올린 뒤 확인만 실패하면 파일을 다시 올리지 않고 확인부터 한다", async () => {
      failOnce("post", COMPLETE_URL);
      const requests = collectRequests();
      renderCard();

      selectFile();
      await screen.findByText(FAILED);
      pressInCard("다시 시도");

      expect(await screen.findByText(DOCUMENTS_TEXT)).toBeInTheDocument();
      expect(requests.of("PUT", uploadUrl)).toHaveLength(1);
      expect(requests.of("POST", COMPLETE_URL)).toHaveLength(2);
    });

    it("[STT-R59] 서버가 앞 업로드를 닫았으면 새 요청 ID로 올린다", async () => {
      respondCompleteError(409, "RECORDING_FILE_UPLOAD_CLOSED");
      const requests = collectRequests();
      renderCard();

      selectFile();
      await screen.findByText(FAILED);
      pressInCard("다시 시도");

      expect(await screen.findByText(DOCUMENTS_TEXT)).toBeInTheDocument();
      const [first, second] = await Promise.all(
        requests.of("POST", START_URL).map((request) => request.json()),
      );
      expect(second.requestId).not.toBe(first.requestId);
    });

    it("[STT-R59] 저장소에 파일이 없다고 하면 파일부터 다시 올린다", async () => {
      respondCompleteError(409, "AUDIO_UPLOAD_NOT_COMPLETED");
      const requests = collectRequests();
      renderCard();

      selectFile();
      await screen.findByText(FAILED);
      pressInCard("다시 시도");

      expect(await screen.findByText(DOCUMENTS_TEXT)).toBeInTheDocument();
      expect(requests.of("PUT", uploadUrl)).toHaveLength(2);
    });

    it("[STT-R59] 다른 화면에서 실패해도 그 화면에서 알리고 다시 시도할 수 있다", async () => {
      const release = holdStorage();
      failOnce("post", COMPLETE_URL);
      const { router } = renderCard();
      selectFile();

      await act(() => router.navigate(CHAT_PATH));
      await release();
      await screen.findByText(FAILED);
      pressInCard("다시 시도");

      expect(
        await screen.findByText(TOAST_MESSAGES.RECORDING_FILE_UPLOADED.message),
      ).toBeInTheDocument();
      expect(router.state.location.pathname).toBe(CHAT_PATH);
    });

    it("실패한 파일을 두고 새 파일을 고르면 앞 업로드를 취소하고 새로 올린다", async () => {
      failOnce("put", uploadUrl);
      const requests = collectRequests();
      renderCard();
      selectFile();
      await screen.findByText(FAILED);

      selectFile(new File(["소리"], "월간 회의.wav"));

      expect(await screen.findByText(DOCUMENTS_TEXT)).toBeInTheDocument();
      expect(requests.of("DELETE", CANCEL_URL)).toHaveLength(1);
      const [, second] = requests.of("POST", START_URL);
      await expect(second.json()).resolves.toMatchObject({
        contentType: "audio/wav",
      });
    });
  });

  describe("취소", () => {
    it("[STT-R59] 올리는 중에 취소하면 카드가 사라지고 서버에 취소를 알리며 완료를 확인하지 않는다", async () => {
      const release = holdStorage();
      const requests = collectRequests();
      renderCard();
      selectFile();
      await waitFor(() =>
        expect(requests.of("PUT", uploadUrl)).toHaveLength(1),
      );

      pressInCard("취소");

      expect(queryCard()).not.toBeInTheDocument();
      await waitFor(() =>
        expect(requests.of("DELETE", CANCEL_URL)).toHaveLength(1),
      );
      await release();
      expect(requests.of("POST", COMPLETE_URL)).toHaveLength(0);
      expect(getUploadButton()).toBeEnabled();
    });

    it("[STT-R59] 업로드 주소를 받기 전에 취소해도 받은 뒤 서버에 취소를 알리고 파일은 올리지 않는다", async () => {
      let release = () => {};
      const released = new Promise<void>((resolve) => {
        release = resolve;
      });
      mockServer.use(
        http.post(START_URL, async () => {
          await released;

          return HttpResponse.json(recordingFileUploadResponse);
        }),
      );
      const requests = collectRequests();
      renderCard();
      selectFile();
      await waitFor(() =>
        expect(requests.of("POST", START_URL)).toHaveLength(1),
      );

      pressInCard("취소");
      release();

      await waitFor(() =>
        expect(requests.of("DELETE", CANCEL_URL)).toHaveLength(1),
      );
      expect(requests.of("PUT", uploadUrl)).toHaveLength(0);
    });

    it("[STT-R59] 취소보다 완료가 먼저였으면 만들어진 녹음의 문서 정리 중 화면으로 간다", async () => {
      let completeCount = 0;
      mockServer.use(
        // 첫 확인은 응답이 오지 않고, 취소가 거절된 뒤의 확인이 만들어진 녹음을 줘요
        http.post(COMPLETE_URL, async () => {
          completeCount += 1;
          if (completeCount === 1) await delay("infinite");

          return HttpResponse.json(recordingFileUploadCompleteResponse);
        }),
        http.delete(CANCEL_URL, () =>
          HttpResponse.json(
            { code: "AUDIO_UPLOAD_ALREADY_COMPLETED" },
            { status: 409 },
          ),
        ),
      );
      renderCard();
      selectFile();
      await screen.findByText(CONFIRMING);
      await waitFor(() => expect(completeCount).toBe(1));

      pressInCard("취소");

      expect(await screen.findByText(DOCUMENTS_TEXT)).toBeInTheDocument();
    });
  });
});
