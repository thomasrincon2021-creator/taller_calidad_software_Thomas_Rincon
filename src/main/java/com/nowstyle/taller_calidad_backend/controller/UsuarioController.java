package com.nowstyle.taller_calidad_backend.controller;

import com.nowstyle.taller_calidad_backend.model.Usuario;
import com.nowstyle.taller_calidad_backend.repository.UsuarioRepository;
import com.nowstyle.taller_calidad_backend.service.EmailService;
import com.nowstyle.taller_calidad_backend.service.ActividadService;
import com.nowstyle.taller_calidad_backend.service.AuthSessionService;
import com.nowstyle.taller_calidad_backend.dto.UsuarioResponseDTO;
import com.nowstyle.taller_calidad_backend.dto.LoginResponseDTO;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import jakarta.servlet.http.HttpServletRequest;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.LinkedHashMap;

@RestController
@RequestMapping("/api/usuarios")
@CrossOrigin(origins = "http://localhost:5173")
public class UsuarioController {

    private static final String USUARIO_NO_ENCONTRADO =
            "Usuario no encontrado.";

    private static final String EMAIL = "email";

    private static final String ROL_CLIENTE = "CLIENTE";

    private static final String MENSAJE_ERROR_CORREO =
            "El correo electrónico no está asociado a ninguna cuenta.";

    private static final String MENSAJE_USUARIO_INVALIDO =
            "El nombre de usuario no es válido o parece spam.";

    private static final String MENSAJE_CORREO_INVALIDO =
            "Por favor ingresa un correo de Gmail real y válido.";

    @Autowired
    private UsuarioRepository usuarioRepository;

    @Autowired
    private EmailService emailService;

    @Autowired(required = false)
    private ActividadService actividadService;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired private AuthSessionService authSessionService;

    private UsuarioResponseDTO usuarioSeguro(Usuario u) { return UsuarioResponseDTO.from(u); }
    private void registrarActividad(String accion, Long id, String detalle) {
        if (actividadService != null) actividadService.registrar(accion, "USUARIO", id, detalle);
    }

    // =========================================================
    // OBTENER TODOS LOS USUARIOS
    // =========================================================

    @GetMapping
    public ResponseEntity<?> obtenerTodosLosUsuarios() {

        return ResponseEntity.ok(usuarioRepository.findAll().stream().map(this::usuarioSeguro).toList());
    }

    // =========================================================
    // OBTENER USUARIO POR ID
    // =========================================================

    @GetMapping("/{id}")
    public ResponseEntity<?> obtenerUsuarioPorId(@PathVariable Long id) {

        Optional<Usuario> usuarioOpt =
                usuarioRepository.findById(id);

        if (!usuarioOpt.isPresent()) {

            return ResponseEntity.status(404)
                    .body(USUARIO_NO_ENCONTRADO);
        }

        return ResponseEntity.ok(usuarioSeguro(usuarioOpt.get()));
    }

    // =========================================================
    // REGISTRO - PASO 1
    // =========================================================

    @PostMapping("/registro")
    public ResponseEntity<?> registrarUsuario(
            @RequestBody Usuario usuario
    ) {

        // Validar usuario contra spam
        if (
            usuario.getUsuario() == null ||
            usuario.getUsuario().length() < 4 ||
            contienePatronSpam(usuario.getUsuario())
        ) {

            return ResponseEntity.badRequest()
                    .body(MENSAJE_USUARIO_INVALIDO);
        }

        // Validar Gmail
        if (
            usuario.getEmail() == null ||
            !usuario.getEmail()
                    .toLowerCase()
                    .endsWith("@gmail.com")
        ) {

            return ResponseEntity.badRequest()
                    .body(
                        "El correo debe ser estrictamente una cuenta @gmail.com."
                    );
        }

        String usernameEmail =
                usuario.getEmail()
                        .toLowerCase()
                        .split("@")[0];

        if (
            usernameEmail.length() < 4 ||
            !contieneVocal(usernameEmail) ||
            contieneCaracterRepetido(usernameEmail)
        ) {

            return ResponseEntity.badRequest()
                    .body(MENSAJE_CORREO_INVALIDO);
        }

        // Validar teléfono colombiano
        if (
            usuario.getTelefono() == null ||
            !telefonoColombianoValido(usuario.getTelefono())
        ) {

            return ResponseEntity.badRequest()
                    .body(
                        "El número de teléfono debe ser válido para Colombia (+57 3XXXXXXXXX)."
                    );
        }

        // Validar contraseña
        if (
            usuario.getPassword() == null ||
            usuario.getPassword().length() < 8
        ) {

            return ResponseEntity.badRequest()
                    .body(
                        "La contraseña debe tener al menos 8 caracteres."
                    );
        }

        // Verificar correo existente
        if (
            usuarioRepository
                    .findByEmail(usuario.getEmail())
                    .isPresent()
        ) {

            return ResponseEntity.badRequest()
                    .body(
                        "El correo electrónico ya está registrado."
                    );
        }

        // Enviar código
        try {
            emailService.enviarCodigoRegistro(
                    usuario.getEmail()
            );
        } catch (IllegalStateException e) {
            return ResponseEntity.status(503)
                    .body(
                        "No se pudo enviar el código. Revisa las credenciales SMTP del backend."
                    );
        }

        return ResponseEntity.ok(
                "Código enviado al correo electrónico."
        );
    }

