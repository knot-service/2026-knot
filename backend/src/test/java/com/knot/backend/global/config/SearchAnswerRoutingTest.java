package com.knot.backend.global.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;

import com.knot.backend.search.domain.SearchException;
import com.knot.backend.search.infrastructure.llm.SearchAgentHttp;
import com.knot.backend.search.infrastructure.llm.SearchLlmClient;
import com.knot.backend.search.infrastructure.llm.SearchSpringAiModel;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class SearchAnswerRoutingTest {

    private final SearchAgentConfig config = new SearchAgentConfig();
    private final SearchAgentHttp http = mock(SearchAgentHttp.class);
    private final SearchLlmClient original = mock(SearchLlmClient.class);
    private final SearchSpringAiModel springAi = mock(SearchSpringAiModel.class);

    @Test
    void keepsExistingRoutingWhenPrimaryIsDisabled() {
        var routing = config.searchAnswerRouting(
                http,
                false,
                "",
                "gpt-6.2-sol",
                true,
                "test-fallback-key",
                "gpt-6-luna"
        );

        assertThat(routing.primaryOr(original)).isSameAs(original);
        assertThat(routing.springAiOr(Optional.of(springAi))).containsSame(springAi);
        assertThat(routing.fallback()).isPresent();
    }

    @Test
    void selectsOpenAiWithoutReusingTheExistingProviderOrFallback() {
        var routing = config.searchAnswerRouting(
                http,
                true,
                "test-primary-key",
                "gpt-6.2-sol",
                true,
                "",
                "gpt-6-luna"
        );

        assertThat(routing.primary()).isPresent();
        assertThat(routing.primaryOr(original)).isSameAs(
                routing.primary()
                        .orElseThrow()
        );
        assertThat(routing.springAiOr(Optional.of(springAi))).isEmpty();
        assertThat(routing.fallback()).isEmpty();
    }

    @Test
    void rejectsAnEnabledPrimaryWithoutAKey() {
        assertThatThrownBy(
                () -> config.searchAnswerRouting(
                        http,
                        true,
                        "",
                        "gpt-6.2-sol",
                        false,
                        "",
                        "gpt-6-luna"
                )
        ).isInstanceOf(SearchException.class);
    }
}
