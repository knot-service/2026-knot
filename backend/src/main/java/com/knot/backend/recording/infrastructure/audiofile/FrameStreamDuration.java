package com.knot.backend.recording.infrastructure.audiofile;

import java.util.Optional;

/**
 * 전체 길이를 적어 두지 않는 mp3와 ADTS aac의 프레임을 끝까지 세어 길이를 구한다.
 */
class FrameStreamDuration {
    private static final int DETECTION_SCAN_BYTES = 64 * 1024;
    private static final int DETECTION_FRAMES = 3;

    private final AudioFileBytes bytes;
    private final AudioFrameParser parser;
    private final long firstOffset;
    private final AudioFrame firstFrame;

    FrameStreamDuration(
            AudioFileBytes bytes,
            long start,
            AudioFrameParser parser
    ) {
        this.bytes = bytes;
        this.parser = parser;
        this.firstOffset = findFirstFrame(start);
        this.firstFrame = parser.parse(
                bytes,
                firstOffset
        )
                .orElse(null);
    }

    boolean isDetected() {
        return firstFrame != null;
    }

    long firstOffset() {
        return firstOffset;
    }

    AudioFrame firstFrame() {
        return firstFrame;
    }

    double read() {
        long offset = firstOffset;
        long samples = 0;
        long frameBytes = 0;
        while (bytes.has(
                offset,
                1
        ) && !isTrailingTag(offset)) {
            Optional<AudioFrame> frame = findContinuation(offset);
            samples += frame.map(AudioFrame::sampleCount)
                    .orElse(0);
            frameBytes += frame.map(AudioFrame::byteLength)
                    .orElse(0);
            offset += frame.map(AudioFrame::byteLength)
                    .orElse(1);
        }
        if (frameBytes * 2 < bytes.length() - firstOffset) {
            throw AudioFileRejectedException.unreadable("소리로 읽을 수 없는 부분이 절반을 넘습니다");
        }
        return (double) samples / firstFrame.sampleRate();
    }

    private Optional<AudioFrame> findContinuation(long offset) {
        return parser.parse(
                bytes,
                offset
        )
                .filter(frame -> frame.continuesFrom(firstFrame))
                .filter(
                        frame -> bytes.has(
                                offset,
                                frame.byteLength()
                        )
                );
    }

    private boolean isTrailingTag(long offset) {
        return bytes.unsignedByte(offset) != 0xFF && (bytes.matches(
                offset,
                "TAG"
        ) || bytes.matches(offset,
                "APETAGEX"
        ));
    }

    private long findFirstFrame(long start) {
        long end = Math.min(
                bytes.length(),
                start + DETECTION_SCAN_BYTES
        );
        for (long offset = start; offset < end; offset++) {
            if (isFrameChain(offset)) {
                return offset;
            }
        }
        return bytes.length();
    }

    private boolean isFrameChain(long start) {
        Optional<AudioFrame> first = parser.parse(
                bytes,
                start
        );
        long offset = start;
        for (int count = 0; count < DETECTION_FRAMES && first.isPresent(); count++) {
            Optional<AudioFrame> frame = parser.parse(
                    bytes,
                    offset
            )
                    .filter(candidate -> candidate.continuesFrom(first.orElseThrow()));
            if (frame.isEmpty()) {
                return false;
            }
            offset += frame.orElseThrow()
                    .byteLength();
        }
        return first.isPresent();
    }
}