    // =========================================================
    // VALIDACIONES SIN EXPRESIONES REGULARES COMPLEJAS
    // =========================================================

    /**
     * Verifica patrones de texto considerados spam.
     */
    private boolean contienePatronSpam(String usuario) {

        String texto = usuario.toLowerCase();

        if (
            texto.contains("asf") ||
            texto.contains("asd") ||
            texto.contains("qwe") ||
            texto.contains("zxc")
        ) {
            return true;
        }

        return contieneCaracterRepetido(texto);
    }

    /**
     * Verifica si un texto contiene tres caracteres consecutivos iguales.
     */
    private boolean contieneCaracterRepetido(String texto) {

        for (int i = 0; i < texto.length() - 2; i++) {

            char actual = texto.charAt(i);

            if (
                texto.charAt(i + 1) == actual &&
                texto.charAt(i + 2) == actual
            ) {
                return true;
            }
        }

        return false;
    }

    /**
     * Verifica si el texto contiene al menos una vocal.
     */
    private boolean contieneVocal(String texto) {

        String textoMinuscula =
                texto.toLowerCase();

        return textoMinuscula.indexOf('a') >= 0
                || textoMinuscula.indexOf('e') >= 0
                || textoMinuscula.indexOf('i') >= 0
                || textoMinuscula.indexOf('o') >= 0
                || textoMinuscula.indexOf('u') >= 0
                || textoMinuscula.indexOf('á') >= 0
                || textoMinuscula.indexOf('é') >= 0
                || textoMinuscula.indexOf('í') >= 0
                || textoMinuscula.indexOf('ó') >= 0
                || textoMinuscula.indexOf('ú') >= 0;
    }

    /**
     * Verifica que el teléfono tenga el formato colombiano esperado.
     */
    private boolean telefonoColombianoValido(String telefono) {

        if (telefono == null) {
            return false;
        }

        if (!telefono.startsWith("+57 3")) {
            return false;
        }

        String numero = telefono.substring(5);

        if (numero.length() != 9) {
            return false;
        }

        for (int i = 0; i < numero.length(); i++) {

            if (!Character.isDigit(numero.charAt(i))) {
                return false;
            }
        }

        return true;
    }

    // =========================================================
    // REGISTRO - PASO 2
    // =========================================================

    @PostMapping("/verificar-registro")
    public ResponseEntity<?> verificarYGuardar(
            @RequestBody Map<String, Object> payload
    ) {

        String email = (String) payload.get(EMAIL);
        String codigo = (String) payload.get("codigo");

        @SuppressWarnings("unchecked")
        Map<String, String> userData =
                (Map<String, String>) payload.get("usuarioData");

        if (emailService.validarCodigo(email, codigo)) {

            Usuario nuevoUsuario = new Usuario();

            nuevoUsuario.setUsuario(
                    userData.get("usuario")
            );
            String nombreCompleto = userData.get("nombreCompleto");
            if (nombreCompleto == null || nombreCompleto.trim().length() < 5 || nombreCompleto.trim().length() > 100) {
                return ResponseEntity.badRequest().body("Ingresa tu nombre completo.");
            }
            nuevoUsuario.setNombreCompleto(nombreCompleto.trim());

            nuevoUsuario.setEmail(email);

            nuevoUsuario.setTelefono(
                    userData.get("telefono")
            );

            nuevoUsuario.setPassword(
                    passwordEncoder.encode(userData.get("password"))
            );

            nuevoUsuario.setCuponPrimeraCompra(true);

            // Estado inicial del nuevo usuario
            nuevoUsuario.setActivo(true);

            // Rol inicial del nuevo usuario
            nuevoUsuario.setRol(ROL_CLIENTE);

            Usuario guardado =
                    usuarioRepository.save(nuevoUsuario);

            return ResponseEntity.ok(usuarioSeguro(guardado));
        }

        return ResponseEntity.status(400)
                .body(
                    "Código de verificación incorrecto."
                );
    }

