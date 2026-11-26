package com.nowstyle.taller_calidad_backend.service;

import com.nowstyle.taller_calidad_backend.model.Usuario;
import org.springframework.stereotype.Service;
import com.nowstyle.taller_calidad_backend.repository.UsuarioRepository;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class AuthSessionService {
    public record Session(Long userId, String email, String role, Instant expiresAt) {}
    private final ConcurrentHashMap<String, Session> sessions = new ConcurrentHashMap<>();
    private final SecureRandom random = new SecureRandom();
    private final UsuarioRepository users;
    public AuthSessionService(UsuarioRepository users) { this.users=users; }
    public String create(Usuario user) {
        byte[] bytes = new byte[32]; random.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        sessions.put(token, new Session(user.getId(), user.getEmail(), user.getRol(), Instant.now().plusSeconds(43200)));
        return token;
    }
    public Session get(String token) {
        Session s = sessions.get(token);
        if (s != null && s.expiresAt().isBefore(Instant.now())) { sessions.remove(token); return null; }
        if (s != null) {
            var user=users.findById(s.userId()).orElse(null);
            if (user==null || Boolean.FALSE.equals(user.getActivo())) { sessions.remove(token); return null; }
            s=new Session(user.getId(), user.getEmail(), user.getRol(), s.expiresAt());
            sessions.put(token,s);
        }
        return s;
    }
    public void revoke(String token) { sessions.remove(token); }
}
