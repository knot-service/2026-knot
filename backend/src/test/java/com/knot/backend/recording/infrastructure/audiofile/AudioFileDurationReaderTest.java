package com.knot.backend.recording.infrastructure.audiofile;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.assertj.core.api.Assertions.within;

import com.knot.backend.recording.domain.RecordingErrorCode;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

class AudioFileDurationReaderTest {
    private static final double TONE_SECONDS = 1.5;

    private final AudioFileDurationReader reader = new AudioFileDurationReader();

    @ParameterizedTest
    @ValueSource(strings = {"tone.mp3", "tone-without-length.mp3", "tone.m4a", "tone-fragmented.m4a", "tone.aac",
            "tone.wav", "tone-adpcm.wav", "tone.ogg", "tone-vorbis.ogg", "tone.flac", "tone-streamed.flac", "tone.webm",
            "tone-recorded.webm"})
    @DisplayName("받는 형식이면 길이 정보가 없는 파일도 실제 재생 길이를 읽는다")
    void read_success_supportedFormats(String name) throws IOException {
        // given
        byte[] file = resource(name);

        // when
        double seconds = read(file);

        // then
        assertThat(seconds).isCloseTo(
                TONE_SECONDS,
                within(0.2)
        );
    }

    @ParameterizedTest
    @ValueSource(strings = {"video.mp4", "video.webm"})
    @DisplayName("소리가 들어 있어도 영상 파일이면 받지 않는 형식이다")
    void read_failure_video(String name) throws IOException {
        // given
        byte[] file = resource(name);

        // when
        Throwable thrown = catchThrowable(() -> read(file));

        // then
        assertRejected(
                thrown,
                RecordingErrorCode.UNSUPPORTED_AUDIO_FORMAT
        );
    }

    @Test
    @DisplayName("음성이 아닌 파일은 받지 않는 형식이다")
    void read_failure_notAudio() {
        // given
        byte[] file = "음성이 아닌 회의 메모입니다".repeat(1000)
                .getBytes(StandardCharsets.UTF_8);

        // when
        Throwable thrown = catchThrowable(() -> read(file));

        // then
        assertRejected(
                thrown,
                RecordingErrorCode.UNSUPPORTED_AUDIO_FORMAT
        );
    }

    @ParameterizedTest
    @CsvSource({"tone.m4a,2000", "tone.flac,20", "tone.wav,40", "tone.webm,100"})
    @DisplayName("소리에 닿기 전에 잘린 파일은 읽을 수 없는 파일이다")
    void read_failure_truncated(
            String name,
            int length
    ) throws IOException {
        // given
        byte[] file = Arrays.copyOf(
                resource(name),
                length
        );

        // when
        Throwable thrown = catchThrowable(() -> read(file));

        // then
        assertRejected(
                thrown,
                RecordingErrorCode.AUDIO_FILE_UNREADABLE
        );
    }

    @Test
    @DisplayName("앞부분만 소리이고 나머지가 깨진 mp3는 읽을 수 없는 파일이다")
    void read_failure_mostlyBroken() throws IOException {
        // given
        byte[] tone = resource("tone-without-length.mp3");
        byte[] file = Arrays.copyOf(
                tone,
                tone.length * 3
        );

        // when
        Throwable thrown = catchThrowable(() -> read(file));

        // then
        assertRejected(
                thrown,
                RecordingErrorCode.AUDIO_FILE_UNREADABLE
        );
    }

    @Test
    @DisplayName("이어서 훑는 동안에는 한 번에 읽는 크기를 늘려 저장소 요청 수를 줄인다")
    void read_success_growsWindow() throws IOException {
        // given
        byte[] tone = resource("tone.aac");
        byte[] file = new byte[tone.length * 2000];
        for (int offset = 0; offset < file.length; offset += tone.length) {
            System.arraycopy(
                    tone,
                    0,
                    file,
                    offset,
                    tone.length
            );
        }
        List<Integer> requests = new ArrayList<>();

        // when
        double seconds = reader.read(
                new AudioFileBytes(
                        (
                                offset,
                                byteCount
                        ) -> {
                            requests.add(byteCount);
                            return Arrays.copyOfRange(
                                    file,
                                    (int) offset,
                                    (int) offset + byteCount
                            );
                        },
                        file.length
                )
        );

        // then
        assertThat(seconds).isGreaterThan(TONE_SECONDS * 2000);
        assertThat(requests).hasSizeLessThan(file.length / (1024 * 1024));
    }

    private double read(byte[] file) {
        return reader.read(
                new AudioFileBytes(
                        (
                                offset,
                                byteCount
                        ) -> Arrays.copyOfRange(
                                file,
                                (int) offset,
                                (int) offset + byteCount
                        ),
                        file.length
                )
        );
    }

    private void assertRejected(
            Throwable thrown,
            RecordingErrorCode expected
    ) {
        assertThat(thrown).isInstanceOf(AudioFileRejectedException.class)
                .extracting("rejectionCode")
                .isEqualTo(expected);
    }

    private byte[] resource(String name) throws IOException {
        try (InputStream input = getClass().getResourceAsStream("/audio-files/" + name)) {
            return input.readAllBytes();
        }
    }
}
