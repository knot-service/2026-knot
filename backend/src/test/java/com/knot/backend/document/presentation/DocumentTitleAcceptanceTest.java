package com.knot.backend.document.presentation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.knot.backend.auth.domain.AuthTokenProvider;
import com.knot.backend.auth.domain.model.AuthenticatedMember;
import com.knot.backend.document.DocumentFixtures;
import com.knot.backend.testsupport.RecordingHistoryFixture;
import com.knot.backend.testsupport.TestApplicationProperties;
import com.knot.backend.testsupport.TestcontainersConfiguration;
import jakarta.servlet.http.Cookie;
import java.time.Instant;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestConstructor;
import org.springframework.test.context.TestConstructor.AutowireMode;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.ResultMatcher;
import org.springframework.test.web.servlet.result.MockMvcResultMatchers;

@Tag("acceptance")
@ActiveProfiles("dev")
@Import(TestcontainersConfiguration.class)
@TestApplicationProperties
@SpringBootTest
@AutoConfigureMockMvc
@TestConstructor(autowireMode = AutowireMode.ALL)
class DocumentTitleAcceptanceTest {
    private static final String BASE = "/api/v1/workspaces/{workspaceId}";
    private static final String PATH = BASE + "/documents/{id}/title";
    private static final Instant STARTED_AT = Instant.parse("2026-10-22T01:30:00Z");

    private final MockMvc mockMvc;
    private final AuthTokenProvider tokens;
    private final JdbcClient jdbc;
    private final RecordingHistoryFixture fixture;
    private long workspaceId;
    private long memberId;
    private long teammateId;
    private long documentId;
    private DocumentFixtures documents;

    DocumentTitleAcceptanceTest(
            MockMvc mockMvc,
            AuthTokenProvider tokens,
            JdbcClient jdbc
    ) {
        this.mockMvc = mockMvc;
        this.tokens = tokens;
        this.jdbc = jdbc;
        this.fixture = new RecordingHistoryFixture(jdbc);
    }

    @BeforeEach
    void setUp() {
        fixture.clear();
        memberId = fixture.member("루덴스");
        teammateId = fixture.member("흑곰");
        workspaceId = fixture.workspace("녹음 팀");
        fixture.join(
                workspaceId,
                memberId
        );
        fixture.join(
                workspaceId,
                teammateId
        );
        long recordingId = fixture.savedRecording(
                workspaceId,
                teammateId,
                STARTED_AT
        );
        documentId = fixture.document(
                fixture.batch(
                        recordingId,
                        "TOPICS_REGISTERED",
                        "SUCCEEDED"
                ),
                "AI 문서 제목",
                "한 줄 요약",
                STARTED_AT
        );
        documents = new DocumentFixtures(jdbc);
        documents.target(
                documentId,
                memberId,
                STARTED_AT
        );
        documents.target(
                documentId,
                teammateId,
                null
        );
    }

    @Test
    @DisplayName("제목만 바뀌어 문서 보기·목록·녹음별에 보이고 본문·확인·보관·생성 시각은 그대로다")
    void rename_success_onlyTitle() throws Exception {
        // given
        String before = documents.snapshot();

        // when
        ResultActions result = rename(
                memberId,
                documentId,
                title("  회원\\n  정책  ")
        );

        // then
        result.andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$.documentId").value(documentId))
                .andExpect(jsonPath("$.title").value("회원 정책"));
        assertThat(documents.snapshot()).isEqualTo(
                before.replace(
                        "AI 문서 제목",
                        "회원 정책"
                )
        );
        expectTitle("회원 정책");
        read(
                "/documents",
                workspaceId
        ).andExpect(content("회원 정책"));
        read(
                "/document-recordings",
                workspaceId
        ).andExpect(content("회원 정책"));
    }

    @Test
    @DisplayName("제목을 고친 뒤 마지막 대상이 확인해 보관돼도 고친 제목을 유지한다")
    void rename_success_keptAfterConfirm() throws Exception {
        // given
        rename(
                memberId,
                documentId,
                title("고친 제목")
        ).andExpect(status().isOk());
        Cookie csrf = mockMvc.perform(get("/api/v1/auth/csrf"))
                .andReturn()
                .getResponse()
                .getCookie("XSRF-TOKEN");

        // when
        mockMvc.perform(
                put(
                        BASE + "/documents/{id}/confirmations/me",
                        workspaceId,
                        documentId
                ).cookie(
                        cookie(teammateId),
                        csrf
                )
                        .header(
                                "X-XSRF-TOKEN",
                                csrf.getValue()
                        )
        )
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.documentStatus").value("ARCHIVED"));

        // then
        expectTitle("고친 제목");
    }

