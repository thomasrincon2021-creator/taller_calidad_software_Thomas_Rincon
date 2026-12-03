package com.nowstyle.taller_calidad_backend.config;

import com.nowstyle.taller_calidad_backend.service.AuthSessionService;
import jakarta.servlet.http.*;
import org.springframework.http.HttpMethod;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;
import com.nowstyle.taller_calidad_backend.repository.PedidoRepository;

@Component
public class AuthorizationInterceptor implements HandlerInterceptor {
    public static final String SESSION = "authenticatedSession";
    private final AuthSessionService sessions;
    private final PedidoRepository pedidos;
    public AuthorizationInterceptor(AuthSessionService sessions, PedidoRepository pedidos) { this.sessions=sessions; this.pedidos=pedidos; }

    @Override public boolean preHandle(HttpServletRequest req, HttpServletResponse res, Object handler) throws Exception {
        String path=req.getRequestURI(), method=req.getMethod();
        if (HttpMethod.OPTIONS.matches(method)) return true;
        if (!path.startsWith("/api/")) return true;
        if (HttpMethod.POST.matches(method) && path.equals("/api/usuarios/google")) return true;
        if (path.startsWith("/api/usuarios/") && (path.endsWith("/registro") || path.endsWith("/verificar-registro") || path.endsWith("/login") || path.endsWith("/recuperar-password") || path.endsWith("/actualizar-password"))) return true;
        if (path.equals("/api/pagos/notificaciones")) return true;
        if (path.equals("/api/productos") && HttpMethod.GET.matches(method)) return true;
        String header=req.getHeader("Authorization");
        AuthSessionService.Session session = header != null && header.startsWith("Bearer ") ? sessions.get(header.substring(7)) : null;
        if (session == null) { res.sendError(401, "Autenticación requerida."); return false; }
        req.setAttribute(SESSION, session);
        String role=session.role()==null ? "CLIENTE" : session.role().toUpperCase();
        boolean allowed=true;
        if (path.startsWith("/api/actividad")) allowed=role.equals("ADMIN");
        else if (path.startsWith("/api/usuarios")) {
            if (path.matches("/api/usuarios/\\d+/estado") || path.matches("/api/usuarios/\\d+/rol") || (HttpMethod.GET.matches(method) && path.equals("/api/usuarios"))) allowed=role.equals("ADMIN");
            else if (path.matches("/api/usuarios/\\d+")) allowed=role.equals("ADMIN") || path.substring(path.lastIndexOf('/')+1).equals(String.valueOf(session.userId()));
            else allowed=false;
        } else if (path.startsWith("/api/productos") && !HttpMethod.GET.matches(method)) allowed=role.equals("ADMIN") || role.equals("JEFE") || role.equals("EMPLEADO");
        else if (path.startsWith("/api/pagos/")) allowed=role.equals("CLIENTE") || role.equals("ADMIN");
        else if (path.startsWith("/api/pedidos")) {
            boolean staff=role.equals("ADMIN")||role.equals("JEFE")||role.equals("EMPLEADO");
            if (path.equals("/api/pedidos") || path.endsWith("/estado")) allowed=staff;
            else if (path.contains("/usuario/")) allowed=staff || path.endsWith("/usuario/"+session.email());
            else if (path.matches("/api/pedidos/\\d+/mensajes")) {
                Long orderId=Long.valueOf(path.split("/")[3]);
                allowed=staff || pedidos.findById(orderId).map(p -> p.getUsuarioEmail().equalsIgnoreCase(session.email())).orElse(false);
            } else allowed=false;
        }
        if (!allowed) { res.sendError(403, "No tienes permisos para esta operación."); return false; }
        return true;
    }
}
