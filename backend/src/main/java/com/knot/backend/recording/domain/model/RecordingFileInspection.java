package com.knot.backend.recording.domain.model;

import com.knot.backend.recording.domain.RecordingErrorCode;
import java.time.Duration;

public record RecordingFileInspection(
        long durationMillis,
        RecordingErrorCode rejectionCode
) {
    // 인코더가 끝에 붙이는 1초 미만의 여백 때문에 정확히 2시간인 녹음이 거절되지 않게 초 단위로 비교한다.
    private static final long MAX_DURATION_SECONDS = Duration.ofMillis(RecordingSession.MAX_RECORDING_MILLIS)
            .toSeconds();

    public static RecordingFileInspection ofDuration(double seconds) {
        long millis = (long) (seconds * 1000);
        if (millis <= 0) {
            return rejected(RecordingErrorCode.AUDIO_FILE_UNREADABLE);
        }
        if (Duration.ofMillis(millis)
                .toSeconds() > MAX_DURATION_SECONDS) {
            return rejected(RecordingErrorCode.AUDIO_FILE_TOO_LONG);
        }
        return new RecordingFileInspection(
                Math.min(
                        millis,
                        RecordingSession.MAX_RECORDING_MILLIS
                ),
                null
        );
    }

    public static RecordingFileInspection rejected(RecordingErrorCode rejectionCode) {
        return new RecordingFileInspection(
                0L,
                rejectionCode
        );
    }

    public boolean isRejected() {
        return rejectionCode != null;
    }
}
