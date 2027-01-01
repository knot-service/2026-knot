package com.knot.backend.recording.presentation.dto.request;

import com.knot.backend.recording.domain.RecordingErrorCode;
import com.knot.backend.recording.domain.RecordingException;
import io.swagger.v3.oas.annotations.media.Schema;
import tools.jackson.databind.JsonNode;

public record RecordingTitleRequest(
        @Schema(type = "string", minLength = 1, maxLength = 100, description = "새 제목. 앞뒤 공백은 빼고 이어진 공백과 줄바꿈은 한 칸으로 바꾼 뒤 1~100자", requiredMode = Schema.RequiredMode.REQUIRED) JsonNode title
) {

    public String value() {
        if (title == null || !title.isString()) {
            throw new RecordingException(RecordingErrorCode.INVALID_RECORDING_TITLE);
        }
        return title.asString();
    }
}
