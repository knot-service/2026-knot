package com.knot.backend.recording.infrastructure.persistence;

import com.knot.backend.recording.domain.model.RecordingFileUpload;
import com.knot.backend.recording.domain.model.RecordingFileUploadStatus;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

interface RecordingFileUploadJpaRepository extends JpaRepository<RecordingFileUpload, Long> {

    @Query(value = "SELECT nextval(pg_get_serial_sequence('recording_sessions', 'id'))", nativeQuery = true)
    long nextRecordingId();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<RecordingFileUpload> findWithLockByMemberIdAndRequestId(
            long memberId,
            UUID requestId
    );

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<RecordingFileUpload> findWithLockById(long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    List<RecordingFileUpload> findAllByWorkspaceIdAndMemberIdAndStatusOrderByIdAsc(
            long workspaceId,
            long memberId,
            RecordingFileUploadStatus status
    );

    @Query(value = """
            SELECT id FROM recording_file_uploads
            WHERE status = 'RESERVED' AND upload_url_expires_at < :abandonedBefore
            ORDER BY upload_url_expires_at, id
            LIMIT :limit
            """, nativeQuery = true)
    List<Long> findAbandonedIds(
            Instant abandonedBefore,
            int limit
    );
}
