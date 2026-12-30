package com.knot.backend.recording.domain.model;

import com.knot.backend.recording.domain.RecordingErrorCode;
import com.knot.backend.recording.domain.RecordingException;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import lombok.Getter;

@Getter
@Entity
@Table(name = "recording_file_uploads")
public class RecordingFileUpload {
    public static final long MAX_CONTENT_LENGTH = 500L * 1024 * 1024;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "workspace_id", nullable = false, updatable = false)
    private long workspaceId;

    @Column(name = "member_id", nullable = false, updatable = false)
    private long memberId;

    @Column(name = "request_id", nullable = false, updatable = false)
    private UUID requestId;

    @Column(name = "recording_id", nullable = false, updatable = false)
    private long recordingId;

    @Column(name = "storage_key", nullable = false, updatable = false)
    private String storageKey;

    @Column(name = "content_type", nullable = false, updatable = false)
    private String contentType;

    @Column(name = "content_length", nullable = false, updatable = false)
    private long contentLength;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private RecordingFileUploadStatus status;

    @Enumerated(EnumType.STRING)
    @Column(name = "rejection_code", length = 100)
    private RecordingErrorCode rejectionCode;

    @Column(name = "reserved_at", nullable = false, updatable = false)
    private Instant reservedAt;

    @Column(name = "upload_url_expires_at", nullable = false)
    private Instant uploadUrlExpiresAt;

    @Column(name = "completed_at")
    private Instant completedAt;

    @Column(name = "closed_at")
    private Instant closedAt;

    protected RecordingFileUpload() {}

    public static RecordingFileUpload reserve(
            long workspaceId,
            long memberId,
            UUID requestId,
            long recordingId,
            String contentType,
            long contentLength,
            Instant reservedAt
    ) {
        if (workspaceId <= 0 || memberId <= 0 || requestId == null || recordingId <= 0 || reservedAt == null) {
            throw new RecordingException(RecordingErrorCode.INVALID_RECORDING_DATA);
        }
        validateDeclaration(
                contentType,
                contentLength
        );
        RecordingFileUpload upload = new RecordingFileUpload();
        upload.workspaceId = workspaceId;
        upload.memberId = memberId;
        upload.requestId = requestId;
        upload.recordingId = recordingId;
        upload.storageKey = "recordings/" + recordingId + "/" + UUID.randomUUID();
        upload.contentType = contentType;
        upload.contentLength = contentLength;
        upload.status = RecordingFileUploadStatus.RESERVED;
        upload.reservedAt = reservedAt;
        upload.uploadUrlExpiresAt = reservedAt;
        return upload;
    }

    public static void validateDeclaration(
            String contentType,
            long contentLength
    ) {
        if (!RecordingFileFormat.supports(contentType)) {
            throw new RecordingException(RecordingErrorCode.UNSUPPORTED_AUDIO_FORMAT);
        }
        if (contentLength > MAX_CONTENT_LENGTH) {
            throw new RecordingException(RecordingErrorCode.AUDIO_FILE_TOO_LARGE);
        }
        if (contentLength <= 0) {
            throw new RecordingException(RecordingErrorCode.INVALID_RECORDING_DATA);
        }
    }

    public void validateReissuable(
            long workspaceId,
            String contentType,
            long contentLength
    ) {
        if (this.workspaceId != workspaceId || !this.contentType.equals(contentType)
                || this.contentLength != contentLength) {
            throw new RecordingException(RecordingErrorCode.RECORDING_FILE_UPLOAD_REQUEST_CONFLICT);
        }
        if (isCompleted()) {
            throw new RecordingException(RecordingErrorCode.AUDIO_UPLOAD_ALREADY_COMPLETED);
        }
        if (status != RecordingFileUploadStatus.RESERVED) {
            throw new RecordingException(RecordingErrorCode.RECORDING_FILE_UPLOAD_CLOSED);
        }
    }

    public void recordUrlIssued(Instant expiresAt) {
        if (expiresAt != null && expiresAt.isAfter(uploadUrlExpiresAt)) {
            uploadUrlExpiresAt = expiresAt;
        }
    }

    public boolean isStartedBy(
            long workspaceId,
            long memberId
    ) {
        return this.workspaceId == workspaceId && this.memberId == memberId;
    }

    public boolean isCompleted() {
        return status == RecordingFileUploadStatus.COMPLETED;
    }

    public boolean isReserved() {
        return status == RecordingFileUploadStatus.RESERVED;
    }

    public void validateConfirmable() {
        if (status == RecordingFileUploadStatus.REJECTED) {
            throw new RecordingException(rejectionCode);
        }
        if (!isReserved()) {
            throw new RecordingException(RecordingErrorCode.RECORDING_FILE_UPLOAD_CLOSED);
        }
    }

    public UploadedRecording complete(
            long durationMillis,
            Instant now
    ) {
        validateConfirmable();
        completedAt = notBeforeReservation(now);
        status = RecordingFileUploadStatus.COMPLETED;
        return new UploadedRecording(
                recordingId,
                workspaceId,
                memberId,
                reservedAt,
                completedAt,
                durationMillis
        );
    }

    public void reject(
            RecordingErrorCode code,
            Instant now
    ) {
        validateConfirmable();
        rejectionCode = code;
        close(
                RecordingFileUploadStatus.REJECTED,
                now
        );
    }

    /**
     * @return 이번 요청으로 닫았으면 true, 이미 닫힌 업로드면 false
     */
    public boolean cancel(Instant now) {
        if (isCompleted()) {
            throw new RecordingException(RecordingErrorCode.AUDIO_UPLOAD_ALREADY_COMPLETED);
        }
        if (!isReserved()) {
            return false;
        }
        close(
                RecordingFileUploadStatus.CANCELED,
                now
        );
        return true;
    }

    public boolean expire(
            Instant abandonedBefore,
            Instant now
    ) {
        if (!isReserved() || !uploadUrlExpiresAt.isBefore(abandonedBefore)) {
            return false;
        }
        close(
                RecordingFileUploadStatus.EXPIRED,
                now
        );
        return true;
    }

    private void close(
            RecordingFileUploadStatus closedStatus,
            Instant now
    ) {
        closedAt = notBeforeReservation(now);
        status = closedStatus;
    }

    private Instant notBeforeReservation(Instant now) {
        if (now.isBefore(reservedAt)) {
            return reservedAt;
        }
        return now;
    }
}
