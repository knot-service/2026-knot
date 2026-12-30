package com.knot.backend.recording.infrastructure.audiofile;

/**
 * 첫 프레임에 전체 프레임 수(Xing, Info, VBRI)가 있고 파일 크기와 맞으면 그 값을 쓰고, 아니면 프레임을 끝까지 센다.
 */
class Mp3Duration {
    private static final int MPEG_1 = 3;
    private static final int VBRI_OFFSET = 36;
    private static final int FRAME_COUNT_FLAG = 1;
    private static final int BYTE_COUNT_FLAG = 2;
    private static final double SIZE_TOLERANCE = 0.05;

    private final AudioFileBytes bytes;
    private final FrameStreamDuration frames;

    Mp3Duration(
            AudioFileBytes bytes,
            FrameStreamDuration frames
    ) {
        this.bytes = bytes;
        this.frames = frames;
    }

    double read() {
        long frameCount = readDeclaredFrameCount();
        if (frameCount == 0) {
            return frames.read();
        }
        AudioFrame first = frames.firstFrame();
        return (double) frameCount * first.sampleCount() / first.sampleRate();
    }

    private long readDeclaredFrameCount() {
        long first = frames.firstOffset();
        long xing = first + 4 + sideInfoBytes(first);
        if (bytes.matches(
                xing,
                "Xing"
        ) || bytes.matches(xing,
                "Info"
        )) {
            return readXingFrameCount(xing);
        }
        long vbri = first + VBRI_OFFSET;
        if (bytes.matches(
                vbri,
                "VBRI"
        ) && isWholeFile(bytes.unsignedInt(vbri + 10))) {
            return bytes.unsignedInt(vbri + 14);
        }
        return 0;
    }

    private long readXingFrameCount(long xing) {
        long flags = bytes.unsignedInt(xing + 4);
        boolean complete = (flags & FRAME_COUNT_FLAG) != 0 && (flags & BYTE_COUNT_FLAG) != 0;
        if (!complete || !isWholeFile(bytes.unsignedInt(xing + 12))) {
            return 0;
        }
        return bytes.unsignedInt(xing + 8);
    }

    private boolean isWholeFile(long declaredBytes) {
        long actualBytes = bytes.length() - frames.firstOffset();
        return Math.abs(declaredBytes - actualBytes) <= actualBytes * SIZE_TOLERANCE;
    }

    private int sideInfoBytes(long first) {
        boolean mono = (bytes.unsignedByte(first + 3) >> 6) == 3;
        if (frames.firstFrame()
                .layout() == MPEG_1) {
            return monoOrStereo(
                    mono,
                    17,
                    32
            );
        }
        return monoOrStereo(
                mono,
                9,
                17
        );
    }

    private int monoOrStereo(
            boolean mono,
            int monoBytes,
            int stereoBytes
    ) {
        if (mono) {
            return monoBytes;
        }
        return stereoBytes;
    }
}
