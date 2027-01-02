package com.knot.backend.document.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.knot.backend.document.domain.DocumentErrorCode;
import com.knot.backend.document.domain.DocumentException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;

class DocumentTitleTest {

    @Test
    @DisplayName("앞뒤 공백을 빼고 줄바꿈과 이어진 공백을 한 칸으로 바꾼다")
    void edit_success_collapsesWhitespace() {
        // when
        String title = DocumentTitle.edit("  회원\n\t정책   논의 ");

        // then
        assertThat(title).isEqualTo("회원 정책 논의");
    }

    @Test
    @DisplayName("정리한 제목은 100자까지 받고 101자는 거절한다")
    void edit_boundary_length() {
        // when & then
        assertThat(DocumentTitle.edit(" " + "가".repeat(100) + " ")).hasSize(100);
        assertInvalid("가".repeat(101));
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"", "   ", "　\n", "가\u0000나"})
    @DisplayName("비었거나 공백뿐이거나 제어문자가 든 제목은 거절한다")
    void edit_fail_invalid(String input) {
        // when & then
        assertInvalid(input);
    }

    private void assertInvalid(String input) {
        assertThatThrownBy(() -> DocumentTitle.edit(input)).isInstanceOf(DocumentException.class)
                .extracting("errorCode")
                .isEqualTo(DocumentErrorCode.INVALID_DOCUMENT_TITLE);
    }
}
