package com.knot.backend.admin;

import com.knot.backend.recording.application.RecordingAudioFinalStorage;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpRange;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.http.ResponseEntity;
import com.knot.backend.global.response.ErrorResponse;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1/admin")
class AdminController {
    private final AdminCatalog catalog;
    private final RecordingAudioFinalStorage storage;

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    ResponseEntity<ErrorResponse> invalidQuery() {
        return ResponseEntity.badRequest()
                .body(new ErrorResponse(AdminError.INVALID_ADMIN_QUERY));
    }

    @GetMapping("/members")
    AdminCatalog.Page<AdminCatalog.Member> members(
            @RequestParam(defaultValue = "name") String sort,
            @RequestParam(defaultValue = "asc") String direction,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return catalog.members(
                sort,
                direction,
                page,
                size
        );
    }

    @GetMapping("/workspaces/{id}")
    AdminCatalog.Workspace workspace(@PathVariable long id) {
        return catalog.workspace(id);
    }

    @GetMapping("/workspaces/{id}/members")
    AdminCatalog.Page<AdminCatalog.WorkspaceMember> workspaceMembers(
            @PathVariable long id,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return catalog.workspaceMembers(
                id,
                page,
                size
        );
    }

    @GetMapping("/workspaces")
    AdminCatalog.Page<AdminCatalog.Workspace> workspaces(
            @RequestParam(required = false) Long memberId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return catalog.workspaces(
                memberId,
                page,
                size
        );
    }

    @GetMapping("/recordings")
    AdminCatalog.Page<AdminCatalog.Recording> recordings(
            @RequestParam(required = false) Long memberId,
            @RequestParam(required = false) Long workspaceId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return catalog.recordings(
                memberId,
                workspaceId,
                page,
                size
        );
    }

    @GetMapping("/recordings/{id}")
    AdminCatalog.Detail detail(@PathVariable long id) {
        return catalog.detail(id);
    }

    @GetMapping("/recordings/{id}/audio")
    void audio(
            @PathVariable long id,
            @RequestHeader(value = HttpHeaders.RANGE, required = false) String range,
            HttpServletResponse response
    ) throws IOException {
        var upload = catalog.audio(id);
        long length = upload.getContentLength();
        long first = 0;
        long last = length - 1;
        response.setHeader(
                HttpHeaders.ACCEPT_RANGES,
                "bytes"
        );
        if (range != null) {
            try {
                List<HttpRange> ranges = HttpRange.parseRanges(range);
                if (ranges.size() != 1) {
                    throw new IllegalArgumentException();
                }
                first = ranges.getFirst()
                        .getRangeStart(length);
                last = ranges.getFirst()
                        .getRangeEnd(length);
                if (first > last || first >= length) {
                    throw new IllegalArgumentException();
                }
            } catch (IllegalArgumentException invalidRange) {
                response.setStatus(416);
                response.setHeader(
                        HttpHeaders.CONTENT_RANGE,
                        "bytes */" + length
                );
                return;
            }
        }
        try (var audio = storage.openFinalRange(
                upload.getStorageKey(),
                upload.getStorageVersionId(),
                first,
                last - first + 1
        )) {
            if (range != null) {
                response.setStatus(206);
                response.setHeader(
                        HttpHeaders.CONTENT_RANGE,
                        "bytes " + first + "-" + last + "/" + length
                );
            }
            response.setContentType(upload.getContentType());
            response.setContentLengthLong(last - first + 1);
            response.setHeader(
                    HttpHeaders.CONTENT_DISPOSITION,
                    "inline"
            );
            audio.transferTo(response.getOutputStream());
        }
    }
}
