package com.nowstyle.taller_calidad_backend.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.security.MessageDigest;
import java.time.OffsetDateTime;
import java.time.ZoneId;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.interceptor.TransactionAspectSupport;
import org.springframework.transaction.NoTransactionException;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.PathVariable;
import jakarta.servlet.http.HttpServletRequest;
import com.nowstyle.taller_calidad_backend.config.AuthorizationInterceptor;
import com.nowstyle.taller_calidad_backend.service.AuthSessionService;

import com.nowstyle.taller_calidad_backend.model.DetallePedido;
import com.nowstyle.taller_calidad_backend.model.MensajePedido;
import com.nowstyle.taller_calidad_backend.model.Pedido;
import com.nowstyle.taller_calidad_backend.model.Producto;
import com.nowstyle.taller_calidad_backend.model.Usuario;
import com.nowstyle.taller_calidad_backend.repository.MensajePedidoRepository;
import com.nowstyle.taller_calidad_backend.repository.PedidoRepository;
import com.nowstyle.taller_calidad_backend.repository.ProductoRepository;
import com.nowstyle.taller_calidad_backend.repository.UsuarioRepository;
import com.nowstyle.taller_calidad_backend.service.EmailService;

@RestController
@RequestMapping("/api/pagos")
@CrossOrigin(origins = "http://localhost:5173")
public class PagoController {

    private static final String TALLA_UNICA = "Única";
    private static final String CAMPO_ERROR = "error";
    private static final String CAMPO_ITEMS = "items";

    @Autowired
    private PedidoRepository pedidoRepository;

    @Autowired
    private UsuarioRepository usuarioRepository;

    @Autowired
    private ProductoRepository productoRepository;

    @Autowired
    private MensajePedidoRepository mensajePedidoRepository;

    @Autowired
    private EmailService emailService;

    @Autowired
    private ObjectMapper objectMapper;

    @Value("${mercadopago.access.token}")
    private String mercadoPagoAccessToken;

    @Value("${mercadopago.webhook.secret:}") private String webhookSecret;
    @Value("${mercadopago.notification.url:}") private String notificationUrl;
    @Value("${app.frontend-url:http://localhost:5173}") private String frontendUrl;
    @Value("${payments.mode:demo}") private String paymentMode = "demo";

    /**
     * Representa un producto del carrito preparado para validar y actualizar
     * posteriormente el inventario.
     */
    private static class ItemStock {

        private Long productoId;
        private String talla;
        private Integer cantidad;

        public ItemStock(Long productoId, String talla, Integer cantidad) {
            this.productoId = productoId;
            this.talla = talla;
            this.cantidad = cantidad;
        }

        public Long getProductoId() {
            return productoId;
        }

        public String getTalla() {
            return talla;
        }

        public Integer getCantidad() {
            return cantidad;
        }
    }

    /**
     * Agrupa los datos necesarios para crear un pedido.
     */
    private static class DatosPedido {

        private String usuarioEmail;
        private String direccionEnvio;
        private String ciudadEnvio;
        private String departamentoEnvio;
        private String nombreDestinatario;
        private String telefonoEnvio;
        private String documentoEnvio;
        private String barrioEnvio;
        private String indicacionesEnvio;
        private String tipoEnvio;
        private String metodoPago;
        private Double subtotal;
        private Double descuentoAplicado;
        private Double costoEnvio;
        private Double totalFinal;
        private List<DetallePedido> detalles;

        public DatosPedido() {
            // Constructor vacío para facilitar la creación del objeto.
        }
    }

    /**
     * Convierte el campo tallasStock del producto a un mapa.
     */
    private Map<String, Integer> obtenerStockPorTalla(String tallasStock) {

        Map<String, Integer> stockPorTalla = new LinkedHashMap<>();

        if (tallasStock == null || tallasStock.isBlank()) {
            return stockPorTalla;
        }

        String[] pares = tallasStock.split(",");

        for (String par : pares) {
            procesarParStock(par, stockPorTalla);
        }

        return stockPorTalla;
    }

    /**
     * Procesa un elemento individual del inventario por talla.
     */
    private void procesarParStock(
        String par,
        Map<String, Integer> stockPorTalla
    ) {

        String valor = par.trim();

        if (valor.isEmpty()) {
            return;
        }

        String[] partes = valor.split(":", 2);

        if (partes.length < 2) {
            return;
        }

        String talla = partes[0].trim();

        if (talla.isEmpty()) {
            return;
        }

        try {

            Integer stock = Integer.parseInt(
                partes[1].trim()
            );

            stockPorTalla.put(
                talla.toUpperCase(),
                stock
            );

        } catch (NumberFormatException e) {

            throw new IllegalStateException(
                "El inventario del producto contiene un stock inválido para la talla "
                + talla + "."
            );
        }
    }

