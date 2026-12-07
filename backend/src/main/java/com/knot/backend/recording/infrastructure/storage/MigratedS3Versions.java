package com.knot.backend.recording.infrastructure.storage;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.Map;

// S3 reissues version IDs on cross-bucket copy. Historical recording manifests
// retain the original IDs because their serialized bytes are hashed.
final class MigratedS3Versions {
    private static final String HEADER = "bucket\tkey\tsource_version_id\tdestination_version_id";
    private final Map<ObjectVersion, String> physical = new HashMap<>();
    private final Map<ObjectVersion, String> logical = new HashMap<>();

    static MigratedS3Versions read(
            String path,
            String bucket,
            String prefix
    ) {
        MigratedS3Versions versions = new MigratedS3Versions();
        if (path.isBlank()) {
            return versions;
        }
        try (BufferedReader reader = Files.newBufferedReader(Path.of(path))) {
            if (!HEADER.equals(reader.readLine())) {
                throw new IllegalArgumentException("Invalid S3 migration mapping header");
            }
            String line;
            while ((line = reader.readLine()) != null) {
                String[] row = line.split(
                        "\t",
                        -1
                );
                if (row.length != 4 || !row[0].equals(bucket) || row[1].isEmpty()
                        || !row[1].startsWith(prefix == null ? "" : prefix) || !validVersion(row[2])
                        || !validVersion(row[3])) {
                    throw new IllegalArgumentException("Invalid S3 migration mapping row");
                }
                put(
                        versions.physical,
                        row[1],
                        row[2],
                        row[3]
                );
                put(
                        versions.logical,
                        row[1],
                        row[3],
                        row[2]
                );
            }
        } catch (IOException exception) {
            throw new UncheckedIOException(
                    "Cannot load S3 migration version mapping",
                    exception
            );
        }
        return versions;
    }

    private static boolean validVersion(String version) {
        return !version.isBlank() && !"null".equals(version);
    }

    private static void put(
            Map<ObjectVersion, String> map,
            String key,
            String version,
            String value
    ) {
        String previous = map.putIfAbsent(
                new ObjectVersion(
                        key,
                        version
                ),
                value
        );
        if (previous != null && !previous.equals(value)) {
            throw new IllegalArgumentException("Ambiguous S3 migration version mapping");
        }
    }

    String physical(
            String key,
            String version
    ) {
        return physical.getOrDefault(
                new ObjectVersion(
                        key,
                        version
                ),
                version
        );
    }

    String logical(
            String key,
            String version
    ) {
        return logical.getOrDefault(
                new ObjectVersion(
                        key,
                        version
                ),
                version
        );
    }

    private record ObjectVersion(
            String key,
            String version
    ) {
    }
}
