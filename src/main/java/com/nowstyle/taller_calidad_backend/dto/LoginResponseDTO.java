package com.nowstyle.taller_calidad_backend.dto;

public record LoginResponseDTO(Long id, String usuario, String email, String telefono,
        String rol, Boolean activo, Boolean cuponPrimeraCompra, String foto, String token) {}
