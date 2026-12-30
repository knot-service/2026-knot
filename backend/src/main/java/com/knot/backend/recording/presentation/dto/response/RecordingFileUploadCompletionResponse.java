package com.knot.backend.recording.presentation.dto.response;

import com.knot.backend.recording.application.dto.result.RecordingFileUploadCompletionResult;
import com.knot.backend.recording.domain.model.RecordingFileUploadStatus;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;

public record RecordingFileUploadCompletionResponse(
        @Schema(description = "만들어진 녹음 세션 ID") long recordingId,
        @Schema(description = "파일 업로드 ID") long uploadId,
        @Schema(description = "항상 COMPLETED. 전사 처리 상태와 구분한다") RecordingFileUploadStatus uploadStatus,
        @Schema(description = "완료를 확정한 시각이자 녹음의 끝난 시각. 다시 보내도 바뀌지 않는다") Instant completedAt
) {

    public static RecordingFileUploadCompletionResponse from(RecordingFileUploadCompletionResult result) {
        return new RecordingFileUploadCompletionResponse(
                result.recordingId(),
                result.uploadId(),
                RecordingFileUploadStatus.COMPLETED,
                result.completedAt()
        );
    }
}
