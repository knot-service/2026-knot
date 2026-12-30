import Button from "@primitives/ui/Button";

import type { RecordingFileRejectReason } from "@/shared/types/recordingFileUpload";

import NoticeLayout from "./NoticeLayout";

const REJECT_GUIDE = {
  unsupportedFormat:
    "mp3, m4a, aac, wav, ogg, flac, webm 음성 파일만 올릴 수 있어요.",
  tooLarge: "500MB까지 올릴 수 있어요.",
  tooLong: "2시간까지 올릴 수 있어요.",
  unreadable: "파일이 깨졌거나 소리를 읽을 수 없어요.",
  accessDenied: "이 워크스페이스에 올릴 수 없어요. 참여 중인지 확인해 주세요.",
  loginRequired:
    "로그인이 만료됐어요. 다시 로그인한 뒤 파일을 다시 골라 주세요.",
} as const satisfies Record<RecordingFileRejectReason, string>;

interface RejectedNoticeProps {
  reason: RecordingFileRejectReason;
  onClose: () => void;
}

/** 다시 시도해도 올릴 수 없는 파일의 이유 안내 */
export default function RejectedNotice({
  reason,
  onClose,
}: RejectedNoticeProps) {
  return (
    <NoticeLayout
      title="이 파일은 올릴 수 없어요"
      description={REJECT_GUIDE[reason]}
      actions={
        <Button size="sm" variant="outline" onClick={onClose}>
          확인
        </Button>
      }
    />
  );
}
