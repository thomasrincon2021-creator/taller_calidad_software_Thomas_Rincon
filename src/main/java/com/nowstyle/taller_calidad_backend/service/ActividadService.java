package com.nowstyle.taller_calidad_backend.service;
import com.nowstyle.taller_calidad_backend.model.RegistroActividad;
import com.nowstyle.taller_calidad_backend.repository.RegistroActividadRepository;
import com.nowstyle.taller_calidad_backend.repository.UsuarioRepository;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import com.nowstyle.taller_calidad_backend.config.AuthorizationInterceptor;
@Service
public class ActividadService {
    private final RegistroActividadRepository repo;
    private final UsuarioRepository users;
    public ActividadService(RegistroActividadRepository repo, UsuarioRepository users){this.repo=repo;this.users=users;}
    public void registrar(String accion,String entidad,Long id,String detalle){
        Object principal=SecurityContextHolder.getContext().getAuthentication()==null?null:SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        AuthSessionService.Session s = principal instanceof AuthSessionService.Session session ? session : null;
        if (s == null && RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attrs) {
            Object requestSession = attrs.getRequest().getAttribute(AuthorizationInterceptor.SESSION);
            if (requestSession instanceof AuthSessionService.Session session) s = session;
        }
        registrar(s, accion, entidad, id, detalle);
    }
    public void registrar(AuthSessionService.Session s,String accion,String entidad,Long id,String detalle){
        if (s == null) return;
        RegistroActividad a=new RegistroActividad(); a.setActorEmail(s.email());
        a.setActorUsuario(users.findById(s.userId()).map(u -> u.getUsuario()).orElse("Usuario"));
        a.setActorRol(s.role()); a.setAccion(accion); a.setEntidad(entidad); a.setEntidadId(id); a.setDetalle(detalle); repo.save(a);
    }
}
