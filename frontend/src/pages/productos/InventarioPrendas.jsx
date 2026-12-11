import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import * as XLSX from 'xlsx';
import { obtenerRutaPanel } from '../../services/panelNavigation';
import '../../App.css';

const TALLAS_DISPONIBLES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'];
const URL_REPORTE_STOCK = import.meta.env.VITE_STOCK_REPORT_URL || 'http://127.0.0.1:8000/reporte-stock/';

const normalizarEncabezadoExcel = (valor) => String(valor ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]/g, '');

const analizarTallasExcel = (valor) => {
  const texto = String(valor ?? '').trim();
  if (!texto || /^sin registro$/i.test(texto)) throw new Error('Falta el stock por talla. Usa, por ejemplo, S: 20, M: 30.');
  const tallas = new Map();
  for (const par of texto.split(',')) {
    const partes = par.trim().split(':');
    if (partes.length !== 2 || !partes[0].trim() || !/^\d+$/.test(partes[1].trim())) {
      throw new Error('Formato de tallas inválido. Usa, por ejemplo, S: 20, M: 30.');
    }
    const talla = partes[0].trim().toUpperCase();
    const cantidad = Number(partes[1].trim());
    if (!/^[A-Z0-9_-]{1,32}$/.test(talla) || cantidad > 1000000 || tallas.has(talla)) {
      throw new Error(`Revisa la talla ${talla}: no la repitas y usa cantidades entre 0 y 1.000.000.`);
    }
    tallas.set(talla, cantidad);
  }
  return [...tallas].map(([talla, cantidad]) => `${talla}: ${cantidad}`).join(', ');
};

const totalStockDeTallas = (valor) => String(valor || '').split(',').reduce((total, par) => {
  const cantidad = Number(par.split(':')[1]?.trim());
  return total + (Number.isFinite(cantidad) ? cantidad : 0);
}, 0);

