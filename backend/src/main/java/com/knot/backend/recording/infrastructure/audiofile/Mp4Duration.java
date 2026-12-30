package com.knot.backend.recording.infrastructure.audiofile;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * m4a의 소리 트랙 길이를 읽는다. 브라우저가 녹음한 조각형(fragmented) 파일은 moov에 길이가 없어 조각마다 더한다.
 */
class Mp4Duration {
    private static final Set<String> AUDIO_CODECS = Set.of(
            "mp4a",
            "alac",
            "Opus",
            "fLaC"
    );
    // 앨범 표지나 챕터 그림은 영상으로 보지 않는다.
    private static final Set<String> PICTURE_CODECS = Set.of(
            "jpeg",
            "png ",
            "mjpg"
    );
    private static final int SAMPLE_DURATION_FLAG = 0x100;
    private static final int MAX_BOXES = 200_000;
    private static final long UNKNOWN_DURATION = 0xFFFFFFFFL;

    private final AudioFileBytes bytes;
    private final Map<Long, Long> defaultSampleDurations = new HashMap<>();
    private Track audio;
    private long fragmentUnits;

    Mp4Duration(AudioFileBytes bytes) {
        this.bytes = bytes;
    }

    double read() {
        List<Box> boxes = children(
                0,
                bytes.length()
        );
        Box movie = find(
                boxes,
                "moov"
        ).orElseThrow(() -> AudioFileRejectedException.unreadable("m4a에 재생 정보가 없습니다"));
        readMovie(movie);
        if (audio == null) {
            throw AudioFileRejectedException.unreadable("m4a에 소리 트랙이 없습니다");
        }
        if (boxes.stream()
                .noneMatch(box -> box.isType("mdat") && box.contentLength() > 0)) {
            throw AudioFileRejectedException.unreadable("m4a에 소리 데이터가 없습니다");
        }
        boxes.stream()
                .filter(box -> box.isType("moof"))
                .forEach(this::readFragment);
        return (double) Math.max(
                audio.durationUnits(),
                fragmentUnits
        ) / audio.timescale();
    }

    private void readMovie(Box movie) {
        for (Box box : children(movie)) {
            readMovieBox(box);
        }
    }

    private void readMovieBox(Box box) {
        if (box.isType("trak")) {
            readTrack(box);
            return;
        }
        if (box.isType("mvex")) {
            children(box).stream()
                    .filter(child -> child.isType("trex"))
                    .forEach(this::readTrackDefault);
        }
    }

    private void readTrackDefault(Box trackDefault) {
        defaultSampleDurations.put(
                bytes.unsignedInt(trackDefault.content() + 4),
                bytes.unsignedInt(trackDefault.content() + 12)
        );
    }

    private void readTrack(Box track) {
        List<Box> trackBoxes = children(track);
        List<Box> media = find(
                trackBoxes,
                "mdia"
        ).map(this::children)
                .orElse(List.of());
        String handler = find(
                media,
                "hdlr"
        ).map(
                box -> bytes.ascii(
                        box.content() + 8,
                        4
                )
        )
                .orElse("");
        String codec = readCodec(media);
        if ("vide".equals(handler) && !PICTURE_CODECS.contains(codec)) {
            throw AudioFileRejectedException.unsupported("영상이 들어 있습니다");
        }
        if (!"soun".equals(handler) || audio != null) {
            return;
        }
        if (!AUDIO_CODECS.contains(codec)) {
            throw AudioFileRejectedException.unsupported("m4a에 받지 않는 소리 형식이 있습니다");
        }
        audio = readAudioTrack(
                trackBoxes,
                media
        );
    }

    private Track readAudioTrack(
            List<Box> trackBoxes,
            List<Box> media
    ) {
        Box trackHeader = require(
                trackBoxes,
                "tkhd"
        );
        Box mediaHeader = require(
                media,
                "mdhd"
        );
        long trackId = bytes.unsignedInt(trackHeader.content() + 12 + 8L * version(trackHeader));
        long content = mediaHeader.content();
        if (version(mediaHeader) == 1) {
            return new Track(
                    trackId,
                    bytes.unsignedInt(content + 20),
                    bytes.bigEndian(
                            content + 24,
                            8
                    )
            );
        }
        return new Track(
                trackId,
                bytes.unsignedInt(content + 12),
                knownDuration(bytes.unsignedInt(content + 16))
        );
    }

    private long knownDuration(long units) {
        if (units == UNKNOWN_DURATION) {
            return 0;
        }
        return units;
    }

