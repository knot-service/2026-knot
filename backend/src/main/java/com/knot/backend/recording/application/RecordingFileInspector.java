package com.knot.backend.recording.application;

import com.knot.backend.recording.domain.model.RecordingFileInspection;
import com.knot.backend.recording.domain.model.StoredAudioObject;

public interface RecordingFileInspector {

    /**
     * 저장된 파일의 실제 형식과 재생 길이를 확인한다. 저장소에 닿지 못한 것은 거절이 아니라 AUDIO_STORAGE_UNAVAILABLE
     * 예외다.
     */
    RecordingFileInspection inspect(
            String storageKey,
            StoredAudioObject storedObject
    );
}
