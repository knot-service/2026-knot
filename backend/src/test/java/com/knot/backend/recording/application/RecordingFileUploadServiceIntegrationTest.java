package com.knot.backend.recording.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.when;

import com.knot.backend.global.exception.ErrorCode;
import com.knot.backend.global.exception.ProjectException;
import com.knot.backend.recording.application.dto.command.RecordingFileUploadStartCommand;
import com.knot.backend.recording.application.dto.command.RecordingStartCommand;
import com.knot.backend.recording.application.dto.result.PresignedAudioUpload;
import com.knot.backend.recording.application.dto.result.RecordingFileUploadCompletionResult;
import com.knot.backend.recording.application.dto.result.RecordingFileUploadStartResult;
import com.knot.backend.recording.domain.RecordingErrorCode;
import com.knot.backend.recording.domain.RecordingException;
import com.knot.backend.recording.domain.model.StoredAudioObject;
import com.knot.backend.testsupport.IsolatedPostgresTest;
import com.knot.backend.testsupport.TestApplicationProperties;
import com.knot.backend.workspace.application.WorkspaceLeaveService;
import com.knot.backend.workspace.domain.WorkspaceErrorCode;
import java.io.IOException;
import java.io.InputStream;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

@Tag("integration")
@IsolatedPostgresTest
@TestApplicationProperties
@SpringBootTest(properties = {"knot.transcription.enabled=true", "knot.transcription.token=test-token"})
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class RecordingFileUploadServiceIntegrationTest {
    private static final Instant NOW = Instant.parse("2026-12-01T00:00:00Z");
    private static final Duration URL_LIFETIME = Duration.ofHours(1);
    private static final String CONTROL_TOKEN = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefA";
    private static final long OWNER = 1L;
    private static final long TEAMMATE = 2L;
    private static final long WORKSPACE = 1L;
    private static final long OTHER_WORKSPACE = 2L;

    @Autowired
    private RecordingFileUploadService service;
    @Autowired
    private RecordingFileUploadCompletionService completionService;
    @Autowired
    private RecordingFileUploadDiscardService discardService;
    @Autowired
    private RecordingAudioCleanupStateService cleanupStateService;
    @Autowired
    private RecordingService recordingService;
    @Autowired
    private WorkspaceLeaveService workspaceLeaveService;
    @Autowired
    private JdbcClient jdbc;
    @MockitoBean
    private Clock clock;
    @MockitoBean
    private RecordingAudioStorage storage;
    @MockitoBean
    private RecordingTranscriptionService transcriptionService;
    private long declaredLength = 1024;

    @BeforeEach
    void setUp() {
        moveTo(NOW);
        when(clock.getZone()).thenReturn(ZoneOffset.UTC);
        when(
                storage.presignUpload(
                        anyString(),
                        anyString(),
                        anyLong()
                )
        ).thenAnswer(
                invocation -> new PresignedAudioUpload(
                        "https://storage.example/" + invocation.getArgument(0),
                        clock.instant()
                                .plus(URL_LIFETIME)
                )
        );
        jdbc.sql("""
                TRUNCATE TABLE recording_audio_cleanup, recording_file_uploads, recording_sessions, workspace_members,
                    workspaces, oauth_identities, members RESTART IDENTITY CASCADE
                """)
                .update();
        jdbc.sql("INSERT INTO members (nickname) VALUES ('올린 사람'), ('팀원')")
                .update();
        jdbc.sql(
                "INSERT INTO workspaces (name, created_at) VALUES ('팀', '2026-11-01T00:00:00Z'), ('다른 팀', '2026-11-01T00:00:00Z')"
        )
                .update();
        jdbc.sql(
                """
                        INSERT INTO workspace_members (workspace_id, member_id, role, joined_at, last_viewed)
                        VALUES (1, 1, 'OWNER', '2026-11-01T00:00:00Z', FALSE), (1, 2, 'MEMBER', '2026-11-01T00:00:00Z', FALSE), (2, 1, 'OWNER', '2026-11-01T00:00:00Z', FALSE)
                        """
        )
                .update();
    }

    @Test
    @DisplayName("파일을 올리고 완료하면 끝난 녹음과 완료된 오디오, 전사 접수가 함께 만들어진다")
    void complete_success_createsRecording() throws IOException {
        // given
        store(
                "tone.mp3",
                "audio/mpeg"
        );
        long uploadId = start(
                WORKSPACE,
                UUID.randomUUID()
        ).uploadId();
        moveTo(NOW.plusSeconds(90));

        // when
        RecordingFileUploadCompletionResult result = complete(uploadId);

        // then
        Map<String, Object> recording = jdbc
                .sql(
                        """
                                SELECT s.id, s.workspace_id, s.member_id, s.status, s.speaker_count,
                                    extract(epoch FROM s.started_at)::bigint AS started, extract(epoch FROM s.ended_at)::bigint AS ended,
                                    s.accumulated_recording_millis AS millis, u.status AS upload_status, u.content_type,
                                    u.storage_version_id, t.status AS transcription_status
                                FROM recording_sessions s
                                JOIN recording_audio_uploads u ON u.recording_id = s.id
                                JOIN recording_transcriptions t ON t.recording_session_id = s.id
                                """
                )
                .query()
                .singleRow();
        assertThat(result.completedAt()).isEqualTo(NOW.plusSeconds(90));
        assertThat(recording).containsEntry(
                "id",
                result.recordingId()
        )
                .containsEntry(
                        "workspace_id",
                        WORKSPACE
                )
                .containsEntry(
                        "member_id",
                        OWNER
                )
                .containsEntry(
                        "status",
                        "ENDED"
                )
                .containsEntry(
                        "speaker_count",
                        null
                )
                .containsEntry(
                        "started",
                        NOW.getEpochSecond()
                )
                .containsEntry(
                        "ended",
                        NOW.plusSeconds(90)
                                .getEpochSecond()
                )
                .containsEntry(
                        "upload_status",
                        "COMPLETED"
                )
                .containsEntry(
                        "content_type",
                        "audio/mpeg"
                )
                .containsEntry(
                        "storage_version_id",
                        "version-1"
                );
        assertThat((Long) recording.get("millis")).isBetween(
                1_400L,
                1_700L
        );
        assertThat(complete(uploadId)).isEqualTo(result);
        assertThat(count("recording_sessions")).isOne();
    }

    @Test
    @DisplayName("업로드로 받아 둔 녹음 번호는 그 사이에 시작한 직접 녹음과 겹치지 않는다")
    void complete_success_reservedNumberDoesNotCollide() throws IOException {
        // given
        store(
                "tone.mp3",
                "audio/mpeg"
        );
        long uploadId = start(
                WORKSPACE,
                UUID.randomUUID()
        ).uploadId();
        startRecording(OWNER);

        // when
        RecordingFileUploadCompletionResult result = complete(uploadId);

        // then
        assertThat(
                jdbc.sql("SELECT id FROM recording_sessions WHERE status = 'RECORDING'")
                        .query(Long.class)
                        .single()
        ).isNotEqualTo(result.recordingId());
        assertThat(count("recording_sessions")).isEqualTo(2);
    }

    @Test
    @DisplayName("신고한 형식과 달라도 실제로 받는 형식이면 녹음을 만든다")
    void complete_success_declaredTypeDiffers() throws IOException {
        // given
        store(
                "tone.ogg",
                "audio/mpeg"
        );
        long uploadId = start(
                WORKSPACE,
                UUID.randomUUID()
        ).uploadId();

        // when
        RecordingFileUploadCompletionResult result = complete(uploadId);

        // then
        assertThat(result.recordingId()).isPositive();
    }

    @Test
    @DisplayName("소리로 읽을 수 없는 파일은 거절하고 다시 확인해도 같은 코드이며 파일 정리를 맡긴다")
    void complete_failure_rejectedStaysRejected() {
        // given
        store(
                new byte[1024],
                "audio/mpeg"
        );
        long uploadId = start(
                WORKSPACE,
                UUID.randomUUID()
        ).uploadId();

        // when
        ErrorCode first = errorOf(() -> complete(uploadId));
        ErrorCode second = errorOf(() -> complete(uploadId));

        // then
        assertThat(first).isEqualTo(RecordingErrorCode.UNSUPPORTED_AUDIO_FORMAT);
        assertThat(second).isEqualTo(first);
        assertThat(uploadStatus(uploadId)).isEqualTo("REJECTED");
        assertThat(cleanupScope()).isEqualTo("ALL");
        assertThat(count("recording_sessions")).isZero();
    }

    @Test
    @DisplayName("파일이 아직 없거나 예약과 크기가 다르면 409이고 업로드를 유지한다")
    void complete_failure_notUploaded() {
        // given
        long uploadId = start(
                WORKSPACE,
                UUID.randomUUID()
        ).uploadId();
        when(storage.findStoredObject(anyString())).thenReturn(
                StoredAudioObject.missing(),
                StoredAudioObject.of(
                        1000,
                        "audio/mpeg",
                        "version-1"
                )
        );

        // when
        ErrorCode missing = errorOf(() -> complete(uploadId));
        ErrorCode different = errorOf(() -> complete(uploadId));

        // then
        assertThat(
                List.of(
                        missing,
                        different
                )
        ).containsOnly(RecordingErrorCode.AUDIO_UPLOAD_NOT_COMPLETED);
        assertThat(uploadStatus(uploadId)).isEqualTo("RESERVED");
    }

    @Test
    @DisplayName("확인 중 저장소 장애가 나면 업로드를 버리지 않고, 다시 보낸 같은 요청으로 녹음을 만든다")
    void complete_failure_storageUnavailableThenRetried() throws IOException {
        // given
        store(
                "tone.mp3",
                "audio/mpeg"
        );
        long uploadId = start(
                WORKSPACE,
                UUID.randomUUID()
        ).uploadId();
        doThrow(new RecordingException(RecordingErrorCode.AUDIO_STORAGE_UNAVAILABLE)).when(storage)
                .readRange(
                        anyString(),
                        anyString(),
                        anyLong(),
                        anyInt()
                );

        // when
        ErrorCode error = errorOf(() -> complete(uploadId));
        String statusAfterFailure = uploadStatus(uploadId);
        reset(storage);
        store(
                "tone.mp3",
                "audio/mpeg"
        );
        RecordingFileUploadCompletionResult retried = complete(uploadId);

        // then
        assertThat(error).isEqualTo(RecordingErrorCode.AUDIO_STORAGE_UNAVAILABLE);
        assertThat(statusAfterFailure).isEqualTo("RESERVED");
        assertThat(retried.recordingId()).isPositive();
    }

    @Test
    @DisplayName("파일을 확인하는 사이 취소되면 녹음을 만들지 않는다")
    void complete_failure_canceledDuringInspection() throws IOException {
        // given
        byte[] file = store(
                "tone.mp3",
                "audio/mpeg"
        );
        long uploadId = start(
                WORKSPACE,
                UUID.randomUUID()
        ).uploadId();
        when(
                storage.readRange(
                        anyString(),
                        anyString(),
                        anyLong(),
                        anyInt()
                )
        ).thenAnswer(invocation -> {
            service.cancel(
                    WORKSPACE,
                    OWNER,
                    uploadId
            );
            return range(
                    file,
                    invocation.getArgument(2),
                    invocation.getArgument(3)
            );
        });

        // when
        ErrorCode error = errorOf(() -> complete(uploadId));

        // then
        assertThat(error).isEqualTo(RecordingErrorCode.RECORDING_FILE_UPLOAD_CLOSED);
        assertThat(count("recording_sessions")).isZero();
    }

    @Test
    @DisplayName("동시에 완료를 요청해도 녹음은 하나이고 결과가 같다")
    void complete_success_concurrent() throws Exception {
        // given
        store(
                "tone.mp3",
                "audio/mpeg"
        );
        long uploadId = start(
                WORKSPACE,
                UUID.randomUUID()
        ).uploadId();

        // when
        List<RecordingFileUploadCompletionResult> results = race(() -> complete(uploadId));

        // then
        assertThat(results.getFirst()).isEqualTo(results.getLast());
        assertThat(count("recording_sessions")).isOne();
    }

    @Test
    @DisplayName("같은 요청 키로 동시에 시작해도 업로드는 하나다")
    void start_success_concurrent() throws Exception {
        // given
        UUID requestId = UUID.randomUUID();

        // when
        List<RecordingFileUploadStartResult> results = race(
                () -> start(
                        WORKSPACE,
                        requestId
                )
        );

        // then
        assertThat(results).extracting(RecordingFileUploadStartResult::uploadId)
                .containsOnly(
                        results.getFirst()
                                .uploadId()
                );
        assertThat(results).extracting(RecordingFileUploadStartResult::created)
                .containsExactlyInAnyOrder(
                        true,
                        false
                );
    }

    @Test
    @DisplayName("같은 요청 키로 다시 시작하면 같은 업로드에 새 주소를 주고 처음 접수한 시각을 유지한다")
    void start_success_reissued() {
        // given
        UUID requestId = UUID.randomUUID();
        RecordingFileUploadStartResult first = start(
                WORKSPACE,
                requestId
        );
        startRecording(OWNER);
        moveTo(NOW.plusSeconds(30));

        // when
        RecordingFileUploadStartResult second = start(
                WORKSPACE,
                requestId
        );

        // then
        assertThat(second.uploadId()).isEqualTo(first.uploadId());
        assertThat(second.created()).isFalse();
        assertThat(second.expiresAt()).isEqualTo(
                NOW.plusSeconds(30)
                        .plus(URL_LIFETIME)
        );
        assertThat(
                jdbc.sql("SELECT reserved_at FROM recording_file_uploads")
                        .query(Instant.class)
                        .single()
        ).isEqualTo(NOW);
    }

    @ParameterizedTest
    @CsvSource({"2,audio/mpeg,1024", "1,audio/flac,1024", "1,audio/mpeg,1025"})
    @DisplayName("같은 요청 키에 다른 워크스페이스, 형식, 크기를 보내면 409다")
    void start_failure_requestConflict(
            long workspaceId,
            String contentType,
            long contentLength
    ) {
        // given
        UUID requestId = UUID.randomUUID();
        start(
                WORKSPACE,
                requestId
        );

        // when
        ErrorCode error = errorOf(
                () -> service.start(
                        workspaceId,
                        OWNER,
                        new RecordingFileUploadStartCommand(
                                requestId,
                                contentType,
                                contentLength
                        )
                )
        );

        // then
        assertThat(error).isEqualTo(RecordingErrorCode.RECORDING_FILE_UPLOAD_REQUEST_CONFLICT);
    }

    @Test
    @DisplayName("다른 워크스페이스에서라도 녹음 중이면 새 업로드를 시작하지 못하고 팀원의 녹음은 막지 않는다")
    void start_failure_recordingInProgress() {
        // given
        startRecording(OWNER);

        // when
        ErrorCode error = errorOf(
                () -> start(
                        OTHER_WORKSPACE,
                        UUID.randomUUID()
                )
        );

        // then
        assertThat(error).isEqualTo(RecordingErrorCode.ACTIVE_RECORDING_ALREADY_EXISTS);
        assertThat(
                service.start(
                        WORKSPACE,
                        TEAMMATE,
                        command(UUID.randomUUID())
                )
                        .created()
        ).isTrue();
    }

    @Test
    @DisplayName("업로드를 시작한 사람이 아니거나 다른 워크스페이스면 완료와 취소 모두 404다")
    void loadOwned_failure_notFound() {
        // given
        long uploadId = start(
                WORKSPACE,
                UUID.randomUUID()
        ).uploadId();

        // when
        List<ErrorCode> errors = List.of(
                errorOf(
                        () -> completionService.complete(
                                WORKSPACE,
                                TEAMMATE,
                                uploadId
                        )
                ),
                errorOf(
                        () -> completionService.complete(
                                OTHER_WORKSPACE,
                                OWNER,
                                uploadId
                        )
                ),
                errorOf(
                        () -> completionService.complete(
                                WORKSPACE,
                                OWNER,
                                uploadId + 100
                        )
                ),
                errorOf(
                        () -> cancel(
                                TEAMMATE,
                                uploadId
                        )
                )
        );

        // then
        assertThat(errors).containsOnly(RecordingErrorCode.AUDIO_UPLOAD_NOT_FOUND);
        assertThat(
                errorOf(
                        () -> completionService.complete(
                                OTHER_WORKSPACE,
                                TEAMMATE,
                                uploadId
                        )
                )
        ).isEqualTo(WorkspaceErrorCode.WORKSPACE_ACCESS_DENIED);
    }

    @Test
    @DisplayName("취소는 여러 번 보내도 되고, 취소한 업로드는 다시 시작하거나 완료하지 못한다")
    void cancel_success_idempotent() {
        // given
        UUID requestId = UUID.randomUUID();
        long uploadId = start(
                WORKSPACE,
                requestId
        ).uploadId();

        // when
        cancel(
                OWNER,
                uploadId
        );
        cancel(
                OWNER,
                uploadId
        );

        // then
        assertThat(uploadStatus(uploadId)).isEqualTo("CANCELED");
        assertThat(
                errorOf(
                        () -> start(
                                WORKSPACE,
                                requestId
                        )
                )
        ).isEqualTo(RecordingErrorCode.RECORDING_FILE_UPLOAD_CLOSED);
        assertThat(errorOf(() -> complete(uploadId))).isEqualTo(RecordingErrorCode.RECORDING_FILE_UPLOAD_CLOSED);
    }

    @Test
    @DisplayName("녹음이 된 업로드는 취소하거나 다시 시작하지 못하고 원본도 정리하지 않는다")
    void cancel_failure_completed() throws IOException {
        // given
        store(
                "tone.mp3",
                "audio/mpeg"
        );
        UUID requestId = UUID.randomUUID();
        long uploadId = start(
                WORKSPACE,
                requestId
        ).uploadId();
        long recordingId = complete(uploadId).recordingId();

        // when
        List<ErrorCode> errors = List.of(
                errorOf(
                        () -> cancel(
                                OWNER,
                                uploadId
                        )
                ),
                errorOf(
                        () -> start(
                                WORKSPACE,
                                requestId
                        )
                )
        );
        cleanupStateService.schedule(recordingId);

        // then
        assertThat(errors).containsOnly(RecordingErrorCode.AUDIO_UPLOAD_ALREADY_COMPLETED);
        assertThat(cleanupScope()).isEqualTo("DORMANT");
    }

    @Test
    @DisplayName("버린 파일은 마지막 업로드 주소가 만료될 때까지 정리 대상으로 남긴다")
    void cancel_success_cleanupCoversUrlExpiry() {
        // given
        long uploadId = start(
                WORKSPACE,
                UUID.randomUUID()
        ).uploadId();

        // when
        cancel(
                OWNER,
                uploadId
        );

        // then
        assertThat(cleanupScope()).isEqualTo("ALL");
        assertThat(
                jdbc.sql("SELECT max_url_expires_at FROM recording_audio_cleanup")
                        .query(Instant.class)
                        .single()
        ).isEqualTo(NOW.plus(URL_LIFETIME));
    }

    @Test
    @DisplayName("주소가 만료되고 하루가 지난 업로드만 버린다")
    void discardAbandoned_success() {
        // given
        long abandoned = start(
                WORKSPACE,
                UUID.randomUUID()
        ).uploadId();
        moveTo(NOW.plus(Duration.ofHours(2)));
        long recent = start(
                WORKSPACE,
                UUID.randomUUID()
        ).uploadId();
        moveTo(
                NOW.plus(URL_LIFETIME)
                        .plus(Duration.ofDays(1))
                        .plusSeconds(1)
        );

        // when
        List<Long> candidates = discardService.findAbandonedIds(20);
        discardService.discardAbandoned(abandoned);
        discardService.discardAbandoned(recent);

        // then
        assertThat(candidates).containsExactly(abandoned);
        assertThat(uploadStatus(abandoned)).isEqualTo("EXPIRED");
        assertThat(uploadStatus(recent)).isEqualTo("RESERVED");
        assertThat(cleanupScope()).isEqualTo("ALL");
    }

    @Test
    @DisplayName("워크스페이스를 나가면 그 워크스페이스에서 올리던 내 파일만 버린다")
    void leave_success_discardsOwnUploads() {
        // given
        long ownerUpload = start(
                WORKSPACE,
                UUID.randomUUID()
        ).uploadId();
        long memberUpload = service.start(
                WORKSPACE,
                TEAMMATE,
                command(UUID.randomUUID())
        )
                .uploadId();

        // when
        workspaceLeaveService.leave(
                TEAMMATE,
                WORKSPACE
        );

        // then
        assertThat(uploadStatus(memberUpload)).isEqualTo("CANCELED");
        assertThat(uploadStatus(ownerUpload)).isEqualTo("RESERVED");
        assertThat(cleanupScope()).isEqualTo("ALL");
    }

    private RecordingFileUploadStartResult start(
            long workspaceId,
            UUID requestId
    ) {
        return service.start(
                workspaceId,
                OWNER,
                command(requestId)
        );
    }

    private RecordingFileUploadStartCommand command(UUID requestId) {
        return new RecordingFileUploadStartCommand(
                requestId,
                "audio/mpeg",
                declaredLength
        );
    }

    private RecordingFileUploadCompletionResult complete(long uploadId) {
        return completionService.complete(
                WORKSPACE,
                OWNER,
                uploadId
        );
    }

    private Void cancel(
            long memberId,
            long uploadId
    ) {
        service.cancel(
                WORKSPACE,
                memberId,
                uploadId
        );
        return null;
    }

    private void startRecording(long memberId) {
        recordingService.start(
                WORKSPACE,
                memberId,
                new RecordingStartCommand(
                        UUID.randomUUID(),
                        UUID.randomUUID(),
                        CONTROL_TOKEN
                )
        );
    }

    private byte[] store(
            String name,
            String contentType
    ) throws IOException {
        try (InputStream input = getClass().getResourceAsStream("/audio-files/" + name)) {
            byte[] file = input.readAllBytes();
            store(
                    file,
                    contentType
            );
            return file;
        }
    }

    // 저장소에 올라간 파일을 정한다. 이후 시작하는 업로드는 이 파일의 크기를 신고한다.
    private void store(
            byte[] file,
            String contentType
    ) {
        declaredLength = file.length;
        when(storage.findStoredObject(anyString())).thenReturn(
                StoredAudioObject.of(
                        file.length,
                        contentType,
                        "version-1"
                )
        );
        when(
                storage.readRange(
                        any(),
                        eq("version-1"),
                        anyLong(),
                        anyInt()
                )
        ).thenAnswer(
                invocation -> range(
                        file,
                        invocation.getArgument(2),
                        invocation.getArgument(3)
                )
        );
    }

    private byte[] range(
            byte[] file,
            long offset,
            int byteCount
    ) {
        return Arrays.copyOfRange(
                file,
                (int) offset,
                (int) offset + byteCount
        );
    }

    private void moveTo(Instant now) {
        when(clock.instant()).thenReturn(now);
    }

    private ErrorCode errorOf(Callable<?> action) {
        Throwable thrown = catchThrowable(action::call);
        assertThat(thrown).isInstanceOf(ProjectException.class);
        return ((ProjectException) thrown).getErrorCode();
    }

    private String uploadStatus(long uploadId) {
        return jdbc.sql("SELECT status FROM recording_file_uploads WHERE id = :id")
                .param(
                        "id",
                        uploadId
                )
                .query(String.class)
                .single();
    }

    private String cleanupScope() {
        return jdbc.sql("SELECT scope FROM recording_audio_cleanup")
                .query(String.class)
                .single();
    }

    private long count(String table) {
        return jdbc.sql("SELECT count(*) FROM " + table)
                .query(Long.class)
                .single();
    }

    private <T> List<T> race(Callable<T> action) throws Exception {
        CyclicBarrier barrier = new CyclicBarrier(2);
        Callable<T> synchronizedAction = () -> {
            barrier.await(
                    5,
                    TimeUnit.SECONDS
            );
            return action.call();
        };
        try (ExecutorService executor = Executors.newFixedThreadPool(2)) {
            Future<T> first = executor.submit(synchronizedAction);
            Future<T> second = executor.submit(synchronizedAction);
            return List.of(
                    first.get(
                            20,
                            TimeUnit.SECONDS
                    ),
                    second.get(
                            20,
                            TimeUnit.SECONDS
                    )
            );
        }
    }
}
