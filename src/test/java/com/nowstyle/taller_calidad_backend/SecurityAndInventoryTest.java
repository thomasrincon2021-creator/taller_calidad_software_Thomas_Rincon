package com.nowstyle.taller_calidad_backend;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nowstyle.taller_calidad_backend.config.AuthorizationInterceptor;
import com.nowstyle.taller_calidad_backend.dto.UsuarioResponseDTO;
import com.nowstyle.taller_calidad_backend.model.Producto;
import com.nowstyle.taller_calidad_backend.model.Usuario;
import com.nowstyle.taller_calidad_backend.repository.PedidoRepository;
import com.nowstyle.taller_calidad_backend.repository.UsuarioRepository;
import com.nowstyle.taller_calidad_backend.service.AuthSessionService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import java.util.Optional;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class SecurityAndInventoryTest {
    private Usuario user(Long id, String role) {
        Usuario u=new Usuario(); u.setId(id); u.setEmail("cliente@example.com"); u.setUsuario("cliente");
        u.setPassword("clave-original"); u.setRol(role); u.setActivo(true); return u;
    }

    @Test void bcryptValidaClaveSinGuardarTextoPlano() {
        BCryptPasswordEncoder encoder=new BCryptPasswordEncoder();
        String hash=encoder.encode("clave-segura");
        assertNotEquals("clave-segura", hash);
        assertTrue(encoder.matches("clave-segura", hash));
        assertFalse(encoder.matches("otra-clave", hash));
    }

    @Test void dtoPublicoNoIncluyePassword() throws Exception {
        String json=new ObjectMapper().writeValueAsString(UsuarioResponseDTO.from(user(4L,"CLIENTE")));
        assertFalse(json.contains("password"));
        assertFalse(json.contains("clave-original"));
    }

    @Test void clienteNoPuedeListarUsuariosYCatalogoSiguePublico() throws Exception {
        UsuarioRepository users=mock(UsuarioRepository.class);
        when(users.findById(1L)).thenReturn(Optional.of(user(1L,"CLIENTE")));
        AuthSessionService sessions=new AuthSessionService(users);
        String token=sessions.create(user(1L,"CLIENTE"));
        AuthorizationInterceptor interceptor=new AuthorizationInterceptor(sessions, mock(PedidoRepository.class));

        MockHttpServletRequest privateRequest=new MockHttpServletRequest("GET","/api/usuarios");
        privateRequest.addHeader("Authorization","Bearer "+token);
        MockHttpServletResponse privateResponse=new MockHttpServletResponse();
        assertFalse(interceptor.preHandle(privateRequest,privateResponse,new Object()));
        assertEquals(403,privateResponse.getStatus());

        HttpServletRequest publicRequest=new MockHttpServletRequest("GET","/api/productos");
        HttpServletResponse publicResponse=new MockHttpServletResponse();
        assertTrue(interceptor.preHandle(publicRequest,publicResponse,new Object()));
    }

    @Test void administradorPuedeListarUsuarios() throws Exception {
        UsuarioRepository users=mock(UsuarioRepository.class);
        when(users.findById(2L)).thenReturn(Optional.of(user(2L,"ADMIN")));
        AuthSessionService sessions=new AuthSessionService(users);
        String token=sessions.create(user(2L,"ADMIN"));
        AuthorizationInterceptor interceptor=new AuthorizationInterceptor(sessions, mock(PedidoRepository.class));
        MockHttpServletRequest request=new MockHttpServletRequest("GET","/api/usuarios");
        request.addHeader("Authorization","Bearer "+token);
        assertTrue(interceptor.preHandle(request,new MockHttpServletResponse(),new Object()));
    }

    @Test void inventarioSeRepresentaPorTallaYRechazaFormatoInvalido() {
        Producto producto=new Producto();
        producto.setTallasStock("S:2,M:4");
        assertEquals(2,producto.stockPara("s"));
        producto.descontarStock("M",3);
        assertEquals("S:2,M:1",producto.getTallasStock());
        assertThrows(IllegalArgumentException.class,() -> producto.setTallasStock("S:no-es-numero"));
    }
}
