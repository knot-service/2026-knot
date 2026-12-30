import { HTTP_ERROR_TYPE, isHttpError } from "@api/httpClient/error";
import { putRecordingFileApi } from "@api/fetch/api/v1/workspaces/[workspaceId]/recordings/fileUploads";
import useCancelRecordingFileUploadMutation from "@api/mutations/useCancelRecordingFileUploadMutation";
import useCompleteRecordingFileUploadMutation from "@api/mutations/useCompleteRecordingFileUploadMutation";
import useStartRecordingFileUploadMutation from "@api/mutations/useStartRecordingFileUploadMutation";
import { useRecordingFileUploadStore } from "@store/recordingFileUploadStore";
import { getRecordingFileUploadFailure } from "@utils/getRecordingFileUploadFailure";
import { inspectRecordingFile } from "@utils/inspectRecordingFile";
import { logRequestError } from "@utils/logRequestError";

/** 취소보다 완료 확인이 먼저 끝나 이미 녹음이 만들어졌을 때의 오류 코드 */
const ALREADY_COMPLETED = "AUDIO_UPLOAD_ALREADY_COMPLETED";

interface UploadRecordingFileParams {
  workspaceId: number;
  file: File;
}

interface CancelUploadParams {
  /** 이미 녹음이 만들어졌으면 그 녹음을 화면에 알릴지. 기본값은 `true` */
  shouldAnnounceCompleted?: boolean;
}

/**
 * 녹음 파일을 확인하고, 저장소에 올리고, 서버에 확인받아 녹음으로 만드는 도메인 훅(STT-R56~R59).
 *
 * - `uploadFile`: 고른 파일을 확인하고 올려요. 올릴 수 없는 파일이면 서버에 요청하지 않고 이유를 남겨요.
 * - `retryUpload`: 들고 있는 파일을 다시 올려요. 다 올린 뒤 확인만 실패했으면 확인부터 다시 해요.
 * - `cancelUpload`: 전송을 바로 멈추고 서버에도 취소를 알려요. 실패했거나 올릴 수 없는 파일의 안내를 닫을 때도 써요.
 *
 * 진행 상태는 `useRecordingFileUploadStore`에 남아, 파일을 고른 화면을 떠나도 업로드가 이어져요.
 */
const useRecordingFileUpload = () => {
  const { mutateAsync: startUpload } = useStartRecordingFileUploadMutation();
  const { mutateAsync: completeUpload } =
    useCompleteRecordingFileUploadMutation();
  const { mutateAsync: requestCancel } = useCancelRecordingFileUploadMutation();

  const cancelStartedUpload = async (params: {
    workspaceId: number;
    uploadId: number;
    controller: AbortController;
    shouldAnnounceCompleted: boolean;
  }) => {
    const { workspaceId, uploadId, controller, shouldAnnounceCompleted } =
      params;

    try {
      await requestCancel({ workspaceId, uploadId });
    } catch (error) {
      const isAlreadyCompleted =
        isHttpError(error, HTTP_ERROR_TYPE.conflict) &&
        error.code === ALREADY_COMPLETED;

      // 취소를 알리지 못한 업로드는 완료를 확인받지 않았으므로 녹음이 되지 않고 서버가 정리해요
      if (!isAlreadyCompleted) {
        logRequestError({
          feature: "recording",
          action: "녹음 파일 업로드 취소",
          error,
        });
        return;
      }
      if (!shouldAnnounceCompleted) return;

      try {
        const { recordingId } = await completeUpload({ workspaceId, uploadId });
        useRecordingFileUploadStore
          .getState()
          .complete(controller, { workspaceId, recordingId });
      } catch (completeError) {
        logRequestError({
          feature: "recording",
          action: "취소 전에 끝난 녹음 파일 확인",
          error: completeError,
        });
      }
    }
  };

  /** 이번 시도를 끝까지 이어 가요. 취소되거나 새 시도로 바뀌면 거기서 멈춰요 */
  const runUpload = async (controller: AbortController) => {
    const { update, confirm, fail, reject, complete, ...upload } =
      useRecordingFileUploadStore.getState();
    const { file, workspaceId, requestId, isFileStored } = upload;
    if (file === null || workspaceId === null || requestId === null) return;

    const { signal } = controller;
    let { contentType, uploadId } = upload;

    try {
      if (contentType === null) {
        const inspection = await inspectRecordingFile(file);
        if (signal.aborted) return;
        if (inspection.rejectReason !== null) {
          reject(controller, inspection.rejectReason);
          return;
        }

        contentType = inspection.contentType;
        update(controller, { contentType });
      }

      if (!isFileStored || uploadId === null) {
        const started = await startUpload({
          workspaceId,
          requestId,
          contentType,
          contentLength: file.size,
        });
        uploadId = started.uploadId;
        if (signal.aborted) {
          // 업로드 ID를 받기 전에 취소해, 취소를 여기서 알려요
          await cancelStartedUpload({
            workspaceId,
            uploadId,
            controller,
            shouldAnnounceCompleted: false,
          });
          return;
        }
        update(controller, { uploadId });

        await putRecordingFileApi({
          uploadUrl: started.uploadUrl,
          file,
          contentType,
          signal,
          onProgress: (ratio) =>
            update(controller, { percent: Math.floor(ratio * 100) }),
        });
        if (signal.aborted) return;
        confirm(controller);
      }

      const { recordingId } = await completeUpload({ workspaceId, uploadId });
      // 확인을 기다리는 동안 취소했으면, 이미 끝난 업로드인지는 취소 요청의 응답이 알려 줘요
      if (signal.aborted) return;
      complete(controller, { workspaceId, recordingId });
    } catch (error) {
      if (signal.aborted) return;

      logRequestError({
        feature: "recording",
        action: "녹음 파일 업로드",
        error,
      });
      const failure = getRecordingFileUploadFailure(error);
      if (failure.rejectReason !== null) {
        reject(controller, failure.rejectReason);
        return;
      }
      fail(controller, failure);
    }
  };

  const cancelUpload = async ({
    shouldAnnounceCompleted = true,
  }: CancelUploadParams = {}) => {
    const { workspaceId, uploadId, controller, discard } =
      useRecordingFileUploadStore.getState();

    discard();
    if (workspaceId === null || uploadId === null) return;

    await cancelStartedUpload({
      workspaceId,
      uploadId,
      // 실패한 뒤에 닫으면 시도가 없어, 지금 시도와 겹치지 않는 새 표식을 써요
      controller: controller ?? new AbortController(),
      shouldAnnounceCompleted,
    });
  };

  const uploadFile = async ({
    workspaceId,
    file,
  }: UploadRecordingFileParams) => {
    // 실패한 파일을 두고 새 파일을 고르면 앞 업로드는 취소해요
    if (useRecordingFileUploadStore.getState().status === "failed") {
      void cancelUpload();
    }

    const controller = useRecordingFileUploadStore
      .getState()
      .begin({ workspaceId, file });
    if (controller) await runUpload(controller);
  };

  const retryUpload = async () => {
    const controller = useRecordingFileUploadStore.getState().retry();
    if (controller) await runUpload(controller);
  };

  return { uploadFile, retryUpload, cancelUpload };
};

export default useRecordingFileUpload;
