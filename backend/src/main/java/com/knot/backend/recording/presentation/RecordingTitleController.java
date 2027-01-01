package com.knot.backend.recording.presentation;

import static com.knot.backend.global.config.OpenApiConfig.ACCESS_TOKEN_COOKIE;

import com.knot.backend.auth.domain.model.AuthenticatedMember;
import com.knot.backend.global.response.ErrorResponse;
import com.knot.backend.recording.application.RecordingTitleService;
import com.knot.backend.recording.presentation.dto.request.RecordingTitleRequest;
import com.knot.backend.recording.presentation.dto.response.RecordingTitleResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@SecurityRequirement(name = ACCESS_TOKEN_COOKIE)
@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1/workspaces/{workspaceId}/recordings")
public class RecordingTitleController {
    private final RecordingTitleService titles;

    @Operation(summary = "녹음 제목 고치기", description = "현재 Workspace 멤버가 녹음 문서를 열 수 있는 녹음의 제목을 고친다. 처리 결과와 관계없이 고칠 수 있다. 고친 제목은 AI 제목과 대체 이름보다 먼저 쓰고, 나중에 만들어진 AI 제목이 덮어쓰지 않는다. 마지막에 저장한 제목을 쓴다.")
    @ApiResponse(responseCode = "200", description = "저장한 제목")
    @ApiResponse(responseCode = "400", description = "INVALID_RECORDING_TITLE: 공백 정리 뒤 비었거나 100자 초과, 제어문자. INVALID_RECORDING_DATA: 양수가 아닌 ID. INVALID_PARAMETER: 형식 오류", content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    @ApiResponse(responseCode = "401", description = "UNAUTHENTICATED: 로그인 필요", content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    @ApiResponse(responseCode = "403", description = "WORKSPACE_ACCESS_DENIED: 현재 Workspace 멤버가 아님", content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    @ApiResponse(responseCode = "404", description = "RECORDING_NOT_FOUND: 없거나 다른 Workspace이거나 녹음 문서를 열 수 없는 녹음. WORKSPACE_NOT_FOUND: 없는 Workspace", content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    @PatchMapping("/{recordingId}/title")
    public RecordingTitleResponse rename(
            @PathVariable long workspaceId,
            @PathVariable long recordingId,
            @RequestBody RecordingTitleRequest request,
            @AuthenticationPrincipal AuthenticatedMember member
    ) {
        return new RecordingTitleResponse(
                recordingId,
                titles.rename(
                        workspaceId,
                        member.getMemberId(),
                        recordingId,
                        request.value()
                )
        );
    }
}
