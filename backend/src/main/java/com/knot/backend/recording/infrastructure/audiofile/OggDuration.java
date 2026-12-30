package com.knot.backend.recording.infrastructure.audiofile;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 소리 스트림의 마지막 페이지에 적힌 위치로 길이를 구한다. 파일 끝에서 찾지 못하면 페이지를 처음부터 끝까지 따라간다.
 */
class OggDuration {
    private static final int PAGE_HEADER_BYTES = 27;
    private static final int TAIL_SCAN_BYTES = 256 * 1024;
    private static final int FIRST_PAGE_FLAG = 2;
    private static final long NO_POSITION = -1L;
    private static final int OPUS_RATE = 48000;
    private static final int MAX_STREAMS = 1000;

    private final AudioFileBytes bytes;
    private final Map<Long, Stream> streams = new LinkedHashMap<>();

    OggDuration(AudioFileBytes bytes) {
        this.bytes = bytes;
    }

    double read() {
        long offset = readStreamHeaders();
        if (streams.isEmpty()) {
            throw AudioFileRejectedException.unsupported("OGG에 받는 소리 스트림이 없습니다");
        }
        if (streams.size() == 1 && readTail(offset)) {
            return totalSeconds();
        }
        readAllPages(offset);
        return totalSeconds();
    }

    private long readStreamHeaders() {
        long offset = 0;
        while (isPage(offset) && isFirstPage(offset)) {
            registerStream(offset);
            offset = nextPage(offset);
        }
        return offset;
    }

    private void readAllPages(long start) {
        long offset = start;
        while (isPage(offset)) {
            readPage(offset);
            offset = nextPage(offset);
        }
    }

    private void readPage(long offset) {
        if (isFirstPage(offset)) {
            registerStream(offset);
            return;
        }
        recordPosition(offset);
    }

    private boolean readTail(long firstPage) {
        long lowest = Math.max(
                firstPage,
                bytes.length() - TAIL_SCAN_BYTES
        );
        if (!bytes.has(
                lowest,
                1
        )) {
            return false;
        }
        bytes.prefetch(lowest);
        for (long offset = bytes.length() - PAGE_HEADER_BYTES; offset >= lowest; offset--) {
            if (isPage(offset) && nextPage(offset) <= bytes.length() && recordPosition(offset)) {
                return true;
            }
        }
        return false;
    }

    private boolean recordPosition(long offset) {
        Stream stream = streams.get(serial(offset));
        long position = bytes.littleEndian(
                offset + 6,
                8
        );
        if (stream == null || position == NO_POSITION) {
            return false;
        }
        stream.lastPosition = Math.max(
                stream.lastPosition,
                position
        );
        return true;
    }

    private void registerStream(long offset) {
        if (streams.size() >= MAX_STREAMS) {
            throw AudioFileRejectedException.unreadable("OGG 스트림이 너무 많습니다");
        }
        long packet = offset + PAGE_HEADER_BYTES + bytes.unsignedByte(offset + 26);
        if (bytes.matches(
                packet,
                "\u0080theora"
        ) || bytes.matches(packet,
                "OVP80"
        )) {
            throw AudioFileRejectedException.unsupported("영상이 들어 있습니다");
        }
        if (bytes.matches(
                packet,
                "OpusHead"
        )) {
            streams.put(
                    serial(offset),
                    new Stream(
                            OPUS_RATE,
                            bytes.littleEndian(
                                    packet + 10,
                                    2
                            )
                    )
            );
            return;
        }
        if (bytes.matches(
                packet,
                "\u0001vorbis"
        )) {
            streams.put(
                    serial(offset),
                    new Stream(
                            bytes.littleEndian(
                                    packet + 12,
                                    4
                            ),
                            0
                    )
            );
            return;
        }
        if (bytes.matches(
                packet,
                "Speex   "
        )) {
            streams.put(
                    serial(offset),
                    new Stream(
                            bytes.littleEndian(
                                    packet + 36,
                                    4
                            ),
                            0
                    )
            );
            return;
        }
        if (bytes.matches(
                packet,
                "\u007fFLAC"
        )) {
            streams.put(
                    serial(offset),
                    new Stream(
                            bytes.bigEndian(
                                    packet + 27,
                                    3
                            ) >> 4,
                            0
                    )
            );
        }
    }

    private double totalSeconds() {
        return streams.values()
                .stream()
                .mapToDouble(Stream::seconds)
                .sum();
    }

    private boolean isPage(long offset) {
        return bytes.has(
                offset,
                PAGE_HEADER_BYTES
        ) && bytes.unsignedByte(offset) == 'O' && bytes.matches(
                offset,
                "OggS"
        );
    }

    private boolean isFirstPage(long offset) {
        return (bytes.unsignedByte(offset + 5) & FIRST_PAGE_FLAG) != 0;
    }

    private long serial(long offset) {
        return bytes.littleEndian(
                offset + 14,
                4
        );
    }

    private long nextPage(long offset) {
        int segments = bytes.unsignedByte(offset + 26);
        long next = offset + PAGE_HEADER_BYTES + segments;
        if (!bytes.has(
                offset + PAGE_HEADER_BYTES,
                segments
        )) {
            return Long.MAX_VALUE;
        }
        for (int index = 0; index < segments; index++) {
            next += bytes.unsignedByte(offset + PAGE_HEADER_BYTES + index);
        }
        return next;
    }

    private static final class Stream {
        private final long sampleRate;
        private final long skippedSamples;
        private long lastPosition;

        private Stream(
                long sampleRate,
                long skippedSamples
        ) {
            this.sampleRate = sampleRate;
            this.skippedSamples = skippedSamples;
        }

        private double seconds() {
            if (sampleRate <= 0) {
                return 0;
            }
            return Math.max(
                    0.0,
                    lastPosition - skippedSamples
            ) / sampleRate;
        }
    }
}
