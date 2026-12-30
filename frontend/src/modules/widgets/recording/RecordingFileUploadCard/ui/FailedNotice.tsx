import Button from "@primitives/ui/Button";

import type { RecordingFileFailReason } from "@/shared/types/recordingFileUpload";

import NoticeLayout from "./NoticeLayout";

const FAIL_GUIDE = {
  network: "인터넷 연결을 확인하고 다시 시도해 주세요.",
  recordingInProgress: "진행 중인 녹음을 끝낸 뒤 다시 시도해 주세요.",
  unknown: "잠시 후 다시 시도해 주세요.",
} as const satisfies Record<RecordingFileFailReason, string>;

interface FailedNoticeProps {
  fileName: string;
  reason: RecordingFileFailReason;
  onCancel: () => void;
  onRetry: () => void;
}

/** 올리지 못한 파일의 안내. 파일을 다시 고르지 않고 다시 시도할 수 있어요 */
export default function FailedNotice({
  fileName,
  reason,
  onCancel,
  onRetry,
}: FailedNoticeProps) {
  return (
    <NoticeLayout
      title="파일을 올리지 못했어요"
      description={`${fileName}\n${FAIL_GUIDE[reason]}`}
      actions={
        <>
          <Button size="sm" variant="outline" onClick={onCancel}>
            취소
          </Button>
          <Button size="sm" onClick={onRetry}>
            다시 시도
          </Button>
        </>
      }
    />
  );
}
