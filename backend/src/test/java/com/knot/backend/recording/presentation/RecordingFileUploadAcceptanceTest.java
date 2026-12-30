package com.knot.backend.recording.presentation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItems;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import com.knot.backend.auth.domain.AuthTokenProvider;
import com.knot.backend.auth.domain.model.AuthenticatedMember;
import com.knot.backend.recording.application.RecordingAudioStorage;
import com.knot.backend.recording.application.dto.result.PresignedAudioUpload;
import com.knot.backend.recording.domain.model.StoredAudioObject;
import com.knot.backend.testsupport.TestApplicationProperties;
import com.knot.backend.testsupport.IsolatedPostgresTest;
import jakarta.servlet.http.Cookie;
import java.io.IOException;
import java.io.InputStream;
import java.time.Clock;
import java.time.Instant;
import java.util.Arrays;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestConstructor;
import org.springframework.test.context.TestConstructor.AutowireMode;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Tag("acceptance")
@ActiveProfiles("dev")
@IsolatedPostgresTest
@TestApplicationProperties
@SpringBootTest
@AutoConfigureMockMvc
@TestConstructor(autowireMode = AutowireMode.ALL)
class RecordingFileUploadAcceptanceTest {
    private static final String JWT_COOKIE_NAME = "KNOT_ACCESS_TOKEN";
    private static final String CSRF_COOKIE_NAME = "XSRF-TOKEN";
    private static final Instant CREATED_AT = Instant.parse("2026-10-05T00:00:00Z");
    private static final Instant JOINED_AT = Instant.parse("2026-10-05T00:01:00Z");
    private static final String START_PATH = "/api/v1/workspaces/{workspaceId}/recordings/file-uploads";
    private static final String UPLOAD_PATH = START_PATH + "/{uploadId}";
    private static final String COMPLETE_PATH = UPLOAD_PATH + "/complete";
    private static final String REQUEST_ID = "7f1f6b0e-3c52-4c39-9a53-0d6b0a4c8f21";

    private final MockMvc mockMvc;
    private final AuthTokenProvider authTokenProvider;
    private final ObjectMapper objectMapper;
    private final JdbcClient jdbcClient;
    private final Clock clock;
    @MockitoBean
    private RecordingAudioStorage recordingAudioStorage;

    RecordingFileUploadAcceptanceTest(
            MockMvc mockMvc,
            AuthTokenProvider authTokenProvider,
            ObjectMapper objectMapper,
            JdbcClient jdbcClient,
            Clock clock
    ) {
        this.mockMvc = mockMvc;
        this.authTokenProvider = authTokenProvider;
        this.objectMapper = objectMapper;
        this.jdbcClient = jdbcClient;
        this.clock = clock;
    }

    @BeforeEach
    void clearTables() {
        jdbcClient.sql("""
                TRUNCATE TABLE recording_file_uploads, recording_sessions, workspace_invitations,
                    workspace_members, workspaces, oauth_identities, members
                RESTART IDENTITY CASCADE
                """)
                .update();
    }

    @BeforeEach
    void stubPresign() {
        when(
                recordingAudioStorage.presignUpload(
                        anyString(),
                        anyString(),
                        anyLong()
                )
        ).thenReturn(
                new PresignedAudioUpload(
                        "https://storage.example/upload",
                        clock.instant()
                                .plusSeconds(3600)
                )
        );
    }