    /**
     * Convierte el mapa de stock nuevamente al formato:
     * S:10,M:15,L:20
     */
    private String convertirStockAString(
        Map<String, Integer> stockPorTalla
    ) {

        return stockPorTalla.entrySet()
            .stream()
            .map(entry -> entry.getKey() + ":" + entry.getValue())
            .reduce((a, b) -> a + "," + b)
            .orElse("");
    }

    /**
     * Valida que un producto tenga suficiente inventario para una talla.
     */
    private void validarStockProducto(
        Long productoId,
        String talla,
        Integer cantidad
    ) {

        validarDatosStock(productoId, cantidad);

        Producto producto = obtenerProducto(productoId);

        String tallaBuscada = normalizarTalla(talla);
        Integer stockActual = producto.stockPara(tallaBuscada);

        validarDisponibilidadStock(
            stockActual,
            tallaBuscada,
            producto.getNombre(),
            cantidad
        );
    }

    /**
     * Valida los datos básicos del producto del carrito.
     */
    private void validarDatosStock(
        Long productoId,
        Integer cantidad
    ) {

        if (productoId == null) {
            throw new IllegalStateException(
                "El producto del carrito no tiene un ID válido."
            );
        }

        if (cantidad == null || cantidad <= 0) {
            throw new IllegalStateException(
                "La cantidad del producto debe ser mayor que cero."
            );
        }
    }

    /**
     * Obtiene un producto por su ID.
     */
    private Producto obtenerProducto(Long productoId) {

        Optional<Producto> productoOpt =
            productoRepository.findByIdForUpdate(productoId);

        if (productoOpt.isEmpty()) {
            throw new IllegalStateException(
                "No se encontró el producto con ID " + productoId + "."
            );
        }

        return productoOpt.get();
    }

    /**
     * Normaliza la talla recibida desde el carrito.
     */
    private String normalizarTalla(String talla) {

        if (talla == null || talla.isBlank()) {
            return TALLA_UNICA;
        }

        return talla.trim();
    }

    /**
     * Valida que exista suficiente inventario.
     */
    private void validarDisponibilidadStock(
        Integer stockActual,
        String talla,
        String nombreProducto,
        Integer cantidad
    ) {

        if (stockActual == null) {
            throw new IllegalStateException(
                "La talla " + talla
                + " no está disponible en el inventario del producto "
                + nombreProducto + "."
            );
        }

        if (stockActual < cantidad) {
            throw new IllegalStateException(
                "No hay suficiente stock para la talla "
                + talla
                + ". Stock disponible: "
                + stockActual
                + ", cantidad solicitada: "
                + cantidad
                + "."
            );
        }
    }

    /**
     * Descuenta el inventario de un producto.
     */
    private void actualizarStockProducto(
        Long productoId,
        String talla,
        Integer cantidad
    ) {

        Producto producto = obtenerProducto(productoId);

        String tallaBuscada = normalizarTalla(talla);
        producto.descontarStock(tallaBuscada, cantidad);

        productoRepository.save(producto);
    }

    private void reponerStockProducto(Long productoId, String talla, Integer cantidad) {
        Producto producto=obtenerProducto(productoId);
        producto.reponerStock(normalizarTalla(talla), cantidad);
        productoRepository.save(producto);
    }

    /**
     * Valida el stock antes de realizar el descuento.
     */
    private void validarStockParaActualizar(
        Integer stockActual,
        String talla,
        Integer cantidad
    ) {

        if (stockActual == null) {
            throw new IllegalStateException(
                "La talla " + talla
                + " no está disponible en el inventario."
            );
        }

        if (stockActual < cantidad) {
            throw new IllegalStateException(
                "No hay suficiente stock para la talla "
                + talla + "."
            );
        }
    }

    /**
     * Obtiene un valor String del mapa de datos.
     */
    private String obtenerTexto(
        Map<String, Object> datos,
        String campo
    ) {

        Object valor = datos.get(campo);

        if (valor == null) {
            return "";
        }

        return String.valueOf(valor).trim();
    }

    /**
     * Obtiene un valor numérico Double.
     */
    private Double obtenerDouble(
        Map<String, Object> datos,
        String campo
    ) {

        Object valor = datos.get(campo);

        if (valor instanceof Number number) {
            return number.doubleValue();
        }

        return 0d;
    }

    /**
     * Obtiene un valor numérico Long.
     */
    private Long obtenerLong(
        Map<String, Object> datos,
        String campo
    ) {

        Object valor = datos.get(campo);

        if (valor instanceof Number number) {
            return number.longValue();
        }

        return null;
    }

