package com.knot.backend.recording.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;

import com.knot.backend.recording.domain.RecordingErrorCode;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class RecordingFileUploadTest {
    private static final Instant RESERVED_AT = Instant.parse("2026-12-01T00:00:00Z");
    private static final long MAX_LENGTH = 524_288_000L;

    @ParameterizedTest
    @CsvSource({"video/mp4,10,UNSUPPORTED_AUDIO_FORMAT", "audio/mpeg,524288001,AUDIO_FILE_TOO_LARGE"})
    @DisplayName("받지 않는 형식과 500MB를 넘는 파일은 업로드를 시작하지 않는다")
    void reserve_failure(
            String contentType,
            long contentLength,
            RecordingErrorCode expected
    ) {
        // when
        Throwable thrown = catchThrowable(
                () -> upload(
                        contentType,
                        contentLength
                )
        );

        // then
        assertThat(thrown).extracting("errorCode")
                .isEqualTo(expected);
    }

    @Test
    @DisplayName("정확히 500MB인 파일은 받는다")
    void reserve_success_maximumLength() {
        // when
        RecordingFileUpload upload = upload(
                "audio/mpeg",
                MAX_LENGTH
        );

        // then
        assertThat(upload.isReserved()).isTrue();
        assertThat(upload.getStorageKey()).startsWith("recordings/7/");
    }

    @Test
    @DisplayName("완료하면 시작 시각은 처음 접수한 시각, 끝난 시각은 완료 시각인 녹음이 된다")
    void complete_success() {
        // given
        RecordingFileUpload upload = upload(
                "audio/mpeg",
                10
        );
        Instant now = RESERVED_AT.plusSeconds(90);

        // when
        UploadedRecording recording = upload.complete(
                61_500,
                now
        );

        // then
        assertThat(recording).isEqualTo(
                new UploadedRecording(
                        7,
                        1,
                        2,
                        RESERVED_AT,
                        now,
                        61_500
                )
        );
        assertThat(upload.isCompleted()).isTrue();
    }

    @Test
    @DisplayName("거절한 업로드는 다시 확인해도 같은 거절 코드를 알린다")
    void validateConfirmable_failure_rejected() {
        // given
        RecordingFileUpload upload = upload(
                "audio/mpeg",
                10
        );
        upload.reject(
                RecordingErrorCode.AUDIO_FILE_TOO_LONG,
                RESERVED_AT
        );

        // when
        Throwable thrown = catchThrowable(upload::validateConfirmable);

        // then
        assertThat(thrown).extracting("errorCode")
                .isEqualTo(RecordingErrorCode.AUDIO_FILE_TOO_LONG);
    }

    @Test
    @DisplayName("마지막 업로드 주소가 만료된 지 유예가 지나야 방치된 업로드로 끝낸다")
    void expire_success_afterGrace() {
        // given
        RecordingFileUpload upload = upload(
                "audio/mpeg",
                10
        );
        Instant expiresAt = RESERVED_AT.plus(Duration.ofHours(1));
        upload.recordUrlIssued(expiresAt);

        // when
        boolean early = upload.expire(
                expiresAt,
                expiresAt
        );
        boolean late = upload.expire(
                expiresAt.plusSeconds(1),
                expiresAt.plusSeconds(1)
        );

        // then
        assertThat(early).isFalse();
        assertThat(late).isTrue();
        assertThat(upload.getStatus()).isEqualTo(RecordingFileUploadStatus.EXPIRED);
    }

    private RecordingFileUpload upload(
            String contentType,
            long contentLength
    ) {
        return RecordingFileUpload.reserve(
                1,
                2,
                UUID.randomUUID(),
                7,
                contentType,
                contentLength,
                RESERVED_AT
        );
    }
}
