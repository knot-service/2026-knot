package com.knot.backend.recording.infrastructure.audiofile;

/**
 * 확장자와 신고한 Content-Type을 믿지 않고 파일 앞부분으로 실제 형식을 가려 재생 길이(초)를 읽는다. 소리를 디코딩하지는
 * 않는다.
 */
class AudioFileDurationReader {
    private static final long EBML_ID = 0x1A45DFA3L;
    private static final int ID3_HEADER_BYTES = 10;

    double read(AudioFileBytes bytes) {
        long start = skipId3(bytes);
        if (bytes.matches(
                start,
                "fLaC"
        )) {
            return new FlacDuration(
                    bytes,
                    start
            ).read();
        }
        if (bytes.matches(
                start + 8,
                "WAVE"
        ) && (bytes.matches(start,
                "RIFF"
        ) || bytes.matches(start,
                "RF64"
        ))) {
            return new WavDuration(
                    bytes,
                    start
            ).read();
        }
        if (bytes.matches(
                start,
                "OggS"
        )) {
            return new OggDuration(bytes).read();
        }
        if (bytes.matches(
                start + 4,
                "ftyp"
        )) {
            return new Mp4Duration(bytes).read();
        }
        if (bytes.has(
                start,
                4
        ) && bytes.unsignedInt(start) == EBML_ID) {
            return new WebmDuration(bytes).read();
        }
        return readFrameStream(
                bytes,
                start
        );
    }

    private double readFrameStream(
            AudioFileBytes bytes,
            long start
    ) {
        FrameStreamDuration mp3 = new FrameStreamDuration(
                bytes,
                start,
                new Mp3FrameParser()
        );
        if (mp3.isDetected()) {
            return new Mp3Duration(
                    bytes,
                    mp3
            ).read();
        }
        FrameStreamDuration aac = new FrameStreamDuration(
                bytes,
                start,
                new AdtsFrameParser()
        );
        if (aac.isDetected()) {
            return aac.read();
        }
        if (start > 0) {
            throw AudioFileRejectedException.unreadable("ID3 태그 뒤에 읽을 수 있는 소리가 없습니다");
        }
        throw AudioFileRejectedException.unsupported("받는 음성 형식이 아닙니다");
    }

    private long skipId3(AudioFileBytes bytes) {
        long offset = 0;
        while (bytes.matches(
                offset,
                "ID3"
        ) && bytes.has(offset,
                ID3_HEADER_BYTES
        )) {
            offset += ID3_HEADER_BYTES + syncSafe(
                    bytes,
                    offset + 6
            ) + footerBytes(bytes,
                    offset
            );
        }
        return offset;
    }

    private long footerBytes(
            AudioFileBytes bytes,
            long offset
    ) {
        if ((bytes.unsignedByte(offset + 5) & 0x10) == 0) {
            return 0;
        }
        return ID3_HEADER_BYTES;
    }

    private long syncSafe(
            AudioFileBytes bytes,
            long offset
    ) {
        long value = 0;
        for (int index = 0; index < 4; index++) {
            value = (value << 7) | (bytes.unsignedByte(offset + index) & 0x7F);
        }
        return value;
    }
}
