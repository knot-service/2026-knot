package com.knot.backend.recording.infrastructure.audiofile;

/**
 * webm의 Duration을 읽는다. 브라우저 MediaRecorder가 만든 파일에는 Duration이 없어 마지막 소리 블록의 시각으로
 * 구한다.
 */
class WebmDuration {
    private static final long EBML = 0x1A45DFA3L;
    private static final long DOC_TYPE = 0x4282;
    private static final long SEGMENT = 0x18538067L;
    private static final long INFO = 0x1549A966L;
    private static final long TIMECODE_SCALE = 0x2AD7B1L;
    private static final long DURATION = 0x4489;
    private static final long TRACKS = 0x1654AE6BL;
    private static final long TRACK_ENTRY = 0xAE;
    private static final long TRACK_TYPE = 0x83;
    private static final long CLUSTER = 0x1F43B675L;
    private static final long CLUSTER_TIMECODE = 0xE7;
    private static final long BLOCK_GROUP = 0xA0;
    private static final long BLOCK = 0xA1;
    private static final long SIMPLE_BLOCK = 0xA3;
    private static final int VIDEO_TRACK = 1;
    private static final int AUDIO_TRACK = 2;
    private static final double NANOS_PER_SECOND = 1_000_000_000.0;

    private final AudioFileBytes bytes;
    private long timecodeScale = 1_000_000;
    private double declaredDuration;
    private boolean webm;
    private boolean audioTrack;
    private boolean audioBlock;
    private long clusterTimecode;
    private long lastTimecode;

    WebmDuration(AudioFileBytes bytes) {
        this.bytes = bytes;
    }

    double read() {
        long offset = 0;
        while (bytes.has(
                offset,
                2
        ) && !isDurationKnown()) {
            Element element = readElement(offset);
            visit(element);
            offset = next(element);
        }
        if (!webm) {
            throw AudioFileRejectedException.unsupported("webm이 아닌 Matroska 파일입니다");
        }
        if (!audioTrack || !audioBlock) {
            throw AudioFileRejectedException.unreadable("webm에 읽을 수 있는 소리가 없습니다");
        }
        return Math.max(
                declaredDuration,
                lastTimecode
        ) * timecodeScale / NANOS_PER_SECOND;
    }

    private boolean isDurationKnown() {
        return declaredDuration > 0 && audioTrack && audioBlock;
    }

    // 묶음 요소는 크기를 건너뛰지 않고 안으로 들어간다. MediaRecorder는 묶음의 크기를 비워 두기 때문이다.
    private long next(Element element) {
        if (isContainer(element.id())) {
            return element.content();
        }
        return element.end();
    }

    private boolean isContainer(long id) {
        return id == EBML || id == SEGMENT || id == INFO || id == TRACKS || id == TRACK_ENTRY || id == CLUSTER
                || id == BLOCK_GROUP;
    }

    private void visit(Element element) {
        if (element.id() == DOC_TYPE) {
            webm = "webm".equals(
                    bytes.ascii(
                            element.content(),
                            (int) Math.min(
                                    element.size(),
                                    4
                            )
                    )
            );
            return;
        }
        if (element.id() == TIMECODE_SCALE) {
            timecodeScale = unsigned(element);
            return;
        }
        if (element.id() == DURATION) {
            declaredDuration = floating(element);
            return;
        }
        if (element.id() == TRACK_TYPE) {
            readTrackType(unsigned(element));
            return;
        }
        if (element.id() == CLUSTER_TIMECODE) {
            clusterTimecode = unsigned(element);
            return;
        }
        if (element.id() == SIMPLE_BLOCK || element.id() == BLOCK) {
            readBlock(element);
        }
    }

    private void readTrackType(long type) {
        if (type == VIDEO_TRACK) {
            throw AudioFileRejectedException.unsupported("영상이 들어 있습니다");
        }
        audioTrack = audioTrack || type == AUDIO_TRACK;
    }

    private void readBlock(Element block) {
        long timecodeOffset = block.content() + vintBytes(block.content());
        long relative = (short) bytes.unsignedShort(timecodeOffset);
        audioBlock = true;
        lastTimecode = Math.max(
                lastTimecode,
                clusterTimecode + relative
        );
    }

    private long unsigned(Element element) {
        if (element.size() > 8) {
            throw AudioFileRejectedException.unreadable("webm 값이 깨졌습니다");
        }
        return bytes.bigEndian(
                element.content(),
                (int) element.size()
        );
    }

    private double floating(Element element) {
        long bits = unsigned(element);
        if (element.size() == 4) {
            return Float.intBitsToFloat((int) bits);
        }
        return Double.longBitsToDouble(bits);
    }

    private Element readElement(long offset) {
        int idBytes = vintBytes(offset);
        long sizeOffset = offset + idBytes;
        int sizeBytes = vintBytes(sizeOffset);
        long size = bytes.bigEndian(
                sizeOffset,
                sizeBytes
        ) & ((1L << (7 * sizeBytes)) - 1);
        return new Element(
                bytes.bigEndian(
                        offset,
                        idBytes
                ),
                sizeOffset + sizeBytes,
                size
        );
    }

    private int vintBytes(long offset) {
        int lead = bytes.unsignedByte(offset);
        if (lead == 0) {
            throw AudioFileRejectedException.unreadable("webm 요소를 읽을 수 없습니다");
        }
        return Integer.numberOfLeadingZeros(lead) - 23;
    }

    private record Element(
            long id,
            long content,
            long size
    ) {

        private long end() {
            return content + size;
        }
    }
}