    @Test
    @DisplayName("파일을 올리고 완료하면 녹음이 되어 상세에서 재생 길이와 함께 보인다")
    void upload_success_becomesRecording() throws Exception {
        // given
        long memberId = joinedMember();
        byte[] file = storedFile();
        ResultActions started = start(
                memberId,
                "audio/mpeg",
                file.length
        );
        started.andExpect(status().isCreated())
                .andExpect(jsonPath("$.uploadUrl").value("https://storage.example/upload"));
        long uploadId = readBody(started.andReturn()).get("uploadId")
                .asLong();
        start(
                memberId,
                "audio/mpeg",
                file.length
        ).andExpect(status().isOk())
                .andExpect(jsonPath("$.uploadId").value(uploadId));

        // when
        ResultActions completed = perform(
                post(
                        COMPLETE_PATH,
                        1,
                        uploadId
                ),
                memberId
        );

        // then
        completed.andExpect(status().isOk())
                .andExpect(jsonPath("$.uploadId").value(uploadId))
                .andExpect(jsonPath("$.uploadStatus").value("COMPLETED"))
                .andExpect(jsonPath("$.completedAt").isNotEmpty());
        long recordingId = readBody(completed.andReturn()).get("recordingId")
                .asLong();
        mockMvc.perform(
                get(
                        "/api/v1/workspaces/{workspaceId}/recordings/{recordingId}",
                        1,
                        recordingId
                ).cookie(accessTokenCookie(memberId))
        )
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("취소하면 204이고 다시 취소해도 204다")
    void cancel_success() throws Exception {
        // given
        long memberId = joinedMember();
        long uploadId = readBody(
                start(
                        memberId,
                        "audio/mpeg",
                        1024
                ).andReturn()
        ).get("uploadId")
                .asLong();
        perform(
                delete(
                        UPLOAD_PATH,
                        1,
                        uploadId
                ),
                memberId
        ).andExpect(status().isNoContent());

        // when
        ResultActions result = perform(
                delete(
                        UPLOAD_PATH,
                        1,
                        uploadId
                ),
                memberId
        );

        // then
        result.andExpect(status().isNoContent());
    }

    @ParameterizedTest
    @CsvSource({"audio/mpeg,0,VALIDATION_ERROR", "video/mp4,1024,UNSUPPORTED_AUDIO_FORMAT",
            "audio/mpeg,524288001,AUDIO_FILE_TOO_LARGE"})
    @DisplayName("받을 수 없는 형식과 크기는 400이다")
    void start_failure_invalidFile(
            String contentType,
            long contentLength,
            String code
    ) throws Exception {
        // given
        long memberId = joinedMember();

        // when
        ResultActions result = start(
                memberId,
                contentType,
                contentLength
        );

        // then
        result.andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value(code));
    }

    @ParameterizedTest
    @ValueSource(strings = {"{}", "{\"requestId\":\"" + REQUEST_ID + "\",\"contentType\":\"audio/mpeg\"}",
            "{\"requestId\":\"" + REQUEST_ID + "\",\"contentLength\":10}"})
    @DisplayName("필수 값이 없으면 VALIDATION_ERROR 400이다")
    void start_failure_missingField(String body) throws Exception {
        // given
        long memberId = joinedMember();

        // when
        ResultActions result = perform(
                post(
                        START_PATH,
                        1
                ).contentType(MediaType.APPLICATION_JSON)
                        .content(body),
                memberId
        );

        // then
        result.andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
    }

    @ParameterizedTest
    @CsvSource({"0,400,INVALID_RECORDING_DATA", "999,404,AUDIO_UPLOAD_NOT_FOUND", "abc,400,INVALID_PARAMETER"})
    @DisplayName("올바르지 않거나 없는 업로드 번호면 완료와 취소 모두 같은 오류다")
    void uploadId_failure(
            String uploadId,
            int status,
            String code
    ) throws Exception {
        // given
        long memberId = joinedMember();

        // when
        ResultActions completed = perform(
                post(
                        COMPLETE_PATH,
                        1,
                        uploadId
                ),
                memberId
        );
        ResultActions canceled = perform(
                delete(
                        UPLOAD_PATH,
                        1,
                        uploadId
                ),
                memberId
        );

        // then
        completed.andExpect(status().is(status))
                .andExpect(jsonPath("$.code").value(code));
        canceled.andExpect(status().is(status))
                .andExpect(jsonPath("$.code").value(code));
    }

