package com.knot.backend.recording.domain.model;

import com.knot.backend.recording.domain.RecordingErrorCode;
import com.knot.backend.recording.domain.RecordingException;
import java.time.Instant;

/**
 * 올린 파일로 만드는 끝난 녹음이다. 녹음 탭이 없으므로 제어 증명은 아무도 모르는 값으로 저장한다.
 */
public record UploadedRecording(
        long recordingId,
        long workspaceId,
        long memberId,
        Instant startedAt,
        Instant endedAt,
        long durationMillis
) {

    public UploadedRecording {
        if (startedAt == null || endedAt == null || endedAt.isBefore(startedAt)) {
            throw new RecordingException(RecordingErrorCode.INVALID_RECORDING_TIME);
        }
        if (durationMillis <= 0 || durationMillis > RecordingSession.MAX_RECORDING_MILLIS) {
            throw new RecordingException(RecordingErrorCode.INVALID_RECORDING_DATA);
        }
    }
}
