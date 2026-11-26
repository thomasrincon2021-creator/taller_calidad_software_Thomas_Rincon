import json
import os
import re
import hashlib
from urllib.parse import quote
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from django.shortcuts import render
from django.http import HttpResponse, JsonResponse
from django.db import IntegrityError, transaction
from django.db.models import Avg, Count
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods

from .models import ListaFavoritos, ResenaProducto


UMBRAL_STOCK_CRITICO = 5
URL_PRODUCTOS = os.environ.get(
    "NOWSTYLE_PRODUCTOS_API",
    "http://localhost:8080/api/productos",
)


def respuesta_con_cors(request, respuesta):
    """Permite que el frontend local consuma esta API Django."""
    origenes_permitidos = {
        os.environ.get("NOWSTYLE_FRONTEND_ORIGIN", "http://localhost:5173"),
        "http://127.0.0.1:5173",
    }
    origen = request.headers.get("Origin", "")
    if origen in origenes_permitidos:
        respuesta["Access-Control-Allow-Origin"] = origen
    respuesta["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    respuesta["Access-Control-Allow-Headers"] = "Content-Type"
    respuesta["Vary"] = "Origin"
    return respuesta


@csrf_exempt
@require_http_methods(["GET", "POST", "OPTIONS"])
def api_favoritos(request):
    """Consulta y persiste IDs favoritos usando SQLite de Django."""
    if request.method == "OPTIONS":
        return respuesta_con_cors(request, HttpResponse(status=204))

    if request.method == "GET":
        usuario = request.GET.get("usuario", "").strip()
        if not usuario or len(usuario) > 120:
            return respuesta_con_cors(request, JsonResponse({"error": "Identificador de usuario inválido."}, status=400))
        lista, _ = ListaFavoritos.objects.get_or_create(usuario=usuario)
        return respuesta_con_cors(request, JsonResponse({"productos": lista.productos}))

    try:
        datos = json.loads(request.body or "{}")
    except (json.JSONDecodeError, UnicodeDecodeError):
        return respuesta_con_cors(request, JsonResponse({"error": "El cuerpo debe ser JSON válido."}, status=400))

    usuario = str(datos.get("usuario", "")).strip()
    productos = datos.get("productos")
    if not usuario or len(usuario) > 120 or not isinstance(productos, list):
        return respuesta_con_cors(request, JsonResponse({"error": "Datos de favoritos inválidos."}, status=400))

    ids = []
    for producto_id in productos[:500]:
        valor = str(producto_id).strip()
        if valor and len(valor) <= 80 and re.fullmatch(r"[\w-]+", valor, flags=re.UNICODE):
            ids.append(valor)

    lista, _ = ListaFavoritos.objects.update_or_create(
        usuario=usuario,
        defaults={"productos": list(dict.fromkeys(ids))},
    )
    return respuesta_con_cors(request, JsonResponse({"productos": lista.productos}, status=200))


def pedido_entregado_con_producto(pedido_id, producto_id, email, token):
    """Consulta Spring Boot y valida propietario, entrega y producto comprado."""
    base = os.environ.get("NOWSTYLE_PEDIDOS_API", "http://localhost:8080/api/pedidos/usuario")
    solicitud = Request(
        f"{base.rstrip('/')}/{quote(email, safe='@._+-')}",
        headers={"Authorization": f"Bearer {token}", "Accept": "application/json"},
    )
    with urlopen(solicitud, timeout=8) as respuesta:
        pedidos = json.loads(respuesta.read().decode("utf-8"))

    for pedido in (pedidos if isinstance(pedidos, list) else []):
        if str(pedido.get("id")) != str(pedido_id):
            continue
        if str(pedido.get("estado", "")).upper() != "ENTREGADO":
            return False
        return any(
            str(item.get("productoId")) == str(producto_id)
            for item in pedido.get("items", [])
        )
    return False


@csrf_exempt
@require_http_methods(["GET", "POST", "OPTIONS"])
def api_resenas(request):
    """Lee reseñas o registra una cuando Django confirma la compra entregada."""
    if request.method == "OPTIONS":
        return respuesta_con_cors(request, HttpResponse(status=204))

    if request.method == "GET":
        if request.GET.get("resumen") == "1":
            resumen = ResenaProducto.objects.values("producto_id").annotate(
                promedio=Avg("calificacion"), cantidad=Count("id")
            )
            return respuesta_con_cors(request, JsonResponse({
                str(fila["producto_id"]): {
                    "promedio": round(float(fila["promedio"] or 0), 1),
                    "cantidad": fila["cantidad"],
                }
                for fila in resumen
            }))

        producto_id = request.GET.get("producto", "").strip()
        if not producto_id or len(producto_id) > 80:
            return respuesta_con_cors(request, JsonResponse({"error": "Producto inválido."}, status=400))
        resenas = ResenaProducto.objects.filter(producto_id=producto_id)[:100]
        lista = [{
            "calificacion": resena.calificacion,
            "comentario": resena.comentario,
            "fecha": resena.fecha.isoformat(),
        } for resena in resenas]
        agregados = ResenaProducto.objects.filter(producto_id=producto_id).aggregate(
            promedio=Avg("calificacion"), cantidad=Count("id")
        )
        return respuesta_con_cors(request, JsonResponse({
            "resenas": lista,
            "promedio": round(float(agregados["promedio"] or 0), 1),
            "cantidad": agregados["cantidad"],
        }))

    try:
        datos = json.loads(request.body or "{}")
    except (json.JSONDecodeError, UnicodeDecodeError):
        return respuesta_con_cors(request, JsonResponse({"error": "El cuerpo debe ser JSON válido."}, status=400))
    if not isinstance(datos, dict):
        return respuesta_con_cors(request, JsonResponse({"error": "El cuerpo debe ser un objeto JSON."}, status=400))

    producto_id = str(datos.get("productoId", "")).strip()
    email = str(datos.get("email", "")).strip()
    token = str(datos.get("token", "")).strip()
    comentario = str(datos.get("comentario", "")).strip()
    try:
        pedido_id = int(datos.get("pedidoId"))
        calificacion = int(datos.get("calificacion"))
    except (TypeError, ValueError):
        return respuesta_con_cors(request, JsonResponse({"error": "Pedido o calificación inválidos."}, status=400))

    if (not producto_id or len(producto_id) > 80 or not email or len(email) > 254
            or not token or len(token) > 500 or pedido_id <= 0
            or calificacion not in range(1, 6) or not comentario or len(comentario) > 600):
        return respuesta_con_cors(request, JsonResponse({"error": "Completa una calificación de 1 a 5 estrellas y un comentario de hasta 600 caracteres."}, status=400))

    try:
        verificado = pedido_entregado_con_producto(pedido_id, producto_id, email, token)
    except HTTPError as error:
        if error.code in (401, 403):
            return respuesta_con_cors(request, JsonResponse({"error": "La sesión no tiene permiso para verificar esta compra."}, status=403))
        return respuesta_con_cors(request, JsonResponse({"error": "No se pudo comprobar el pedido con la tienda."}, status=502))
    except (URLError, TimeoutError, json.JSONDecodeError, ValueError):
        return respuesta_con_cors(request, JsonResponse({"error": "No se pudo conectar con el servicio de pedidos."}, status=503))

    if not verificado:
        return respuesta_con_cors(request, JsonResponse({"error": "Solo puedes opinar sobre este producto después de recibirlo."}, status=403))

    usuario_hash = hashlib.sha256(email.lower().encode("utf-8")).hexdigest()
    if ResenaProducto.objects.filter(
        producto_id=producto_id, pedido_id=pedido_id, usuario_hash=usuario_hash
    ).exists():
        return respuesta_con_cors(request, JsonResponse({"error": "Ya registraste una opinión para este producto en ese pedido."}, status=409))

    try:
        with transaction.atomic():
            resena = ResenaProducto.objects.create(
                producto_id=producto_id,
                pedido_id=pedido_id,
                usuario_hash=usuario_hash,
                calificacion=calificacion,
                comentario=comentario,
            )
    except IntegrityError:
        return respuesta_con_cors(request, JsonResponse({"error": "Ya registraste una opinión para este producto en ese pedido."}, status=409))
    return respuesta_con_cors(request, JsonResponse({
        "resena": {
            "calificacion": resena.calificacion,
            "comentario": resena.comentario,
            "fecha": resena.fecha.isoformat(),
        }
    }, status=201))


def consultar_productos():
    """Lee el catálogo desde el backend Spring Boot."""
    with urlopen(URL_PRODUCTOS, timeout=8) as respuesta:
        return json.loads(respuesta.read().decode("utf-8"))


def encontrar_stock_critico(productos):
    """Devuelve una fila por cada talla con cinco unidades o menos."""
    alertas = []

    for producto in productos:
        stock_texto = producto.get("tallasStock") or ""
        tallas_validas = 0

        for par_talla in stock_texto.split(","):
            partes = par_talla.split(":", 1)
            if len(partes) != 2:
                continue

            talla = partes[0].strip()
            try:
                cantidad = int(partes[1].strip())
            except ValueError:
                continue

            if not talla:
                continue

            tallas_validas += 1
            if cantidad <= UMBRAL_STOCK_CRITICO:
                alertas.append(
                    {
                        "id": producto.get("id"),
                        "producto": producto.get("nombre") or "Producto sin nombre",
                        "codigo": producto.get("codigoBarras") or "",
                        "categoria": producto.get("categoria") or "",
                        "talla": talla,
                        "cantidad": cantidad,
                    }
                )

        if tallas_validas == 0:
            alertas.append(
                {
                    "id": producto.get("id"),
                    "producto": producto.get("nombre") or "Producto sin nombre",
                    "codigo": producto.get("codigoBarras") or "",
                    "categoria": producto.get("categoria") or "",
                    "talla": "Sin stock registrado",
                    "cantidad": 0,
                }
            )

    return alertas


def reporte_stock_critico(request):
    """Muestra el reporte de existencias bajas en una página Django."""
    error = ""
    alertas = []
    categorias = ["Camisetas", "Hoodies", "Oversize", "Otros"]
    total_productos = 0
    objetivo_texto = request.GET.get("objetivo", "10").strip()
    try:
        stock_objetivo = int(objetivo_texto)
        if stock_objetivo < UMBRAL_STOCK_CRITICO + 1 or stock_objetivo > 500:
            stock_objetivo = 10
    except ValueError:
        stock_objetivo = 10
    busqueda = request.GET.get("busqueda", "").strip()
    categoria_seleccionada = request.GET.get("categoria", "").strip()

    try:
        productos = consultar_productos()
        total_productos = len(productos)
        for producto in productos:
            categoria = str(producto.get("categoria") or "").strip()
            if categoria and categoria.lower() not in [opcion.lower() for opcion in categorias]:
                categorias.append(categoria)
        categorias.sort(key=str.lower)

        alertas = encontrar_stock_critico(productos)
        if categoria_seleccionada:
            alertas = [
                alerta for alerta in alertas
                if alerta["categoria"].lower() == categoria_seleccionada.lower()
            ]

        if busqueda:
            termino = busqueda.lower()
            alertas = [
                alerta for alerta in alertas
                if termino in alerta["producto"].lower()
                or termino in alerta["codigo"].lower()
            ]

        unidades_sugeridas = 0
        for alerta in alertas:
            alerta["objetivo"] = stock_objetivo
            alerta["reponer"] = max(0, stock_objetivo - alerta["cantidad"])
            unidades_sugeridas += alerta["reponer"]
    except (HTTPError, URLError, TimeoutError, json.JSONDecodeError, ValueError):
        error = (
            "No se pudo consultar el catálogo. Verifica que el backend y MySQL "
            "estén iniciados en el puerto 8080."
        )
        unidades_sugeridas = 0

    productos_afectados = set()
    tallas_agotadas = 0
    for alerta in alertas:
        productos_afectados.add(
            alerta["id"] or alerta["codigo"] or alerta["producto"]
        )
        if alerta["cantidad"] == 0:
            tallas_agotadas += 1

    return render(
        request,
        "reportes/stock_critico.html",
        {
            "alertas": alertas,
            "total_alertas": len(alertas),
            "unidades_sugeridas": unidades_sugeridas,
            "productos_afectados": len(productos_afectados),
            "tallas_agotadas": tallas_agotadas,
            "total_productos": total_productos,
            "categorias": categorias,
            "categoria_seleccionada": categoria_seleccionada,
            "busqueda": busqueda,
            "stock_objetivo": stock_objetivo,
            "hay_filtros": bool(
                busqueda or categoria_seleccionada or stock_objetivo != 10
            ),
            "umbral": UMBRAL_STOCK_CRITICO,
            "error": error,
        },
    )
