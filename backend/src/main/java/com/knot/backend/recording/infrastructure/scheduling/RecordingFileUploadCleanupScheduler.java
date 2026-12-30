package com.knot.backend.recording.infrastructure.scheduling;

import com.knot.backend.global.config.RetentionCleanupProperties;
import com.knot.backend.global.logging.ServerErrorLogger;
import com.knot.backend.recording.application.RecordingFileUploadDiscardService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * 탭을 닫아 취소 요청을 보내지 못한 업로드를 버린다. 파일 삭제는 RetentionCleanupScheduler가 이어서 한다.
 */
@Slf4j
@Component
@RequiredArgsConstructor
@ConditionalOnProperty(prefix = "knot.retention", name = "enabled", havingValue = "true")
public class RecordingFileUploadCleanupScheduler {
    private final RecordingFileUploadDiscardService recordingFileUploadDiscardService;
    private final RetentionCleanupProperties properties;

    @Scheduled(fixedDelayString = "${knot.retention.poll-interval:1m}")
    public void discardAbandoned() {
        try {
            recordingFileUploadDiscardService.findAbandonedIds(properties.getCandidateLimit())
                    .forEach(this::discard);
        } catch (RuntimeException exception) {
            ServerErrorLogger.record(
                    log,
                    "Abandoned recording file upload lookup failed",
                    exception
            );
        }
    }

    private void discard(long uploadId) {
        try {
            recordingFileUploadDiscardService.discardAbandoned(uploadId);
        } catch (RuntimeException exception) {
            ServerErrorLogger.record(
                    log,
                    "Abandoned recording file upload deferred uploadId=" + uploadId,
                    exception
            );
        }
    }
}
