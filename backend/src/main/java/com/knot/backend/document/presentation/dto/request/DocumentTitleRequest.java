package com.knot.backend.document.presentation.dto.request;

import com.knot.backend.document.domain.DocumentErrorCode;
import com.knot.backend.document.domain.DocumentException;
import io.swagger.v3.oas.annotations.media.Schema;
import tools.jackson.databind.JsonNode;

public record DocumentTitleRequest(
        @Schema(type = "string", minLength = 1, maxLength = 100, description = "새 제목. 앞뒤 공백은 빼고 이어진 공백과 줄바꿈은 한 칸으로 바꾼 뒤 1~100자", requiredMode = Schema.RequiredMode.REQUIRED) JsonNode title
) {

    public String value() {
        if (title == null || !title.isString()) {
            throw new DocumentException(DocumentErrorCode.INVALID_DOCUMENT_TITLE);
        }
        return title.asString();
    }
}
