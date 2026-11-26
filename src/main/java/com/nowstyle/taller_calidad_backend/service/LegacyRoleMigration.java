package com.nowstyle.taller_calidad_backend.service;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** Renombra una sola vez los antiguos perfiles de empleado a jefe. */
@Component
public class LegacyRoleMigration implements ApplicationRunner {
    private final JdbcTemplate jdbc;
    public LegacyRoleMigration(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    @Override public void run(ApplicationArguments args) {
        jdbc.execute("CREATE TABLE IF NOT EXISTS migraciones_aplicadas (version VARCHAR(100) PRIMARY KEY, aplicada_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP)");
        int registrada = jdbc.update("INSERT IGNORE INTO migraciones_aplicadas(version) VALUES (?)", "roles-jefe-empleado-v1");
        if (registrada == 1) jdbc.update("UPDATE usuarios SET rol='JEFE' WHERE UPPER(rol)='EMPLEADO'");
    }
}
