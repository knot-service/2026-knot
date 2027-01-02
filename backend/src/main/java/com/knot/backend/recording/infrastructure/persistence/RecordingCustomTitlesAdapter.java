package com.knot.backend.recording.infrastructure.persistence;

import com.knot.backend.recording.application.RecordingCustomTitles;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class RecordingCustomTitlesAdapter implements RecordingCustomTitles {
    private final JdbcClient jdbc;
    private final Clock clock;

    @Override
    public void save(
            long recordingId,
            String title
    ) {
        jdbc.sql("""
                INSERT INTO recording_custom_titles (recording_id, title, updated_at)
                VALUES (:recordingId, :title, :updatedAt)
                ON CONFLICT (recording_id) DO UPDATE SET title = EXCLUDED.title, updated_at = EXCLUDED.updated_at
                """)
                .param(
                        "recordingId",
                        recordingId
                )
                .param(
                        "title",
                        title
                )
                .param(
                        "updatedAt",
                        Timestamp.from(Instant.now(clock))
                )
                .update();
    }
}
