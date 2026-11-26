package com.nowstyle.taller_calidad_backend.service;

import com.nowstyle.taller_calidad_backend.model.DetallePedido;
import com.nowstyle.taller_calidad_backend.model.Pedido;
import com.nowstyle.taller_calidad_backend.model.Producto;
import com.nowstyle.taller_calidad_backend.repository.PedidoRepository;
import com.nowstyle.taller_calidad_backend.repository.ProductoRepository;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime;
import java.util.List;

@Service
public class ExpiredOrderService {
    private final PedidoRepository pedidos;
    private final ProductoRepository productos;
    public ExpiredOrderService(PedidoRepository pedidos, ProductoRepository productos) { this.pedidos=pedidos; this.productos=productos; }

    @Scheduled(fixedDelay = 3600000)
    @Transactional
    public void liberarReservasVencidas() {
        List<Pedido> expirados=pedidos.findByEstadoAndFechaBefore("PENDIENTE", LocalDateTime.now().minusHours(24));
        for (Pedido pedido:expirados) {
            Pedido bloqueado=pedidos.findByIdForUpdate(pedido.getId()).orElse(null);
            if (bloqueado==null || !"PENDIENTE".equals(bloqueado.getEstado())) continue;
            for (DetallePedido detalle:bloqueado.getItems()) {
                Producto producto=productos.findByIdForUpdate(detalle.getProductoId()).orElse(null);
                if (producto!=null) { producto.reponerStock(detalle.getTalla(), detalle.getCantidad()); productos.save(producto); }
            }
            bloqueado.setEstado("CANCELADO"); pedidos.save(bloqueado);
        }
    }
}
