from django.urls import path

from . import views


urlpatterns = [
    path("reporte-stock/", views.reporte_stock_critico, name="reporte_stock_critico"),
    path("api/favoritos/", views.api_favoritos, name="api_favoritos"),
    path("api/resenas/", views.api_resenas, name="api_resenas"),
]
