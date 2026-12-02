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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@Tag("acceptance")
@ActiveProfiles("dev")
@IsolatedPostgresTest
@TestApplicationProperties
@SpringBootTest
@AutoConfigureMockMvc
class AdminAccessAcceptanceTest {
    @Autowired
    MockMvc mvc;
    @Autowired
    AuthTokenProvider tokens;
    @Autowired
    JdbcClient jdbc;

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
