package com.nowstyle.taller_calidad_backend;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class TallerCalidadBackendApplication {

	public static void main(String[] args) {
		SpringApplication.run(TallerCalidadBackendApplication.class, args);
	}

}
