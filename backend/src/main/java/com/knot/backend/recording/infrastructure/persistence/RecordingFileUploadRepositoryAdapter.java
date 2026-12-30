package com.knot.backend.recording.infrastructure.persistence;

import com.knot.backend.recording.domain.model.RecordingFileUpload;
import com.knot.backend.recording.domain.model.RecordingFileUploadStatus;
import com.knot.backend.recording.domain.repository.RecordingFileUploadRepository;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class RecordingFileUploadRepositoryAdapter implements RecordingFileUploadRepository {
    private final RecordingFileUploadJpaRepository recordingFileUploadJpaRepository;

    @Override
    public long reserveRecordingId() {
        return recordingFileUploadJpaRepository.nextRecordingId();
    }

    @Override
    public RecordingFileUpload save(RecordingFileUpload recordingFileUpload) {
        return recordingFileUploadJpaRepository.saveAndFlush(recordingFileUpload);
    }

    @Override
    public Optional<RecordingFileUpload> findByMemberIdAndRequestIdForUpdate(
            long memberId,
            UUID requestId
    ) {
        return recordingFileUploadJpaRepository.findWithLockByMemberIdAndRequestId(
                memberId,
                requestId
        );
    }

    @Override
    public Optional<RecordingFileUpload> findByIdForUpdate(long uploadId) {
        return recordingFileUploadJpaRepository.findWithLockById(uploadId);
    }

    @Override
    public List<RecordingFileUpload> findAllReservedForUpdate(
            long workspaceId,
            long memberId
    ) {
        return recordingFileUploadJpaRepository.findAllByWorkspaceIdAndMemberIdAndStatusOrderByIdAsc(
                workspaceId,
                memberId,
                RecordingFileUploadStatus.RESERVED
        );
    }

    @Override
    public List<Long> findAbandonedIds(
            Instant abandonedBefore,
            int limit
    ) {
        return recordingFileUploadJpaRepository.findAbandonedIds(
                abandonedBefore,
                limit
        );
    }
}
