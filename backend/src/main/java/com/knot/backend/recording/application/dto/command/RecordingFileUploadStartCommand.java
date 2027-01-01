package com.knot.backend.recording.application.dto.command;

import java.util.UUID;

public record RecordingFileUploadStartCommand(
        UUID requestId,
        String contentType,
        long contentLength
) {
}
