-- 완료 확인을 통과하기 전의 파일은 녹음이 아니다. recording_id는 recording_sessions 시퀀스에서 미리 받은 번호이고
-- 완료할 때 같은 번호로 녹음을 만든다. 그 전에는 녹음 행이 없으므로 의도적으로 FK를 두지 않는다.
CREATE TABLE recording_file_uploads (
    id                    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    workspace_id          BIGINT       NOT NULL REFERENCES workspaces (id) ON DELETE RESTRICT,
    member_id             BIGINT       NOT NULL REFERENCES members (id) ON DELETE RESTRICT,
    request_id            UUID         NOT NULL,
    recording_id          BIGINT       NOT NULL CHECK (recording_id > 0),
    storage_key           TEXT         NOT NULL,
    content_type          TEXT         NOT NULL,
    content_length        BIGINT       NOT NULL,
    status                VARCHAR(20)  NOT NULL,
    rejection_code        VARCHAR(100),
    reserved_at           TIMESTAMPTZ  NOT NULL,
    upload_url_expires_at TIMESTAMPTZ  NOT NULL,
    completed_at          TIMESTAMPTZ,
    closed_at             TIMESTAMPTZ,
    CONSTRAINT uk_recording_file_uploads_member_request UNIQUE (member_id, request_id),
    CONSTRAINT uk_recording_file_uploads_recording UNIQUE (recording_id),
    CONSTRAINT uk_recording_file_uploads_storage_key UNIQUE (storage_key),
    CONSTRAINT chk_recording_file_uploads_content_length CHECK (content_length BETWEEN 1 AND 524288000),
    CONSTRAINT chk_recording_file_uploads_state CHECK (
        (status = 'RESERVED' AND completed_at IS NULL AND closed_at IS NULL AND rejection_code IS NULL)
        OR (status = 'COMPLETED' AND completed_at IS NOT NULL AND completed_at >= reserved_at
            AND closed_at IS NULL AND rejection_code IS NULL)
        OR (status IN ('CANCELED', 'EXPIRED') AND completed_at IS NULL AND closed_at IS NOT NULL
            AND rejection_code IS NULL)
        OR (status = 'REJECTED' AND completed_at IS NULL AND closed_at IS NOT NULL AND rejection_code IS NOT NULL)
    )
);

CREATE INDEX idx_recording_file_uploads_reserved
    ON recording_file_uploads (upload_url_expires_at, id)
    WHERE status = 'RESERVED';
