package com.nowstyle.taller_calidad_backend.model;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import java.util.*;

@Entity
@Table(name = "productos")
public class Producto {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String nombre;

    @Column(length = 500)
    private String descripcion;

    private String categoria;
    private String color;
    private Double precio;

    @Column(name = "codigo_barras", unique = true, length = 32)
    private String codigoBarras;

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    @Column(name = "tallas_stock", columnDefinition = "TEXT")
    private String tallasStockLegacy;

    @OneToMany(mappedBy = "producto", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.EAGER)
    private List<StockTalla> inventarioTallas = new ArrayList<>();

    @Lob
    @Column(columnDefinition = "LONGTEXT")
    private String imagen;

    public Producto() {
        // Constructor vacío requerido por JPA/Hibernate para crear la entidad.
    }

    // Getters y Setters
    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getNombre() {
        return nombre;
    }

    public void setNombre(String nombre) {
        this.nombre = nombre;
    }

    public String getDescripcion() {
        return descripcion;
    }

    public void setDescripcion(String descripcion) {
        this.descripcion = descripcion;
    }

    public String getCategoria() {
        return categoria;
    }

    public void setCategoria(String categoria) {
        this.categoria = categoria;
    }

    public String getColor() {
        return color;
    }

    public void setColor(String color) {
        this.color = color;
    }

    public Double getPrecio() {
        return precio;
    }

    public String getCodigoBarras() { return codigoBarras; }
    public void setCodigoBarras(String codigoBarras) { this.codigoBarras = codigoBarras; }

    public void setPrecio(Double precio) {
        this.precio = precio;
    }

    @JsonProperty("tallasStock")
    public String getTallasStock() {
        if (inventarioTallas == null || inventarioTallas.isEmpty()) return tallasStockLegacy;
        return inventarioTallas.stream().map(s -> s.getTalla() + ":" + s.getCantidad()).reduce((a,b) -> a + "," + b).orElse("");
    }

    @JsonProperty("tallasStock")
    public void setTallasStock(String tallasStock) {
        this.tallasStockLegacy = tallasStock;
        if (inventarioTallas == null) inventarioTallas = new ArrayList<>();
        if (tallasStock == null || tallasStock.isBlank()) {
            inventarioTallas.clear();
            return;
        }
        Map<String, StockTalla> existentes = new HashMap<>();
        for (StockTalla stock : inventarioTallas) existentes.put(stock.getTalla().toUpperCase(Locale.ROOT), stock);
        Set<String> seen = new HashSet<>();
        Map<String, Integer> solicitadas = new LinkedHashMap<>();
        for (String par : tallasStock.split(",")) {
            String[] parts = par.trim().split(":", -1);
            if (parts.length != 2 || parts[0].isBlank()) throw new IllegalArgumentException("Inventario inválido. Usa Talla:cantidad.");
            String talla = parts[0].trim();
            if (talla.length() > 32) throw new IllegalArgumentException("El nombre de la talla no puede superar 32 caracteres.");
            int cantidad;
            try { cantidad = Integer.parseInt(parts[1].trim()); } catch (NumberFormatException e) { throw new IllegalArgumentException("La cantidad por talla debe ser un entero."); }
            if (cantidad < 0 || !seen.add(talla.toUpperCase(Locale.ROOT))) throw new IllegalArgumentException("No se permiten cantidades negativas ni tallas repetidas.");
            solicitadas.put(talla, cantidad);
        }
        inventarioTallas.removeIf(stock -> !seen.contains(stock.getTalla().toUpperCase(Locale.ROOT)));
        for (Map.Entry<String, Integer> entrada : solicitadas.entrySet()) {
            StockTalla stock = existentes.get(entrada.getKey().toUpperCase(Locale.ROOT));
            if (stock != null) stock.setCantidad(entrada.getValue());
            else { stock = new StockTalla(entrada.getKey(), entrada.getValue()); stock.setProducto(this); inventarioTallas.add(stock); }
        }
    }

    @Transient
    public Integer stockPara(String talla) {
        if (inventarioTallas == null || inventarioTallas.isEmpty()) setTallasStock(tallasStockLegacy);
        return inventarioTallas.stream().filter(s -> s.getTalla().equalsIgnoreCase(talla)).map(StockTalla::getCantidad).findFirst().orElse(null);
    }

    public void descontarStock(String talla, int cantidad) {
        Integer stock = stockPara(talla);
        if (stock == null || stock < cantidad) throw new IllegalStateException("No hay suficiente stock para la talla " + talla + ".");
        inventarioTallas.stream().filter(s -> s.getTalla().equalsIgnoreCase(talla)).findFirst().orElseThrow().setCantidad(stock-cantidad);
    }

    public void reponerStock(String talla, int cantidad) {
        Integer stock = stockPara(talla);
        if (stock == null) throw new IllegalStateException("No existe la talla " + talla + " en el inventario.");
        inventarioTallas.stream().filter(s -> s.getTalla().equalsIgnoreCase(talla)).findFirst().orElseThrow().setCantidad(stock + cantidad);
    }

    @JsonIgnore public List<StockTalla> getInventarioTallas() { return inventarioTallas; }

    public String getImagen() {
        return imagen;
    }

    public void setImagen(String imagen) {
        this.imagen = imagen;
    }
}
