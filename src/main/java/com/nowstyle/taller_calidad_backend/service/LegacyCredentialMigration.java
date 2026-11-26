package com.nowstyle.taller_calidad_backend.service;

import com.nowstyle.taller_calidad_backend.repository.UsuarioRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.beans.factory.annotation.Value;

@Component
public class LegacyCredentialMigration implements CommandLineRunner {
    private final UsuarioRepository users;
    private final PasswordEncoder encoder;
    private final String bootstrapAdminEmail;
    public LegacyCredentialMigration(UsuarioRepository users, PasswordEncoder encoder,
            @Value("${app.bootstrap-admin-email:}") String bootstrapAdminEmail) {
        this.users=users; this.encoder=encoder; this.bootstrapAdminEmail=bootstrapAdminEmail;
    }
    @Override public void run(String... args) {
        users.findAll().stream().filter(u -> u.getPassword()!=null && !u.getPassword().startsWith("$2a$") && !u.getPassword().startsWith("$2b$") && !u.getPassword().startsWith("$2y$")).forEach(u -> {
            u.setPassword(encoder.encode(u.getPassword())); users.save(u);
        });
        if (bootstrapAdminEmail!=null && !bootstrapAdminEmail.isBlank()) {
            users.findByEmail(bootstrapAdminEmail.trim()).ifPresent(u -> { u.setRol("ADMIN"); users.save(u); });
        }
    }
}
