package com.knot.backend.recording.infrastructure.audiofile;

import com.knot.backend.recording.application.RecordingAudioStorage;
import com.knot.backend.recording.application.RecordingFileInspector;
import com.knot.backend.recording.domain.RecordingErrorCode;
import com.knot.backend.recording.domain.RecordingException;
import com.knot.backend.recording.domain.model.RecordingFileInspection;
import com.knot.backend.recording.domain.model.StoredAudioObject;
import java.time.Duration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class StoredRecordingFileInspector implements RecordingFileInspector {
    // 앞단의 요청 제한 시간(60초) 전에 다시 보낼 수 있는 오류로 끝낸다.
    private static final Duration INSPECTION_TIMEOUT = Duration.ofSeconds(45);

    private final RecordingAudioStorage recordingAudioStorage;
    private final AudioFileDurationReader durationReader = new AudioFileDurationReader();

    @Override
    public RecordingFileInspection inspect(
            String storageKey,
            StoredAudioObject storedObject
    ) {
        long deadline = System.nanoTime() + INSPECTION_TIMEOUT.toNanos();
        AudioFileBytes bytes = new AudioFileBytes(
                (
                        offset,
                        byteCount
                ) -> {
                    validateDeadline(deadline);
                    return recordingAudioStorage.readRange(
                            storageKey,
                            storedObject.versionId(),
                            offset,
                            byteCount
                    );
                },
                storedObject.contentLength()
        );
        try {
            return RecordingFileInspection.ofDuration(durationReader.read(bytes));
        } catch (AudioFileRejectedException exception) {
            return RecordingFileInspection.rejected(exception.getRejectionCode());
        }
    }

    private void validateDeadline(long deadline) {
        if (System.nanoTime() - deadline >= 0) {
            throw new RecordingException(RecordingErrorCode.AUDIO_STORAGE_UNAVAILABLE);
        }
    }
}
