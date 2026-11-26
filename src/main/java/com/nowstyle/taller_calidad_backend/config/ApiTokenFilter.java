package com.nowstyle.taller_calidad_backend.config;

import com.nowstyle.taller_calidad_backend.service.AuthSessionService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import java.io.IOException;
import java.util.List;

@Component
public class ApiTokenFilter extends OncePerRequestFilter {
    private final AuthSessionService sessions;
    public ApiTokenFilter(AuthSessionService sessions) { this.sessions=sessions; }

    @Override protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String header=request.getHeader("Authorization");
        if (header!=null && header.startsWith("Bearer ")) {
            AuthSessionService.Session session=sessions.get(header.substring(7));
            if (session!=null) {
                String role=session.role()==null ? "CLIENTE" : session.role().toUpperCase();
                var authentication=new UsernamePasswordAuthenticationToken(session, null,
                        List.of(new SimpleGrantedAuthority("ROLE_"+role)));
                SecurityContextHolder.getContext().setAuthentication(authentication);
            }
        }
        chain.doFilter(request,response);
    }
}
