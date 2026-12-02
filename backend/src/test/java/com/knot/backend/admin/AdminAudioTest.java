package com.knot.backend.admin;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;
import com.knot.backend.recording.application.RecordingAudioFinalStorage;
import com.knot.backend.recording.domain.model.RecordingAudioUpload;
import java.io.ByteArrayInputStream;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletResponse;

class AdminAudioTest {
    private final AdminCatalog catalog = mock(AdminCatalog.class);
    private final RecordingAudioFinalStorage storage = mock(RecordingAudioFinalStorage.class);
    private final AdminController controller = new AdminController(
            catalog,
            storage
    );

    @Test
    void streamsOnlyTheRequestedBytesOfThePinnedVersion() throws Exception {
        RecordingAudioUpload upload = mock(RecordingAudioUpload.class);
        when(catalog.audio(17)).thenReturn(upload);
        when(upload.getContentLength()).thenReturn(5L);
        when(upload.getContentType()).thenReturn("audio/wav");
        when(upload.getStorageKey()).thenReturn("final.wav");
        when(upload.getStorageVersionId()).thenReturn("v1");
        when(
                storage.openFinalRange(
                        "final.wav",
                        "v1",
                        3,
                        2
                )
        ).thenReturn(new ByteArrayInputStream(new byte[]{4, 5}));
        var response = new MockHttpServletResponse();
        controller.audio(
                17,
                "bytes=-2",
                response
        );
        assertThat(response.getStatus()).isEqualTo(206);
        assertThat(response.getHeader("Content-Range")).isEqualTo("bytes 3-4/5");
        assertThat(response.getContentAsByteArray()).containsExactly(
                4,
                5
        );
    }

    @Test
    void rejectsUnsatisfiableRangeBeforeOpeningStorage() throws Exception {
        RecordingAudioUpload upload = mock(RecordingAudioUpload.class);
        when(catalog.audio(17)).thenReturn(upload);
        when(upload.getContentLength()).thenReturn(5L);
        var response = new MockHttpServletResponse();
        controller.audio(
                17,
                "bytes=8-",
                response
        );
        assertThat(response.getStatus()).isEqualTo(416);
        assertThat(response.getHeader("Content-Range")).isEqualTo("bytes */5");
        verifyNoInteractions(storage);
    }
}
