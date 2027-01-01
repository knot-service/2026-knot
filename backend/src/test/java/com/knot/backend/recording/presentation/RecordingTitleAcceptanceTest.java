package com.knot.backend.recording.presentation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.knot.backend.auth.domain.AuthTokenProvider;
import com.knot.backend.auth.domain.model.AuthenticatedMember;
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

@Tag("acceptance")
@ActiveProfiles("dev")
@Import(TestcontainersConfiguration.class)
@TestApplicationProperties
@SpringBootTest
@AutoConfigureMockMvc
@TestConstructor(autowireMode = AutowireMode.ALL)
class RecordingTitleAcceptanceTest {
    private static final String BASE = "/api/v1/workspaces/{workspaceId}";
    private static final String PATH = BASE + "/recordings/{id}/title";
    private static final Instant STARTED_AT = Instant.parse("2026-10-22T01:30:00Z");

    private final MockMvc mockMvc;
    private final AuthTokenProvider tokens;
    private final JdbcClient jdbc;
    private final RecordingHistoryFixture fixture;
    private long workspaceId;
    private long memberId;
    private long teammateId;
    private long recordingId;

    RecordingTitleAcceptanceTest(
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
        recordingId = fixture.savedRecording(
                workspaceId,
                teammateId,
                STARTED_AT
        );
    }

    @Test
    @DisplayName("녹음하지 않은 멤버가 고친 제목이 최근 녹음·녹음 문서·문서 탭 녹음별에 공백을 정리해 보인다")
    void rename_success_shownEverywhere() throws Exception {
        // given
        long batchId = fixture.batch(
                recordingId,
                "TOPICS_REGISTERED",
                "SUCCEEDED"
        );
        fixture.document(
                batchId,
                "문서",
                null,
                STARTED_AT
        );
        fixture.title(
                recordingId,
                "AI 제목"
        );

        // when
        ResultActions result = rename(
                memberId,
                recordingId,
                title("  주간\\n  회의  ")
        );

        // then
        result.andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$.recordingId").value(recordingId))
                .andExpect(jsonPath("$.title").value("주간 회의"));
        expectTitle("주간 회의");
        read(
                "/recordings",
                workspaceId
        ).andExpect(jsonPath("$.items[0].title").value("주간 회의"));
        read(
                "/document-recordings",
                workspaceId
        ).andExpect(jsonPath("$.items[0].title").value("주간 회의"));
    }

    @Test
    @DisplayName("전사에 실패한 녹음도 고치고, 나중에 AI 제목이 생겨도 고친 제목을 유지한다")
    void rename_success_beforeAiTitle() throws Exception {
        // given
        fixture.transcriptionFailed(recordingId);
        rename(
                memberId,
                recordingId,
                title("내가 고친 제목")
        ).andExpect(status().isOk());

        // when
        fixture.batch(
                recordingId,
                "TOPICS_REGISTERED",
                "SUCCEEDED"
        );
        fixture.title(
                recordingId,
                "늦게 만든 AI 제목"
        );

        // then
        expectTitle("내가 고친 제목");
    }

    @Test
    @DisplayName("여러 번 고치면 마지막에 저장한 제목만 남는다")
    void rename_success_lastWins() throws Exception {
        // when
        rename(
                memberId,
                recordingId,
                title("첫 제목")
        ).andExpect(status().isOk());
        rename(
                teammateId,
                recordingId,
                title("마지막 제목")
        ).andExpect(status().isOk());

        // then
        expectTitle("마지막 제목");
        assertThat(
                jdbc.sql("SELECT count(*) FROM recording_custom_titles")
                        .query(Long.class)
                        .single()
        ).isEqualTo(1);
    }

    @Test
    @DisplayName("녹음 중이거나 다른 Workspace이거나 없는 녹음은 404다")
    void rename_fail_notOpenable() throws Exception {
        // given
        long inProgress = fixture.savedRecording(
                workspaceId,
                memberId,
                STARTED_AT.plusSeconds(1)
        );
        fixture.changeStatus(
                inProgress,
                "RECORDING"
        );
        long otherWorkspaceId = fixture.workspace("다른 팀");
        long other = fixture.savedRecording(
                otherWorkspaceId,
                teammateId,
                STARTED_AT
        );

        // when & then
        for (long id : new long[]{inProgress, other, Long.MAX_VALUE}) {
            rename(
                    memberId,
                    id,
                    title("새 제목")
            ).andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("RECORDING_NOT_FOUND"));
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {"{}", "{\"title\":null}", "{\"title\":1}", "{\"title\":\"\"}", "{\"title\":\" \\n \"}",
            "{\"title\":\"가\\u0000나\"}"})
    @DisplayName("비었거나 문자열이 아니거나 제어문자가 든 제목은 400이고 기존 제목을 유지한다")
    void rename_fail_invalidTitle(String body) throws Exception {
        // when & then
        rename(
                memberId,
                recordingId,
                body
        ).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_RECORDING_TITLE"));
        expectTitle("흑곰 님의 녹음");
    }

    @Test
    @DisplayName("100자는 저장하고 101자는 거절한다")
    void rename_boundary_length() throws Exception {
        // when & then
        rename(
                memberId,
                recordingId,
                title("가".repeat(100))
        ).andExpect(status().isOk());
        rename(
                memberId,
                recordingId,
                title("나".repeat(101))
        ).andExpect(status().isBadRequest());
        read(
                "/recordings/{id}/document",
                workspaceId,
                recordingId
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
                recordingId,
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
                        recordingId
                ).cookie(csrf)
                        .header(
                                "X-XSRF-TOKEN",
                                csrf.getValue()
                        )
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(title("새 제목"))
        )
                .andExpect(status().isUnauthorized());
        expectTitle("흑곰 님의 녹음");
    }

    private void expectTitle(String expected) throws Exception {
        read(
                "/recordings/{id}/document",
                workspaceId,
                recordingId
        ).andExpect(jsonPath("$.title").value(expected));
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
