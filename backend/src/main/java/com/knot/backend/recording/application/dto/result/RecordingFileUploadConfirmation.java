package com.knot.backend.recording.application.dto.result;

import com.knot.backend.recording.domain.RecordingErrorCode;
import com.knot.backend.recording.domain.RecordingException;
import com.knot.backend.recording.domain.model.RecordingFileUpload;

/**
 * 거절도 커밋해야 하므로 트랜잭션 안에서 예외로 알리지 않고 값으로 돌려준다.
 */
public record RecordingFileUploadConfirmation(
        RecordingFileUploadCompletionResult result,
        RecordingErrorCode rejectionCode
) {

    public static RecordingFileUploadConfirmation completed(RecordingFileUpload upload) {
        return new RecordingFileUploadConfirmation(
                RecordingFileUploadCompletionResult.from(upload),
                null
        );
    }

    public static RecordingFileUploadConfirmation rejected(RecordingErrorCode rejectionCode) {
        return new RecordingFileUploadConfirmation(
                null,
                rejectionCode
        );
    }

    public RecordingFileUploadCompletionResult resultOrThrow() {
        if (rejectionCode != null) {
            throw new RecordingException(rejectionCode);
        }
        return result;
    }
}