    // =========================================================
    // LOGIN
    // =========================================================

    @PostMapping("/login")
    public ResponseEntity<?> loginUsuario(
            @RequestBody Usuario loginRequest
    ) {

        Optional<Usuario> usuarioOpt =
                usuarioRepository.findByEmail(
                        loginRequest.getEmail()
                );

        if (!usuarioOpt.isPresent()) {

            usuarioOpt =
                    usuarioRepository.findByNombreUsuario(
                            loginRequest.getEmail()
                    );
        }

        if (usuarioOpt.isPresent()) {

            Usuario usuario = usuarioOpt.get();

            String passwordGuardada = usuario.getPassword();
            String passwordIngresada = loginRequest.getPassword();
            boolean passwordCorrecta = passwordGuardada != null
                && passwordIngresada != null
                && passwordEncoder.matches(passwordIngresada, passwordGuardada);

            if (passwordCorrecta) {

                // Verificar estado
                if (
                    usuario.getActivo() != null &&
                    !usuario.getActivo()
                ) {

                    return ResponseEntity.status(403)
                            .body(
                                "Tu cuenta está inactiva. Comunícate con el administrador."
                            );
                }

                return ResponseEntity.ok(new LoginResponseDTO(usuario.getId(), usuario.getUsuario(),
                        usuario.getEmail(), usuario.getTelefono(), usuario.getRol(), usuario.getActivo(),
                        usuario.getCuponPrimeraCompra(), usuario.getFoto(), authSessionService.create(usuario)));
            }
        }

        return ResponseEntity.status(401)
                .body(
                    "Credenciales incorrectas (Usuario o contraseña inválidos)."
                );
    }

    @PostMapping("/logout")
    public ResponseEntity<?> cerrarSesion(HttpServletRequest request) {
        String authorization=request.getHeader("Authorization");
        if (authorization!=null && authorization.startsWith("Bearer ")) authSessionService.revoke(authorization.substring(7));
        return ResponseEntity.noContent().build();
    }

    // =========================================================
    // RECUPERACIÓN DE CONTRASEÑA
    // =========================================================

    @PostMapping("/recuperar-password")
    public ResponseEntity<?> solicitarRecuperacion(
            @RequestBody Map<String, String> request
    ) {

        String email = request.get(EMAIL);

        if (email == null || email.isEmpty()) {

            return ResponseEntity.badRequest()
                    .body(
                        "El correo es obligatorio."
                    );
        }

        Optional<Usuario> usuarioOpt =
                usuarioRepository.findByEmail(email);

        if (!usuarioOpt.isPresent()) {

            return ResponseEntity.status(404)
                    .body(MENSAJE_ERROR_CORREO);
        }

        try {

            emailService.enviarCodigoRecuperacion(email);

            return ResponseEntity.ok(
                    Map.of(
                        "message",
                        "Código de recuperación enviado al correo."
                    )
            );

        } catch (Exception e) {

            return ResponseEntity.internalServerError()
                    .body(
                        Map.of(
                            "error",
                            "No se pudo enviar el correo de recuperación."
                        )
                    );
        }
    }

    // =========================================================
    // ACTUALIZAR PASSWORD
    // =========================================================

    @PostMapping("/actualizar-password")
    public ResponseEntity<?> actualizarPassword(
            @RequestBody Map<String, String> request
    ) {

        String email = request.get(EMAIL);
        String codigo = request.get("codigo");
        String nuevaPassword =
                request.get("nuevaPassword");

        if (
            nuevaPassword == null ||
            nuevaPassword.length() < 8
        ) {

            return ResponseEntity.badRequest()
                    .body(
                        "La nueva contraseña debe tener al menos 8 caracteres."
                    );
        }

        boolean codigoValido =
                emailService.validarCodigo(
                        email,
                        codigo
                );

        if (!codigoValido) {

            return ResponseEntity.status(400)
                    .body(
                        "Código de verificación incorrecto o expirado."
                    );
        }

        Optional<Usuario> usuarioOpt =
                usuarioRepository.findByEmail(email);

        if (!usuarioOpt.isPresent()) {

            return ResponseEntity.status(404)
                    .body(USUARIO_NO_ENCONTRADO);
        }

        Usuario usuario = usuarioOpt.get();

        usuario.setPassword(passwordEncoder.encode(nuevaPassword));

        usuarioRepository.save(usuario);

        return ResponseEntity.ok(
                Map.of(
                    "message",
                    "Contraseña actualizada exitosamente."
                )
        );
    }