    @Test
    @DisplayName("워크스페이스 멤버가 아니면 파일 값보다 먼저 403을 알린다")
    void start_failure_notMember() throws Exception {
        // given
        joinedMember();
        long outsiderId = saveMember("outsider");

        // when
        ResultActions result = start(
                outsiderId,
                "video/mp4",
                1024
        );

        // then
        result.andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("WORKSPACE_ACCESS_DENIED"));
    }

    @Test
    @DisplayName("인증됐어도 CSRF 토큰이 없으면 403이다")
    void start_failure_missingCsrf() throws Exception {
        // given
        long memberId = joinedMember();

        // when
        ResultActions result = mockMvc.perform(
                post(
                        START_PATH,
                        1
                ).cookie(accessTokenCookie(memberId))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(
                                body(
                                        "audio/mpeg",
                                        1024
                                )
                        )
        );

        // then
        result.andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
    }

    @Test
    @DisplayName("OpenAPI JSON에 파일 업로드 계약을 공개한다")
    void openApi_success_fileUploadContract() throws Exception {
        // given
        String start = "$.paths['" + START_PATH + "'].post";

        // when
        ResultActions result = mockMvc.perform(get("/v3/api-docs"));

        // then
        result.andExpect(status().isOk())
                .andExpect(
                        jsonPath(start + ".responses['201'].content['application/json'].schema['$ref']")
                                .value("#/components/schemas/RecordingFileUploadStartResponse")
                )
                .andExpect(
                        jsonPath("$.components.schemas.RecordingFileUploadStartRequest.required").value(
                                hasItems(
                                        "requestId",
                                        "contentType",
                                        "contentLength"
                                )
                        )
                )
                .andExpect(jsonPath("$.paths['" + COMPLETE_PATH + "'].post.responses['200']").exists())
                .andExpect(jsonPath("$.paths['" + UPLOAD_PATH + "'].delete.responses['204']").exists());
    }

    private ResultActions start(
            long memberId,
            String contentType,
            long contentLength
    ) throws Exception {
        return perform(
                post(
                        START_PATH,
                        1
                ).contentType(MediaType.APPLICATION_JSON)
                        .content(
                                body(
                                        contentType,
                                        contentLength
                                )
                        ),
                memberId
        );
    }

    private String body(
            String contentType,
            long contentLength
    ) {
        return """
                {"requestId":"%s","contentType":"%s","contentLength":%d}
                """.formatted(
                REQUEST_ID,
                contentType,
                contentLength
        );
    }

    private ResultActions perform(
            MockHttpServletRequestBuilder request,
            long memberId
    ) throws Exception {
        CsrfCredentials csrf = csrfCredentials();
        return mockMvc.perform(
                request.cookie(
                        accessTokenCookie(memberId),
                        csrf.cookie()
                )
                        .header(
                                "X-XSRF-TOKEN",
                                csrf.token()
                        )
        );
    }

    private long joinedMember() {
        long memberId = saveMember("member");
        saveWorkspaceMember(
                saveWorkspace("팀"),
                memberId
        );
        return memberId;
    }

    private byte[] storedFile() throws IOException {
        try (InputStream input = getClass().getResourceAsStream("/audio-files/tone.mp3")) {
            byte[] file = input.readAllBytes();
            when(recordingAudioStorage.findStoredObject(anyString())).thenReturn(
                    StoredAudioObject.of(
                            file.length,
                            "audio/mpeg",
                            "version-1"
                    )
            );
            when(
                    recordingAudioStorage.readRange(
                            anyString(),
                            anyString(),
                            anyLong(),
                            anyInt()
                    )
            ).thenAnswer(invocation -> {
                int offset = (int) (long) invocation.getArgument(
                        2,
                        Long.class
                );
                return Arrays.copyOfRange(
                        file,
                        offset,
                        offset + invocation.getArgument(
                                3,
                                Integer.class
                        )
                );
            });
            return file;
        }
    }

    private JsonNode readBody(MvcResult result) throws Exception {
        return objectMapper.readTree(
                result.getResponse()
                        .getContentAsString()
        );
    }

    private CsrfCredentials csrfCredentials() throws Exception {
        MvcResult result = mockMvc.perform(get("/api/v1/auth/csrf"))
                .andExpect(status().isOk())
                .andReturn();
        Cookie cookie = result.getResponse()
                .getCookie(CSRF_COOKIE_NAME);
        assertThat(cookie).isNotNull();
        return new CsrfCredentials(
                cookie,
                readBody(result).get("token")
                        .asText()
        );
    }

    private Cookie accessTokenCookie(long memberId) {
        return new Cookie(
                JWT_COOKIE_NAME,
                authTokenProvider.issue(
                        AuthenticatedMember.of(
                                memberId,
                                "hyunsung",
                                null
                        )
                )
        );
    }

    private long saveMember(String nickname) {
        return jdbcClient.sql("""
                INSERT INTO members (nickname, profile_image_url)
                VALUES (:nickname, NULL)
                RETURNING id
                """)
                .param(
                        "nickname",
                        nickname
                )
                .query(Long.class)
                .single();
    }

    private long saveWorkspace(String name) {
        return jdbcClient.sql("""
                INSERT INTO workspaces (name, created_at)
                VALUES (:name, CAST(:createdAt AS TIMESTAMPTZ))
                RETURNING id
                """)
                .param(
                        "name",
                        name
                )
                .param(
                        "createdAt",
                        CREATED_AT.toString()
                )
                .query(Long.class)
                .single();
    }

    private void saveWorkspaceMember(
            long workspaceId,
            long memberId
    ) {
        jdbcClient.sql("""
                INSERT INTO workspace_members (workspace_id, member_id, role, joined_at)
                VALUES (:workspaceId, :memberId, 'MEMBER', CAST(:joinedAt AS TIMESTAMPTZ))
                """)
                .param(
                        "workspaceId",
                        workspaceId
                )
                .param(
                        "memberId",
                        memberId
                )
                .param(
                        "joinedAt",
                        JOINED_AT.toString()
                )
                .update();
    }

    private record CsrfCredentials(
            Cookie cookie,
            String token
    ) {
    }
}
