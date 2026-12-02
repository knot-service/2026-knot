package com.knot.backend.admin;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import com.knot.backend.recording.application.RecordingDocumentProcessing;
import com.knot.backend.recording.domain.RecordingErrorCode;
import com.knot.backend.recording.domain.RecordingException;
import com.knot.backend.recording.domain.model.RecordingAudioUpload;
import com.knot.backend.recording.domain.repository.RecordingAudioUploadRepository;
import java.time.Instant;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
class AdminCatalog {
    private final JdbcClient jdbc;
    private final RecordingDocumentProcessing processing;
    private final RecordingAudioUploadRepository uploads;

    record Member(
            long memberId,
            String nickname
    ) {
    }
    record Workspace(
            long workspaceId,
            String name
    ) {
    }
    record Recording(
            long recordingId,
            String title,
            long memberId,
            String nickname,
            long workspaceId,
            String workspaceName,
            Instant startedAt,
            String status
    ) {
    }
    record Document(
            long documentId,
            String title,
            String content
    ) {
    }
    record Summary(
            String status,
            String content
    ) {
    }
    record Detail(
            @JsonUnwrapped Recording recording,
            String documentStatus,
            List<Document> documents,
            Summary summary,
            String audioStatus
    ) {
    }
    record Page<T>(
            List<T> items,
            boolean hasNext
    ) {
    }

    private static final String RECORDINGS = """
            SELECT s.id AS recording_id, t.title, m.id AS member_id, m.nickname, w.id AS workspace_id,
                   w.name AS workspace_name, s.started_at, s.status
            FROM recording_sessions s
            JOIN workspaces w ON w.id = s.workspace_id AND w.deleted_at IS NULL AND s.status <> 'DISCARDED'
            JOIN members m ON m.id = s.member_id
            LEFT JOIN recording_title_generations t ON t.recording_id = s.id AND t.status = 'SUCCEEDED'
            """;

    private <T> Page<T> page(
            JdbcClient.StatementSpec query,
            Class<T> type,
            int page,
            int size
    ) {
        if (page < 0 || size < 1 || size > 100) {
            throw AdminError.INVALID_ADMIN_QUERY.exception();
        }
        List<T> rows = query.param(
                "limit",
                size + 1
        )
                .param(
                        "offset",
                        (long) page * size
                )
                .query(type)
                .list();
        return new Page<>(
                rows.subList(
                        0,
                        Math.min(
                                size,
                                rows.size()
                        )
                ),
                rows.size() > size
        );
    }

    Page<Member> members(
            int page,
            int size
    ) {
        return page(
                jdbc.sql("""
                        SELECT id AS member_id, nickname FROM members WHERE deleted_at IS NULL
                        ORDER BY nickname, id LIMIT :limit OFFSET :offset
                        """),
                Member.class,
                page,
                size
        );
    }

    Page<Workspace> workspaces(
            Long memberId,
            int page,
            int size
    ) {
        validateFilter(memberId);
        String membership = memberId == null ? "" : """
                 AND EXISTS (SELECT 1 FROM workspace_members wm WHERE wm.workspace_id = w.id
                             AND wm.member_id = :memberId AND wm.left_at IS NULL)
                """;
        var query = jdbc.sql(
                "SELECT w.id AS workspace_id, w.name FROM workspaces w WHERE w.deleted_at IS NULL " + membership
                        + " ORDER BY w.name, w.id LIMIT :limit OFFSET :offset"
        );
        if (memberId != null) {
            query = query.param(
                    "memberId",
                    memberId
            );
        }
        return page(
                query,
                Workspace.class,
                page,
                size
        );
    }

    Page<Recording> recordings(
            Long memberId,
            Long workspaceId,
            int page,
            int size
    ) {
        validateFilter(memberId);
        validateFilter(workspaceId);
        if (memberId != null && workspaceId != null) {
            throw AdminError.INVALID_ADMIN_QUERY.exception();
        }
        String filter = "";
        Long id = null;
        if (memberId != null) {
            filter = " WHERE s.member_id = :id";
            id = memberId;
        } else if (workspaceId != null) {
            filter = " WHERE s.workspace_id = :id";
            id = workspaceId;
        }
        var query = jdbc
                .sql(RECORDINGS + filter + " ORDER BY s.started_at DESC, s.id DESC LIMIT :limit OFFSET :offset");
        if (id != null) {
            query = query.param(
                    "id",
                    id
            );
        }
        return page(
                query,
                Recording.class,
                page,
                size
        );
    }

    private void validateFilter(Long id) {
        if (id != null && id <= 0) {
            throw AdminError.INVALID_ADMIN_QUERY.exception();
        }
    }

    private Recording recording(long id) {
        return jdbc.sql(RECORDINGS + " WHERE s.id = :id")
                .param(
                        "id",
                        id
                )
                .query(Recording.class)
                .optional()
                .orElseThrow(() -> new RecordingException(RecordingErrorCode.RECORDING_NOT_FOUND));
    }

    Detail detail(long id) {
        Recording row = recording(id);
        var docs = jdbc.sql("""
                SELECT id AS document_id, title, content FROM documents
                WHERE recording_session_id = :id ORDER BY created_at, id
                """)
                .param(
                        "id",
                        id
                )
                .query(Document.class)
                .list();
        var summary = jdbc.sql("SELECT status, content FROM recording_meeting_summaries WHERE recording_id = :id")
                .param(
                        "id",
                        id
                )
                .query(Summary.class)
                .optional();
        String audioStatus = uploads.findByRecordingId(id)
                .filter(RecordingAudioUpload::isCompleted)
                .map(upload -> upload.isPlayable() ? "AVAILABLE" : "NO_AUDIO")
                .orElseGet(() -> pendingAudioStatus(id));
        return new Detail(
                row,
                processing.find(
                        row.workspaceId(),
                        id
                )
                        .status()
                        .name(),
                docs,
                summary.orElse(null),
                audioStatus
        );
    }

    private String pendingAudioStatus(long id) {
        boolean unavailable = jdbc.sql("""
                SELECT EXISTS (SELECT 1 FROM recording_audio_finalizations
                               WHERE recording_id = :id AND status IN ('FAILED','DISCARDED'))
                """)
                .param(
                        "id",
                        id
                )
                .query(Boolean.class)
                .single();
        return unavailable ? "NO_AUDIO" : "PREPARING";
    }

    RecordingAudioUpload audio(long id) {
        recording(id);
        return uploads.findByRecordingId(id)
                .filter(RecordingAudioUpload::isPlayable)
                .orElseThrow(AdminError.AUDIO_NOT_AVAILABLE::exception);
    }
}
