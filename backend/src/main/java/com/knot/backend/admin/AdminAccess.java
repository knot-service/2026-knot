package com.knot.backend.admin;

import com.knot.backend.auth.domain.model.AuthenticatedMember;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
@RequiredArgsConstructor
class AdminAccess implements WebMvcConfigurer, HandlerInterceptor {
    private final JdbcClient jdbc;

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(this)
                .addPathPatterns("/api/v1/admin/**");
    }

    @Override
    public boolean preHandle(
            HttpServletRequest request,
            HttpServletResponse response,
            Object handler
    ) {
        response.setHeader(
                HttpHeaders.CACHE_CONTROL,
                "private, no-store"
        );
        var auth = SecurityContextHolder.getContext()
                .getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof AuthenticatedMember member) || !jdbc.sql("""
                SELECT EXISTS (SELECT 1 FROM admin_members a JOIN members m ON m.id = a.member_id
                               JOIN oauth_identities o ON o.member_id = m.id AND o.provider = 'GITHUB'
                               WHERE a.member_id = :id AND m.deleted_at IS NULL)
                """)
                .param(
                        "id",
                        member.getMemberId()
                )
                .query(Boolean.class)
                .single()) {
            throw AdminError.ADMIN_ACCESS_DENIED.exception();
        }
        return true;
    }
}
