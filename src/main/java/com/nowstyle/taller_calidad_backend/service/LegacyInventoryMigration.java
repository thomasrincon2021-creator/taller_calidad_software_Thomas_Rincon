package com.nowstyle.taller_calidad_backend.service;

import com.nowstyle.taller_calidad_backend.model.Producto;
import com.nowstyle.taller_calidad_backend.repository.ProductoRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

@Component
public class LegacyInventoryMigration implements CommandLineRunner {
    private final ProductoRepository products;
    public LegacyInventoryMigration(ProductoRepository products) { this.products=products; }
    @Override public void run(String... args) {
        for (Producto p : products.findAll()) {
            String legacy=p.getTallasStock();
            if (legacy!=null && !legacy.isBlank() && (p.getInventarioTallas()==null || p.getInventarioTallas().isEmpty())) {
                p.setTallasStock(legacy);
                products.save(p);
            }
        }
    }
}
