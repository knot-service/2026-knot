package com.knot.backend.recording.presentation.dto.response;

import io.swagger.v3.oas.annotations.media.Schema;

public record RecordingTitleResponse(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long recordingId,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED, description = "저장한 제목") String title
) {
}
