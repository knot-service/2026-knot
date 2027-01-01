package com.knot.backend.recording.infrastructure.audiofile;

import java.util.Set;

class WavDuration {
    private static final int RIFF_HEADER_BYTES = 12;
    private static final int CHUNK_HEADER_BYTES = 8;
    private static final Set<Integer> UNCOMPRESSED_FORMATS = Set.of(
            0x0001,
            0x0003,
            0xFFFE
    );

    private final AudioFileBytes bytes;
    private final long start;
    private boolean uncompressed;
    private long sampleRate;
    private long bytesPerSecond;
    private long declaredSamples;

    WavDuration(
            AudioFileBytes bytes,
            long start
    ) {
        this.bytes = bytes;
        this.start = start;
    }

    double read() {
        long offset = start + RIFF_HEADER_BYTES;
        while (bytes.has(
                offset,
                CHUNK_HEADER_BYTES
        ) && !bytes.matches(offset,
                "data"
        )) {
            long size = bytes.littleEndian(
                    offset + 4,
                    4
            );
            readChunk(offset);
            offset += CHUNK_HEADER_BYTES + size + size % 2;
        }
        if (!bytes.has(
                offset,
                CHUNK_HEADER_BYTES
        ) || bytesPerSecond == 0 || sampleRate == 0) {
            throw AudioFileRejectedException.unreadable("WAV에 읽을 수 있는 소리 데이터가 없습니다");
        }
        long dataBytes = dataBytes(offset);
        if (!uncompressed && declaredSamples > 0 && dataBytes > 0) {
            return (double) declaredSamples / sampleRate;
        }
        return (double) dataBytes / bytesPerSecond;
    }

    private void readChunk(long offset) {
        long content = offset + CHUNK_HEADER_BYTES;
        if (bytes.matches(
                offset,
                "fmt "
        )) {
            uncompressed = UNCOMPRESSED_FORMATS.contains(
                    (int) bytes.littleEndian(
                            content,
                            2
                    )
            );
            sampleRate = bytes.littleEndian(
                    content + 4,
                    4
            );
            bytesPerSecond = bytes.littleEndian(
                    content + 8,
                    4
            );
            return;
        }
        // 압축 WAV는 평균 바이트 수가 실제와 다를 수 있어 fact에 적힌 샘플 수를 쓴다.
        if (bytes.matches(
                offset,
                "fact"
        )) {
            declaredSamples = bytes.littleEndian(
                    content,
                    4
            );
        }
    }

    // 스트리밍으로 쓴 WAV는 data 크기를 0이나 최댓값으로 남기므로 파일에 실제로 있는 만큼만 센다.
    private long dataBytes(long offset) {
        long declared = bytes.littleEndian(
                offset + 4,
                4
        );
        long remaining = bytes.length() - offset - CHUNK_HEADER_BYTES;
        if (declared == 0) {
            return remaining;
        }
        return Math.min(
                declared,
                remaining
        );
    }
}
