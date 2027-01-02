import { MEDIA_QUERY } from "@constants/breakpoint";
import styled from "@emotion/styled";
import useBeforeUnload from "@hooks/common/useBeforeUnload";
import useRecordingFileUpload from "@hooks/domain/recording/useRecordingFileUpload";
import {
  isRecordingFileUploading,
  useRecordingFileUploadStore,
} from "@store/recordingFileUploadStore";

import { useCompletedRecordingFile } from "./model/useCompletedRecordingFile";
import FailedNotice from "./ui/FailedNotice";
import RejectedNotice from "./ui/RejectedNotice";
import UploadProgress from "./ui/UploadProgress";

/**
 * 올리는 녹음 파일의 진행, 실패, 거절을 어느 화면에서나 보여 주는 떠 있는 카드(STT-R58, R59, R61).
 *
 * 올리는 파일이 없으면 아무것도 그리지 않아요. 화면을 옮겨도 이어지도록 모든 화면을 감싸는 자리에 한 번만 둬요.
 * - 올리는 중: 파일 이름과 올린 비율을 보여 주고 「취소」할 수 있어요. 다 올린 뒤 서버의 확인을 기다리는 동안에도 같은 자리예요.
 * - 실패: 파일을 다시 고르지 않고 「다시 시도」할 수 있어요.
 * - 올릴 수 없는 파일: 이유를 알리고 「확인」으로 닫아요.
 *
 * 올리는 중에 새로고침하거나 탭을 닫으려 하면 브라우저 확인 창을 띄워요.
 * 끝나면 문서 정리 중 화면으로 가고, 그사이 다른 화면으로 옮겼으면 보던 화면에 토스트로만 알려요.
 * 데스크톱에서는 오른쪽 아래에 떠요. 독과 겹치는 폭에서는 독 위로 올리고, 모바일에서는 독과 토스트를 피해 상단바 아래에 둬요.
 */
export default function RecordingFileUploadCard() {
  const status = useRecordingFileUploadStore((state) => state.status);
  const fileName = useRecordingFileUploadStore(
    (state) => state.file?.name ?? "",
  );
  const percent = useRecordingFileUploadStore((state) => state.percent);
  const failReason = useRecordingFileUploadStore((state) => state.failReason);
  const rejectReason = useRecordingFileUploadStore(
    (state) => state.rejectReason,
  );
  const isUploading = useRecordingFileUploadStore(isRecordingFileUploading);
  const { retryUpload, cancelUpload } = useRecordingFileUpload();

  useBeforeUnload({ isEnabled: isUploading });
  useCompletedRecordingFile();

  const handleCancel = () => void cancelUpload();

  if (status === "idle") return null;

  return (
    <Container aria-label="녹음 파일 올리기">
      {isUploading && (
        <UploadProgress
          fileName={fileName}
          percent={percent}
          isConfirming={status === "confirming"}
          onCancel={handleCancel}
        />
      )}
      {status === "failed" && failReason && (
        <FailedNotice
          fileName={fileName}
          reason={failReason}
          onCancel={handleCancel}
          onRetry={() => void retryUpload()}
        />
      )}
      {status === "rejected" && rejectReason && (
        <RejectedNotice reason={rejectReason} onClose={handleCancel} />
      )}
    </Container>
  );
}

const Container = styled.section`
  position: fixed;
  right: 2.5rem; /* 40px */
  bottom: 1.75rem; /* 28px, 독 아래끝과 같은 높이 */
  z-index: 26; /* 오른쪽 패널(25) 위, 새 소식(28)과 모달(30) 아래 */
  width: 18.75rem; /* 300px */
  padding: 1rem; /* 16px */
  border-radius: 1rem; /* 16px */
  background-color: ${({ theme }) => theme.neutral[0]};
  box-shadow: ${({ theme }) => theme.shadow03};

  /* 가운데 독(760px)과 나란히 놓을 폭이 없으면 독 위로 올려요 */
  @media (max-width: 90rem) {
    bottom: 6.5rem; /* 104px */
  }

  ${MEDIA_QUERY.belowDesktop} {
    right: 1.5rem; /* 24px */
  }

  ${MEDIA_QUERY.mobile} {
    top: 4.5rem; /* 72px, 상단바 아래 */
    right: 1rem; /* 16px */
    bottom: auto;
    left: 1rem;
    width: auto;
  }
`;