    private String readCodec(List<Box> media) {
        return find(
                media,
                "minf"
        ).flatMap(
                box -> find(
                        children(box),
                        "stbl"
                )
        )
                .flatMap(
                        box -> find(
                                children(box),
                                "stsd"
                        )
                )
                .filter(box -> box.contentLength() >= 16)
                .map(
                        box -> bytes.ascii(
                                box.content() + 12,
                                4
                        )
                )
                .orElse("");
    }

    private void readFragment(Box fragment) {
        children(fragment).stream()
                .filter(box -> box.isType("traf"))
                .map(this::children)
                .forEach(this::readTrackFragment);
    }

    private void readTrackFragment(List<Box> boxes) {
        Box header = require(
                boxes,
                "tfhd"
        );
        long trackId = bytes.unsignedInt(header.content() + 4);
        if (trackId != audio.id()) {
            return;
        }
        long sampleDuration = readDefaultDuration(
                header,
                trackId
        );
        fragmentUnits += boxes.stream()
                .filter(box -> box.isType("trun"))
                .mapToLong(
                        run -> readRunUnits(
                                run,
                                sampleDuration
                        )
                )
                .sum();
    }

    private long readDefaultDuration(
            Box header,
            long trackId
    ) {
        long flags = flags(header);
        if ((flags & 0x8) == 0) {
            return defaultSampleDurations.getOrDefault(
                    trackId,
                    0L
            );
        }
        long offset = header.content() + 8 + presentBytes(
                flags,
                0x1,
                8
        ) + presentBytes(flags,
                0x2,
                4
        );
        return bytes.unsignedInt(offset);
    }

    private long readRunUnits(
            Box run,
            long sampleDuration
    ) {
        long flags = flags(run);
        long sampleCount = bytes.unsignedInt(run.content() + 4);
        if ((flags & SAMPLE_DURATION_FLAG) == 0) {
            return sampleCount * sampleDuration;
        }
        long entryBytes = 4L * Long.bitCount(flags & 0xF00);
        long offset = run.content() + 8 + presentBytes(
                flags,
                0x1,
                4
        ) + presentBytes(flags,
                0x4,
                4
        );
        long units = 0;
        for (long index = 0; index < sampleCount; index++) {
            units += bytes.unsignedInt(offset + index * entryBytes);
        }
        return units;
    }

    private long presentBytes(
            long flags,
            long flag,
            long byteCount
    ) {
        if ((flags & flag) == 0) {
            return 0;
        }
        return byteCount;
    }

    private int version(Box box) {
        return bytes.unsignedByte(box.content());
    }

    private long flags(Box box) {
        return bytes.bigEndian(
                box.content() + 1,
                3
        );
    }

    private Box require(
            List<Box> boxes,
            String type
    ) {
        return find(
                boxes,
                type
        ).orElseThrow(() -> AudioFileRejectedException.unreadable("m4a 재생 정보가 깨졌습니다"));
    }

    private Optional<Box> find(
            List<Box> boxes,
            String type
    ) {
        return boxes.stream()
                .filter(box -> box.isType(type))
                .findFirst();
    }

    private List<Box> children(Box parent) {
        return children(
                parent.content(),
                parent.end()
        );
    }

    private List<Box> children(
            long start,
            long end
    ) {
        List<Box> boxes = new ArrayList<>();
        long offset = start;
        while (offset + 8 <= end) {
            validateBoxCount(boxes);
            Box box = readBox(
                    offset,
                    end
            );
            boxes.add(box);
            offset = box.end();
        }
        return boxes;
    }

    private void validateBoxCount(List<Box> boxes) {
        if (boxes.size() >= MAX_BOXES) {
            throw AudioFileRejectedException.unreadable("m4a 상자가 너무 많습니다");
        }
    }

    private Box readBox(
            long offset,
            long limit
    ) {
        long size = bytes.unsignedInt(offset);
        String type = bytes.ascii(
                offset + 4,
                4
        );
        if (size == 0) {
            return new Box(
                    type,
                    offset + 8,
                    limit
            );
        }
        long content = offset + 8;
        if (size == 1) {
            size = bytes.bigEndian(
                    offset + 8,
                    8
            );
            content = offset + 16;
        }
        if (size < content - offset || size > limit - offset) {
            throw AudioFileRejectedException.unreadable("m4a가 중간에 끝났거나 깨졌습니다");
        }
        return new Box(
                type,
                content,
                offset + size
        );
    }

    private record Box(
            String type,
            long content,
            long end
    ) {

        private boolean isType(String expected) {
            return type.equals(expected);
        }

        private long contentLength() {
            return end - content;
        }
    }

    private record Track(
            long id,
            long timescale,
            long durationUnits
    ) {

        private Track {
            if (timescale == 0) {
                throw AudioFileRejectedException.unreadable("m4a 재생 정보가 깨졌습니다");
            }
        }
    }
}
