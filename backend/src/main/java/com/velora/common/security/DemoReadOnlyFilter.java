package com.velora.common.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.velora.common.api.ApiError;
import com.velora.common.api.ApiResponse;
import com.velora.common.config.DemoProperties;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Blocks mutating HTTP requests for the configured read-only demo account in one central place.
 * Allows auth lifecycle routes and the pure read/compute affordability check endpoint.
 */
public class DemoReadOnlyFilter extends OncePerRequestFilter {

    public static final String DEMO_READ_ONLY_CODE = "DEMO_READ_ONLY";
    public static final String DEMO_READ_ONLY_MESSAGE =
            "This is a read-only demo account. Create a free account to add, edit, or delete data.";

    private static final Set<String> SAFE_METHODS = Set.of("GET", "HEAD", "OPTIONS");
    private static final String ALLOWED_COMPUTE_POST_PATH = "/api/v1/ai/affordability-check";

    private final DemoProperties demoProperties;
    private final ObjectMapper objectMapper;

    public DemoReadOnlyFilter(DemoProperties demoProperties, ObjectMapper objectMapper) {
        this.demoProperties = demoProperties;
        this.objectMapper = objectMapper;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        if (!demoProperties.isEnabled() || isAllowedRequest(request)) {
            filterChain.doFilter(request, response);
            return;
        }

        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof Jwt jwt) {
            String email = jwt.getClaimAsString("email");
            if (demoProperties.isDemoEmail(email)) {
                response.setStatus(HttpStatus.FORBIDDEN.value());
                response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                ApiResponse<Void> body = ApiResponse.fail(
                        ApiError.of(DEMO_READ_ONLY_CODE, DEMO_READ_ONLY_MESSAGE),
                        request.getRequestURI()
                );
                objectMapper.writeValue(response.getOutputStream(), body);
                return;
            }
        }

        filterChain.doFilter(request, response);
    }

    private boolean isAllowedRequest(HttpServletRequest request) {
        String method = request.getMethod();
        if (SAFE_METHODS.contains(method)) {
            return true;
        }
        String path = request.getRequestURI();
        if (path.startsWith("/api/v1/auth/")) {
            return true;
        }
        return "POST".equals(method) && ALLOWED_COMPUTE_POST_PATH.equals(path);
    }
}
