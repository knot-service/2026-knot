package com.knot.backend.recording.application;

import com.knot.backend.recording.domain.model.RecordingFileUpload;
import com.knot.backend.recording.domain.repository.RecordingAudioCleanupRepository;
import com.knot.backend.recording.domain.repository.RecordingFileUploadRepository;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * 녹음이 되지 못한 업로드의 저장 파일을 기존 오디오 정리 작업에 맡긴다.
 */
@Service
@RequiredArgsConstructor
public class RecordingFileUploadDiscardService {
    // 실패한 파일을 화면에 둔 채 나중에 다시 시도할 수 있어 마지막 업로드 주소가 만료되고 하루가 지난 뒤에 버린다.
    private static final Duration ABANDONMENT_GRACE = Duration.ofDays(1);

    private final RecordingFileUploadRepository recordingFileUploadRepository;
    private final RecordingAudioCleanupRepository recordingAudioCleanupRepository;
    private final RecordingAudioCleanupStateService recordingAudioCleanupStateService;
    private final Clock clock;

    @Transactional(propagation = Propagation.MANDATORY)
    public void discardFile(
            RecordingFileUpload closed,
            Instant now
    ) {
        recordingFileUploadRepository.save(closed);
        recordingAudioCleanupRepository.track(
                closed.getRecordingId(),
                now
        );
        recordingAudioCleanupStateService.schedule(closed.getRecordingId());
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void discardAfterDeparture(
            long workspaceId,
            long memberId,
            Instant leftAt
    ) {
        for (RecordingFileUpload upload : recordingFileUploadRepository.findAllReservedForUpdate(
                workspaceId,
                memberId
        )) {
            upload.cancel(leftAt);
            discardFile(
                    upload,
                    leftAt
            );
        }
    }

    @Transactional(readOnly = true)
    public List<Long> findAbandonedIds(int limit) {
        return recordingFileUploadRepository.findAbandonedIds(
                now().minus(ABANDONMENT_GRACE),
                limit
        );
    }

    @Transactional
    public void discardAbandoned(long uploadId) {
        Instant now = now();
        recordingFileUploadRepository.findByIdForUpdate(uploadId)
                .filter(
                        upload -> upload.expire(
                                now.minus(ABANDONMENT_GRACE),
                                now
                        )
                )
                .ifPresent(
                        upload -> discardFile(
                                upload,
                                now
                        )
                );
    }

    private Instant now() {
        return clock.instant()
                .truncatedTo(ChronoUnit.MICROS);
    }
}