    /**
     * Obtiene un valor numérico Integer.
     */
    private Integer obtenerInteger(
        Map<String, Object> datos,
        String campo
    ) {

        Object valor = datos.get(campo);

        if (valor instanceof Number number) {
            return number.intValue();
        }

        return 1;
    }

    /**
     * Verifica que el carrito tenga elementos válidos.
     */
    private void validarCarrito(
        Map<String, Object> ordenData
    ) {

        if (
            ordenData == null
            || ordenData.isEmpty()
            || !(ordenData.get(CAMPO_ITEMS) instanceof List)
            || ((List<?>) ordenData.get(CAMPO_ITEMS)).isEmpty()
        ) {

            throw new IllegalStateException(
                "El carrito no puede estar vacío."
            );
        }
    }

    /**
     * Obtiene la lista de elementos del carrito.
     */
    private List<?> obtenerItems(
        Map<String, Object> ordenData
    ) {

        return (List<?>) ordenData.get(CAMPO_ITEMS);
    }

    /**
     * Crea los detalles del pedido y prepara el inventario.
     */
    private List<DetallePedido> crearDetallesPedido(
        List<?> itemsRaw,
        List<ItemStock> itemsParaStock
    ) {

        List<DetallePedido> detalles =
            new ArrayList<>();

        for (Object itemRaw : itemsRaw) {

            Map<String, Object> itemMap =
                convertirItemAMapa(itemRaw);

            Long productoId =
                obtenerLong(itemMap, "productoId");

            Integer cantidad =
                obtenerInteger(itemMap, "cantidad");

            String talla =
                obtenerTalla(itemMap);

            validarStockProducto(
                productoId,
                talla,
                cantidad
            );

            itemsParaStock.add(
                new ItemStock(
                    productoId,
                    talla,
                    cantidad
                )
            );

            detalles.add(
                crearDetallePedido(
                    itemMap,
                    productoId,
                    cantidad,
                    talla
                )
            );
        }

        return detalles;
    }

    /** Calcula el subtotal con precios del catálogo, no con valores del navegador. */
    private double calcularSubtotalVerificado(List<?> itemsRaw) {
        double subtotalCalculado = 0;

        for (Object itemRaw : itemsRaw) {
            Map<String, Object> item = convertirItemAMapa(itemRaw);
            Long productoId = obtenerLong(item, "productoId");
            Integer cantidad = obtenerInteger(item, "cantidad");
            validarProductoYCantidad(productoId, cantidad);

            Producto producto = obtenerProducto(productoId);
            if (producto.getPrecio() == null || producto.getPrecio() <= 0) {
                throw new IllegalStateException("El producto no tiene un precio válido.");
            }
            double precioUnitario = producto.getPrecio()
                + obtenerExtraEstampado(item);
            subtotalCalculado += precioUnitario * cantidad;
        }

        return subtotalCalculado;
    }

    private void validarProductoYCantidad(Long productoId, Integer cantidad) {
        if (productoId == null || cantidad == null || cantidad <= 0) {
            throw new IllegalStateException(
                "Cada producto debe tener un identificador y una cantidad mayor que cero."
            );
        }
    }

    /** Lee el costo del estampado y rechaza valores negativos o no numéricos. */
    private double obtenerExtraEstampado(Map<String, Object> item) {
        Object personalizacion = item.get("personalizacion");
        if (personalizacion == null || String.valueOf(personalizacion).isBlank()) {
            return 0;
        }

        try {
            JsonNode datos = objectMapper.readTree(String.valueOf(personalizacion));
            String ubicacion = datos.path("ubicacion").asText("");
            double costoUbicacion = switch (ubicacion) {
                case "frente", "espalda", "pantalon-frente", "pantalon-espalda" -> 10000;
                case "ambos", "pantalon-ambos" -> 18000;
                default -> throw new IllegalStateException(
                    "La ubicación seleccionada para el estampado no es válida."
                );
            };
            JsonNode imagenes = datos.path("imagenes");
            int cantidadImagenes = imagenes.isArray() ? imagenes.size() : 0;
            if (cantidadImagenes > 3) {
                throw new IllegalStateException("No se permiten más de 3 imágenes por estampado.");
            }
            return costoUbicacion + cantidadImagenes * 3000;
        } catch (IllegalStateException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalStateException("La personalización del producto no es válida.");
        }
    }

    /**
     * Convierte un elemento del carrito a un mapa.
     */
    @SuppressWarnings("unchecked")
    private Map<String, Object> convertirItemAMapa(
        Object itemRaw
    ) {

        if (!(itemRaw instanceof Map)) {
            throw new IllegalStateException(
                "Uno de los elementos del carrito no tiene un formato válido."
            );
        }

        return (Map<String, Object>) itemRaw;
    }

