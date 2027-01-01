package com.knot.backend.recording.infrastructure.audiofile;

/**
 * layout은 같은 스트림의 프레임끼리 같은 값이다. 우연히 헤더처럼 보이는 바이트를 거를 때 쓴다.
 */
record AudioFrame(
        int byteLength,
        int sampleCount,
        int sampleRate,
        int layout
) {

    boolean continuesFrom(AudioFrame first) {
        return sampleRate == first.sampleRate && layout == first.layout;
    }
}
