package com.knot.backend.recording.application.dto.result;

import com.knot.backend.recording.domain.model.RecordingFileUpload;
import java.time.Instant;

public record RecordingFileUploadCompletionResult(
        long recordingId,
        long uploadId,
        Instant completedAt
) {

    public static RecordingFileUploadCompletionResult from(RecordingFileUpload upload) {
        return new RecordingFileUploadCompletionResult(
                upload.getRecordingId(),
                upload.getId(),
                upload.getCompletedAt()
        );
    }
}