    /**
     * Obtiene la talla del producto.
     */
    private String obtenerTalla(
        Map<String, Object> itemMap
    ) {

        Object talla = itemMap.get("talla");

        if (talla == null) {
            return TALLA_UNICA;
        }

        return String.valueOf(talla);
    }

    /**
     * Crea un detalle del pedido.
     */
    private DetallePedido crearDetallePedido(
        Map<String, Object> itemMap,
        Long productoId,
        Integer cantidad,
        String talla
    ) {

        DetallePedido detalle =
            new DetallePedido();

        detalle.setProductoId(productoId);

        Producto producto = obtenerProducto(productoId);
        detalle.setNombre(producto.getNombre() + " (Talla: " + talla + ")");

        detalle.setCantidad(cantidad);
        detalle.setTalla(talla);

        detalle.setPrecioUnitario(
            producto.getPrecio() + obtenerExtraEstampado(itemMap)
        );

        detalle.setModelo3d(
            obtenerTexto(itemMap, "modelo3d")
        );

        detalle.setColorHex(
            obtenerTexto(itemMap, "colorHex")
        );

        detalle.setCategoria(
            obtenerTexto(itemMap, "categoria")
        );

        detalle.setImagen(
            obtenerTexto(itemMap, "imagen")
        );

        Object personalizacion =
            itemMap.get("personalizacion");

        detalle.setPersonalizacion(
            personalizacion != null
                ? String.valueOf(personalizacion)
                : null
        );

        return detalle;
    }

    /**
     * Actualiza el inventario de todos los productos del carrito.
     */
    private void actualizarInventario(
        List<ItemStock> itemsParaStock
    ) {

        for (ItemStock item : itemsParaStock) {

            actualizarStockProducto(
                item.getProductoId(),
                item.getTalla(),
                item.getCantidad()
            );
        }
    }

    /**
     * Crea y guarda el pedido.
     */
    private Pedido guardarPedido(
        DatosPedido datos
    ) {

        Pedido pedido =
            new Pedido();

        pedido.setUsuarioEmail(datos.usuarioEmail);
        pedido.setDireccionEnvio(datos.direccionEnvio);
        pedido.setCiudadEnvio(datos.ciudadEnvio);
        pedido.setDepartamentoEnvio(datos.departamentoEnvio);
        pedido.setNombreDestinatario(datos.nombreDestinatario);
        pedido.setTelefonoEnvio(datos.telefonoEnvio);
        pedido.setDocumentoEnvio(datos.documentoEnvio);
        pedido.setBarrioEnvio(datos.barrioEnvio);
        pedido.setIndicacionesEnvio(datos.indicacionesEnvio);
        pedido.setTipoEnvio(datos.tipoEnvio);
        pedido.setMetodoPago(datos.metodoPago);
        pedido.setSubtotal(datos.subtotal);
        pedido.setDescuento(datos.descuentoAplicado);
        pedido.setCostoEnvio(datos.costoEnvio);
        pedido.setTotal(datos.totalFinal);
        pedido.setEstado("PENDIENTE");
        pedido.setItems(datos.detalles);

        return pedidoRepository.save(pedido);
    }

    /**
     * Guarda los mensajes relacionados con la venta.
     */
    private void guardarMensajesVenta(
        Pedido pedido,
        String usuarioEmail,
        String mensajePedido
    ) {

        if (!mensajePedido.isBlank()) {

            MensajePedido mensajeCliente =
                new MensajePedido();

            mensajeCliente.setPedidoId(pedido.getId());
            mensajeCliente.setAutorEmail(usuarioEmail);
            mensajeCliente.setRolAutor("CLIENTE");
            mensajeCliente.setMensaje(
                mensajePedido.trim()
            );

            mensajePedidoRepository.save(
                mensajeCliente
            );
        }

        MensajePedido avisoVenta =
            new MensajePedido();

        avisoVenta.setPedidoId(pedido.getId());
        avisoVenta.setAutorEmail("sistema@nowstyle.com");
        avisoVenta.setRolAutor("SISTEMA");
        avisoVenta.setMensaje(
            "Nuevo pedido creado. Pendiente de confirmación del pago."
        );

        mensajePedidoRepository.save(avisoVenta);
    }

    /**
     * Crea la respuesta final.
     */
    private Map<String, Object> crearRespuesta(
        Pedido pedido
    ) {

        Map<String, Object> respuesta =
            new HashMap<>();

        respuesta.put(
            "pedidoId",
            pedido.getId()
        );

        respuesta.put(
            "mensaje",
            "Pedido pendiente de confirmación del pago."
        );

        return respuesta;
    }

    /**
     * Crea la respuesta de error de validación..
     */
    private ResponseEntity<?> respuestaErrorValidacion(
        IllegalStateException e
    ) {

        return ResponseEntity.badRequest().body(
            Map.of(
                CAMPO_ERROR,
                e.getMessage() != null
                    ? e.getMessage()
                    : "Error de validación."
            )
        );
    }

