package com.knot.backend.recording.presentation.dto.request;

import com.knot.backend.recording.application.dto.command.RecordingFileUploadStartCommand;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.util.UUID;

// @formatter:off
public record RecordingFileUploadStartRequest(
        @NotNull(message = "요청 키는 필수입니다")
        @Schema(description = "업로드 하나의 요청 키. 같은 파일을 다시 시도하는 동안 같은 값을 보낸다",
                example = "7f1f6b0e-3c52-4c39-9a53-0d6b0a4c8f21", requiredMode = Schema.RequiredMode.REQUIRED)
        UUID requestId,

        @NotBlank(message = "파일 형식은 필수입니다")
        @Schema(description = "파일 형식. mp3 audio/mpeg, m4a audio/mp4, aac audio/aac, wav audio/wav, ogg audio/ogg, "
                + "flac audio/flac, webm audio/webm만 받는다. PUT 요청에도 같은 값을 보낸다", example = "audio/mpeg",
                requiredMode = Schema.RequiredMode.REQUIRED)
        String contentType,

        @NotNull(message = "파일 크기는 필수입니다")
        @Positive(message = "파일 크기는 1바이트 이상이어야 합니다")
        @Schema(description = "파일 크기(byte). 524288000(500MB) 이하", example = "48234496",
                requiredMode = Schema.RequiredMode.REQUIRED)
        Long contentLength
) {
    // @formatter:on

    public RecordingFileUploadStartCommand toCommand() {
        return new RecordingFileUploadStartCommand(
                requestId,
                contentType,
                contentLength
        );
    }
}
