package com.knot.backend.recording.presentation.dto.response;

import com.knot.backend.recording.application.dto.result.RecordingFileUploadStartResult;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;

public record RecordingFileUploadStartResponse(
        @Schema(description = "파일 업로드 ID. 완료 확인과 취소에 쓴다. 녹음 ID가 아니다") long uploadId,
        @Schema(description = "객체 저장소에 파일을 직접 PUT할 URL") String uploadUrl,
        @Schema(description = "URL 만료 시각. 만료되면 같은 요청으로 다시 발급받는다") Instant expiresAt
) {

    public static RecordingFileUploadStartResponse from(RecordingFileUploadStartResult result) {
        return new RecordingFileUploadStartResponse(
                result.uploadId(),
                result.uploadUrl(),
                result.expiresAt()
        );
    }
}
