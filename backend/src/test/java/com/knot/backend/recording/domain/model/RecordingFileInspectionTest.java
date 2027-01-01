package com.knot.backend.recording.domain.model;

import static org.assertj.core.api.Assertions.assertThat;

import com.knot.backend.recording.domain.RecordingErrorCode;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class RecordingFileInspectionTest {

    @ParameterizedTest
    @CsvSource({"0.001,1", "61.5,61500", "7200,7200000", "7200.9,7200000"})
    @DisplayName("2시간 이하면 통과하고 1초 미만의 끝 여백은 2시간으로 맞춘다")
    void ofDuration_success(
            double seconds,
            long expectedMillis
    ) {
        // when
        RecordingFileInspection inspection = RecordingFileInspection.ofDuration(seconds);

        // then
        assertThat(inspection.isRejected()).isFalse();
        assertThat(inspection.durationMillis()).isEqualTo(expectedMillis);
    }

    @Test
    @DisplayName("2시간을 넘으면 거절한다")
    void ofDuration_failure_tooLong() {
        // when
        RecordingFileInspection inspection = RecordingFileInspection.ofDuration(7201);

        // then
        assertThat(inspection.rejectionCode()).isEqualTo(RecordingErrorCode.AUDIO_FILE_TOO_LONG);
    }

    @Test
    @DisplayName("재생할 소리가 없으면 읽을 수 없는 파일로 거절한다")
    void ofDuration_failure_empty() {
        // when
        RecordingFileInspection inspection = RecordingFileInspection.ofDuration(0);

        // then
        assertThat(inspection.rejectionCode()).isEqualTo(RecordingErrorCode.AUDIO_FILE_UNREADABLE);
    }
}