    // =========================================================
    // ACTUALIZAR PERFIL
    // =========================================================

    @PutMapping("/{id}")
    public ResponseEntity<?> actualizarPerfil(
            @PathVariable Long id,
            @RequestBody Usuario datosActualizados
    ) {

        Optional<Usuario> usuarioOpt =
                usuarioRepository.findById(id);

        if (!usuarioOpt.isPresent()) {

            return ResponseEntity.status(404)
                    .body(USUARIO_NO_ENCONTRADO);
        }

        Usuario usuario = usuarioOpt.get();

        if (
            datosActualizados.getUsuario() != null &&
            !datosActualizados.getUsuario().isBlank()
        ) {

            usuario.setUsuario(
                    datosActualizados.getUsuario()
            );
        }

        if (
            datosActualizados.getEmail() != null &&
            !datosActualizados.getEmail().isBlank()
        ) {

            usuario.setEmail(
                    datosActualizados.getEmail()
            );
        }

        if (
            datosActualizados.getTelefono() != null &&
            !datosActualizados.getTelefono().isBlank()
        ) {

            usuario.setTelefono(
                    datosActualizados.getTelefono()
            );
        }

        if (datosActualizados.getFoto() != null) {

            usuario.setFoto(
                    datosActualizados.getFoto()
            );
        }

        Usuario guardado =
                usuarioRepository.save(usuario);

        registrarActividad("ACTUALIZÓ PERFIL", guardado.getId(), guardado.getEmail());

        return ResponseEntity.ok(usuarioSeguro(guardado));
    }

    // =========================================================
    // ACTIVAR / INACTIVAR USUARIO
    // =========================================================

    @PatchMapping("/{id}/estado")
    public ResponseEntity<?> cambiarEstadoUsuario(
            @PathVariable Long id,
            @RequestBody Map<String, Boolean> datos
    ) {

        Optional<Usuario> usuarioOpt =
                usuarioRepository.findById(id);

        if (!usuarioOpt.isPresent()) {

            return ResponseEntity.status(404)
                    .body(USUARIO_NO_ENCONTRADO);
        }

        Boolean activo = datos.get("activo");

        if (activo == null) {

            return ResponseEntity.badRequest()
                    .body(
                        "Debes indicar el estado del usuario."
                    );
        }

        Usuario usuario = usuarioOpt.get();
        Boolean estadoAnterior = usuario.getActivo();
        usuario.setActivo(activo);

        Usuario guardado =
                usuarioRepository.save(usuario);

        registrarActividad("CAMBIÓ ESTADO", guardado.getId(), estadoAnterior + " → " + activo + " · " + guardado.getEmail());

        return ResponseEntity.ok(usuarioSeguro(guardado));
    }

    // =========================================================
    // CAMBIAR ROL
    // =========================================================

    @PatchMapping("/{id}/rol")
    public ResponseEntity<?> cambiarRolUsuario(
            @PathVariable Long id,
            @RequestBody Map<String, String> datos
    ) {

        Optional<Usuario> usuarioOpt =
                usuarioRepository.findById(id);

        if (!usuarioOpt.isPresent()) {

            return ResponseEntity.status(404)
                    .body(USUARIO_NO_ENCONTRADO);
        }

        String nuevoRol = datos.get("rol");

        if (nuevoRol == null || nuevoRol.isBlank()) {

            return ResponseEntity.badRequest()
                    .body("Debes indicar un rol.");
        }

        nuevoRol = nuevoRol.toUpperCase();

        // Roles permitidos
        if (
            !nuevoRol.equals(ROL_CLIENTE) &&
            !nuevoRol.equals("EMPLEADO") &&
            !nuevoRol.equals("JEFE") &&
            !nuevoRol.equals("ADMIN")
        ) {

            return ResponseEntity.badRequest()
                    .body(
                        "Rol inválido. Usa CLIENTE, EMPLEADO, JEFE o ADMIN."
                    );
        }

        Usuario usuario = usuarioOpt.get();
        String rolAnterior = usuario.getRol();
        usuario.setRol(nuevoRol);

        Usuario guardado =
                usuarioRepository.save(usuario);

        registrarActividad("CAMBIÓ ROL", guardado.getId(), rolAnterior + " → " + nuevoRol + " · " + guardado.getEmail());

        return ResponseEntity.ok(usuarioSeguro(guardado));
    }
}
