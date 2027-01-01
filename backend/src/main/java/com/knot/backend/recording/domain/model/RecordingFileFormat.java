package com.knot.backend.recording.domain.model;

import java.util.Arrays;
import lombok.Getter;
import lombok.RequiredArgsConstructor;

@Getter
@RequiredArgsConstructor
public enum RecordingFileFormat {
    MP3("audio/mpeg"),
    M4A("audio/mp4"),
    AAC("audio/aac"),
    WAV("audio/wav"),
    OGG("audio/ogg"),
    FLAC("audio/flac"),
    WEBM("audio/webm");

    private final String contentType;

    public static boolean supports(String contentType) {
        return Arrays.stream(values())
                .anyMatch(format -> format.contentType.equals(contentType));
    }
}
