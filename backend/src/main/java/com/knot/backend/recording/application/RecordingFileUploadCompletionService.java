package com.knot.backend.recording.application;

import com.knot.backend.recording.application.dto.result.RecordingFileUploadCompletionResult;
import com.knot.backend.recording.application.dto.result.RecordingFileUploadConfirmation;
import com.knot.backend.recording.application.dto.result.RecordingFileUploadTarget;
import com.knot.backend.recording.domain.RecordingErrorCode;
import com.knot.backend.recording.domain.RecordingException;
import com.knot.backend.recording.domain.model.RecordingFileInspection;
import com.knot.backend.recording.domain.model.RecordingFileUpload;
import com.knot.backend.recording.domain.model.StoredAudioObject;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/**
 * 저장소 확인은 오래 걸릴 수 있어 트랜잭션 밖에서 하고, 결과 확정만 트랜잭션으로 묶는다.
 */
@Service
@RequiredArgsConstructor
public class RecordingFileUploadCompletionService {
    private final RecordingFileUploadService recordingFileUploadService;
    private final RecordingAudioStorage recordingAudioStorage;
    private final RecordingFileInspector recordingFileInspector;
    private final RecordingTranscriptionService recordingTranscriptionService;

    public RecordingFileUploadCompletionResult complete(
            long workspaceId,
            long memberId,
            long uploadId
    ) {
        Optional<RecordingFileUploadTarget> target = recordingFileUploadService.findTargetToConfirm(
                workspaceId,
                memberId,
                uploadId
        );
        RecordingFileUploadConfirmation confirmation = target.map(
                found -> inspectAndConfirm(
                        workspaceId,
                        memberId,
                        uploadId,
                        found
                )
        )
                .orElseGet(
                        () -> recordingFileUploadService.findCompleted(
                                workspaceId,
                                memberId,
                                uploadId
                        )
                );
        RecordingFileUploadCompletionResult result = confirmation.resultOrThrow();
        recordingTranscriptionService.dispatch();
        return result;
    }

    private RecordingFileUploadConfirmation inspectAndConfirm(
            long workspaceId,
            long memberId,
            long uploadId,
            RecordingFileUploadTarget target
    ) {
        StoredAudioObject storedObject = recordingAudioStorage.findStoredObject(target.storageKey());
        RecordingLog.Scope trace = RecordingLog.begin(
                "recording.file_upload.inspect",
                workspaceId,
                null,
                uploadId,
                null
        );
        RecordingFileInspection inspection = trace.call(() -> {
            RecordingFileInspection inspected = inspect(
                    target,
                    storedObject
            );
            trace.outcome(inspectionOutcome(inspected));
            return inspected;
        });
        return recordingFileUploadService.confirm(
                workspaceId,
                memberId,
                uploadId,
                storedObject,
                inspection
        );
    }

    private RecordingFileInspection inspect(
            RecordingFileUploadTarget target,
            StoredAudioObject storedObject
    ) {
        if (storedObject.exists() && storedObject.contentLength() > RecordingFileUpload.MAX_CONTENT_LENGTH) {
            return RecordingFileInspection.rejected(RecordingErrorCode.AUDIO_FILE_TOO_LARGE);
        }
        if (!target.matches(storedObject)) {
            throw new RecordingException(RecordingErrorCode.AUDIO_UPLOAD_NOT_COMPLETED);
        }
        return recordingFileInspector.inspect(
                target.storageKey(),
                storedObject
        );
    }

    private String inspectionOutcome(RecordingFileInspection inspection) {
        if (inspection.isRejected()) {
            return "rejected";
        }
        return "accepted";
    }
}
