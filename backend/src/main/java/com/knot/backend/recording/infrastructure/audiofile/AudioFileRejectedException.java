package com.knot.backend.recording.infrastructure.audiofile;

import com.knot.backend.recording.domain.RecordingErrorCode;
import lombok.Getter;

@Getter
class AudioFileRejectedException extends RuntimeException {
    private final RecordingErrorCode rejectionCode;

    private AudioFileRejectedException(
            RecordingErrorCode rejectionCode,
            String message
    ) {
        super(message);
        this.rejectionCode = rejectionCode;
    }

    static AudioFileRejectedException unsupported(String message) {
        return new AudioFileRejectedException(
                RecordingErrorCode.UNSUPPORTED_AUDIO_FORMAT,
                message
        );
    }

    static AudioFileRejectedException unreadable(String message) {
        return new AudioFileRejectedException(
                RecordingErrorCode.AUDIO_FILE_UNREADABLE,
                message
        );
    }
}
