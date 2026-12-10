package com.knot.backend.admin;

import com.knot.backend.auth.domain.AuthTokenProvider;
import com.knot.backend.auth.domain.model.AuthenticatedMember;
import com.knot.backend.testsupport.IsolatedPostgresTest;
import com.knot.backend.testsupport.TestApplicationProperties;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@Tag("acceptance")
@ActiveProfiles("dev")
@IsolatedPostgresTest
@TestApplicationProperties
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class AdminAccessAcceptanceTest {
    @Autowired
    MockMvc mvc;
    @Autowired
    AuthTokenProvider tokens;
    @Autowired
    JdbcClient jdbc;

    @Test
    void listsSavedRecordingStatsAndCurrentWorkspaceRoles() throws Exception {
        long alpha = member("Alpha");
        long beta = member("Beta");
        long charlie = member("Charlie");
        long workspace = workspace("개발");
        long deletedWorkspace = workspace("삭제된 워크스페이스");
        long emptyWorkspace = workspace("빈 워크스페이스");
        jdbc.sql("UPDATE workspaces SET deleted_at = now() WHERE id = ?")
                .param(deletedWorkspace)
                .update();
        jdbc.sql("""
                INSERT INTO workspace_members(workspace_id,member_id,role,joined_at,left_at) VALUES
                    (?,?,'OWNER',now(),NULL), (?,?,'MEMBER',now(),NULL), (?,?,'MEMBER',now(),now()),
                    (?,?,'OWNER',now(),NULL)
                """)
                .params(
                        workspace,
                        beta,
                        workspace,
                        alpha,
                        workspace,
                        charlie,
                        deletedWorkspace,
                        alpha
                )
                .update();
        recording(
                workspace,
                alpha,
                "ENDED",
                "2026-12-08T01:00:00Z",
                "2026-12-08T03:00:00Z"
        );
        recording(
                workspace,
                alpha,
                "ENDED",
                "2026-12-08T02:20:00Z",
                null
        );
        recording(
                workspace,
                beta,
                "ENDED",
                "2026-12-08T00:00:00Z",
                "2026-12-08T04:00:00Z"
        );
        recording(
                workspace,
                charlie,
                "DISCARDED",
                "2026-12-08T06:00:00Z",
                "2026-12-08T07:00:00Z"
        );
        recording(
                deletedWorkspace,
                alpha,
                "ENDED",
                "2026-12-08T06:00:00Z",
                "2026-12-08T07:00:00Z"
        );

        jdbc.sql("INSERT INTO admin_members(member_id) VALUES (?)")
                .param(alpha)
                .update();
        jdbc.sql("INSERT INTO oauth_identities(provider,provider_user_id,member_id) VALUES ('GITHUB','admin-list',?)")
                .param(alpha)
                .update();
        Cookie cookie = new Cookie(
                "KNOT_ACCESS_TOKEN",
                tokens.issue(
                        AuthenticatedMember.of(
                                alpha,
                                "Alpha",
                                null
                        )
                )
        );
        String base = "/api/v1/admin";
        mvc.perform(get(base + "/members").cookie(cookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].memberId").value(alpha))
                .andExpect(jsonPath("$.items[0].recordingCount").value(2))
                .andExpect(jsonPath("$.items[0].workspaceCount").value(1))
                .andExpect(jsonPath("$.items[0].latestRecordingSavedAt").value("2026-12-08T03:00:00Z"))
                .andExpect(jsonPath("$.items[2].recordingCount").value(0))
                .andExpect(jsonPath("$.items[2].workspaceCount").value(0));
        mvc.perform(get(base + "/members?sort=name&direction=desc&size=1").cookie(cookie))
                .andExpect(jsonPath("$.items[0].memberId").value(charlie))
                .andExpect(jsonPath("$.hasNext").value(true));
        mvc.perform(get(base + "/members?sort=recentRecording&direction=asc&size=1&page=0").cookie(cookie))
                .andExpect(jsonPath("$.items[0].memberId").value(alpha));
        mvc.perform(get(base + "/members?sort=recentRecording&direction=desc&size=1&page=1").cookie(cookie))
                .andExpect(jsonPath("$.items[0].memberId").value(alpha));
        mvc.perform(get(base + "/members?sort=recentRecording&direction=desc").cookie(cookie))
                .andExpect(jsonPath("$.items[0].memberId").value(beta))
                .andExpect(jsonPath("$.items[2].memberId").value(charlie));
        mvc.perform(get(base + "/members?sort=recordingCount&direction=desc&size=1&page=1").cookie(cookie))
                .andExpect(jsonPath("$.items[0].memberId").value(beta));
        mvc.perform(get(base + "/members?sort=recordingCount&direction=asc&size=1").cookie(cookie))
                .andExpect(jsonPath("$.items[0].memberId").value(charlie));
        mvc.perform(get(base + "/members?sort=workspaceCount&direction=desc&size=1&page=1").cookie(cookie))
                .andExpect(jsonPath("$.items[0].memberId").value(beta));
        mvc.perform(get(base + "/members?sort=workspaceCount&direction=asc&size=1").cookie(cookie))
                .andExpect(jsonPath("$.items[0].memberId").value(charlie));
        mvc.perform(get(base + "/members?sort=invalid").cookie(cookie))
                .andExpect(status().isBadRequest());
        mvc.perform(get(base + "/members?direction=invalid").cookie(cookie))
                .andExpect(status().isBadRequest());

        mvc.perform(get(base + "/workspaces").cookie(cookie))
                .andExpect(jsonPath("$.items.length()").value(2))
                .andExpect(jsonPath("$.items[0].workspaceId").value(workspace))
                .andExpect(jsonPath("$.items[0].memberCount").value(2))
                .andExpect(jsonPath("$.items[0].latestRecordingSavedAt").value("2026-12-08T04:00:00Z"))
                .andExpect(jsonPath("$.items[1].memberCount").value(0));
        mvc.perform(get(base + "/workspaces?memberId=" + charlie).cookie(cookie))
                .andExpect(jsonPath("$.items").isEmpty());
        mvc.perform(get(base + "/workspaces/" + workspace).cookie(cookie))
                .andExpect(jsonPath("$.name").value("개발"));
        mvc.perform(get(base + "/workspaces/" + workspace + "/members").cookie(cookie))
                .andExpect(jsonPath("$.items.length()").value(2))
                .andExpect(jsonPath("$.items[0].memberId").value(beta))
                .andExpect(jsonPath("$.items[0].role").value("OWNER"))
                .andExpect(jsonPath("$.items[1].role").value("MEMBER"));
        mvc.perform(get(base + "/workspaces/" + workspace + "/members"))
                .andExpect(status().isUnauthorized());
        mvc.perform(get(base + "/workspaces/" + emptyWorkspace + "/members").cookie(cookie))
                .andExpect(jsonPath("$.items").isEmpty());
        mvc.perform(get(base + "/workspaces/" + deletedWorkspace + "/members").cookie(cookie))
                .andExpect(status().isNotFound());
    }

    private long member(String nickname) {
        return jdbc.sql("INSERT INTO members(nickname) VALUES (?) RETURNING id")
                .param(nickname)
                .query(Long.class)
                .single();
    }

    private long workspace(String name) {
        return jdbc.sql("INSERT INTO workspaces(name,created_at) VALUES (?,now()) RETURNING id")
                .param(name)
                .query(Long.class)
                .single();
    }

    private void recording(
            long workspace,
            long member,
            String status,
            String startedAt,
            String savedAt
    ) {
        long recording = jdbc
                .sql(
                        """
                                INSERT INTO recording_sessions(workspace_id,member_id,request_id,tab_id,control_token_hash,status,
                                    started_at,last_seen_at,ended_at)
                                VALUES (?,?,gen_random_uuid(),gen_random_uuid(),repeat('a',64),?,?::timestamptz,?::timestamptz,?::timestamptz)
                                RETURNING id
                                """
                )
                .params(
                        workspace,
                        member,
                        status,
                        startedAt,
                        startedAt,
                        startedAt
                )
                .query(Long.class)
                .single();
        if (savedAt != null) {
            jdbc.sql("""
                    INSERT INTO recording_audio_uploads(recording_id,storage_key,content_type,content_length,status,
                        reserved_at,completed_at,storage_version_id)
                    VALUES (?, ?, 'audio/wav', 100, 'COMPLETED', ?::timestamptz, ?::timestamptz, 'v1')
                    """)
                    .params(
                            recording,
                            "admin-test-" + recording,
                            startedAt,
                            savedAt
                    )
                    .update();
        }
    }

    @Test
    void onlyDesignatedGithubMembersCanReadAndRevocationTakesEffectOnTheNextRangeRequest() throws Exception {
        long member = jdbc.sql("INSERT INTO members(nickname) VALUES ('운영팀') RETURNING id")
                .query(Long.class)
                .single();
        Cookie cookie = new Cookie(
                "KNOT_ACCESS_TOKEN",
                tokens.issue(
                        AuthenticatedMember.of(
                                member,
                                "운영팀",
                                null
                        )
                )
        );
        String base = "/api/v1/admin";
        mvc.perform(get(base + "/members"))
                .andExpect(status().isUnauthorized());
        mvc.perform(get(base + "/members").cookie(cookie))
                .andExpect(status().isForbidden());
        jdbc.sql("INSERT INTO admin_members(member_id) VALUES (?)")
                .param(member)
                .update();
        mvc.perform(get(base + "/members").cookie(cookie))
                .andExpect(status().isForbidden());
        jdbc.sql("INSERT INTO oauth_identities(provider,provider_user_id,member_id) VALUES ('GITHUB','admin-test',?)")
                .param(member)
                .update();
        mvc.perform(get(base + "/members").cookie(cookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].memberId").value(member))
                .andExpect(
                        header().string(
                                "Cache-Control",
                                "private, no-store"
                        )
                );
        mvc.perform(get(base + "/recordings?memberId=1&workspaceId=1").cookie(cookie))
                .andExpect(status().isBadRequest());
        long workspace = jdbc.sql("INSERT INTO workspaces(name,created_at) VALUES ('개발',now()) RETURNING id")
                .query(Long.class)
                .single();
        long author = jdbc.sql("INSERT INTO members(nickname) VALUES ('준호') RETURNING id")
                .query(Long.class)
                .single();
        long recording = jdbc
                .sql(
                        """
                                INSERT INTO recording_sessions(workspace_id,member_id,request_id,tab_id,control_token_hash,status,
                                    started_at,current_interval_started_at,last_seen_at)
                                VALUES (?,?,gen_random_uuid(),gen_random_uuid(),repeat('a',64),'RECORDING',now(),now(),now()) RETURNING id
                                """
                )
                .param(workspace)
                .param(author)
                .query(Long.class)
                .single();
        mvc.perform(
                get(base + "/recordings").param(
                        "memberId",
                        String.valueOf(member)
                )
                        .cookie(cookie)
        )
                .andExpect(jsonPath("$.items").isEmpty());
        mvc.perform(
                get(base + "/recordings").param(
                        "memberId",
                        String.valueOf(author)
                )
                        .cookie(cookie)
        )
                .andExpect(jsonPath("$.items[0].recordingId").value(recording));
        mvc.perform(get(base + "/recordings/" + recording).cookie(cookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recordingId").value(recording))
                .andExpect(jsonPath("$.workspaceId").value(workspace))
                .andExpect(jsonPath("$.documentStatus").value("PROCESSING"));
        jdbc.sql("DELETE FROM admin_members WHERE member_id = ?")
                .param(member)
                .update();
        mvc.perform(
                get(base + "/recordings/23/audio").header(
                        "Range",
                        "bytes=0-63"
                )
                        .cookie(cookie)
        )
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ADMIN_ACCESS_DENIED"));
    }
}
