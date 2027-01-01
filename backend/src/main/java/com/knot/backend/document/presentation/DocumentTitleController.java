package com.knot.backend.document.presentation;

import static com.knot.backend.global.config.OpenApiConfig.ACCESS_TOKEN_COOKIE;

import com.knot.backend.auth.domain.model.AuthenticatedMember;
import com.knot.backend.global.response.ErrorResponse;
import com.knot.backend.document.application.DocumentTitleService;
import com.knot.backend.document.presentation.dto.request.DocumentTitleRequest;
import com.knot.backend.document.presentation.dto.response.DocumentTitleResponse;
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
@RequestMapping("/api/v1/workspaces/{workspaceId}/documents")
public class DocumentTitleController {
    private final DocumentTitleService titles;

    @Operation(summary = "문서 제목 고치기", description = "현재 Workspace 멤버가 문서 제목을 고친다. 본문·요약·주제·확인 기록·보관 상태·목록 순서는 바꾸지 않는다. 마지막에 저장한 제목을 쓴다.")
    @ApiResponse(responseCode = "200", description = "저장한 제목")
    @ApiResponse(responseCode = "400", description = "INVALID_DOCUMENT_TITLE: 공백 정리 뒤 비었거나 100자 초과, 제어문자. INVALID_PARAMETER: 형식 오류", content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    @ApiResponse(responseCode = "401", description = "UNAUTHENTICATED: 로그인 필요", content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    @ApiResponse(responseCode = "403", description = "WORKSPACE_ACCESS_DENIED: 현재 Workspace 멤버가 아님", content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    @ApiResponse(responseCode = "404", description = "DOCUMENT_NOT_FOUND: 없거나 다른 Workspace의 문서", content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    @PatchMapping("/{documentId}/title")
    public DocumentTitleResponse rename(
            @PathVariable long workspaceId,
            @PathVariable long documentId,
            @RequestBody DocumentTitleRequest request,
            @AuthenticationPrincipal AuthenticatedMember member
    ) {
        return new DocumentTitleResponse(
                documentId,
                titles.rename(
                        workspaceId,
                        member.getMemberId(),
                        documentId,
                        request.value()
                )
        );
    }
}
