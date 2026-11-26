# Servicios auxiliares de NowStyle con Django

Este módulo usa Django y Python básico para el reporte de stocks críticos y para guardar la lista de favoritos de cada usuario en SQLite. No requiere Django REST Framework.

## Requisitos

- Python 3.10 o superior.
- Spring Boot y MySQL iniciados; el backend debe responder en `http://localhost:8080/api/productos`.

## Instalar y ejecutar en Windows PowerShell

```powershell
cd django_reportes
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py runserver 8000
```

Abre `http://127.0.0.1:8000/reporte-stock/` o entra desde **Inventario → Reporte de stocks críticos**. Dentro de Inventario, el reporte aparece integrado en la misma pantalla. Permite buscar por nombre/código, filtrar por categoría y calcular unidades sugeridas para alcanzar una meta editable por talla.

La tienda consume `http://localhost:8000/api/favoritos/` para sincronizar los IDs de las prendas favoritas con SQLite y `http://localhost:8000/api/resenas/` para mostrar opiniones y calificaciones. Solo se aceptan reseñas cuando Django confirma con Spring Boot que el pedido pertenece al cliente, está entregado y contiene el producto. Si Django no está iniciado, las funciones de reseñas quedan temporalmente sin conexión; los favoritos conservan su copia local y se sincronizan cuando Django vuelva a estar disponible.

Si el backend de Spring Boot usa otra dirección, configura la variable antes de iniciar Django:

```powershell
$env:NOWSTYLE_PRODUCTOS_API = "http://localhost:8080/api/productos"
.\.venv\Scripts\python.exe manage.py runserver 8000
```

La lógica usa funciones, variables, listas, diccionarios, ciclos, condicionales y manejo básico de errores. Solo depende de Django y de módulos incluidos en Python.
