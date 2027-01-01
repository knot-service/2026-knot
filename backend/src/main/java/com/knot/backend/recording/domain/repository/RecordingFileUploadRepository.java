package com.knot.backend.recording.domain.repository;

import com.knot.backend.recording.domain.model.RecordingFileUpload;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface RecordingFileUploadRepository {

    long reserveRecordingId();

    RecordingFileUpload save(RecordingFileUpload recordingFileUpload);

    Optional<RecordingFileUpload> findByMemberIdAndRequestIdForUpdate(
            long memberId,
            UUID requestId
    );

    Optional<RecordingFileUpload> findByIdForUpdate(long uploadId);

    List<RecordingFileUpload> findAllReservedForUpdate(
            long workspaceId,
            long memberId
    );

    List<Long> findAbandonedIds(
            Instant abandonedBefore,
            int limit
    );
}
