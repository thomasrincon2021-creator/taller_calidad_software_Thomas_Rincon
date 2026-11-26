from django.db import models


class ListaFavoritos(models.Model):
    """Lista de IDs de productos favoritos almacenada por identificador local."""

    usuario = models.CharField(max_length=120, unique=True)
    productos = models.JSONField(default=list)
    actualizada = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["usuario"]


class ResenaProducto(models.Model):
    """Opinión asociada a una compra entregada y verificada por Spring Boot."""

    producto_id = models.CharField(max_length=80, db_index=True)
    pedido_id = models.PositiveBigIntegerField()
    usuario_hash = models.CharField(max_length=64)
    calificacion = models.PositiveSmallIntegerField()
    comentario = models.CharField(max_length=600)
    fecha = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-fecha"]
        constraints = [
            models.UniqueConstraint(
                fields=["producto_id", "pedido_id", "usuario_hash"],
                name="resena_unica_producto_pedido_usuario",
            )
        ]

