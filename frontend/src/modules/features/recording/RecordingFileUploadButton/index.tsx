import { RECORDING_FILE_ACCEPT } from "@constants/recordingFile";
import useRecordingFileUpload from "@hooks/domain/recording/useRecordingFileUpload";
import Button from "@primitives/ui/Button";
import {
  isRecordingFileUploading,
  useRecordingFileUploadStore,
} from "@store/recordingFileUploadStore";
import { useRef, type ChangeEvent } from "react";
import { useParams } from "react-router";

import UploadIcon from "@/assets/icons/upload.svg";

interface RecordingFileUploadButtonProps {
  /** 내가 녹음 중이거나 일시정지 중인지. 진행 중인 녹음의 저장을 방해하지 않게 누를 수 없어요 */
  isRecording: boolean;
}

/**
 * 이미 녹음해 둔 파일 하나를 골라 지금 워크스페이스에 올리는 버튼(STT-R56).
 *
 * 누르면 기기의 파일 고르기 창이 열리고, 고르면 바로 올리기 시작해요. 진행과 실패는 `RecordingFileUploadCard`가 보여 줘요.
 * 내가 녹음 중이거나 다른 파일을 올리는 중이면 누를 수 없고, 이유를 툴팁으로 알려요.
 */
export default function RecordingFileUploadButton({
  isRecording,
}: RecordingFileUploadButtonProps) {
  const { workspaceId } = useParams();
  const inputRef = useRef<HTMLInputElement>(null);
  const isUploading = useRecordingFileUploadStore(isRecordingFileUploading);
  const { uploadFile } = useRecordingFileUpload();

  const disabledReason = isRecording
    ? "녹음을 끝낸 뒤 올릴 수 있어요"
    : isUploading
      ? "지금 올리는 파일이 끝난 뒤 올릴 수 있어요"
      : undefined;

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // 비워 두지 않으면 같은 파일을 다시 골라도 change가 오지 않아요
    e.target.value = "";
    if (!file) return;

    void uploadFile({ workspaceId: Number(workspaceId), file });
  };

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        disabled={disabledReason !== undefined}
        title={disabledReason}
        onClick={() => inputRef.current?.click()}
      >
        <UploadIcon />
        파일 올리기
      </Button>
      <input
        ref={inputRef}
        type="file"
        hidden
        accept={RECORDING_FILE_ACCEPT}
        aria-label="올릴 녹음 파일"
        onChange={handleFileChange}
      />
    </>
  );
}
