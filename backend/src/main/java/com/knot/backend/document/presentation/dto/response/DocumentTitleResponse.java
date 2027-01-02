package com.knot.backend.document.presentation.dto.response;

import io.swagger.v3.oas.annotations.media.Schema;

public record DocumentTitleResponse(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long documentId,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED, description = "저장한 제목") String title
) {
}
