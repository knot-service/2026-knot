package com.knot.backend.recording.application;

import com.knot.backend.recording.application.dto.result.PresignedAudioPlayback;
import com.knot.backend.recording.application.dto.result.PresignedAudioUpload;
import com.knot.backend.recording.domain.model.StoredAudioObject;

public interface RecordingAudioStorage {

    String presignDownload(
            String storageKey,
            String versionId,
            String contentType,
            long contentLength
    );

    PresignedAudioPlayback presignPlayback(
            String storageKey,
            String versionId,
            String contentType,
            long contentLength
    );

    PresignedAudioUpload presignUpload(
            String storageKey,
            String contentType,
            long contentLength
    );

    StoredAudioObject findStoredObject(String storageKey);

    byte[] readRange(
            String storageKey,
            String versionId,
            long offset,
            int byteCount
    );

    void deleteRecordingPrefix(String storagePrefix);
}
