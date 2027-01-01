package com.knot.backend.recording.infrastructure.audiofile;

import java.util.Optional;

class Mp3FrameParser implements AudioFrameParser {
    private static final int HEADER_BYTES = 4;
    private static final int MPEG_1 = 3;
    private static final int MPEG_2 = 2;
    private static final int RESERVED_VERSION = 1;
    private static final int LAYER_3 = 1;
    private static final int[] MPEG_1_KBPS = {0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320};
    private static final int[] MPEG_2_KBPS = {0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160};
    private static final int[] MPEG_1_RATES = {44100, 48000, 32000};

    @Override
    public Optional<AudioFrame> parse(
            AudioFileBytes bytes,
            long offset
    ) {
        if (!bytes.has(
                offset,
                HEADER_BYTES
        ) || bytes.unsignedByte(offset) != 0xFF) {
            return Optional.empty();
        }
        int second = bytes.unsignedByte(offset + 1);
        int third = bytes.unsignedByte(offset + 2);
        int version = (second >> 3) & 3;
        int bitrateIndex = third >> 4;
        int rateIndex = (third >> 2) & 3;
        if ((second & 0xE0) != 0xE0 || version == RESERVED_VERSION || ((second >> 1) & 3) != LAYER_3) {
            return Optional.empty();
        }
        if (bitrateIndex == 0 || bitrateIndex == 15 || rateIndex == 3) {
            return Optional.empty();
        }
        return Optional.of(
                frame(
                        version,
                        bitrateIndex,
                        rateIndex,
                        (third >> 1) & 1
                )
        );
    }

    private AudioFrame frame(
            int version,
            int bitrateIndex,
            int rateIndex,
            int padding
    ) {
        if (version == MPEG_1) {
            int rate = MPEG_1_RATES[rateIndex];
            return new AudioFrame(
                    144_000 * MPEG_1_KBPS[bitrateIndex] / rate + padding,
                    1152,
                    rate,
                    version
            );
        }
        int rate = lowSampleRate(
                version,
                rateIndex
        );
        return new AudioFrame(
                72_000 * MPEG_2_KBPS[bitrateIndex] / rate + padding,
                576,
                rate,
                version
        );
    }

    private int lowSampleRate(
            int version,
            int rateIndex
    ) {
        if (version == MPEG_2) {
            return MPEG_1_RATES[rateIndex] / 2;
        }
        return MPEG_1_RATES[rateIndex] / 4;
    }
}
