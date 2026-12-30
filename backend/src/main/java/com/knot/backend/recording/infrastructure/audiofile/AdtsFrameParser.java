package com.knot.backend.recording.infrastructure.audiofile;

import java.util.Optional;

class AdtsFrameParser implements AudioFrameParser {
    private static final int HEADER_BYTES = 7;
    private static final int SAMPLES_PER_BLOCK = 1024;
    private static final int[] SAMPLE_RATES = {96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000,
            11025, 8000, 7350};

    @Override
    public Optional<AudioFrame> parse(
            AudioFileBytes bytes,
            long offset
    ) {
        if (!bytes.has(
                offset,
                HEADER_BYTES
        ) || bytes.unsignedByte(offset) != 0xFF || (bytes.unsignedByte(offset + 1) & 0xF6) != 0xF0) {
            return Optional.empty();
        }
        int third = bytes.unsignedByte(offset + 2);
        int rateIndex = (third >> 2) & 0xF;
        int byteLength = ((bytes.unsignedByte(offset + 3) & 3) << 11) | (bytes.unsignedByte(offset + 4) << 3)
                | (bytes.unsignedByte(offset + 5) >> 5);
        if (rateIndex >= SAMPLE_RATES.length || byteLength <= HEADER_BYTES) {
            return Optional.empty();
        }
        int blocks = (bytes.unsignedByte(offset + 6) & 3) + 1;
        return Optional.of(
                new AudioFrame(
                        byteLength,
                        blocks * SAMPLES_PER_BLOCK,
                        SAMPLE_RATES[rateIndex],
                        third >> 6
                )
        );
    }
}
