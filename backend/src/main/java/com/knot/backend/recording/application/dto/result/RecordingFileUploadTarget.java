package com.knot.backend.recording.application.dto.result;

import com.knot.backend.recording.domain.model.RecordingFileUpload;
import com.knot.backend.recording.domain.model.StoredAudioObject;

public record RecordingFileUploadTarget(
        String storageKey,
        String contentType,
        long contentLength
) {

    public static RecordingFileUploadTarget from(RecordingFileUpload upload) {
        return new RecordingFileUploadTarget(
                upload.getStorageKey(),
                upload.getContentType(),
                upload.getContentLength()
        );
    }

    public boolean matches(StoredAudioObject storedObject) {
        return storedObject.matches(
                contentType,
                contentLength
        );
    }
}
