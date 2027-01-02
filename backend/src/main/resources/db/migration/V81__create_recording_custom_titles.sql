-- 사람이 고친 녹음 제목. AI 제목 작업(recording_title_generations)과 나눠 두어 서로 덮어쓰지 않는다.
CREATE TABLE recording_custom_titles (
    recording_id BIGINT PRIMARY KEY REFERENCES recording_sessions(id) ON DELETE CASCADE,
    title VARCHAR(100) NOT NULL CHECK (btrim(title) <> ''),
    updated_at TIMESTAMPTZ NOT NULL
);
