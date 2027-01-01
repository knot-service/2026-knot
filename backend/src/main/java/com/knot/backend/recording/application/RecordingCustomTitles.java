package com.knot.backend.recording.application;

public interface RecordingCustomTitles {
    void save(
            long recordingId,
            String title
    );
}
