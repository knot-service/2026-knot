package com.knot.backend.document.domain.model;

import com.knot.backend.document.domain.DocumentErrorCode;
import com.knot.backend.document.domain.DocumentException;

public final class DocumentTitle {
    public static final int MAX_LENGTH = 100;

    private DocumentTitle() {}

    public static String edit(String input) {
        if (input == null) {
            throw invalid();
        }
        String title = DocumentText.normalizeWhitespace(input);
        if (title.isEmpty() || title.length() > MAX_LENGTH) {
            throw invalid();
        }
        if (title.chars()
                .anyMatch(Character::isISOControl)) {
            throw invalid();
        }
        return title;
    }

    private static DocumentException invalid() {
        return new DocumentException(DocumentErrorCode.INVALID_DOCUMENT_TITLE);
    }
}
