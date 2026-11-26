package com.nowstyle.taller_calidad_backend.repository;

import com.nowstyle.taller_calidad_backend.model.Pedido;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.time.LocalDateTime;
import java.util.Optional;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;

@Repository
public interface PedidoRepository extends JpaRepository<Pedido, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Pedido p where p.id = :id")
    Optional<Pedido> findByIdForUpdate(@Param("id") Long id);

    List<Pedido> findByEstadoAndFechaBefore(String estado, LocalDateTime fecha);
    @Query("select distinct p from Pedido p left join fetch p.items where p.usuarioEmail = :email order by p.fecha desc")
    List<Pedido> findByUsuarioEmailWithItems(@Param("email") String usuarioEmail);

    @Query("select distinct p from Pedido p left join fetch p.items order by p.fecha desc")
    List<Pedido> findAllWithItems();
}
