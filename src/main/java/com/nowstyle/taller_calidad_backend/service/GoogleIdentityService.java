package com.nowstyle.taller_calidad_backend.service;

import com.google.api.client.googleapis.auth.oauth2.GoogleIdToken;
import com.google.api.client.googleapis.auth.oauth2.GoogleIdTokenVerifier;
import com.google.api.client.googleapis.javanet.GoogleNetHttpTransport;
import com.google.api.client.json.gson.GsonFactory;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class GoogleIdentityService {
    private static final Logger logger = LoggerFactory.getLogger(GoogleIdentityService.class);

    public record Identity(String subject, String email, String name) {}

    @Value("${google.client-id:}")
    private String clientId;

    public boolean isConfigured() {
        return clientId != null && !clientId.isBlank();
    }

    public Identity verify(String credential) {
        if (credential == null || credential.isBlank() || !isConfigured()) return null;
        try {
            GoogleIdTokenVerifier verifier = new GoogleIdTokenVerifier.Builder(
                    GoogleNetHttpTransport.newTrustedTransport(), GsonFactory.getDefaultInstance())
                    .setAudience(List.of(clientId.trim()))
                    .build();
            GoogleIdToken token = verifier.verify(credential);
            if (token == null) return null;
            GoogleIdToken.Payload payload = token.getPayload();
            if (!Boolean.TRUE.equals(payload.getEmailVerified())) return null;
            String email = payload.getEmail();
            if (email == null || !email.toLowerCase(java.util.Locale.ROOT).endsWith("@gmail.com")) return null;
            Object nameClaim = payload.get("name");
            String name = nameClaim instanceof String value ? value.trim() : "";
            return new Identity(payload.getSubject(), email.trim().toLowerCase(java.util.Locale.ROOT), name);
        } catch (Exception exception) {
            logger.warn("Falló la verificación de la credencial de Google: {}", exception.getMessage());
            return null;
        }
    }
}
