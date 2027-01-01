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
            String nickname,
            long recordingCount,
            long workspaceCount,
            Instant latestRecordingSavedAt
    ) {
    }
    record Workspace(
            long workspaceId,
            String name,
            long memberCount,
            Instant latestRecordingSavedAt
    ) {
    }
    record WorkspaceMember(
            long memberId,
            String nickname,
            String role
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

    private static final String VISIBLE_RECORDINGS = """
            FROM recording_sessions s
            JOIN workspaces w ON w.id = s.workspace_id AND w.deleted_at IS NULL AND s.status <> 'DISCARDED'
            """;

    private static final String SAVED_AUDIO = """
            LEFT JOIN recording_audio_uploads a ON a.recording_id = s.id AND a.status = 'COMPLETED'
            """;

    private static final String ACTIVE_MEMBERSHIPS = """
            SELECT wm.workspace_id, wm.member_id, m.nickname, wm.role
            FROM workspace_members wm
            JOIN members m ON m.id = wm.member_id AND m.deleted_at IS NULL
            JOIN workspaces w ON w.id = wm.workspace_id AND w.deleted_at IS NULL
            WHERE wm.left_at IS NULL
            """;

    private static final String WORKSPACES = """
            WITH active_memberships AS (%s)
            SELECT w.id AS workspace_id, w.name, COALESCE(member_counts.member_count, 0) AS member_count,
                   recording_stats.latest_recording_saved_at
            FROM workspaces w
            LEFT JOIN (
                SELECT workspace_id, COUNT(*) AS member_count FROM active_memberships GROUP BY workspace_id
            ) member_counts ON member_counts.workspace_id = w.id
            LEFT JOIN (
                SELECT s.workspace_id, MAX(a.completed_at) AS latest_recording_saved_at
                %s %s GROUP BY s.workspace_id
            ) recording_stats ON recording_stats.workspace_id = w.id
            WHERE w.deleted_at IS NULL
            """.formatted(
            ACTIVE_MEMBERSHIPS,
            VISIBLE_RECORDINGS,
            SAVED_AUDIO
    );

    private static final String RECORDINGS = """
            SELECT s.id AS recording_id, COALESCE(c.title, t.title) AS title, m.id AS member_id, m.nickname, w.id AS workspace_id,
                   w.name AS workspace_name, s.started_at, s.status
            %s
            JOIN members m ON m.id = s.member_id
            LEFT JOIN recording_title_generations t ON t.recording_id = s.id AND t.status = 'SUCCEEDED'
            LEFT JOIN recording_custom_titles c ON c.recording_id = s.id
            """
            .formatted(VISIBLE_RECORDINGS);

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
            String sort,
            String direction,
            int page,
            int size
    ) {
        String sortColumn = switch (sort) {
            case "name" -> "m.nickname";
            case "recordingCount" -> "recording_count";
            case "workspaceCount" -> "workspace_count";
            case "recentRecording" -> "latest_recording_saved_at";
            default -> throw AdminError.INVALID_ADMIN_QUERY.exception();
        };
        String order = switch (direction) {
            case "asc" -> "ASC";
            case "desc" -> "DESC";
            default -> throw AdminError.INVALID_ADMIN_QUERY.exception();
        };
        return page(
                jdbc.sql(
                        """
                                SELECT m.id AS member_id, m.nickname,
                                       COALESCE(recording_stats.recording_count, 0) AS recording_count,
                                       COALESCE(workspace_counts.workspace_count, 0) AS workspace_count,
                                       recording_stats.latest_recording_saved_at
                                FROM members m
                                LEFT JOIN (
                                    SELECT s.member_id, COUNT(*) AS recording_count, MAX(a.completed_at) AS latest_recording_saved_at
                                    %s %s GROUP BY s.member_id
                                ) recording_stats ON recording_stats.member_id = m.id
                                LEFT JOIN (
                                    SELECT member_id, COUNT(*) AS workspace_count FROM (%s) active_memberships GROUP BY member_id
                                ) workspace_counts ON workspace_counts.member_id = m.id
                                WHERE m.deleted_at IS NULL
                                ORDER BY %s %s NULLS LAST, m.id LIMIT :limit OFFSET :offset
                                """
                                .formatted(
                                        VISIBLE_RECORDINGS,
                                        SAVED_AUDIO,
                                        ACTIVE_MEMBERSHIPS,
                                        sortColumn,
                                        order
                                )
                ),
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
                 AND EXISTS (SELECT 1 FROM active_memberships am WHERE am.workspace_id = w.id
                             AND am.member_id = :memberId)
                """;
        var query = jdbc.sql(WORKSPACES + membership + " ORDER BY w.name, w.id LIMIT :limit OFFSET :offset");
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

    Workspace workspace(long workspaceId) {
        validateFilter(workspaceId);
        return jdbc.sql(WORKSPACES + " AND w.id = :workspaceId")
                .param(
                        "workspaceId",
                        workspaceId
                )
                .query(Workspace.class)
                .optional()
                .orElseThrow(AdminError.WORKSPACE_NOT_FOUND::exception);
    }

    Page<WorkspaceMember> workspaceMembers(
            long workspaceId,
            int page,
            int size
    ) {
        validateFilter(workspaceId);
        boolean exists = jdbc
                .sql("SELECT EXISTS (SELECT 1 FROM workspaces WHERE id = :workspaceId AND deleted_at IS NULL)")
                .param(
                        "workspaceId",
                        workspaceId
                )
                .query(Boolean.class)
                .single();
        if (!exists) {
            throw AdminError.WORKSPACE_NOT_FOUND.exception();
        }
        return page(
                jdbc.sql("""
                        SELECT member_id, nickname, role FROM (%s) active_memberships
                        WHERE workspace_id = :workspaceId
                        ORDER BY (role = 'OWNER') DESC, nickname, member_id LIMIT :limit OFFSET :offset
                        """.formatted(ACTIVE_MEMBERSHIPS))
                        .param(
                                "workspaceId",
                                workspaceId
                        ),
                WorkspaceMember.class,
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
