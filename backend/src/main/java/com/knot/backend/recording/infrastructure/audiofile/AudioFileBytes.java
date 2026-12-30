package com.knot.backend.recording.infrastructure.audiofile;

import java.nio.charset.StandardCharsets;

/**
 * 저장소 파일을 필요한 구간만 읽는다. 이어서 읽는 동안에는 한 번에 가져오는 크기를 늘려 요청 수를 줄인다.
 */
class AudioFileBytes {
    private static final int MIN_WINDOW_BYTES = 256 * 1024;
    private static final int MAX_WINDOW_BYTES = 4 * 1024 * 1024;

    private final RangeSource source;
    private final long length;
    private byte[] window = new byte[0];
    private long windowStart;
    private int nextWindowBytes = MIN_WINDOW_BYTES;

    AudioFileBytes(
            RangeSource source,
            long length
    ) {
        this.source = source;
        this.length = length;
    }

    long length() {
        return length;
    }

    boolean has(
            long offset,
            long byteCount
    ) {
        return offset >= 0 && byteCount >= 0 && offset <= length - byteCount;
    }

    void prefetch(long offset) {
        load(
                offset,
                (int) (length - offset)
        );
    }

    int unsignedByte(long offset) {
        load(
                offset,
                1
        );
        return window[(int) (offset - windowStart)] & 0xFF;
    }

    int unsignedShort(long offset) {
        return (int) bigEndian(
                offset,
                2
        );
    }

    long unsignedInt(long offset) {
        return bigEndian(
                offset,
                4
        );
    }

    long bigEndian(
            long offset,
            int byteCount
    ) {
        load(
                offset,
                byteCount
        );
        long value = 0;
        for (int index = 0; index < byteCount; index++) {
            value = (value << 8) | unsignedByte(offset + index);
        }
        return value;
    }

    long littleEndian(
            long offset,
            int byteCount
    ) {
        load(
                offset,
                byteCount
        );
        long value = 0;
        for (int index = byteCount - 1; index >= 0; index--) {
            value = (value << 8) | unsignedByte(offset + index);
        }
        return value;
    }

    boolean matches(
            long offset,
            String ascii
    ) {
        if (!has(
                offset,
                ascii.length()
        )) {
            return false;
        }
        return ascii.equals(
                ascii(
                        offset,
                        ascii.length()
                )
        );
    }

    String ascii(
            long offset,
            int byteCount
    ) {
        load(
                offset,
                byteCount
        );
        return new String(
                window,
                (int) (offset - windowStart),
                byteCount,
                StandardCharsets.ISO_8859_1
        );
    }

    private void load(
            long offset,
            int byteCount
    ) {
        if (!has(
                offset,
                byteCount
        )) {
            throw AudioFileRejectedException.unreadable("파일이 중간에 끝났습니다");
        }
        long windowEnd = windowStart + window.length;
        if (offset >= windowStart && offset + byteCount <= windowEnd) {
            return;
        }
        resizeNextWindow(
                offset,
                windowEnd
        );
        int fetched = (int) Math.min(
                length - offset,
                Math.max(
                        byteCount,
                        nextWindowBytes
                )
        );
        window = source.read(
                offset,
                fetched
        );
        windowStart = offset;
    }

    private void resizeNextWindow(
            long offset,
            long windowEnd
    ) {
        // 프레임 단위로 건너뛰며 읽으면 다음 위치가 창 끝을 조금 넘으므로 가까운 앞쪽도 이어 읽기로 본다.
        boolean sequential = offset >= windowStart && offset <= windowEnd + window.length;
        if (window.length > 0 && sequential) {
            nextWindowBytes = Math.min(
                    nextWindowBytes * 2,
                    MAX_WINDOW_BYTES
            );
            return;
        }
        nextWindowBytes = MIN_WINDOW_BYTES;
    }

    @FunctionalInterface
    interface RangeSource {

        byte[] read(
                long offset,
                int byteCount
        );
    }
}
