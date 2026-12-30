package com.knot.backend.recording.presentation;

import com.knot.backend.auth.domain.model.AuthenticatedMember;
import com.knot.backend.recording.application.RecordingFileUploadCompletionService;
import com.knot.backend.recording.application.RecordingFileUploadService;
import com.knot.backend.recording.application.dto.result.RecordingFileUploadStartResult;
import com.knot.backend.recording.presentation.dto.request.RecordingFileUploadStartRequest;
import com.knot.backend.recording.presentation.dto.response.RecordingFileUploadCompletionResponse;
import com.knot.backend.recording.presentation.dto.response.RecordingFileUploadStartResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/workspaces/{workspaceId}/recordings/file-uploads")
@RequiredArgsConstructor
public class RecordingFileUploadController implements RecordingFileUploadApi {
    private final RecordingFileUploadService recordingFileUploadService;
    private final RecordingFileUploadCompletionService recordingFileUploadCompletionService;

    @Override
    @PostMapping
    public ResponseEntity<RecordingFileUploadStartResponse> start(
            @PathVariable long workspaceId,
            @Valid @RequestBody RecordingFileUploadStartRequest request,
            @AuthenticationPrincipal AuthenticatedMember authenticatedMember
    ) {
        RecordingFileUploadStartResult result = recordingFileUploadService.start(
                workspaceId,
                authenticatedMember.getMemberId(),
                request.toCommand()
        );
        return ResponseEntity.status(startStatus(result))
                .body(RecordingFileUploadStartResponse.from(result));
    }

    @Override
    @PostMapping("/{uploadId}/complete")
    public RecordingFileUploadCompletionResponse complete(
            @PathVariable long workspaceId,
            @PathVariable long uploadId,
            @AuthenticationPrincipal AuthenticatedMember authenticatedMember
    ) {
        return RecordingFileUploadCompletionResponse.from(
                recordingFileUploadCompletionService.complete(
                        workspaceId,
                        authenticatedMember.getMemberId(),
                        uploadId
                )
        );
    }

    @Override
    @DeleteMapping("/{uploadId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancel(
            @PathVariable long workspaceId,
            @PathVariable long uploadId,
            @AuthenticationPrincipal AuthenticatedMember authenticatedMember
    ) {
        recordingFileUploadService.cancel(
                workspaceId,
                authenticatedMember.getMemberId(),
                uploadId
        );
    }

    private HttpStatus startStatus(RecordingFileUploadStartResult result) {
        if (result.created()) {
            return HttpStatus.CREATED;
        }
        return HttpStatus.OK;
    }
}