    private void rollbackIfActive() {
        try { TransactionAspectSupport.currentTransactionStatus().setRollbackOnly(); }
        catch (NoTransactionException ignored) { /* Direct controller unit calls have no transaction. */ }
    }

    /**
     * Crea la respuesta de error interno.
     */
    private ResponseEntity<?> respuestaErrorInterno(
        Exception e
    ) {

        return ResponseEntity.internalServerError().body(
            Map.of(
                CAMPO_ERROR,
                "No se pudo crear la preferencia de pago.",
                "details",
                e.getMessage() != null
                    ? e.getMessage()
                    : "Error desconocido"
            )
        );
    }

    @PostMapping("/crear-preferencia")
    @Transactional
    public ResponseEntity<?> crearPreferencia(
        @RequestBody Map<String, Object> ordenData,
        HttpServletRequest request
    ) {

        try {

            validarCarrito(ordenData);

            AuthSessionService.Session session = (AuthSessionService.Session) request.getAttribute(AuthorizationInterceptor.SESSION);
            String usuarioEmail = session.email();

            String direccionEnvio =
                obtenerTexto(
                    ordenData,
                    "direccionEnvio"
                );

            String ciudadEnvio =
                obtenerTexto(
                    ordenData,
                    "ciudadEnvio"
                );

            String tipoEnvio=obtenerTexto(ordenData,"tipoEnvio").toUpperCase();
            String metodoPago=obtenerTexto(ordenData,"metodoPago").toUpperCase();
            if (!"TARJETA".equals(metodoPago) && !"NEQUI".equals(metodoPago))
                throw new IllegalStateException("Selecciona tarjeta o Nequi para la simulación.");
            String departamentoEnvio=obtenerTexto(ordenData,"departamentoEnvio");
            String nombreDestinatario=obtenerTexto(ordenData,"nombreDestinatario");
            String telefonoEnvio=obtenerTexto(ordenData,"telefonoEnvio");
            String documentoEnvio=obtenerTexto(ordenData,"documentoEnvio");
            String barrioEnvio=obtenerTexto(ordenData,"barrioEnvio");
            String indicacionesEnvio=obtenerTexto(ordenData,"indicacionesEnvio");
            String digitosTelefono=telefonoEnvio.replaceAll("\\D","");
            if (nombreDestinatario.length()<3 || nombreDestinatario.length()>100) throw new IllegalStateException("Ingresa el nombre de quien recibe el pedido.");
            if (digitosTelefono.length()<10 || digitosTelefono.length()>15) throw new IllegalStateException("Ingresa un teléfono válido para la entrega.");
            if (documentoEnvio.replaceAll("\\D", "").length()<6 || documentoEnvio.replaceAll("\\D", "").length()>15) throw new IllegalStateException("Ingresa el documento de identidad de quien recibe.");
            if (barrioEnvio.length()<2 || barrioEnvio.length()>80) throw new IllegalStateException("Ingresa el barrio o sector de entrega.");
            if (direccionEnvio.length()<5 || direccionEnvio.length()>200) throw new IllegalStateException("Ingresa una dirección de entrega completa.");
            if (indicacionesEnvio.length()>200) throw new IllegalStateException("Las indicaciones de entrega no pueden superar 200 caracteres.");
            if ("BOGOTA".equals(tipoEnvio)) {
                ciudadEnvio="Bogotá";
                departamentoEnvio="Bogotá D.C.";
            } else if ("OTRA_CIUDAD".equals(tipoEnvio)) {
                if (ciudadEnvio.length()<2 || ciudadEnvio.length()>80 || departamentoEnvio.length()<2 || departamentoEnvio.length()>80)
                    throw new IllegalStateException("Selecciona el departamento y la ciudad de destino.");
                if ("bogotá".equalsIgnoreCase(ciudadEnvio) || "bogota".equalsIgnoreCase(ciudadEnvio))
                    throw new IllegalStateException("Para Bogotá selecciona la opción Bogotá D.C.");
            } else throw new IllegalStateException("Selecciona Bogotá u otra ciudad para el envío.");

            String cupon =
                obtenerTexto(
                    ordenData,
                    "cupon"
                );

            String mensajePedido =
                obtenerTexto(
                    ordenData,
                    "mensajePedido"
                );

            List<?> itemsRaw = obtenerItems(ordenData);
            double subtotal = calcularSubtotalVerificado(itemsRaw);
            if (subtotal <= 0 || !Double.isFinite(subtotal)) {
                throw new IllegalStateException("El subtotal del pedido no es válido.");
            }

            double costoEnvio = subtotal > 0
                ? ("BOGOTA".equals(tipoEnvio) ? 6000 : 12000)
                : 0;

            Optional<Usuario> usuarioOpt =
                usuarioRepository.findByEmail(
                    usuarioEmail
                );

            boolean usaCuponPrimeraCompra =
                usuarioOpt.isPresent()
                && Boolean.TRUE.equals(
                    usuarioOpt.get().getCuponPrimeraCompra()
                )
                && "NOW20".equalsIgnoreCase(cupon);

            double porcentajeDescuento = "NOW10".equalsIgnoreCase(cupon)
                ? 0.10
                : (usaCuponPrimeraCompra ? 0.20 : 0);
            double descuentoAplicado = subtotal * porcentajeDescuento;
            double totalFinal = subtotal - descuentoAplicado + costoEnvio;

            List<ItemStock> itemsParaStock =
                new ArrayList<>();

            List<DetallePedido> detalles =
                crearDetallesPedido(
                    itemsRaw,
                    itemsParaStock
                );

            boolean demo = "demo".equalsIgnoreCase(paymentMode);
            if (!demo && !"real".equalsIgnoreCase(paymentMode)) throw new IllegalStateException("PAYMENT_MODE debe ser demo o real.");
            if (Boolean.TRUE.equals(ordenData.get("simulacion")) && !demo)
                throw new IllegalStateException("Este formulario solo funciona con pagos simulados. Configura PAYMENT_MODE=demo.");
            if (!demo && (mercadoPagoAccessToken == null || mercadoPagoAccessToken.isBlank())) throw new IllegalStateException("Configura MERCADOPAGO_ACCESS_TOKEN para habilitar pagos reales.");
            if (!demo && (notificationUrl == null || !notificationUrl.startsWith("https://"))) throw new IllegalStateException("Configura MERCADOPAGO_NOTIFICATION_URL con una URL HTTPS pública para recibir la confirmación del pago.");

            // Reserva las unidades mientras Mercado Pago confirma o vence el pedido.
            actualizarInventario(itemsParaStock);

            DatosPedido datosPedido =
                new DatosPedido();

            datosPedido.usuarioEmail = usuarioEmail;
            datosPedido.direccionEnvio = direccionEnvio;
            datosPedido.ciudadEnvio = ciudadEnvio;
            datosPedido.tipoEnvio = tipoEnvio;
            datosPedido.metodoPago = metodoPago;
            datosPedido.departamentoEnvio = departamentoEnvio;
            datosPedido.nombreDestinatario = nombreDestinatario;
            datosPedido.telefonoEnvio = telefonoEnvio;
            datosPedido.documentoEnvio = documentoEnvio;
            datosPedido.barrioEnvio = barrioEnvio;
            datosPedido.indicacionesEnvio = indicacionesEnvio;
            datosPedido.subtotal = subtotal;
            datosPedido.descuentoAplicado = descuentoAplicado;
            datosPedido.costoEnvio = costoEnvio;
            datosPedido.totalFinal = totalFinal;
            datosPedido.detalles = detalles;

            Pedido pedido =
                guardarPedido(datosPedido);
            pedido.setModoPago(demo ? "SIMULADO" : "MERCADO_PAGO");

            guardarMensajesVenta(
                pedido,
                usuarioEmail,
                mensajePedido
            );

            pedido.setEstado(demo ? "APROBADO_SIMULADO" : "PENDIENTE");

            pedidoRepository.save(pedido);

            if (demo) {
                usuarioOpt.ifPresent(usuario -> {
                    usuario.setCuponPrimeraCompra(false);
                    usuarioRepository.save(usuario);
                });
                Map<String,Object> response=crearRespuesta(pedido);
                response.put("demo", true);
                response.put("compraAprobada", true);
                boolean comprobanteEnviado = false;
                try {
                    emailService.enviarFacturaPedido(pedido);
                    comprobanteEnviado = true;
                } catch (Exception e) {
                    // No se revierte el pedido aprobado si SMTP no está disponible.
                }
                response.put("comprobanteEnviado", comprobanteEnviado);
                return ResponseEntity.ok(response);
            }

            Map<String,Object> preference = new LinkedHashMap<>();
            Map<String,Object> preferenceItem = new LinkedHashMap<>();
            preferenceItem.put("title", "Pedido NowStyle #" + pedido.getId());
            preferenceItem.put("quantity", 1);
            preferenceItem.put("currency_id", "COP");
            preferenceItem.put("unit_price", Math.round(totalFinal));
            preference.put("items", List.of(preferenceItem));
            preference.put("external_reference", String.valueOf(pedido.getId()));
            preference.put("notification_url", notificationUrl);
            OffsetDateTime inicio=OffsetDateTime.now(ZoneId.of("America/Bogota"));
            preference.put("expires", true);
            preference.put("expiration_date_from", inicio.toString());
            preference.put("expiration_date_to", inicio.plusHours(24).toString());
            preference.put("back_urls", Map.of("success", frontendUrl + "/historial-pedidos", "pending", frontendUrl + "/historial-pedidos", "failure", frontendUrl + "/catalogo"));
            preference.put("auto_return", "approved");
            HttpRequest mpRequest = HttpRequest.newBuilder(URI.create("https://api.mercadopago.com/checkout/preferences"))
                .header("Authorization", "Bearer " + mercadoPagoAccessToken)
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(preference)))
                .build();
            HttpResponse<String> mpResponse = HttpClient.newHttpClient().send(mpRequest, HttpResponse.BodyHandlers.ofString());
            if (mpResponse.statusCode() < 200 || mpResponse.statusCode() >= 300) throw new IllegalStateException("Mercado Pago rechazó la preferencia (HTTP " + mpResponse.statusCode() + "). Verifica el access token.");
            JsonNode mpJson=objectMapper.readTree(mpResponse.body());
            String initPoint=mpJson.path("init_point").asText("");
            if (initPoint.isBlank()) throw new IllegalStateException("Mercado Pago no devolvió la URL de pago.");
            pedido.setMercadoPagoId(mpJson.path("id").asText());
            pedidoRepository.save(pedido);
            Map<String,Object> response=crearRespuesta(pedido);
            response.put("initPoint", initPoint);

