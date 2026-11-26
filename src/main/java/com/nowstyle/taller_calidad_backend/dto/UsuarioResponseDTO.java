package com.nowstyle.taller_calidad_backend.dto;

import com.nowstyle.taller_calidad_backend.model.Usuario;

/** Public user representation: credentials are deliberately absent. */
public record UsuarioResponseDTO(Long id, String usuario, String nombreCompleto, String email, String telefono,
        String rol, Boolean activo, Boolean cuponPrimeraCompra, String foto) {
    public static UsuarioResponseDTO from(Usuario u) {
        return new UsuarioResponseDTO(u.getId(), u.getUsuario(), u.getNombreCompleto(), u.getEmail(), u.getTelefono(),
                u.getRol(), u.getActivo(), u.getCuponPrimeraCompra(), u.getFoto());
    }
}
