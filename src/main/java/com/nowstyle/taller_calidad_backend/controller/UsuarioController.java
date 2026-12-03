package com.nowstyle.taller_calidad_backend.controller;

import com.nowstyle.taller_calidad_backend.model.Usuario;
import com.nowstyle.taller_calidad_backend.repository.UsuarioRepository;
import com.nowstyle.taller_calidad_backend.service.EmailService;
import com.nowstyle.taller_calidad_backend.service.ActividadService;
import com.nowstyle.taller_calidad_backend.service.AuthSessionService;
import com.nowstyle.taller_calidad_backend.service.GoogleIdentityService;
import com.nowstyle.taller_calidad_backend.dto.UsuarioResponseDTO;
import com.nowstyle.taller_calidad_backend.dto.LoginResponseDTO;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import jakarta.servlet.http.HttpServletRequest;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.LinkedHashMap;
import java.nio.charset.StandardCharsets;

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

    @Autowired
    private UsuarioRepository usuarioRepository;

    @Autowired
    private EmailService emailService;

    @Autowired(required = false)
    private ActividadService actividadService;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired private AuthSessionService authSessionService;

    @Autowired private GoogleIdentityService googleIdentityService;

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
        if (usuario == null) return ResponseEntity.badRequest().body("Faltan los datos de registro.");
        normalizarDatosRegistro(usuario);
        String errorValidacion = validarDatosRegistro(usuario);
        if (errorValidacion != null) return ResponseEntity.badRequest().body(errorValidacion);

        if (usuarioRepository.findByEmailIgnoreCase(usuario.getEmail()).isPresent()) {
            return ResponseEntity.badRequest().body("El correo electrónico ya está registrado.");
        }
        if (usuarioRepository.findByNombreUsuarioIgnoreCase(usuario.getUsuario()).isPresent()) {
            return ResponseEntity.badRequest().body("El nombre de usuario ya está registrado.");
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

        return ResponseEntity.ok("Código enviado al correo electrónico.");
    }

    private void normalizarDatosRegistro(Usuario usuario) {
        if (usuario.getNombreCompleto() != null) usuario.setNombreCompleto(usuario.getNombreCompleto().trim());
        if (usuario.getUsuario() != null) usuario.setUsuario(usuario.getUsuario().trim());
        if (usuario.getEmail() != null) usuario.setEmail(usuario.getEmail().trim().toLowerCase(Locale.ROOT));
        if (usuario.getTelefono() != null) usuario.setTelefono(usuario.getTelefono().trim());
    }

    private String validarDatosRegistro(Usuario usuario) {
        if (usuario == null) return "Faltan los datos de registro.";

        String nombre = usuario.getNombreCompleto();
        if (nombre == null || nombre.length() < 5 || nombre.length() > 100
                || !nombre.matches("[\\p{L}\\p{M}]+(?:[ .'-][\\p{L}\\p{M}]+)*")) {
            return "El nombre debe tener entre 5 y 100 caracteres y usar letras, espacios o guiones.";
        }

        String nombreUsuario = usuario.getUsuario();
        if (nombreUsuario == null || !nombreUsuario.matches("[A-Za-z0-9._-]{4,60}")) {
            return MENSAJE_USUARIO_INVALIDO + " Usa de 4 a 60 letras, números, puntos, guiones o guiones bajos.";
        }

        String correo = usuario.getEmail();
        if (correo == null || !correo.matches("(?i)[A-Z0-9][A-Z0-9._%+-]{0,63}@gmail\\.com")
                || correo.substring(0, correo.indexOf('@')).contains("..")) {
            return "Ingresa una dirección válida que termine en @gmail.com.";
        }

        if (!telefonoColombianoValido(usuario.getTelefono())) {
            return "El celular debe tener el formato +57 3XXXXXXXXX.";
        }

        String password = usuario.getPassword();
        if (password == null || password.isBlank() || password.length() < 8
                || password.getBytes(StandardCharsets.UTF_8).length > 72
                || !password.matches(".*\\p{L}.*") || !password.matches(".*\\d.*")
                || passwordDebil(password)) {
            return "Usa una contraseña de 8 o más caracteres con letras y números. Evita secuencias como 12345678 o claves comunes.";
        }

        return null;
    }

    private boolean telefonoColombianoValido(String telefono) {
        return telefono != null && telefono.matches("\\+57 3\\d{9}");
    }

    private boolean passwordDebil(String password) {
        String normalizada = password.toLowerCase(Locale.ROOT);
        return normalizada.equals("12345678") || normalizada.equals("87654321")
                || normalizada.equals("password") || normalizada.equals("contraseña")
                || normalizada.equals("qwerty123") || normalizada.equals("abcdefgh")
                || normalizada.matches(".*(012345|123456|234567|345678|456789|987654|876543|765432|654321|543210).*")
                || normalizada.matches(".*(.)\\1{5,}.*");
    }

    // =========================================================
    // REGISTRO - PASO 2
    // =========================================================

    @PostMapping("/verificar-registro")
    public ResponseEntity<?> verificarYGuardar(
            @RequestBody Map<String, Object> payload
    ) {
        if (payload == null) return ResponseEntity.badRequest().body("Faltan los datos de verificación.");
        String email = payload.get(EMAIL) instanceof String value ? value.trim().toLowerCase(Locale.ROOT) : null;
        String codigo = payload.get("codigo") instanceof String value ? value.trim() : null;
        if (email == null || codigo == null || !codigo.matches("\\d{6}")) {
            return ResponseEntity.badRequest().body("El correo o el código de verificación no son válidos.");
        }

        Object datos = payload.get("usuarioData");
        if (!(datos instanceof Map<?, ?> userData)) {
            return ResponseEntity.badRequest().body("Faltan los datos de registro.");
        }
        Usuario nuevoUsuario = new Usuario();
        nuevoUsuario.setUsuario(valorTexto(userData.get("usuario")));
        nuevoUsuario.setNombreCompleto(valorTexto(userData.get("nombreCompleto")));
        nuevoUsuario.setEmail(valorTexto(userData.get(EMAIL)));
        nuevoUsuario.setTelefono(valorTexto(userData.get("telefono")));
        nuevoUsuario.setPassword(valorTexto(userData.get("password")));
        normalizarDatosRegistro(nuevoUsuario);

        if (!email.equals(nuevoUsuario.getEmail())) {
            return ResponseEntity.badRequest().body("El correo no coincide con el registrado para verificación.");
        }
        String errorValidacion = validarDatosRegistro(nuevoUsuario);
        if (errorValidacion != null) return ResponseEntity.badRequest().body(errorValidacion);
        if (usuarioRepository.findByEmailIgnoreCase(email).isPresent()) {
            return ResponseEntity.badRequest().body("El correo electrónico ya está registrado.");
        }
        if (usuarioRepository.findByNombreUsuarioIgnoreCase(nuevoUsuario.getUsuario()).isPresent()) {
            return ResponseEntity.badRequest().body("El nombre de usuario ya está registrado.");
        }
        if (!emailService.validarCodigo(email, codigo)) {
            return ResponseEntity.badRequest().body("Código de verificación incorrecto.");
        }

        nuevoUsuario.setPassword(passwordEncoder.encode(nuevoUsuario.getPassword()));
        nuevoUsuario.setCuponPrimeraCompra(true);
        nuevoUsuario.setActivo(true);
        nuevoUsuario.setRol(ROL_CLIENTE);
        Usuario guardado = usuarioRepository.save(nuevoUsuario);
        return ResponseEntity.ok(usuarioSeguro(guardado));
    }

    private String valorTexto(Object valor) {
        return valor instanceof String texto ? texto : null;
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

    @PostMapping("/google")
    public ResponseEntity<?> autenticarConGoogle(@RequestBody Map<String, Object> payload) {
        if (payload == null) return ResponseEntity.badRequest().body("Falta la credencial de Google.");
        if (!googleIdentityService.isConfigured()) {
            return ResponseEntity.status(503).body("El backend no tiene configurado GOOGLE_CLIENT_ID. Reinícialo con el ID de cliente de Google.");
        }
        String credential = valorTexto(payload.get("credential"));
        GoogleIdentityService.Identity identity = googleIdentityService.verify(credential);
        if (identity == null) {
            return ResponseEntity.status(401).body("Google no aceptó la credencial. Confirma que frontend y backend usen el mismo ID de cliente y vuelve a intentarlo.");
        }

        Optional<Usuario> existente = usuarioRepository.findByGoogleSubject(identity.subject());
        if (existente.isEmpty()) existente = usuarioRepository.findByEmailIgnoreCase(identity.email());
        if (existente.isPresent()) {
            Usuario usuario = existente.get();
            if (Boolean.FALSE.equals(usuario.getActivo())) {
                return ResponseEntity.status(403).body("Tu cuenta está inactiva. Comunícate con el administrador.");
            }
            if (usuario.getGoogleSubject() != null && !usuario.getGoogleSubject().equals(identity.subject())) {
                return ResponseEntity.status(409).body("Esta cuenta ya está vinculada a otra cuenta de Google.");
            }
            if (usuario.getGoogleSubject() == null) {
                usuario.setGoogleSubject(identity.subject());
                usuarioRepository.save(usuario);
            }
            return ResponseEntity.ok(respuestaLoginGoogle(usuario));
        }

        String nombre = valorTexto(payload.get("nombreCompleto"));
        String usuarioNombre = valorTexto(payload.get("usuario"));
        String telefono = valorTexto(payload.get("telefono"));
        if (nombre == null || nombre.isBlank()) {
            return ResponseEntity.ok(Map.of("requierePerfil", true, "email", identity.email(), "nombreCompleto", identity.name()));
        }
        nombre = nombre.trim();
        if (nombre.length() < 5 || nombre.length() > 100
                || !nombre.matches("[\\p{L}\\p{M}]+(?:[ .'-][\\p{L}\\p{M}]+)*")) {
            return ResponseEntity.badRequest().body("El nombre debe tener entre 5 y 100 caracteres y usar letras, espacios o guiones.");
        }
        if (usuarioNombre == null || !usuarioNombre.matches("[A-Za-z0-9._-]{4,60}")) {
            return ResponseEntity.badRequest().body("El usuario debe tener de 4 a 60 letras, números, puntos, guiones o guiones bajos.");
        }
        if (!telefonoColombianoValido(telefono)) {
            return ResponseEntity.badRequest().body("El celular debe tener el formato +57 3XXXXXXXXX.");
        }
        if (usuarioRepository.findByNombreUsuarioIgnoreCase(usuarioNombre).isPresent()) {
            return ResponseEntity.badRequest().body("El nombre de usuario ya está registrado.");
        }

        Usuario nuevo = new Usuario();
        nuevo.setUsuario(usuarioNombre.trim());
        nuevo.setNombreCompleto(nombre);
        nuevo.setEmail(identity.email());
        nuevo.setTelefono(telefono.trim());
        nuevo.setGoogleSubject(identity.subject());
        nuevo.setPassword(null);
        nuevo.setCuponPrimeraCompra(true);
        nuevo.setActivo(true);
        nuevo.setRol(ROL_CLIENTE);
        return ResponseEntity.ok(respuestaLoginGoogle(usuarioRepository.save(nuevo)));
    }

    private LoginResponseDTO respuestaLoginGoogle(Usuario usuario) {
        return new LoginResponseDTO(usuario.getId(), usuario.getUsuario(), usuario.getEmail(), usuario.getTelefono(),
                usuario.getRol(), usuario.getActivo(), usuario.getCuponPrimeraCompra(), usuario.getFoto(),
                authSessionService.create(usuario));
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
