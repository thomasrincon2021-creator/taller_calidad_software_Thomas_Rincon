from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("reportes", "0001_lista_favoritos")]

    operations = [
        migrations.CreateModel(
            name="ResenaProducto",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("producto_id", models.CharField(db_index=True, max_length=80)),
                ("pedido_id", models.PositiveBigIntegerField()),
                ("usuario_hash", models.CharField(max_length=64)),
                ("calificacion", models.PositiveSmallIntegerField()),
                ("comentario", models.CharField(max_length=600)),
                ("fecha", models.DateTimeField(auto_now_add=True)),
            ],
            options={"ordering": ["-fecha"]},
        ),
        migrations.AddConstraint(
            model_name="resenaproducto",
            constraint=models.UniqueConstraint(
                fields=("producto_id", "pedido_id", "usuario_hash"),
                name="resena_unica_producto_pedido_usuario",
            ),
        ),
    ]
