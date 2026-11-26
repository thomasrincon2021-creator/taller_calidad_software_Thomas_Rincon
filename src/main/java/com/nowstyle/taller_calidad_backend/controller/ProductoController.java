package com.nowstyle.taller_calidad_backend.controller;

import com.nowstyle.taller_calidad_backend.model.Producto;
import com.nowstyle.taller_calidad_backend.repository.ProductoRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ThreadLocalRandom;
import com.nowstyle.taller_calidad_backend.service.ActividadService;
import com.nowstyle.taller_calidad_backend.config.AuthorizationInterceptor;
import com.nowstyle.taller_calidad_backend.service.AuthSessionService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.dao.DataIntegrityViolationException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;


@RestController
@RequestMapping("/api/productos")
@CrossOrigin(origins = "http://localhost:5173")
public class ProductoController {
    private static final Logger LOGGER = LoggerFactory.getLogger(ProductoController.class);

    @Autowired
    private ProductoRepository productoRepository;

    @Autowired private ActividadService actividadService;

    @GetMapping
    public List<Producto> listarProductos() {
        return productoRepository.findAll();
    }

    @PostMapping
    public ResponseEntity<?> guardarProducto(@RequestBody Producto producto, HttpServletRequest request) {
        if (producto.getCodigoBarras() == null || producto.getCodigoBarras().isBlank()) producto.setCodigoBarras(generarCodigoBarras());
        String error = validarProducto(producto);
        if (error != null) {
            return ResponseEntity.badRequest().body(error);
        }
        Producto guardado = productoRepository.save(producto);
        registrarActividad(request, "CREÓ", guardado.getId(), guardado.getNombre());
        return ResponseEntity.ok(guardado);
    }
    public ResponseEntity<?> guardarProducto(Producto producto) { return guardarProducto(producto, null); }

    @DeleteMapping("/{id}")
    public void eliminarProducto(@PathVariable Long id, HttpServletRequest request) {
        productoRepository.findById(id).ifPresent(p -> registrarActividad(request, "ELIMINÓ", id, p.getNombre()));
        productoRepository.deleteById(id);
    }
    public void eliminarProducto(Long id) { eliminarProducto(id, null); }

    @PutMapping("/{id}")
    public ResponseEntity<?> actualizarProducto(@PathVariable Long id, @RequestBody Producto productoDetalles, HttpServletRequest request) {
        try {
            String error = validarProducto(productoDetalles);
            if (error != null) return ResponseEntity.badRequest().body(error);
            Producto producto = productoRepository.findById(id).orElse(null);
            if (producto == null) return ResponseEntity.notFound().build();
            producto.setNombre(productoDetalles.getNombre());
            producto.setDescripcion(productoDetalles.getDescripcion());
            producto.setCategoria(productoDetalles.getCategoria());
            producto.setColor(productoDetalles.getColor());
            producto.setPrecio(productoDetalles.getPrecio());
            producto.setTallasStock(productoDetalles.getTallasStock());
            producto.setImagen(productoDetalles.getImagen()); // <-- CORREGIDO: setImagen con 'n'
            if (productoDetalles.getCodigoBarras() != null && !productoDetalles.getCodigoBarras().isBlank()) producto.setCodigoBarras(productoDetalles.getCodigoBarras());
            else if (producto.getCodigoBarras() == null || producto.getCodigoBarras().isBlank()) producto.setCodigoBarras(generarCodigoBarras());
            Producto actualizado = productoRepository.saveAndFlush(producto);
            registrarActividad(request, "EDITÓ", id, actualizado.getNombre());
            return ResponseEntity.ok(actualizado);
        } catch (DataIntegrityViolationException e) {
            LOGGER.warn("Conflicto al actualizar el producto {}: {}", id, e.getMostSpecificCause().getMessage());
            return ResponseEntity.status(409).body(Map.of("error", "Código de barras repetido o conflicto en las tallas.", "details", e.getMostSpecificCause().getMessage()));
        } catch (Exception e) {
            LOGGER.error("No se pudo actualizar el producto {}", id, e);
            return ResponseEntity.internalServerError().body(Map.of("error", "No se pudo guardar el producto.", "details", e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage()));
        }
    }
    public ResponseEntity<?> actualizarProducto(Long id, Producto productoDetalles) { return actualizarProducto(id, productoDetalles, null); }

    private String generarCodigoBarras() {
        String codigo;
        do { codigo = "NS" + String.format("%012d", ThreadLocalRandom.current().nextLong(1_000_000_000_000L)); }
        while (productoRepository.existsByCodigoBarras(codigo));
        return codigo;
    }

    private void registrarActividad(HttpServletRequest request, String accion, Long id, String detalle) {
        if (actividadService == null) return;
        Object session = request == null ? null : request.getAttribute(AuthorizationInterceptor.SESSION);
        actividadService.registrar(session instanceof AuthSessionService.Session s ? s : null, accion, "PRODUCTO", id, detalle);
    }

    private String validarProducto(Producto producto) {
        if (producto == null || producto.getNombre() == null
                || producto.getNombre().isBlank()) {
            return "El nombre del producto es obligatorio.";
        }

        if (producto.getPrecio() == null || !Double.isFinite(producto.getPrecio())
                || producto.getPrecio() <= 0) {
            return "El precio debe ser un número mayor que cero.";
        }

        if (producto.getNombre().trim().length() > 120) return "El nombre no puede superar 120 caracteres.";
        if (producto.getCategoria() == null || producto.getCategoria().isBlank()) return "La categoría del producto es obligatoria.";
        if (producto.getDescripcion() != null && producto.getDescripcion().length() > 500) return "La descripción no puede superar 500 caracteres.";
        if (producto.getColor() != null && producto.getColor().length() > 60) return "El color no puede superar 60 caracteres.";
        if (producto.getCodigoBarras() != null && producto.getCodigoBarras().length() > 32) return "El código de barras no puede superar 32 caracteres.";

        String tallasStock = producto.getTallasStock();
        if (tallasStock == null || tallasStock.isBlank()) {
            return "Registra al menos una talla con su cantidad de inventario.";
        }

        Set<String> tallasRegistradas = new HashSet<>();
        for (String item : tallasStock.split(",")) {
            String[] partes = item.trim().split(":", -1);
            if (partes.length != 2 || partes[0].isBlank()) {
                return "El inventario debe tener el formato Talla: cantidad.";
            }

            try {
                int cantidad = Integer.parseInt(partes[1].trim());
                String talla = partes[0].trim().toUpperCase();
                if (cantidad < 0) {
                    return "El inventario de cada talla no puede ser negativo.";
                }
                if (!tallasRegistradas.add(talla)) {
                    return "No repitas una talla en el inventario.";
                }
            } catch (NumberFormatException e) {
                return "La cantidad de cada talla debe ser un número entero.";
            }
        }

        return null;
    }
}
