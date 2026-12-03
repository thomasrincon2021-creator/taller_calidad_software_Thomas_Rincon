package com.nowstyle.taller_calidad_backend.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

@Configuration
public class SecurityConfig {
    @Bean
    SecurityFilterChain apiSecurity(HttpSecurity http, ApiTokenFilter tokenFilter) throws Exception {
        return http.csrf(csrf -> csrf.disable())
            .cors(cors -> {})
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .httpBasic(basic -> basic.disable())
            .formLogin(form -> form.disable())
            .authorizeHttpRequests(auth -> auth
                .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/usuarios/registro", "/api/usuarios/verificar-registro", "/api/usuarios/login", "/api/usuarios/google", "/api/usuarios/recuperar-password", "/api/usuarios/actualizar-password", "/api/pagos/notificaciones").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/productos").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/usuarios").hasRole("ADMIN")
                .requestMatchers("/api/actividad/**").hasRole("ADMIN")
                .requestMatchers("/api/usuarios/*/estado", "/api/usuarios/*/rol").hasRole("ADMIN")
                .requestMatchers("/api/productos/**").hasAnyRole("ADMIN", "JEFE", "EMPLEADO")
                .requestMatchers(HttpMethod.GET, "/api/pedidos").hasAnyRole("ADMIN", "JEFE", "EMPLEADO")
                .requestMatchers(HttpMethod.PATCH, "/api/pedidos/*/estado").hasAnyRole("ADMIN", "JEFE", "EMPLEADO")
                .requestMatchers("/api/pagos/**").hasAnyRole("ADMIN", "CLIENTE")
                .anyRequest().authenticated())
            .addFilterBefore(tokenFilter, UsernamePasswordAuthenticationFilter.class)
            .build();
    }
}