    @Test
    @DisplayName("다른 Workspace 경로이거나 없는 문서는 404다")
    void rename_fail_notFound() throws Exception {
        // given
        long ownWorkspaceId = workspaceId;
        workspaceId = fixture.workspace("다른 팀");
        fixture.join(
                workspaceId,
                memberId
        );

        // when & then
        for (long id : new long[]{documentId, Long.MAX_VALUE}) {
            rename(
                    memberId,
                    id,
                    title("새 제목")
            ).andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("DOCUMENT_NOT_FOUND"));
        }
        workspaceId = ownWorkspaceId;
        expectTitle("AI 문서 제목");
    }

    @ParameterizedTest
    @ValueSource(strings = {"{}", "{\"title\":null}", "{\"title\":1}", "{\"title\":\"\"}", "{\"title\":\" \\n \"}",
            "{\"title\":\"가\\u0000나\"}"})
    @DisplayName("비었거나 문자열이 아니거나 제어문자가 든 제목은 400이고 기존 제목을 유지한다")
    void rename_fail_invalidTitle(String body) throws Exception {
        // when & then
        rename(
                memberId,
                documentId,
                body
        ).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_DOCUMENT_TITLE"));
        expectTitle("AI 문서 제목");
    }

    @Test
    @DisplayName("100자는 저장하고 101자는 거절한다")
    void rename_boundary_length() throws Exception {
        // when & then
        rename(
                memberId,
                documentId,
                title("가".repeat(100))
        ).andExpect(status().isOk());
        rename(
                memberId,
                documentId,
                title("나".repeat(101))
        ).andExpect(status().isBadRequest());
        read(
                "/documents/{id}",
                workspaceId,
                documentId
        ).andExpect(jsonPath("$.title").value("가".repeat(100)));
    }

    @Test
    @DisplayName("멤버가 아니면 403, 로그인하지 않으면 401이다")
    void rename_fail_access() throws Exception {
        // given
        long outsiderId = fixture.member("외부인");

        // when & then
        rename(
                outsiderId,
                documentId,
                title("새 제목")
        ).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("WORKSPACE_ACCESS_DENIED"));
        Cookie csrf = mockMvc.perform(get("/api/v1/auth/csrf"))
                .andReturn()
                .getResponse()
                .getCookie("XSRF-TOKEN");
        mockMvc.perform(
                patch(
                        PATH,
                        workspaceId,
                        documentId
                ).cookie(csrf)
                        .header(
                                "X-XSRF-TOKEN",
                                csrf.getValue()
                        )
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(title("새 제목"))
        )
                .andExpect(status().isUnauthorized());
        expectTitle("AI 문서 제목");
    }

    private void expectTitle(String expected) throws Exception {
        read(
                "/documents/{id}",
                workspaceId,
                documentId
        ).andExpect(jsonPath("$.title").value(expected));
    }

    private static ResultMatcher content(String expected) {
        return MockMvcResultMatchers.content()
                .string(containsString(expected));
    }

    private ResultActions rename(
            long requesterId,
            long id,
            String body
    ) throws Exception {
        Cookie csrf = mockMvc.perform(get("/api/v1/auth/csrf"))
                .andReturn()
                .getResponse()
                .getCookie("XSRF-TOKEN");
        return mockMvc.perform(
                patch(
                        PATH,
                        workspaceId,
                        id
                ).cookie(
                        cookie(requesterId),
                        csrf
                )
                        .header(
                                "X-XSRF-TOKEN",
                                csrf.getValue()
                        )
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body)
        );
    }

    private ResultActions read(
            String path,
            Object... ids
    ) throws Exception {
        return mockMvc.perform(
                get(
                        BASE + path,
                        ids
                ).cookie(cookie(memberId))
        )
                .andExpect(status().isOk());
    }

    private Cookie cookie(long id) {
        return new Cookie(
                "KNOT_ACCESS_TOKEN",
                tokens.issue(
                        AuthenticatedMember.of(
                                id,
                                "member",
                                null
                        )
                )
        );
    }

    private static String title(String value) {
        return "{\"title\":\"" + value + "\"}";
    }
}
