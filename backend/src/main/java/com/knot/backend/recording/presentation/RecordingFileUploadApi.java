package com.knot.backend.recording.presentation;

import static com.knot.backend.global.config.OpenApiConfig.ACCESS_TOKEN_COOKIE;

import com.knot.backend.auth.domain.model.AuthenticatedMember;
import com.knot.backend.global.config.OpenApiConfig;
import com.knot.backend.global.response.ErrorResponse;
import com.knot.backend.recording.presentation.dto.request.RecordingFileUploadStartRequest;
import com.knot.backend.recording.presentation.dto.response.RecordingFileUploadCompletionResponse;
import com.knot.backend.recording.presentation.dto.response.RecordingFileUploadStartResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.enums.ParameterIn;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

@Tag(name = "녹음", description = "본인 녹음 세션")
@SecurityRequirement(name = ACCESS_TOKEN_COOKIE)
public interface RecordingFileUploadApi {

    // @formatter:off
    @Operation(
            summary = "녹음 파일 업로드 시작",
            description = "이미 녹음해 둔 파일을 객체 저장소에 직접 PUT할 URL을 발급한다. 완료 확인을 통과하기 전에는 녹음이 아니다. "
                    + "같은 requestId로 다시 보내면 같은 업로드에 새 URL을 발급한다. PUT 요청의 Content-Type과 Content-Length는 이 요청과 같아야 한다",
            parameters = @Parameter(
                    name = OpenApiConfig.CSRF_TOKEN_HEADER_NAME,
                    in = ParameterIn.HEADER,
                    required = true,
                    schema = @Schema(type = "string"),
                    description = "CSRF 토큰"
            )
    )
    @ApiResponses({
            @ApiResponse(responseCode = "201", description = "새 업로드와 URL 발급",
                    content = @Content(mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = RecordingFileUploadStartResponse.class))),
            @ApiResponse(responseCode = "200", description = "같은 requestId의 기존 업로드에 새 URL 발급",
                    content = @Content(mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = RecordingFileUploadStartResponse.class))),
            @ApiResponse(responseCode = "400", description = "요청 형식 오류, 받지 않는 형식(UNSUPPORTED_AUDIO_FORMAT), 500MB 초과(AUDIO_FILE_TOO_LARGE)",
                    content = @Content(mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = ErrorResponse.class))),
            @ApiResponse(responseCode = "401", description = "인증되지 않은 요청",
                    content = @Content(mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = ErrorResponse.class))),
            @ApiResponse(responseCode = "403", description = "현재 워크스페이스 멤버가 아님 또는 CSRF 검증 실패",
                    content = @Content(mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = ErrorResponse.class))),
            @ApiResponse(responseCode = "404", description = "워크스페이스 없음",
                    content = @Content(mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = ErrorResponse.class))),
            @ApiResponse(responseCode = "409", description = "진행 중인 내 녹음이 있음, 같은 requestId의 값이 다름, 이미 완료되었거나 끝난 업로드",
                    content = @Content(mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = ErrorResponse.class))),
            @ApiResponse(responseCode = "500", description = "업로드 주소를 발급하지 못함",
                    content = @Content(mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = ErrorResponse.class)))
    })
    ResponseEntity<RecordingFileUploadStartResponse> start(
            long workspaceId,
            @Valid RecordingFileUploadStartRequest request,
            @Parameter(hidden = true) AuthenticatedMember authenticatedMember
    );

    @Operation(
            summary = "녹음 파일 업로드 완료 확인",
            description = "PUT을 마친 뒤 호출한다. 저장된 파일의 실제 형식과 재생 길이를 확인하고, 통과하면 끝난 녹음을 만들고 전사를 접수한다. "
                    + "다시 보내도 같은 결과를 반환한다. 거절된 업로드는 같은 거절 코드를 반환하며 녹음을 만들지 않는다",
            parameters = @Parameter(
                    name = OpenApiConfig.CSRF_TOKEN_HEADER_NAME,
                    in = ParameterIn.HEADER,
                    required = true,
                    schema = @Schema(type = "string"),
                    description = "CSRF 토큰"
            )
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "녹음 생성과 전사 접수, 또는 이미 완료된 결과",
                    content = @Content(mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = RecordingFileUploadCompletionResponse.class))),
            @ApiResponse(responseCode = "400", description = "식별자 형식 오류 또는 거절(UNSUPPORTED_AUDIO_FORMAT, AUDIO_FILE_TOO_LARGE, AUDIO_FILE_TOO_LONG, AUDIO_FILE_UNREADABLE)",
                    content = @Content(mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = ErrorResponse.class))),
            @ApiResponse(responseCode = "401", description = "인증되지 않은 요청",
                    content = @Content(mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = ErrorResponse.class))),
            @ApiResponse(responseCode = "403", description = "현재 워크스페이스 멤버가 아님 또는 CSRF 검증 실패",
                    content = @Content(mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = ErrorResponse.class))),
            @ApiResponse(responseCode = "404", description = "워크스페이스 없음, 또는 없는 업로드이거나 다른 워크스페이스, 다른 멤버의 업로드",
                    content = @Content(mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = ErrorResponse.class))),
            @ApiResponse(responseCode = "409", description = "저장소에 파일이 없거나 형식, 크기가 다름, 또는 취소되거나 정리된 업로드",
                    content = @Content(mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = ErrorResponse.class))),
            @ApiResponse(responseCode = "500", description = "저장소에 닿지 못해 확인하지 못함. 같은 요청을 다시 보낸다",
                    content = @Content(mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = ErrorResponse.class)))
    })
    RecordingFileUploadCompletionResponse complete(
            long workspaceId,
            @Parameter(description = "파일 업로드 ID", schema = @Schema(minimum = "1")) long uploadId,
            @Parameter(hidden = true) AuthenticatedMember authenticatedMember
    );

    @Operation(
            summary = "녹음 파일 업로드 취소",
            description = "완료 확인 전의 업로드를 버린다. 이미 취소, 거절, 정리된 업로드에 다시 보내도 204다. 저장된 파일은 서버가 나중에 정리한다",
            parameters = @Parameter(
                    name = OpenApiConfig.CSRF_TOKEN_HEADER_NAME,
                    in = ParameterIn.HEADER,
                    required = true,
                    schema = @Schema(type = "string"),
                    description = "CSRF 토큰"
            )
    )
    @ApiResponses({
            @ApiResponse(responseCode = "204", description = "업로드를 버림"),
            @ApiResponse(responseCode = "400", description = "식별자 형식 오류",
                    content = @Content(mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = ErrorResponse.class))),
            @ApiResponse(responseCode = "401", description = "인증되지 않은 요청",
                    content = @Content(mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = ErrorResponse.class))),
            @ApiResponse(responseCode = "403", description = "현재 워크스페이스 멤버가 아님 또는 CSRF 검증 실패",
                    content = @Content(mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = ErrorResponse.class))),
            @ApiResponse(responseCode = "404", description = "워크스페이스 없음, 또는 없는 업로드이거나 다른 워크스페이스, 다른 멤버의 업로드",
                    content = @Content(mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = ErrorResponse.class))),
            @ApiResponse(responseCode = "409", description = "이미 녹음이 된 업로드",
                    content = @Content(mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = ErrorResponse.class)))
    })
    void cancel(
            long workspaceId,
            @Parameter(description = "파일 업로드 ID", schema = @Schema(minimum = "1")) long uploadId,
            @Parameter(hidden = true) AuthenticatedMember authenticatedMember
    );
    // @formatter:on
}
