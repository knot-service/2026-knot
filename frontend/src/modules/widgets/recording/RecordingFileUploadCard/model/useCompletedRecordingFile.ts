import { TOAST_MESSAGES } from "@constants/toastMessages";
import useNavigateToRecordingDocuments from "@hooks/domain/recording/useNavigateToRecordingDocuments";
import { useToast } from "@provider/context/toastContext";
import { useRecordingFileUploadStore } from "@store/recordingFileUploadStore";
import { useEffect, useRef } from "react";
import { useLocation } from "react-router";

/**
 * 파일을 다 올려 녹음이 만들어지면 문서 정리 중 화면으로 보내요(STT-R61).
 *
 * 올리는 동안 한 번이라도 다른 화면으로 옮겼으면 보던 화면을 바꾸지 않고 토스트로만 알려요.
 */
export const useCompletedRecordingFile = () => {
  const { pathname } = useLocation();
  const { show } = useToast();
  const { navigateToRecordingDocuments } = useNavigateToRecordingDocuments();
  const file = useRecordingFileUploadStore((state) => state.file);
  const completedFile = useRecordingFileUploadStore(
    (state) => state.completedFile,
  );
  const clearCompleted = useRecordingFileUploadStore(
    (state) => state.clearCompleted,
  );
  const trackedFileRef = useRef<File | null>(null);
  const startPathnameRef = useRef(pathname);
  const hasLeftRef = useRef(false);

  useEffect(() => {
    // 끝나거나 취소하면 파일이 비지만, 옮겼는지는 결과를 알릴 때까지 기억해요
    if (file !== null && file !== trackedFileRef.current) {
      trackedFileRef.current = file;
      startPathnameRef.current = pathname;
      hasLeftRef.current = false;
    }
    if (pathname !== startPathnameRef.current) hasLeftRef.current = true;
  }, [file, pathname]);

  useEffect(() => {
    if (completedFile === null) return;

    clearCompleted();
    if (hasLeftRef.current) {
      show(TOAST_MESSAGES.RECORDING_FILE_UPLOADED);
      return;
    }
    navigateToRecordingDocuments({
      workspaceId: String(completedFile.workspaceId),
      recordingId: completedFile.recordingId,
    });
  }, [clearCompleted, completedFile, navigateToRecordingDocuments, show]);
};
