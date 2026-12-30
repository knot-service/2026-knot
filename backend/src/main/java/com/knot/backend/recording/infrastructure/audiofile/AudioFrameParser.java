package com.knot.backend.recording.infrastructure.audiofile;

import java.util.Optional;

interface AudioFrameParser {

    Optional<AudioFrame> parse(
            AudioFileBytes bytes,
            long offset
    );
}
