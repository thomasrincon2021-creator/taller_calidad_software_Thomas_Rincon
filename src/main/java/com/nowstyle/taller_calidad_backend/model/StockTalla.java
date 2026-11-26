package com.nowstyle.taller_calidad_backend.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;

@Entity
@Table(name = "stock_tallas", uniqueConstraints =
    @UniqueConstraint(columnNames = {"producto_id", "talla"}))
public class StockTalla {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "producto_id", nullable = false)
    private Producto producto;
    @Column(nullable = false, length = 32)
    private String talla;
    @Column(nullable = false)
    private Integer cantidad;

    public StockTalla() {}
    public StockTalla(String talla, Integer cantidad) { this.talla=talla; this.cantidad=cantidad; }
    public Long getId() { return id; }
    public Producto getProducto() { return producto; }
    public void setProducto(Producto producto) { this.producto=producto; }
    public String getTalla() { return talla; }
    public void setTalla(String talla) { this.talla=talla; }
    public Integer getCantidad() { return cantidad; }
    public void setCantidad(Integer cantidad) { this.cantidad=cantidad; }
}
