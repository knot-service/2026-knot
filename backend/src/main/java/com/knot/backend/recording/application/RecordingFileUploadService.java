package com.knot.backend.recording.application;

import com.knot.backend.global.config.TranscriptionProperties;
import com.knot.backend.member.domain.MemberRepository;
import com.knot.backend.recording.application.dto.command.RecordingFileUploadStartCommand;
import com.knot.backend.recording.application.dto.result.PresignedAudioUpload;
import com.knot.backend.recording.application.dto.result.RecordingFileUploadConfirmation;
import com.knot.backend.recording.application.dto.result.RecordingFileUploadStartResult;
import com.knot.backend.recording.application.dto.result.RecordingFileUploadTarget;
import com.knot.backend.recording.domain.RecordingErrorCode;
import com.knot.backend.recording.domain.RecordingException;
import com.knot.backend.recording.domain.model.RecordingAudioUpload;
import com.knot.backend.recording.domain.model.RecordingFileInspection;
import com.knot.backend.recording.domain.model.RecordingFileUpload;
import com.knot.backend.recording.domain.model.StoredAudioObject;
import com.knot.backend.recording.domain.repository.RecordingAudioCleanupRepository;
import com.knot.backend.recording.domain.repository.RecordingAudioUploadRepository;
import com.knot.backend.recording.domain.repository.RecordingFileUploadRepository;
import com.knot.backend.recording.domain.repository.RecordingSessionRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class RecordingFileUploadService {
    private final RecordingAccess recordingAccess;
    private final MemberRepository memberRepository;
    private final RecordingService recordingService;
    private final RecordingFileUploadRepository recordingFileUploadRepository;
    private final RecordingSessionRepository recordingSessionRepository;
    private final RecordingAudioUploadRepository recordingAudioUploadRepository;
    private final RecordingAudioCleanupRepository recordingAudioCleanupRepository;
    private final RecordingFileUploadDiscardService recordingFileUploadDiscardService;
    private final RecordingTranscriptionStateService recordingTranscriptionStateService;
    private final RecordingAudioStorage recordingAudioStorage;
    private final TranscriptionProperties transcriptionProperties;
    private final Clock clock;

    @Transactional
    public RecordingFileUploadStartResult start(
            long workspaceId,
            long memberId,
            RecordingFileUploadStartCommand command
    ) {
        RecordingLog.Scope trace = RecordingLog.begin(
                "recording.file_upload.start",
                workspaceId,
                null,
                null,
                null
        );
        return trace.call(() -> {
            recordingAccess.lockMember(
                    workspaceId,
                    memberId
            );
            RecordingFileUpload.validateDeclaration(
                    command.contentType(),
                    command.contentLength()
            );
            memberRepository.findByIdForUpdate(memberId)
                    .orElseThrow(() -> new RecordingException(RecordingErrorCode.RECORDING_MEMBER_NOT_FOUND));
            Optional<RecordingFileUpload> existing = recordingFileUploadRepository.findByMemberIdAndRequestIdForUpdate(
                    memberId,
                    command.requestId()
            );
            existing.ifPresent(
                    upload -> upload.validateReissuable(
                            workspaceId,
                            command.contentType(),
                            command.contentLength()
                    )
            );
            RecordingFileUpload upload = existing.orElseGet(
                    () -> reserve(
                            workspaceId,
                            memberId,
                            command
                    )
            );
            RecordingFileUploadStartResult result = issueUrl(
                    upload,
                    existing.isEmpty()
            );
            trace.recording(upload.getRecordingId())
                    .upload(result.uploadId())
                    .outcome(startOutcome(result.created()));
            return result;
        });
    }

    /**
     * @return 저장소에서 확인할 파일. 이미 완료된 업로드면 비어 있다
     */
    @Transactional
    public Optional<RecordingFileUploadTarget> findTargetToConfirm(
            long workspaceId,
            long memberId,
            long uploadId
    ) {
        RecordingFileUpload upload = loadOwnedForUpdate(
                workspaceId,
                memberId,
                uploadId
        );
        if (upload.isCompleted()) {
            return Optional.empty();
        }
        upload.validateConfirmable();
        return Optional.of(RecordingFileUploadTarget.from(upload));
    }

    @Transactional
    public RecordingFileUploadConfirmation findCompleted(
            long workspaceId,
            long memberId,
            long uploadId
    ) {
        return RecordingFileUploadConfirmation.completed(
                loadOwnedForUpdate(
                        workspaceId,
                        memberId,
                        uploadId
                )
        );
    }

    @Transactional
    public RecordingFileUploadConfirmation confirm(
            long workspaceId,
            long memberId,
            long uploadId,
            StoredAudioObject storedObject,
            RecordingFileInspection inspection
    ) {
        RecordingLog.Scope trace = RecordingLog.begin(
                "recording.file_upload.confirm",
                workspaceId,
                null,
                uploadId,
                null
        );
        return trace.call(() -> {
            RecordingFileUpload upload = loadOwnedForUpdate(
                    workspaceId,
                    memberId,
                    uploadId
            );
            trace.recording(upload.getRecordingId());
            if (upload.isCompleted()) {
                trace.outcome("replayed");
                return RecordingFileUploadConfirmation.completed(upload);
            }
            upload.validateConfirmable();
            if (inspection.isRejected()) {
                trace.outcome("rejected");
                return reject(
                        upload,
                        inspection.rejectionCode()
                );
            }
            trace.outcome("completed");
            return complete(
                    upload,
                    storedObject,
                    inspection
            );
        });
    }

    @Transactional
    public void cancel(
            long workspaceId,
            long memberId,
            long uploadId
    ) {
        RecordingLog.Scope trace = RecordingLog.begin(
                "recording.file_upload.cancel",
                workspaceId,
                null,
                uploadId,
                null
        );
        trace.call(() -> {
            RecordingFileUpload upload = loadOwnedForUpdate(
                    workspaceId,
                    memberId,
                    uploadId
            );
            Instant now = now();
            trace.recording(upload.getRecordingId())
                    .outcome("replayed");
            if (upload.cancel(now)) {
                recordingFileUploadDiscardService.discardFile(
                        upload,
                        now
                );
                trace.outcome("canceled");
            }
            return null;
        });
    }

    private RecordingFileUpload reserve(
            long workspaceId,
            long memberId,
            RecordingFileUploadStartCommand command
    ) {
        recordingService.releaseActiveRecordings(memberId);
        return RecordingFileUpload.reserve(
                workspaceId,
                memberId,
                command.requestId(),
                recordingFileUploadRepository.reserveRecordingId(),
                command.contentType(),
                command.contentLength(),
                now()
        );
    }

    private RecordingFileUploadStartResult issueUrl(
            RecordingFileUpload upload,
            boolean created
    ) {
        PresignedAudioUpload presigned = recordingAudioStorage.presignUpload(
                upload.getStorageKey(),
                upload.getContentType(),
                upload.getContentLength()
        );
        upload.recordUrlIssued(presigned.expiresAt());
        RecordingFileUpload saved = recordingFileUploadRepository.save(upload);
        return new RecordingFileUploadStartResult(
                saved.getId(),
                presigned.uploadUrl(),
                presigned.expiresAt(),
                created
        );
    }

    private RecordingFileUploadConfirmation reject(
            RecordingFileUpload upload,
            RecordingErrorCode rejectionCode
    ) {
        Instant now = now();
        upload.reject(
                rejectionCode,
                now
        );
        recordingFileUploadDiscardService.discardFile(
                upload,
                now
        );
        return RecordingFileUploadConfirmation.rejected(rejectionCode);
    }

    private RecordingFileUploadConfirmation complete(
            RecordingFileUpload upload,
            StoredAudioObject storedObject,
            RecordingFileInspection inspection
    ) {
        Instant now = now();
        recordingSessionRepository.createFromUploadedFile(
                upload.complete(
                        inspection.durationMillis(),
                        now
                )
        );
        recordingFileUploadRepository.save(upload);
        recordingAudioUploadRepository.save(
                RecordingAudioUpload.adoptUploadedFile(
                        upload,
                        storedObject.versionId()
                )
        );
        // 워크스페이스가 삭제되면 올린 원본도 지울 수 있게 정리 대상으로 추적한다.
        recordingAudioCleanupRepository.track(
                upload.getRecordingId(),
                now
        );
        if (transcriptionProperties.enabled()) {
            recordingTranscriptionStateService.registerAutomatic(upload.getRecordingId());
        }
        return RecordingFileUploadConfirmation.completed(upload);
    }

    private RecordingFileUpload loadOwnedForUpdate(
            long workspaceId,
            long memberId,
            long uploadId
    ) {
        recordingAccess.lockMember(
                workspaceId,
                memberId
        );
        if (uploadId <= 0) {
            throw new RecordingException(RecordingErrorCode.INVALID_RECORDING_DATA);
        }
        return recordingFileUploadRepository.findByIdForUpdate(uploadId)
                .filter(
                        upload -> upload.isStartedBy(
                                workspaceId,
                                memberId
                        )
                )
                .orElseThrow(() -> new RecordingException(RecordingErrorCode.AUDIO_UPLOAD_NOT_FOUND));
    }

    private String startOutcome(boolean created) {
        if (created) {
            return "issued";
        }
        return "reissued";
    }

    private Instant now() {
        return clock.instant()
                .truncatedTo(ChronoUnit.MICROS);
    }
}
