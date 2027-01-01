package com.knot.backend.recording.infrastructure.audiofile;

import java.util.OptionalLong;

/**
 * STREAMINFO의 전체 샘플 수를 쓴다. 스트리밍으로 써서 값이 없으면 마지막 프레임 번호로 구한다.
 */
class FlacDuration {
    private static final int STREAM_INFO_BYTES = 34;
    private static final int TAIL_SCAN_BYTES = 1024 * 1024;
    private static final int MAX_FRAME_HEADER_BYTES = 16;

    private final AudioFileBytes bytes;
    private final long start;

    FlacDuration(
            AudioFileBytes bytes,
            long start
    ) {
        this.bytes = bytes;
        this.start = start;
    }

    double read() {
        long streamInfo = start + 8;
        long packed = bytes.bigEndian(
                streamInfo + 10,
                8
        );
        long sampleRate = packed >>> 44;
        long totalSamples = packed & 0xFFFFFFFFFL;
        long firstFrame = findFirstFrame();
        if (sampleRate == 0 || !isFrameSync(firstFrame)) {
            throw AudioFileRejectedException.unreadable("FLAC 프레임을 읽을 수 없습니다");
        }
        if (totalSamples > 0) {
            return (double) totalSamples / sampleRate;
        }
        return (double) findLastSample(
                firstFrame,
                bytes.unsignedShort(streamInfo + 2)
        ) / sampleRate;
    }

    private long findFirstFrame() {
        if ((bytes.unsignedByte(start + 4) & 0x7F) != 0 || bytes.bigEndian(
                start + 5,
                3
        ) != STREAM_INFO_BYTES) {
            throw AudioFileRejectedException.unreadable("FLAC 스트림 정보가 없습니다");
        }
        long offset = start + 4;
        boolean last = false;
        while (!last) {
            last = (bytes.unsignedByte(offset) & 0x80) != 0;
            offset += 4 + bytes.bigEndian(
                    offset + 1,
                    3
            );
        }
        return offset;
    }

    private long findLastSample(
            long firstFrame,
            long blockSize
    ) {
        long lowest = Math.max(
                firstFrame,
                bytes.length() - TAIL_SCAN_BYTES
        );
        bytes.prefetch(lowest);
        for (long offset = bytes.length() - MAX_FRAME_HEADER_BYTES; offset >= lowest; offset--) {
            OptionalLong end = readFrameEnd(
                    offset,
                    blockSize
            );
            if (end.isPresent()) {
                return end.getAsLong();
            }
        }
        return 0;
    }

    private OptionalLong readFrameEnd(
            long offset,
            long blockSize
    ) {
        if (!isFrameSync(offset)) {
            return OptionalLong.empty();
        }
        int numberBytes = codedNumberBytes(bytes.unsignedByte(offset + 4));
        int extraBytes = blockSizeBytes(offset) + sampleRateBytes(offset);
        int crcIndex = 4 + numberBytes + extraBytes;
        if (numberBytes == 0 || crc8(
                offset,
                crcIndex
        ) != bytes.unsignedByte(offset + crcIndex)) {
            return OptionalLong.empty();
        }
        long number = codedNumber(
                offset + 4,
                numberBytes
        );
        if ((bytes.unsignedByte(offset + 1) & 1) == 0) {
            return OptionalLong.of((number + 1) * blockSize);
        }
        return OptionalLong.of(number + blockSize);
    }

    private boolean isFrameSync(long offset) {
        return bytes.has(
                offset,
                MAX_FRAME_HEADER_BYTES
        ) && bytes.unsignedByte(offset) == 0xFF && (bytes.unsignedByte(offset + 1) & 0xFE) == 0xF8;
    }

    private int blockSizeBytes(long offset) {
        int code = bytes.unsignedByte(offset + 2) >> 4;
        if (code == 6 || code == 7) {
            return code - 5;
        }
        return 0;
    }

    private int sampleRateBytes(long offset) {
        int code = bytes.unsignedByte(offset + 2) & 0xF;
        if (code == 12) {
            return 1;
        }
        if (code == 13 || code == 14) {
            return 2;
        }
        return 0;
    }

    private int codedNumberBytes(int lead) {
        int ones = Integer.numberOfLeadingZeros(~(lead << 24));
        if (ones == 0) {
            return 1;
        }
        if (ones == 1 || ones == 8) {
            return 0;
        }
        return ones;
    }

    private long codedNumber(
            long offset,
            int numberBytes
    ) {
        long value = bytes.unsignedByte(offset) & (0xFF >> numberBytes);
        if (numberBytes == 1) {
            return bytes.unsignedByte(offset);
        }
        for (int index = 1; index < numberBytes; index++) {
            value = (value << 6) | (bytes.unsignedByte(offset + index) & 0x3F);
        }
        return value;
    }

    private int crc8(
            long offset,
            int byteCount
    ) {
        int crc = 0;
        for (int index = 0; index < byteCount; index++) {
            crc = crc8(crc ^ bytes.unsignedByte(offset + index));
        }
        return crc;
    }

    private int crc8(int value) {
        int crc = value;
        for (int bit = 0; bit < 8; bit++) {
            crc = (crc << 1) ^ (0x107 * (crc >> 7));
        }
        return crc & 0xFF;
    }
}
