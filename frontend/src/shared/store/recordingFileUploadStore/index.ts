import type { RecordingFileRetryFrom } from "@utils/getRecordingFileUploadFailure";
import { create } from "zustand";

import type {
  RecordingFileContentType,
  RecordingFileFailReason,
  RecordingFileRejectReason,
  RecordingFileUploadStatus,
} from "@/shared/types/recordingFileUpload";

/** 올린 파일로 만들어진 녹음 */
interface CompletedRecordingFile {
  workspaceId: number;
  recordingId: number;
}

interface RecordingFileUploadState {
  status: RecordingFileUploadStatus;

  /** 고른 파일. 실패해도 들고 있어 다시 고르지 않고 다시 시도해요 */
  file: File | null;

  /** 파일을 고른 때의 워크스페이스. 올리는 중에 워크스페이스를 바꿔도 그대로예요 */
  workspaceId: number | null;

  /** 확인을 통과한 파일의 Content-Type. 확인 전이면 `null` */
  contentType: RecordingFileContentType | null;

  /** 고른 파일마다 만드는 UUID. 다시 시도해도 같은 값이라 서버가 같은 업로드로 봐요 */
  requestId: string | null;

  /** 서버의 업로드 ID. 취소와 완료 확인에 써요 */
  uploadId: number | null;

  /** 저장소에 올리기를 마쳤는지. 마쳤으면 다시 시도할 때 완료 확인부터 해요 */
  isFileStored: boolean;

  /** 저장소에 올린 비율(0~100) */
  percent: number;

  failReason: RecordingFileFailReason | null;

  rejectReason: RecordingFileRejectReason | null;

  /** 지금 시도의 컨트롤러. 전송을 끊는 데도 쓰고, 늦게 온 결과가 지금 시도의 것인지 가리는 표식으로도 써요 */
  controller: AbortController | null;

  /** 막 만들어진 녹음. 화면이 이동하거나 알린 뒤 비워요 */
  completedFile: CompletedRecordingFile | null;
}

interface SelectRecordingFileParams {
  workspaceId: number;
  file: File;
}

interface FailRecordingFileUploadParams {
  failReason: RecordingFileFailReason;
  retryFrom: RecordingFileRetryFrom;
}

interface RecordingFileUploadActions {
  /** 고른 파일로 업로드를 시작하고 이번 시도의 컨트롤러를 돌려줘요. 이미 올리는 중이면 `null`이에요 */
  begin: (params: SelectRecordingFileParams) => AbortController | null;

  /** 실패한 파일을 다시 올리기 시작하고 이번 시도의 컨트롤러를 돌려줘요. 실패한 상태가 아니면 `null`이에요 */
  retry: () => AbortController | null;

  /** 지금 시도가 알아낸 값을 남겨요. 지금 시도가 아니면 버려요 */
  update: (
    controller: AbortController,
    next: Partial<
      Pick<RecordingFileUploadState, "contentType" | "uploadId" | "percent">
    >,
  ) => void;

  /** 저장소에 다 올려 서버의 확인을 기다려요 */
  confirm: (controller: AbortController) => void;

  /** 다시 시도할 수 있는 실패로 바꿔요 */
  fail: (
    controller: AbortController,
    params: FailRecordingFileUploadParams,
  ) => void;

  /** 올릴 수 없는 파일로 바꾸고 파일을 놓아요 */
  reject: (
    controller: AbortController,
    rejectReason: RecordingFileRejectReason,
  ) => void;

  /**
   * 만들어진 녹음을 알리고 처음 상태로 돌아가요.
   * 취소한 뒤에 이미 끝난 것을 안 업로드면 지금 시도가 아니라, 그사이 새로 고른 파일은 그대로 둬요
   */
  complete: (
    controller: AbortController,
    completedFile: CompletedRecordingFile,
  ) => void;

  /** 만들어진 녹음을 화면에 알렸어요 */
  clearCompleted: () => void;

  /** 전송을 끊고 처음 상태로 돌아가요 */
  discard: () => void;
}

const IDLE_STATE: Omit<RecordingFileUploadState, "completedFile"> = {
  status: "idle",
  file: null,
  workspaceId: null,
  contentType: null,
  requestId: null,
  uploadId: null,
  isFileStored: false,
  percent: 0,
  failReason: null,
  rejectReason: null,
  controller: null,
};

/**
 * 지금 올리는 녹음 파일 하나를 담는 전역 저장소(STT-R59).
 *
 * 파일은 홈 카드에서 고르고 진행은 어느 화면에서나 보이며, 화면과 워크스페이스를 옮겨도 업로드가 이어져서 한곳에 둬요.
 * 취소하거나 다시 시도하면 앞 시도의 결과가 늦게 올 수 있어, 시도가 부르는 동작은 받은 컨트롤러가 지금 컨트롤러와 같을 때만 반영해요.
 * 요청을 보내는 순서는 `@hooks/domain/recording/useRecordingFileUpload`가 맡아요.
 * 테스트는 업로드가 테스트끼리 새지 않도록 `discard`와 `clearCompleted`로 초기화해요.
 */
export const useRecordingFileUploadStore = create<
  RecordingFileUploadState & RecordingFileUploadActions
>()((set, get) => {
  const isCurrent = (controller: AbortController) =>
    get().controller === controller;

  return {
    ...IDLE_STATE,
    completedFile: null,

    begin: ({ workspaceId, file }) => {
      const { status } = get();
      if (status === "uploading" || status === "confirming") return null;

      const controller = new AbortController();
      set({
        ...IDLE_STATE,
        status: "uploading",
        workspaceId,
        file,
        requestId: crypto.randomUUID(),
        controller,
      });

      return controller;
    },

    retry: () => {
      const { status, isFileStored } = get();
      if (status !== "failed") return null;

      const controller = new AbortController();
      set({
        status: isFileStored ? "confirming" : "uploading",
        percent: 0,
        failReason: null,
        controller,
      });

      return controller;
    },

    update: (controller, next) => {
      if (!isCurrent(controller)) return;

      set(next);
    },

    confirm: (controller) => {
      if (!isCurrent(controller)) return;

      set({ status: "confirming", isFileStored: true, percent: 100 });
    },

    fail: (controller, { failReason, retryFrom }) => {
      if (!isCurrent(controller)) return;

      set({
        status: "failed",
        failReason,
        controller: null,
        ...(retryFrom !== "sameStep" && { isFileStored: false }),
        ...(retryFrom === "newUpload" && {
          requestId: crypto.randomUUID(),
          uploadId: null,
        }),
      });
    },

    reject: (controller, rejectReason) => {
      if (!isCurrent(controller)) return;

      set({ ...IDLE_STATE, status: "rejected", rejectReason });
    },

    complete: (controller, completedFile) =>
      set({ ...(isCurrent(controller) && IDLE_STATE), completedFile }),

    clearCompleted: () => set({ completedFile: null }),

    discard: () => {
      get().controller?.abort();
      set(IDLE_STATE);
    },
  };
});

/** 파일을 올리거나 서버의 확인을 기다리는 중인지. 탭을 닫거나 로그아웃하면 중단되는 상태예요 */
export const isRecordingFileUploading = ({
  status,
}: Pick<RecordingFileUploadState, "status">) =>
  status === "uploading" || status === "confirming";