            return ResponseEntity.ok(
                response
            );

        } catch (IllegalStateException e) {
            rollbackIfActive();
            return respuestaErrorValidacion(e);

        } catch (Exception e) {
            rollbackIfActive();
            return respuestaErrorInterno(e);
        }
    }

    @GetMapping("/demo/{pedidoId}")
    @Transactional(readOnly = true)
    public ResponseEntity<?> obtenerPedidoDemo(@PathVariable Long pedidoId, HttpServletRequest request) {
        AuthSessionService.Session session=(AuthSessionService.Session) request.getAttribute(AuthorizationInterceptor.SESSION);
        Pedido pedido=pedidoRepository.findById(pedidoId).orElse(null);
        if (pedido==null || !"SIMULADO".equals(pedido.getModoPago())) return ResponseEntity.notFound().build();
        if (!pedido.getUsuarioEmail().equalsIgnoreCase(session.email())) return ResponseEntity.status(403).build();
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("id", pedido.getId());
        response.put("subtotal", pedido.getSubtotal());
        response.put("descuento", pedido.getDescuento());
        response.put("costoEnvio", pedido.getCostoEnvio());
        response.put("total", pedido.getTotal());
        response.put("estado", pedido.getEstado());
        response.put("direccionEnvio", pedido.getDireccionEnvio());
        response.put("ciudadEnvio", pedido.getCiudadEnvio());
        response.put("departamentoEnvio", pedido.getDepartamentoEnvio());
        response.put("nombreDestinatario", pedido.getNombreDestinatario());
        response.put("telefonoEnvio", pedido.getTelefonoEnvio());
        response.put("documentoEnvio", pedido.getDocumentoEnvio());
        response.put("barrioEnvio", pedido.getBarrioEnvio());
        response.put("indicacionesEnvio", pedido.getIndicacionesEnvio());
        response.put("tipoEnvio", pedido.getTipoEnvio());
        response.put("items", pedido.getItems().stream().map(i -> Map.of(
            "nombre", i.getNombre(), "cantidad", i.getCantidad(), "talla", i.getTalla(), "precioUnitario", i.getPrecioUnitario()
        )).toList());
        return ResponseEntity.ok(response);
    }

    @PostMapping("/demo/{pedidoId}/confirmar")
    @Transactional
    public ResponseEntity<?> confirmarPedidoDemo(@PathVariable Long pedidoId, @RequestBody Map<String,String> datos,
            HttpServletRequest request) {
        AuthSessionService.Session session=(AuthSessionService.Session) request.getAttribute(AuthorizationInterceptor.SESSION);
        if (!"demo".equalsIgnoreCase(paymentMode)) return ResponseEntity.notFound().build();
        Pedido pedido=pedidoRepository.findByIdForUpdate(pedidoId).orElse(null);
        if (pedido==null || !"SIMULADO".equals(pedido.getModoPago())) return ResponseEntity.notFound().build();
        if (!pedido.getUsuarioEmail().equalsIgnoreCase(session.email())) return ResponseEntity.status(403).build();
        if (!"PENDIENTE".equals(pedido.getEstado())) return ResponseEntity.badRequest().body(Map.of("error","Este pedido ya fue procesado."));
        String resultado=datos.getOrDefault("resultado", "");
        if ("APROBAR".equals(resultado)) pedido.setEstado("APROBADO_SIMULADO");
        else if ("RECHAZAR".equals(resultado)) {
            for (DetallePedido item:pedido.getItems()) reponerStockProducto(item.getProductoId(), item.getTalla(), item.getCantidad());
            pedido.setEstado("RECHAZADO_SIMULADO");
        } else return ResponseEntity.badRequest().body(Map.of("error","Elige aprobar o rechazar la simulación."));
        pedidoRepository.save(pedido);
        boolean comprobanteEnviado = false;
        if ("APROBAR".equals(resultado)) {
            usuarioRepository.findByEmail(pedido.getUsuarioEmail()).ifPresent(usuario -> {
                usuario.setCuponPrimeraCompra(false);
                usuarioRepository.save(usuario);
            });
            try {
                emailService.enviarFacturaPedido(pedido);
                comprobanteEnviado = true;
            } catch (Exception e) {
                // El pago simulado queda aprobado aunque el proveedor SMTP esté temporalmente indisponible.
            }
        }
        return ResponseEntity.ok(Map.of("pedidoId", pedido.getId(), "estado", pedido.getEstado(), "simulado", true,
            "comprobanteEnviado", comprobanteEnviado));
    }

    @PostMapping("/notificaciones")
    @Transactional
    public ResponseEntity<?> notificacionPago(@RequestParam Map<String,String> params,
            @RequestHeader(value="x-signature", required=false) String signature,
            @RequestHeader(value="x-request-id", required=false) String requestId) {
        try {
            String paymentId=params.get("data.id");
            if (paymentId==null || webhookSecret.isBlank() || !validarFirma(signature, requestId, paymentId)) return ResponseEntity.status(401).build();
            HttpRequest req=HttpRequest.newBuilder(URI.create("https://api.mercadopago.com/v1/payments/"+paymentId))
                .header("Authorization", "Bearer "+mercadoPagoAccessToken).GET().build();
            HttpResponse<String> response=HttpClient.newHttpClient().send(req,HttpResponse.BodyHandlers.ofString());
            if(response.statusCode()!=200) return ResponseEntity.status(502).build();
            JsonNode payment=objectMapper.readTree(response.body());
            Long orderId=Long.valueOf(payment.path("external_reference").asText());
            Pedido pedido=pedidoRepository.findByIdForUpdate(orderId).orElse(null);
            if(pedido==null || !"MERCADO_PAGO".equals(pedido.getModoPago()) || Math.round(pedido.getTotal())!=Math.round(payment.path("transaction_amount").asDouble()) || !"COP".equals(payment.path("currency_id").asText())) return ResponseEntity.badRequest().build();
            String status=payment.path("status").asText();
            if("approved".equals(status) && "PENDIENTE".equals(pedido.getEstado())) {
                pedido.setEstado("APROBADO"); pedido.setMercadoPagoId(paymentId); pedidoRepository.save(pedido);
                usuarioRepository.findByEmail(pedido.getUsuarioEmail()).ifPresent(u -> { u.setCuponPrimeraCompra(false); usuarioRepository.save(u); });
            } else if(("rejected".equals(status) || "cancelled".equals(status)) && "PENDIENTE".equals(pedido.getEstado())) {
                for(DetallePedido detalle:pedido.getItems()) reponerStockProducto(detalle.getProductoId(),detalle.getTalla(),detalle.getCantidad());
                pedido.setEstado("RECHAZADO"); pedido.setMercadoPagoId(paymentId); pedidoRepository.save(pedido);
            }
            return ResponseEntity.ok().build();
        } catch(Exception e) { rollbackIfActive(); return ResponseEntity.badRequest().build(); }
    }

    private boolean validarFirma(String signature, String requestId, String paymentId) throws Exception {
        if(signature==null || requestId==null) return false;
        String ts=null, v1=null;
        for(String part:signature.split(",")) { String[] kv=part.split("=",2); if(kv.length==2) { if(kv[0].trim().equals("ts")) ts=kv[1].trim(); if(kv[0].trim().equals("v1")) v1=kv[1].trim(); } }
        if(ts==null || v1==null) return false;
        Mac mac=Mac.getInstance("HmacSHA256"); mac.init(new SecretKeySpec(webhookSecret.getBytes(StandardCharsets.UTF_8),"HmacSHA256"));
        byte[] hash=mac.doFinal(("id:"+paymentId.toLowerCase()+";request-id:"+requestId+";ts:"+ts+";").getBytes(StandardCharsets.UTF_8));
        return MessageDigest.isEqual(java.util.HexFormat.of().formatHex(hash).getBytes(StandardCharsets.UTF_8),v1.getBytes(StandardCharsets.UTF_8));
    }
}
