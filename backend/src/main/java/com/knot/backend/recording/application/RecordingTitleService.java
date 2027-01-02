package com.knot.backend.recording.application;

import com.knot.backend.recording.domain.RecordingErrorCode;
import com.knot.backend.recording.domain.RecordingException;
import com.knot.backend.recording.domain.model.RecordingTitle;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class RecordingTitleService {
    private final RecordingAccess access;
    private final RecentRecordingQuery recordings;
    private final RecordingCustomTitles titles;

    // 녹음 문서를 열 수 있는 녹음이면 처리 결과와 관계없이 현재 멤버 누구나 고친다.
    @Transactional
    public String rename(
            long workspaceId,
            long memberId,
            long recordingId,
            String title
    ) {
        access.loadWorkspaceRecordingForUpdate(
                workspaceId,
                memberId,
                recordingId
        );
        if (!recordings.contains(
                workspaceId,
                recordingId
        )) {
            throw new RecordingException(RecordingErrorCode.RECORDING_NOT_FOUND);
        }
        String edited = RecordingTitle.edit(title);
        titles.save(
                recordingId,
                edited
        );
        return edited;
    }
}