export default function InventarioPrendas() {
  const navigate = useNavigate();
  const rolUsuario = localStorage.getItem('usuarioRol');
  const puedeVerReporteStocks = ['ADMIN', 'JEFE'].includes(rolUsuario);
  const [reporteStockAbierto, setReporteStockAbierto] = useState(false);
  const [reporteStockCargando, setReporteStockCargando] = useState(false);
  const [cambiosExcel, setCambiosExcel] = useState(null);
  const [cargandoExcel, setCargandoExcel] = useState(false);
  const [resultadoExcel, setResultadoExcel] = useState('');
  const [erroresCargaExcel, setErroresCargaExcel] = useState([]);
  const [productos, setProductos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [mensaje, setMensaje] = useState({ texto: '', tipo: '' });
  const [productoEliminar, setProductoEliminar] = useState(null);

  // Estados para Filtros
  const [busqueda, setBusqueda] = useState('');
  const [categoriaFiltro, setCategoriaFiltro] = useState('Todas');
  const [ordenPrecio, setOrdenPrecio] = useState('defecto');

  // Estados para Modal de Edición
  const [productoEditar, setProductoEditar] = useState(null);
  const [editNombre, setEditNombre] = useState('');
  const [editDescripcion, setEditDescripcion] = useState('');
  const [editCodigoBarras, setEditCodigoBarras] = useState('');
  const [editCategoria, setEditCategoria] = useState('');
  const [editColor, setEditColor] = useState('');
  const [editPrecio, setEditPrecio] = useState('');
  const [editTallas, setEditTallas] = useState({}); // Objeto para tallas { "M": 1, "L": 2 }
  const [editImagenBase64, setEditImagenBase64] = useState('');
  const [editNombreArchivo, setEditNombreArchivo] = useState('');

  // Convierte "M: 1, L: 2" a un objeto { M: 1, L: 2 }
  const parsearTallasAObjeto = (strTallas) => {
    if (!strTallas) return {};
    const resultado = {};
    const pares = strTallas.split(',');
    pares.forEach(par => {
      const [talla, cantidad] = par.split(':');
      if (talla && cantidad !== undefined) {
        resultado[talla.trim()] = parseInt(cantidad.trim(), 10) || 0;
      }
    });
    return resultado;
  };

  // Convierte el objeto { M: 1, L: 2 } al formato string "M: 1, L: 2" para la BD
  const convertirTallasAString = (objTallas) => {
    return Object.entries(objTallas)
      .map(([talla, cantidad]) => `${talla}: ${cantidad}`)
      .join(', ');
  };

  const cargarProductos = () => {
    fetch('http://localhost:8080/api/productos')
      .then(res => res.json())
      .then(data => {
        setProductos(data);
        setLoading(false);
      })
      .catch(() => {
        setProductos([]);
        setLoading(false);
      });
  };

  const descargarPlantillaStock = () => {
    const filas = productos.map(producto => ({
      ID: producto.id,
      Nombre: producto.nombre || '',
      Categoria: producto.categoria || '',
      Color: producto.color || '',
      Descripcion: producto.descripcion || '',
      CodigoBarras: producto.codigoBarras || '',
      Precio: producto.precio ?? '',
      'Stock Total': String(producto.tallasStock || '').split(',').reduce((total, par) => {
        const cantidad = Number(par.split(':')[1]?.trim());
        return total + (Number.isFinite(cantidad) ? cantidad : 0);
      }, 0),
      'Tallas y Stock': producto.tallasStock || ''
    }));
    const columnas = ['ID', 'Nombre', 'Categoria', 'Color', 'Descripcion', 'CodigoBarras', 'Precio', 'Stock Total', 'Tallas y Stock'];
    const hoja = XLSX.utils.json_to_sheet(filas, { header: columnas });
    hoja['!cols'] = [{ wch: 10 }, { wch: 28 }, { wch: 18 }, { wch: 16 }, { wch: 36 }, { wch: 20 }, { wch: 14 }, { wch: 14 }, { wch: 32 }];
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, hoja, 'Estado de inventario');
    XLSX.writeFile(libro, 'plantilla-carga-masiva-inventario.xlsx');
  };

  const prepararCargaExcel = async (archivo) => {
    setResultadoExcel('');
    setErroresCargaExcel([]);
    setCambiosExcel(null);
    if (!archivo) return;
    try {
      const libro = XLSX.read(await archivo.arrayBuffer(), { type: 'array' });
      const hoja = libro.Sheets[libro.SheetNames[0]];
      const filas = XLSX.utils.sheet_to_json(hoja, { header: 1, defval: '', raw: false });
      const encabezadoIndex = filas.findIndex(fila => {
        const titulos = fila.map(normalizarEncabezadoExcel);
        return titulos.includes('id') && titulos.some(titulo => ['nombre', 'producto', 'categoria', 'color', 'descripcion', 'codigobarras', 'precio', 'tallasystock', 'stockportalla'].includes(titulo));
      });
      if (encabezadoIndex < 0) throw new Error('No encontré una fila con ID y columnas de producto. Descarga la plantilla de carga masiva y edítala.');
      const encabezados = filas[encabezadoIndex].map(normalizarEncabezadoExcel);
      const indiceId = encabezados.indexOf('id');
      const indice = (...alias) => encabezados.findIndex(titulo => alias.includes(titulo));
      const columnas = {
        nombre: indice('nombre', 'producto'),
        categoria: indice('categoria'),
        color: indice('color'),
        descripcion: indice('descripcion'),
        codigoBarras: indice('codigobarras', 'codigo'),
        precio: indice('precio'),
        tallasStock: indice('tallasystock', 'stockportalla'),
        stockTotal: indice('stocktotal', 'stock')
      };
      if (Object.values(columnas).every(posicion => posicion < 0)) throw new Error('El Excel no contiene campos que se puedan actualizar.');
      const porId = new Map(productos.map(producto => [String(producto.id), producto]));
      const vistos = new Set();
      const cambios = [];
      const errores = [];
      filas.slice(encabezadoIndex + 1).forEach((fila, indice) => {
        if (!fila.some(valor => String(valor).trim())) return;
        const numeroFila = encabezadoIndex + indice + 2;
        const id = String(fila[indiceId] ?? '').trim().replace(/\.0$/, '');
        const producto = porId.get(id);
        if (!id || !producto) { errores.push({ fila: numeroFila, mensaje: `ID ${id || 'vacío'} no existe en el inventario.` }); return; }
        if (vistos.has(id)) { errores.push({ fila: numeroFila, mensaje: `El ID ${id} aparece más de una vez.` }); return; }
        vistos.add(id);
        try {
          const valor = campo => String(columnas[campo] < 0 ? (producto[campo] ?? '') : (fila[columnas[campo]] ?? '')).trim();
          const precioTexto = columnas.precio < 0 ? String(producto.precio ?? '') : String(fila[columnas.precio] ?? '');
          const precio = Number(precioTexto.replace(/[^\d-]/g, ''));
          let tallasStock = producto.tallasStock || '';
          const tallasExcel = columnas.tallasStock < 0 ? '' : String(fila[columnas.tallasStock] ?? '').trim();
          const stockTotalExcel = columnas.stockTotal < 0 ? '' : String(fila[columnas.stockTotal] ?? '').trim();
          const stockTotalDigitos = stockTotalExcel.replace(/[^\d-]/g, '');
          if (stockTotalExcel && !stockTotalDigitos) throw new Error('El stock total debe ser un número entero.');
          const stockTotalNuevo = stockTotalExcel ? Number(stockTotalDigitos) : totalStockDeTallas(producto.tallasStock);
          const stockTotalCambio = Number.isInteger(stockTotalNuevo) && stockTotalNuevo !== totalStockDeTallas(producto.tallasStock);
          const tallasStockActuales = producto.tallasStock ? analizarTallasExcel(producto.tallasStock) : '';
          let tallasEditadas = false;
          if (tallasExcel) {
            tallasStock = analizarTallasExcel(tallasExcel);
            tallasEditadas = tallasStock !== tallasStockActuales;
          }
          if (stockTotalCambio && !tallasEditadas) {
            if (stockTotalNuevo < 0 || stockTotalNuevo > 1000000) throw new Error('El stock total debe estar entre 0 y 1.000.000.');
            const tallasActuales = analizarTallasExcel(tallasStockActuales).split(', ');
            if (tallasActuales.length !== 1) throw new Error('La prenda tiene varias tallas. Reparte el total en la columna Tallas y Stock.');
            const talla = tallasActuales[0].split(':')[0];
            tallasStock = `${talla}: ${stockTotalNuevo}`;
          }
          const datos = {
            nombre: valor('nombre'),
            categoria: valor('categoria'),
            color: valor('color'),
            descripcion: valor('descripcion'),
            codigoBarras: valor('codigoBarras'),
            precio,
            tallasStock
          };
          if (!datos.nombre || datos.nombre.length < 3 || datos.nombre.length > 120 || !datos.categoria
              || !Number.isInteger(datos.precio) || datos.precio < 1000 || datos.precio > 100000000) {
            throw new Error('Verifica que nombre, categoría y precio sean válidos (precio entre $1.000 y $100.000.000).');
          }
          if (!['Camisetas', 'Hoodies', 'Oversize', 'Otros'].includes(datos.categoria)
              || datos.color.length > 60 || datos.descripcion.length > 500
              || (datos.codigoBarras && !/^[A-Za-z0-9-]{1,32}$/.test(datos.codigoBarras))) {
            throw new Error('Revisa categoría, color (máx. 60), descripción (máx. 500) y código de barras (letras, números o guiones; máx. 32).');
          }
          const anteriores = {
            nombre: producto.nombre || '', categoria: producto.categoria || '', color: producto.color || '',
            descripcion: producto.descripcion || '', codigoBarras: producto.codigoBarras || '',
            precio: Number(producto.precio), tallasStock: producto.tallasStock || ''
          };
          const camposCambiados = Object.keys(datos).filter(campo => String(datos[campo] ?? '') !== String(anteriores[campo] ?? ''));
          if (camposCambiados.length) cambios.push({ id, producto, datos, anteriores, camposCambiados, fila: numeroFila });
        } catch (error) {
          errores.push({ fila: numeroFila, mensaje: `${producto.nombre}: ${error.message}` });
        }
      });
      setCambiosExcel({ cambios, errores, archivo: archivo.name });
    } catch (error) {
      setResultadoExcel(error.message || 'No se pudo leer el archivo Excel.');
    }
  };

  const aplicarCargaExcel = async () => {
    if (!cambiosExcel?.cambios.length) return;
    setCargandoExcel(true);
    let guardados = 0;
    const errores = [...cambiosExcel.errores];
    for (const cambio of cambiosExcel.cambios) {
      try {
        const respuesta = await fetch(`http://localhost:8080/api/productos/${cambio.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...cambio.datos
          })
        });
        if (!respuesta.ok) {
          const mensajeError = await respuesta.text();
          throw new Error(mensajeError || `Error HTTP ${respuesta.status}`);
        }
        guardados += 1;
      } catch (error) {
        errores.push({ fila: cambio.fila, mensaje: `${cambio.producto.nombre}: ${error.message}` });
      }
    }
    setCargandoExcel(false);
    setCambiosExcel(null);
    setErroresCargaExcel(errores);
    setResultadoExcel(`Carga terminada: ${guardados} prendas actualizadas.${errores.length ? ` ${errores.length} filas requieren revisión.` : ''}`);
    cargarProductos();
  };

  useEffect(() => {
    cargarProductos();
  }, []);

  // Abrir modal con los datos cargados y tallas parseadas
  const abrirEditar = (prod) => {
    setProductoEditar(prod);
    setEditCodigoBarras(prod.codigoBarras || '');
    setEditNombre(prod.nombre || '');
    setEditDescripcion(prod.descripcion || '');
    setEditCategoria(prod.categoria || 'Camisetas');
    setEditColor(prod.color || '');
    setEditPrecio(prod.precio || '');
    setEditTallas(parsearTallasAObjeto(prod.tallasStock));
    setEditImagenBase64(prod.imagen || '');
    setEditNombreArchivo('');
  };

  const handleTallaToggle = (talla) => {
    setEditTallas(prev => {
      const nuevasTallas = { ...prev };
      if (nuevasTallas.hasOwnProperty(talla)) {
        delete nuevasTallas[talla];
      } else {
        nuevasTallas[talla] = 1;
      }
      return nuevasTallas;
    });
  };

const handleStockChange = (talla, valor) => {
  // Si el campo se borra por completo, dejamos cadena vacía temporalmente
  if (valor === '') {
    setEditTallas(prev => ({
      ...prev,
      [talla]: ''
    }));
    return;
  }

  setEditTallas(prev => ({
    ...prev,
    [talla]: valor
  }));
};

  // Manejar cambio de imagen en la edición
  const handleEditImagenChange = (e) => {
    const archivo = e.target.files[0];
    if (!archivo) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(archivo.type) || archivo.size > 8 * 1024 * 1024) {
      e.target.value = '';
      mostrarMensaje('Selecciona una imagen JPG, PNG o WebP de máximo 8 MB.', 'error');
      return;
    }
    if (archivo) {
      setEditNombreArchivo(archivo.name);
      const lector = new FileReader();
      lector.onload = (event) => {
        const img = new Image();
        img.src = event.target.result;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = 800;
          canvas.height = (img.height * 800) / img.width;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setEditImagenBase64(canvas.toDataURL('image/jpeg', 0.8));
        };
      };
      lector.readAsDataURL(archivo);
    }
  };

  // Guardar cambios al actualizar
  const handleGuardarEdicion = (e) => {
    e.preventDefault();
    const nombreLimpio = editNombre.trim();
    const precioNum = Number(editPrecio);

    if (nombreLimpio.length < 3 || nombreLimpio.length > 120 || !/\p{L}/u.test(nombreLimpio)) {
      mostrarMensaje('El nombre debe tener entre 3 y 120 caracteres e incluir letras.', 'error');
      return;
    }
    if (!Number.isSafeInteger(precioNum) || precioNum < 1000 || precioNum > 100000000) {
      mostrarMensaje('El precio debe ser un entero entre $1.000 y $100.000.000.', 'error');
      return;
    }
    if (editDescripcion.length > 500 || editColor.trim().length > 60) {
      mostrarMensaje('La descripción admite 500 caracteres y el color 60.', 'error');
      return;
    }
    if (editCodigoBarras.trim() && !/^[A-Za-z0-9-]{1,32}$/.test(editCodigoBarras.trim())) {
      mostrarMensaje('El código solo acepta letras, números y guiones (máximo 32).', 'error');
      return;
    }
    if (Object.keys(editTallas).length === 0 || Object.values(editTallas).some(cantidad =>
      !/^\d+$/.test(String(cantidad)) || !Number.isSafeInteger(Number(cantidad)) || Number(cantidad) > 1000000
    )) {
      mostrarMensaje('Agrega al menos una talla y usa stocks enteros de 0 a 1.000.000.', 'error');
      return;
    }

    const productoActualizado = {
      ...productoEditar,
      nombre: nombreLimpio,
      descripcion: editDescripcion.trim(),
      codigoBarras: editCodigoBarras.trim(),
      categoria: editCategoria,
      color: editColor.trim(),
      precio: precioNum,
      tallasStock: convertirTallasAString(Object.fromEntries(Object.entries(editTallas).map(([talla, cantidad]) => [talla, Number(cantidad)]))),
      imagen: editImagenBase64
    };

    fetch(`http://localhost:8080/api/productos/${productoEditar.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(productoActualizado)
    })
      .then(async res => {
        const raw = await res.text();
        let data;
        try { data = JSON.parse(raw); } catch { data = raw; }
        if (!res.ok) throw new Error(typeof data === 'string' ? data : [data.error, data.details || data.message].filter(Boolean).join(' — ') || `Error HTTP ${res.status}`);
        return data;
      })
      .then(data => {
        if (!data?.id) throw new Error('El servidor no devolvió el producto actualizado.');
        setProductos(productos.map(p => p.id === data.id ? data : p));
        setProductoEditar(null);
        mostrarMensaje('¡Prenda actualizada con éxito!', 'exito');
      })
      .catch((error) => {
        mostrarMensaje(String(error?.message || error || 'No se pudo actualizar el producto. Verifica que el backend esté activo.'), 'error');
      });
  };

  const handleEliminar = async () => {
    if (!productoEliminar) return;
    try {
      const response = await fetch(`http://localhost:8080/api/productos/${productoEliminar.id}`, { method: 'DELETE' });
      if (!response.ok) throw new Error((await response.text()) || `Error HTTP ${response.status}`);
      setProductos(actuales => actuales.filter(p => p.id !== productoEliminar.id));
      mostrarMensaje('Producto eliminado del catálogo.', 'exito');
    } catch (error) {
      mostrarMensaje(error.message || 'No se pudo eliminar el producto.', 'error');
    } finally {
      setProductoEliminar(null);
    }
  };

  const mostrarMensaje = (texto, tipo) => {
    setMensaje({ texto, tipo });
    setTimeout(() => setMensaje({ texto: '', tipo: '' }), 3500);
  };

  // Lógica de Filtros y Ordenamiento
  const productosFiltrados = productos
    .filter(p => {
      const coincideBusqueda = (p.nombre || '').toLowerCase().includes(busqueda.toLowerCase()) ||
                               (p.descripcion || '').toLowerCase().includes(busqueda.toLowerCase());
      const coincideCategoria = categoriaFiltro === 'Todas' || (p.categoria || '') === categoriaFiltro;
      return coincideBusqueda && coincideCategoria;
    })
    .sort((a, b) => {
      if (ordenPrecio === 'menor') return a.precio - b.precio;
      if (ordenPrecio === 'mayor') return b.precio - a.precio;
      return 0;
    });

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#000', color: '#fff', padding: '2rem' }}>
      {reporteStockAbierto && (
        <div role="presentation" onClick={() => setReporteStockAbierto(false)} style={{ position: 'fixed', inset: 0, zIndex: 1200, display: 'grid', placeItems: 'center', padding: 'clamp(8px,2vw,24px)', background: 'rgba(0,0,0,.82)', backdropFilter: 'blur(5px)' }}>
          <section role="dialog" aria-modal="true" aria-label="Reporte de stocks críticos" onClick={event => event.stopPropagation()} style={{ width: 'min(1500px, 100%)', height: 'min(92vh, 1000px)', display: 'flex', flexDirection: 'column', overflow: 'hidden', background: '#09090b', border: '1px solid #3f3f46', borderRadius: 16, boxShadow: '0 30px 100px rgba(0,0,0,.65)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, padding: '12px 18px', borderBottom: '1px solid #27272a' }}>
              <div><strong>Reporte de stocks críticos</strong><div style={{ color: '#a1a1aa', fontSize: 12, marginTop: 3 }}>Consulta y filtra las existencias bajas por talla.</div></div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <a href={URL_REPORTE_STOCK} target="_blank" rel="noreferrer" style={{ color: '#d4d4d8', fontSize: 12 }}>Abrir en otra pestaña</a>
                <button type="button" aria-label="Cerrar reporte" onClick={() => setReporteStockAbierto(false)} style={{ background: '#27272a', color: '#fff', border: '1px solid #3f3f46', borderRadius: 8, padding: '8px 12px', cursor: 'pointer', fontSize: 18 }}>×</button>
              </div>
            </div>
            {reporteStockCargando && (
              <div role="status" style={{ padding: '10px 18px', color: '#fbbf24', background: '#27200d', fontSize: 13 }}>
                El reporte no respondió. Confirma que Django esté iniciado en el puerto 8000. En PowerShell, desde <code>django_reportes</code>, ejecuta <code>\.venv\Scripts\python.exe manage.py runserver 8000</code>.
              </div>
            )}
            <iframe
              title="Reporte de stocks críticos"
              src={URL_REPORTE_STOCK}
              style={{ flex: 1, width: '100%', border: 0, background: '#080809' }}
            />
          </section>
        </div>
      )}
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', borderBottom: '1px solid #27272a', paddingBottom: '1rem' }}>
        <div>
          <h1 style={{ margin: 0, fontWeight: 900 }}>NOWSTYLE</h1>
          <p style={{ margin: 0, color: '#a1a1aa' }}>Inventario General y Gestión</p>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem' }}>
          <button onClick={() => navigate(obtenerRutaPanel())} style={{ backgroundColor: '#27272a', border: '1px solid #3f3f46', color: '#fff', padding: '0.6rem 1.2rem', borderRadius: '0.5rem', cursor: 'pointer', fontWeight: 'bold' }}>
            ← Volver al panel
          </button>
          <button onClick={() => navigate('/crear-producto')} style={{ backgroundColor: '#dc2626', border: 'none', color: '#fff', padding: '0.6rem 1.2rem', borderRadius: '0.5rem', cursor: 'pointer', fontWeight: 'bold' }}>
            + Crear Nueva Prenda
          </button>
          {puedeVerReporteStocks && (
            <button type="button" onClick={() => {
              setReporteStockCargando(false);
              setReporteStockAbierto(true);
              fetch(URL_REPORTE_STOCK, { mode: 'no-cors', cache: 'no-store' })
                .then(() => setReporteStockCargando(false))
                .catch(() => setReporteStockCargando(true));
            }} style={{ display: 'inline-flex', alignItems: 'center', backgroundColor: '#27272a', border: '1px solid #3f3f46', color: '#fff', padding: '0.6rem 1.2rem', borderRadius: '0.5rem', cursor: 'pointer', fontWeight: 'bold' }}>
              Reporte de stocks críticos
            </button>
          )}
          <button onClick={() => navigate('/catalogo')} style={{ backgroundColor: '#27272a', border: '1px solid #3f3f46', color: '#fff', padding: '0.6rem 1.2rem', borderRadius: '0.5rem', cursor: 'pointer', fontWeight: 'bold' }}>
            Ir a la Tienda 🛒
          </button>
        </div>
      </header>

      {mensaje.texto && (
        <div style={{ marginBottom: '1.5rem', padding: '1rem', borderRadius: '0.5rem', backgroundColor: mensaje.tipo === 'exito' ? '#22c55e' : '#ef4444', color: '#fff', fontWeight: 'bold' }}>
          {mensaje.texto}
        </div>
      )}

      <section style={{ marginBottom: '1.5rem', padding: '1rem 1.25rem', borderRadius: 12, border: '1px solid #3f3f46', background: '#09090b' }}>
        <strong>Carga masiva de datos desde Excel</strong>
        <p style={{ color: '#a1a1aa', fontSize: 13, margin: '6px 0 12px' }}>La plantilla incluye las prendas existentes. Puedes cambiar nombre, categoría, color, descripción, código, precio y stock por talla. Sube el archivo para revisar los cambios antes de guardarlos.</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button type="button" disabled={loading || productos.length === 0} onClick={descargarPlantillaStock} style={{ background: '#27272a', color: '#fff', border: '1px solid #3f3f46', borderRadius: 8, padding: '9px 12px', cursor: 'pointer' }}>Descargar plantilla Excel</button>
          <label style={{ background: '#7f1d1d', color: '#fff', borderRadius: 8, padding: '9px 12px', cursor: 'pointer' }}>
            Cargar Excel para revisar
            <input type="file" accept=".xlsx,.xls,.csv" onChange={event => { prepararCargaExcel(event.target.files?.[0]); event.target.value = ''; }} style={{ display: 'none' }} />
          </label>
        </div>
        {resultadoExcel && <p role="status" style={{ color: erroresCargaExcel.length ? '#fbbf24' : '#86efac', marginBottom: 0 }}>{resultadoExcel}</p>}
        {erroresCargaExcel.length > 0 && <ul style={{ color: '#fbbf24', fontSize: 13, maxHeight: 120, overflow: 'auto' }}>{erroresCargaExcel.slice(0, 8).map((error, indice) => <li key={`${error.fila}-${indice}`}>Fila {error.fila}: {error.mensaje}</li>)}</ul>}
        {cambiosExcel && (
          <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid #27272a' }}>
            <strong>Vista previa: {cambiosExcel.cambios.length} prendas cambiarán; {cambiosExcel.errores.length} filas tienen errores.</strong>
            <div style={{ maxHeight: 180, overflow: 'auto', margin: '8px 0', fontSize: 13, color: '#d4d4d8' }}>
              {cambiosExcel.cambios.slice(0, 10).map(cambio => <div key={cambio.id} style={{ marginBottom: 8 }}><strong>{cambio.producto.nombre} (ID {cambio.id})</strong>{cambio.camposCambiados.map(campo => <div key={campo} style={{ color: '#a1a1aa' }}>{campo}: {cambio.anteriores[campo] || '—'} → {cambio.datos[campo] || '—'}</div>)}</div>)}
              {cambiosExcel.cambios.length > 10 && <div>Y {cambiosExcel.cambios.length - 10} más…</div>}
              {cambiosExcel.errores.slice(0, 8).map((error, indice) => <div key={`${error.fila}-${indice}`} style={{ color: '#fbbf24' }}>Fila {error.fila}: {error.mensaje}</div>)}
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" disabled={cargandoExcel || cambiosExcel.cambios.length === 0} onClick={aplicarCargaExcel} style={{ background: '#166534', color: '#fff', border: 0, borderRadius: 8, padding: '9px 12px', cursor: 'pointer' }}>{cargandoExcel ? 'Guardando cambios…' : 'Confirmar carga masiva'}</button>
              <button type="button" disabled={cargandoExcel} onClick={() => setCambiosExcel(null)} style={{ background: '#27272a', color: '#fff', border: '1px solid #3f3f46', borderRadius: 8, padding: '9px 12px', cursor: 'pointer' }}>Cancelar</button>
            </div>
          </div>
        )}
      </section>

      <main style={{ backgroundColor: '#09090b', border: '1px solid #27272a', borderRadius: '1rem', padding: '1.5rem' }}>
        
        {/* BARRA DE FILTROS */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem', alignItems: 'center', backgroundColor: '#000', padding: '1rem', borderRadius: '0.5rem', border: '1px solid #18181b' }}>
          <input
            type="text"
            placeholder="🔍 Buscar prendas..."
            value={busqueda}
            onChange={e => setBusqueda(e.target.value)}
            style={{ flex: '1 1 200px', padding: '0.6rem 1rem', borderRadius: '0.5rem', border: '1px solid #27272a', backgroundColor: '#09090b', color: '#fff' }}
          />

          <select value={categoriaFiltro} onChange={e => setCategoriaFiltro(e.target.value)} style={{ padding: '0.6rem 1rem', borderRadius: '0.5rem', border: '1px solid #27272a', backgroundColor: '#09090b', color: '#fff' }}>
            <option value="Todas">Todas las Categorías</option>
            <option value="Camisetas">Camisetas</option>
            <option value="Hoodies">Hoodies</option>
            <option value="Oversize">Oversize</option>
          </select>

          <select value={ordenPrecio} onChange={e => setOrdenPrecio(e.target.value)} style={{ padding: '0.6rem 1rem', borderRadius: '0.5rem', border: '1px solid #27272a', backgroundColor: '#09090b', color: '#fff' }}>
            <option value="defecto">Ordenar por Precio</option>
            <option value="menor">Menor a Mayor</option>
            <option value="mayor">Mayor a Menor</option>
          </select>
        </div>

        {loading ? (
          <div style={{ color: '#a1a1aa', textAlign: 'center', padding: '3rem' }}>Cargando inventario...</div>
        ) : productosFiltrados.length === 0 ? (
          <div style={{ color: '#a1a1aa', textAlign: 'center', padding: '3rem' }}>No se encontraron coincidencias.</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', color: '#fff', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #27272a', color: '#a1a1aa', fontSize: '0.85rem', textTransform: 'uppercase' }}>
                  <th style={{ padding: '1rem' }}>Prenda</th>
                  <th style={{ padding: '1rem' }}>Categoría / Color</th>
                  <th style={{ padding: '1rem' }}>Stock por Talla</th>
                  <th style={{ padding: '1rem' }}>Precio</th>
                  <th style={{ padding: '1rem', textAlign: 'center' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {productosFiltrados.map(prod => (
                  <tr key={prod.id} style={{ borderBottom: '1px solid #18181b' }}>
                    <td style={{ padding: '1rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                        <img src={prod.imagen || ''} alt={prod.nombre} style={{ width: '50px', height: '50px', objectFit: 'cover', borderRadius: '0.5rem', backgroundColor: '#000' }} />
                        <div>
                          <strong style={{ display: 'block', fontSize: '1rem' }}>{prod.nombre}</strong>
                          <span style={{ fontSize: '0.8rem', color: '#a1a1aa' }}>{prod.descripcion}</span>
                          <span style={{ display: 'block', marginTop: 4, color: '#f87171', fontSize: '0.75rem' }}>Código: {prod.codigoBarras || 'Pendiente'}</span>
                        </div>
                      </div>
                    </td>
                    <td style={{ padding: '1rem' }}>
                      <span style={{ display: 'block', fontWeight: 'bold' }}>{prod.categoria}</span>
                      <span style={{ fontSize: '0.8rem', color: '#a1a1aa' }}>{prod.color}</span>
                    </td>
                    <td style={{ padding: '1rem' }}>
                      <span style={{ background: '#18181b', padding: '6px 10px', borderRadius: '6px', fontSize: '0.8rem', border: '1px solid #27272a', color: '#dc2626', fontWeight: 'bold' }}>
                        {prod.tallasStock || 'Sin stock'}
                      </span>
                    </td>
                    <td style={{ padding: '1rem', fontWeight: 'bold', fontSize: '1rem' }}>
                      ${Number(prod.precio).toLocaleString('es-CO')} COP
                    </td>
                    <td style={{ padding: '1rem', textAlign: 'center' }}>
                      <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
                        <button onClick={() => abrirEditar(prod)} style={{ background: '#3b82f6', color: '#fff', border: 'none', padding: '0.5rem 0.8rem', borderRadius: '0.4rem', cursor: 'pointer', fontWeight: 'bold' }}>
                          ✏️ Editar
                        </button>
                        <button onClick={() => setProductoEliminar(prod)} style={{ background: '#ef4444', color: '#fff', border: 'none', padding: '0.5rem 0.8rem', borderRadius: '0.4rem', cursor: 'pointer', fontWeight: 'bold' }}>
                          🗑️ Eliminar
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>

      {productoEliminar && (
        <div role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setProductoEliminar(null); }} style={{ position: 'fixed', inset: 0, zIndex: 1100, background: 'rgba(0,0,0,.78)', backdropFilter: 'blur(5px)', display: 'grid', placeItems: 'center', padding: 20 }}>
          <section role="dialog" aria-modal="true" aria-labelledby="confirmar-eliminar-titulo" style={{ width: 'min(440px, 100%)', textAlign: 'center', background: '#09090b', color: '#fff', border: '1px solid #3f3f46', borderRadius: 18, padding: '32px 28px', boxShadow: '0 24px 90px #000' }}>
            <div style={{ margin: '0 auto 16px', width: 58, height: 58, borderRadius: '50%', background: '#3f1115', color: '#f87171', display: 'grid', placeItems: 'center', fontSize: 26 }}>⌫</div>
            <h2 id="confirmar-eliminar-titulo" style={{ margin: '0 0 10px' }}>¿Eliminar esta prenda?</h2>
            <p style={{ color: '#a1a1aa', lineHeight: 1.5, margin: '0 0 24px' }}><strong style={{ color: '#fff' }}>{productoEliminar.nombre}</strong> dejará de aparecer en el catálogo.</p>
            <div style={{ display: 'flex', gap: 12 }}><button onClick={() => setProductoEliminar(null)} style={{ flex: 1, background: '#27272a', color: '#fff', border: '1px solid #3f3f46', borderRadius: 9, padding: 12, fontWeight: 700, cursor: 'pointer' }}>Conservar prenda</button><button onClick={handleEliminar} style={{ flex: 1, background: '#dc2626', color: '#fff', border: 0, borderRadius: 9, padding: 12, fontWeight: 800, cursor: 'pointer' }}>Sí, eliminar</button></div>
          </section>
        </div>
      )}

      {/* MODAL PARA ACTUALIZAR PRENDA (NUEVA INTERFAZ DE TALLAS) */}
      {productoEditar && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.85)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 999 }}>
          <div style={{ backgroundColor: '#09090b', border: '1px solid #27272a', padding: '2rem', borderRadius: '1rem', width: '90%', maxWidth: '520px', color: '#fff', maxHeight: '90vh', overflowY: 'auto' }}>
            <h2 style={{ marginTop: 0, borderBottom: '1px solid #27272a', paddingBottom: '0.5rem' }}>✏️ Actualizar Prenda</h2>
            <form onSubmit={handleGuardarEdicion} style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}>
              <div>
                <label style={{ fontSize: '0.85rem', color: '#a1a1aa' }}>Nombre:</label>
                <input type="text" value={editNombre} onChange={e => setEditNombre(e.target.value)} required minLength={3} maxLength={120} style={{ width: '100%', padding: '0.5rem', borderRadius: '0.4rem', border: '1px solid #27272a', backgroundColor: '#000', color: '#fff', boxSizing: 'border-box' }} />
              </div>

              <div>
                <label style={{ fontSize: '0.85rem', color: '#a1a1aa' }}>Código de barras (único):</label>
                <input type="text" value={editCodigoBarras} onChange={e => setEditCodigoBarras(e.target.value)} maxLength={32} pattern="[A-Za-z0-9-]*" placeholder="Se genera automáticamente" style={{ width: '100%', padding: '0.6rem', borderRadius: '0.4rem', border: '1px solid #27272a', backgroundColor: '#000', color: '#fff', boxSizing: 'border-box' }} />
              </div>

              <div>
                <label style={{ fontSize: '0.85rem', color: '#a1a1aa' }}>Descripción:</label>
                <textarea value={editDescripcion} onChange={e => setEditDescripcion(e.target.value)} rows="2" maxLength={500} style={{ width: '100%', padding: '0.5rem', borderRadius: '0.4rem', border: '1px solid #27272a', backgroundColor: '#000', color: '#fff', boxSizing: 'border-box' }} />
              </div>

              <div style={{ display: 'flex', gap: '1rem' }}>
                <div style={{ flex: 1 }}>
                  <label style={{ fontSize: '0.85rem', color: '#a1a1aa' }}>Categoría:</label>
                  <select value={editCategoria} onChange={e => setEditCategoria(e.target.value)} style={{ width: '100%', padding: '0.5rem', borderRadius: '0.4rem', border: '1px solid #27272a', backgroundColor: '#000', color: '#fff' }}>
                    <option value="Camisetas">Camisetas</option>
                    <option value="Hoodies">Hoodies</option>
                    <option value="Oversize">Oversize</option>
                    <option value="Otros">Otros</option>
                  </select>
                </div>
                <div style={{ flex: 1 }}>
                  <label style={{ fontSize: '0.85rem', color: '#a1a1aa' }}>Color:</label>
                  <input type="text" value={editColor} onChange={e => setEditColor(e.target.value)} maxLength={60} style={{ width: '100%', padding: '0.5rem', borderRadius: '0.4rem', border: '1px solid #27272a', backgroundColor: '#000', color: '#fff', boxSizing: 'border-box' }} />
                </div>
              </div>

              {/* SECCIÓN INTERACTIVA DE TALLAS */}
              <div>
                <label style={{ fontSize: '0.85rem', color: '#a1a1aa', display: 'block', marginBottom: '0.5rem' }}>1. Selecciona las tallas disponibles:</label>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  {TALLAS_DISPONIBLES.map(talla => {
                    const activa = editTallas.hasOwnProperty(talla);
                    return (
                      <button
                        key={talla}
                        type="button"
                        onClick={() => handleTallaToggle(talla)}
                        style={{
                          padding: '0.4rem 0.8rem',
                          borderRadius: '0.4rem',
                          border: 'none',
                          cursor: 'pointer',
                          fontWeight: 'bold',
                          backgroundColor: activa ? '#dc2626' : '#27272a',
                          color: '#fff'
                        }}
                      >
                        {talla}
                      </button>
                    );
                  })}
                </div>
              </div>

              {Object.keys(editTallas).length > 0 && (
                <div style={{ backgroundColor: '#000', border: '1px solid #27272a', padding: '1rem', borderRadius: '0.5rem' }}>
                  <label style={{ fontSize: '0.85rem', color: '#a1a1aa', display: 'block', marginBottom: '0.5rem' }}>2. Ingresa stock por talla:</label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem' }}>
                    {Object.keys(editTallas).map(talla => (
                      <div key={talla}>
                        <label style={{ fontSize: '0.8rem', color: '#fff', display: 'block', marginBottom: '0.2rem' }}>Talla {talla}</label>
                        <input
                          type="number"
                          min="0"
                          max="1000000"
                          step="1"
                          value={editTallas[talla]}
                          onChange={e => handleStockChange(talla, e.target.value)}
                          style={{ width: '100%', padding: '0.4rem', borderRadius: '0.4rem', border: '1px solid #27272a', backgroundColor: '#09090b', color: '#fff', boxSizing: 'border-box' }}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label style={{ fontSize: '0.85rem', color: '#a1a1aa' }}>Precio (COP):</label>
                <input type="number" min="1000" max="100000000" step="1" value={editPrecio} onChange={e => setEditPrecio(e.target.value)} required style={{ width: '100%', padding: '0.5rem', borderRadius: '0.4rem', border: '1px solid #27272a', backgroundColor: '#000', color: '#fff', boxSizing: 'border-box' }} />
              </div>

              {/* CAMPO DE EDICIÓN DE FOTOGRAFÍA */}
              <div>
                <label style={{ fontSize: '0.85rem', color: '#a1a1aa', display: 'block', marginBottom: '0.4rem' }}>Fotografía de la Prenda:</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                  {editImagenBase64 && (
                    <img src={editImagenBase64} alt="Vista previa" style={{ width: '60px', height: '60px', objectFit: 'cover', borderRadius: '0.4rem', border: '1px solid #27272a' }} />
                  )}
                  <label htmlFor="edit-file-input" style={{ backgroundColor: '#27272a', color: '#fff', padding: '0.5rem 1rem', borderRadius: '0.4rem', cursor: 'pointer', border: '1px solid #3f3f46', fontSize: '0.85rem', fontWeight: 'bold' }}>
                    📁 Cambiar Foto
                  </label>
                  <input id="edit-file-input" type="file" accept="image/*" onChange={handleEditImagenChange} style={{ display: 'none' }} />
                  <span style={{ color: '#a1a1aa', fontSize: '0.8rem' }}>{editNombreArchivo || 'Mantener imagen actual'}</span>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
                <button type="submit" style={{ flex: 1, backgroundColor: '#22c55e', color: '#fff', border: 'none', padding: '0.75rem', borderRadius: '0.5rem', fontWeight: 'bold', cursor: 'pointer' }}>💾 Guardar Cambios</button>
                <button type="button" onClick={() => setProductoEditar(null)} style={{ flex: 1, backgroundColor: '#27272a', color: '#fff', border: 'none', padding: '0.75rem', borderRadius: '0.5rem', cursor: 'pointer' }}>Cancelar</button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
