from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = []

    operations = [
        migrations.CreateModel(
            name="ListaFavoritos",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("usuario", models.CharField(max_length=120, unique=True)),
                ("productos", models.JSONField(default=list)),
                ("actualizada", models.DateTimeField(auto_now=True)),
            ],
            options={"ordering": ["usuario"]},
        ),
    ]
