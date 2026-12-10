package com.knot.backend.admin;

import com.knot.backend.global.exception.ErrorCategory;
import com.knot.backend.global.exception.ErrorCode;
import com.knot.backend.global.exception.ProjectException;
import lombok.Getter;
import lombok.RequiredArgsConstructor;

@Getter
@RequiredArgsConstructor
enum AdminError implements ErrorCode {
    ADMIN_ACCESS_DENIED(
            ErrorCategory.FORBIDDEN,
            "운영 권한이 없습니다"
    ),
    INVALID_ADMIN_QUERY(
            ErrorCategory.INVALID_INPUT,
            "조회 조건을 확인해 주세요"
    ),
    WORKSPACE_NOT_FOUND(
            ErrorCategory.NOT_FOUND,
            "워크스페이스를 찾을 수 없습니다"
    ),
    AUDIO_NOT_AVAILABLE(
            ErrorCategory.NOT_FOUND,
            "재생 가능한 음성이 없습니다"
    );

    private final ErrorCategory category;
    private final String message;

    public String getCode() {
        return name();
    }

    ProjectException exception() {
        return new AdminException(this);
    }

    private static final class AdminException extends ProjectException {
        AdminException(AdminError error) {
            super(error);
        }
    }
}
