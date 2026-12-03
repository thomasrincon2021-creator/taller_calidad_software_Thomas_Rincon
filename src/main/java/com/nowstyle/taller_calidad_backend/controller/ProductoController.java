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
    private static final Set<String> CATEGORIAS_VALIDAS = Set.of("Camisetas", "Hoodies", "Oversize", "Otros");
    private static final int STOCK_MAXIMO_POR_TALLA = 1_000_000;
    private static final double PRECIO_MINIMO = 1_000;
    private static final double PRECIO_MAXIMO = 100_000_000;

    @Autowired
    private ProductoRepository productoRepository;

    @Autowired private ActividadService actividadService;

    @GetMapping
    public List<Producto> listarProductos() {
        return productoRepository.findAll();
    }

    @PostMapping
    public ResponseEntity<?> guardarProducto(@RequestBody Producto producto, HttpServletRequest request) {
        if (producto == null) return ResponseEntity.badRequest().body("Faltan los datos del producto.");
        if (producto.getCodigoBarras() == null || producto.getCodigoBarras().isBlank()) producto.setCodigoBarras(generarCodigoBarras());
        String error = validarProducto(producto, true);
        if (error != null) {
            return ResponseEntity.badRequest().body(error);
        }
        normalizarProducto(producto);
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
            if (productoDetalles == null) return ResponseEntity.badRequest().body("Faltan los datos del producto.");
            Producto producto = productoRepository.findById(id).orElse(null);
            if (producto == null) return ResponseEntity.notFound().build();
            boolean imagenModificada = productoDetalles.getImagen() != null && !productoDetalles.getImagen().isBlank()
                    && !productoDetalles.getImagen().equals(producto.getImagen());
            String error = validarProducto(productoDetalles, imagenModificada);
            if (error != null) return ResponseEntity.badRequest().body(error);
            normalizarProducto(productoDetalles);
            producto.setNombre(productoDetalles.getNombre());
            producto.setDescripcion(productoDetalles.getDescripcion());
            producto.setCategoria(productoDetalles.getCategoria());
            producto.setColor(productoDetalles.getColor());
            producto.setPrecio(productoDetalles.getPrecio());
            producto.setTallasStock(productoDetalles.getTallasStock());
            if (productoDetalles.getImagen() != null && !productoDetalles.getImagen().isBlank()) {
                producto.setImagen(productoDetalles.getImagen());
            }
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

    private void normalizarProducto(Producto producto) {
        producto.setNombre(producto.getNombre().trim());
        if (producto.getCategoria() != null) producto.setCategoria(producto.getCategoria().trim());
        if (producto.getCodigoBarras() != null) producto.setCodigoBarras(producto.getCodigoBarras().trim());
        if (producto.getDescripcion() != null) producto.setDescripcion(producto.getDescripcion().trim());
        if (producto.getColor() != null) producto.setColor(producto.getColor().trim());
    }

    private String validarProducto(Producto producto, boolean validarImagen) {
        if (producto == null || producto.getNombre() == null
                || producto.getNombre().isBlank()) {
            return "El nombre del producto es obligatorio.";
        }

        if (producto.getPrecio() == null || !Double.isFinite(producto.getPrecio())
                || producto.getPrecio() < PRECIO_MINIMO || producto.getPrecio() > PRECIO_MAXIMO
                || producto.getPrecio() != Math.rint(producto.getPrecio())) {
            return "El precio debe ser un valor entero entre 1.000 y 100.000.000 COP.";
        }

        String nombre = producto.getNombre().trim();
        if (nombre.length() < 3 || nombre.length() > 120 || !nombre.codePoints().anyMatch(Character::isLetter)) {
            return "El nombre debe tener entre 3 y 120 caracteres e incluir letras.";
        }
        if (nombre.codePoints().anyMatch(Character::isISOControl)) return "El nombre contiene caracteres no permitidos.";

        String categoria = producto.getCategoria() == null ? "" : producto.getCategoria().trim();
        if (!CATEGORIAS_VALIDAS.contains(categoria)) return "Selecciona una categoría válida.";
        if (producto.getDescripcion() != null && producto.getDescripcion().length() > 500) return "La descripción no puede superar 500 caracteres.";
        if (producto.getDescripcion() != null && producto.getDescripcion().codePoints().anyMatch(Character::isISOControl)
                && producto.getDescripcion().chars().anyMatch(ch -> ch != '\n' && ch != '\r' && ch != '\t' && Character.isISOControl(ch))) {
            return "La descripción contiene caracteres no permitidos.";
        }
        if (producto.getColor() != null && producto.getColor().length() > 60) return "El color no puede superar 60 caracteres.";
        if (producto.getColor() != null && producto.getColor().codePoints().anyMatch(Character::isISOControl)) return "El color contiene caracteres no permitidos.";
        if (producto.getCodigoBarras() != null && !producto.getCodigoBarras().isBlank()
                && !producto.getCodigoBarras().trim().matches("[A-Za-z0-9-]{1,32}")) {
            return "El código de barras solo puede contener letras, números y guiones (máximo 32 caracteres).";
        }

        if (validarImagen) {
            String imagen = producto.getImagen();
            if (imagen == null || imagen.isBlank()) return "Selecciona una imagen para el producto.";
            if (imagen.length() > 10_000_000
                    || !imagen.matches("(?s)^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$")) {
                return "La imagen debe ser JPEG, PNG o WebP válida y no superar el tamaño permitido.";
            }
        }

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
                if (!talla.matches("[A-Z0-9_-]{1,32}")) {
                    return "El nombre de cada talla contiene caracteres no válidos.";
                }
                if (cantidad < 0 || cantidad > STOCK_MAXIMO_POR_TALLA) {
                    return "El stock por talla debe estar entre 0 y 1.000.000 unidades.";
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
