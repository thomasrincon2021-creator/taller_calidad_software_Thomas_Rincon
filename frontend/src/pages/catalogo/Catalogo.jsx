import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { obtenerProductos } from '../../services/productoService';

export default function Catalogo() {
    const [productos, setProductos] = useState([]);
    const [loading, setLoading] = useState(true);

    // 1. Inicialización del carrito desde LocalStorage
    const [carrito, setCarrito] = useState(() => {
        try {
            const carritoGuardado = localStorage.getItem('carrito_nowstyle');
            return carritoGuardado ? JSON.parse(carritoGuardado) : [];
        } catch (e) {
            console.error("Error al cargar el carrito de localStorage", e);
            return [];
        }
    });

    const [carritoAbierto, setCarritoAbierto] = useState(false);
    const [filtrosAbiertos, setFiltrosAbiertos] = useState(false);
    const [perfilAbierto, setPerfilAbierto] = useState(false);
    const [editandoPerfil, setEditandoPerfil] = useState(false);
    const [favoritos, setFavoritos] = useState(() => {
        try {
            const guardados = JSON.parse(localStorage.getItem('nowstyle_favoritos') || '[]');
            return Array.isArray(guardados) ? guardados.map(String) : [];
        } catch {
            return [];
        }
    });
    const [mostrarSoloFavoritos, setMostrarSoloFavoritos] = useState(false);
    const [favoritosListos, setFavoritosListos] = useState(false);
    const [resumenResenas, setResumenResenas] = useState({});
    const [productoResenas, setProductoResenas] = useState(null);
    const [listaResenas, setListaResenas] = useState([]);
    const [pedidosParaResena, setPedidosParaResena] = useState([]);
    const [pedidoResena, setPedidoResena] = useState('');
    const [calificacionResena, setCalificacionResena] = useState(5);
    const [comentarioResena, setComentarioResena] = useState('');
    const [cargandoResenas, setCargandoResenas] = useState(false);
    const [guardandoResena, setGuardandoResena] = useState(false);
    const [errorResena, setErrorResena] = useState('');
    const [claveFavoritos] = useState(() => {
        const usuarioId = localStorage.getItem('usuarioId');
        if (usuarioId) return `usuario-${usuarioId}`;

        let visitanteId = localStorage.getItem('nowstyle_visitante_id');
        if (!visitanteId) {
            visitanteId = globalThis.crypto?.randomUUID?.() || `visitante-${Date.now()}-${Math.random().toString(36).slice(2)}`;
            localStorage.setItem('nowstyle_visitante_id', visitanteId);
        }
        return visitanteId;
    });

    // Selección de tallas por producto { [productoId]: tallaSeleccionada }
    const [tallasSeleccionadas, setTallasSeleccionadas] = useState({});

    const [categoriasSeleccionadas, setCategoriasSeleccionadas] = useState([]);
    const [orden, setOrden] = useState('predeterminado');
    const [ciudadEnvio, setCiudadEnvio] = useState('bogota');
    const [direccion, setDireccion] = useState('');
    const [nombreDestinatario, setNombreDestinatario] = useState(() => localStorage.getItem('usuarioNombre') || '');
    const [telefonoEnvio, setTelefonoEnvio] = useState(() => localStorage.getItem('usuarioTelefono') || '');
    const telefonoEnvioInputRef = useRef(null);
    const [documentoEnvio, setDocumentoEnvio] = useState('');
    const [envioModal, setEnvioModal] = useState(false);
    const [metodoPagoDemo, setMetodoPagoDemo] = useState('TARJETA');
    const [datosPagoDemo, setDatosPagoDemo] = useState({ nombreTarjeta: '', numeroTarjeta: '', vencimiento: '', cvv: '', telefonoNequi: '', codigoNequi: '' });
    const [departamentoEnvio, setDepartamentoEnvio] = useState('');
    const [ciudadOtra, setCiudadOtra] = useState('');
    const [barrioEnvio, setBarrioEnvio] = useState('');
    const [indicacionesEnvio, setIndicacionesEnvio] = useState('');
    const [cupon, setCupon] = useState('');
    const [descuento, setDescuento] = useState(0);
    const [mensajeCupon, setMensajeCupon] = useState({ texto: '', color: '' });
    const [compraExitosa, setCompraExitosa] = useState(null);
    const [errorCheckout, setErrorCheckout] = useState('');

    const navigate = useNavigate();
    const location = useLocation();
    const [mostrarPromoPrimeraCompra, setMostrarPromoPrimeraCompra] = useState(false);

    useEffect(() => {
        if (location.state?.mostrarPromoPrimeraCompra === true) {
            setMostrarPromoPrimeraCompra(true);
            navigate(location.pathname, { replace: true, state: null });
        }
    }, [location.state, location.pathname, navigate]);

    // Estado del usuario inicializado desde LocalStorage
    const [rolUsuario, setRolUsuario] = useState(() => localStorage.getItem('usuarioRol') || 'CLIENTE');
    const [nombreUsuario, setNombreUsuario] = useState(() => localStorage.getItem('usuarioNombre') || 'Usuario NowStyle');
    const [emailUsuario, setEmailUsuario] = useState(() => localStorage.getItem('usuarioEmail') || 'usuario@nowstyle.com');
    const [telefonoUsuario, setTelefonoUsuario] = useState(() => localStorage.getItem('usuarioTelefono') || '');
    const [fotoPerfil, setFotoPerfil] = useState(() => localStorage.getItem('usuarioFoto') || '');

    // Formulario de edición temporal
    const [tempNombre, setTempNombre] = useState(nombreUsuario);
    const [tempEmail, setTempEmail] = useState(emailUsuario);
    const [tempTelefono, setTempTelefono] = useState(telefonoUsuario);
    const [tempFoto, setTempFoto] = useState(fotoPerfil);

    const [fotoNuevaSeleccionada, setFotoNuevaSeleccionada] = useState(false);

    // 2. Persistir el carrito en LocalStorage en cada cambio
    useEffect(() => {
        try {
            localStorage.setItem('carrito_nowstyle', JSON.stringify(carrito));
        } catch (e) {
            console.error("Error al guardar el carrito en localStorage", e);
        }
    }, [carrito]);

    useEffect(() => {
        let cancelado = false;
        const cargarFavoritos = async () => {
            try {
                const respuesta = await fetch(`http://localhost:8000/api/favoritos/?usuario=${encodeURIComponent(claveFavoritos)}`);
                if (!respuesta.ok) throw new Error('Django no pudo consultar los favoritos');
                const datos = await respuesta.json();
                if (!cancelado && Array.isArray(datos.productos)) {
                    const favoritosLocales = JSON.parse(localStorage.getItem('nowstyle_favoritos') || '[]');
                    const sincronizados = [...new Set([...datos.productos.map(String), ...(Array.isArray(favoritosLocales) ? favoritosLocales.map(String) : [])])];
                    setFavoritos(sincronizados);
                }
            } catch (e) {
                console.warn('Se mantienen los favoritos guardados en este navegador.', e);
            } finally {
                if (!cancelado) setFavoritosListos(true);
            }
        };
        cargarFavoritos();
        return () => { cancelado = true; };
    }, [claveFavoritos]);

    useEffect(() => {
        if (!favoritosListos) return;
        try {
            localStorage.setItem('nowstyle_favoritos', JSON.stringify(favoritos));
        } catch (e) {
            console.error('No se pudieron guardar los favoritos', e);
        }
        const guardarEnDjango = async () => {
            try {
                const respuesta = await fetch('http://localhost:8000/api/favoritos/', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ usuario: claveFavoritos, productos: favoritos }),
                });
                if (!respuesta.ok) throw new Error('Django no pudo guardar los favoritos');
            } catch (e) {
                console.warn('No se pudieron sincronizar los favoritos con Django.', e);
            }
        };
        guardarEnDjango();
    }, [favoritos, favoritosListos, claveFavoritos]);

    useEffect(() => {
        let cancelado = false;
        fetch('http://localhost:8000/api/resenas/?resumen=1')
            .then(respuesta => respuesta.ok ? respuesta.json() : {})
            .then(datos => { if (!cancelado) setResumenResenas(datos); })
            .catch(() => {});
        return () => { cancelado = true; };
    }, []);

    // 3. Capturar retornos de navegación con datos actualizados (Ej. desde PersonalizarEstampado)
    useEffect(() => {
        if (location.state?.productoActualizado) {
            const productoModificado = location.state.productoActualizado;

            setCarrito(prevCarrito => 
                prevCarrito.map(item => 
                    item.cartItemId === productoModificado.cartItemId ? productoModificado : item
                )
            );

            setCarritoAbierto(true);
            window.history.replaceState({}, document.title);
        } else if (location.state?.carritoRestaurado) {
            setCarrito(location.state.carritoRestaurado);
            if (location.state.abrirCarrito) {
                setCarritoAbierto(true);
            }
            window.history.replaceState({}, document.title);
        }
    }, [location.state]);

    // Cargar productos y establecer tallas por defecto
    useEffect(() => {
        obtenerProductos()
            .then(data => {
                const prods = data || [];
                setProductos(prods);

                const inicialTallas = {};
                prods.forEach(p => {
                    const tallas = obtenerTallasDisponibles(p.tallasStock);
                    if (tallas.length > 0) {
                        inicialTallas[p.id] = tallas[0];
                    }
                });
                setTallasSeleccionadas(inicialTallas);
                setLoading(false);
            })
            .catch(err => {
                console.error("Error cargando productos:", err);
                setLoading(false);
            });
    }, []);

    const handleFotoChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            if (file.size > 1.5 * 1024 * 1024) {
                alert("La imagen es muy grande. Por favor elige una de menos de 1.5MB.");
                return;
            }

            const reader = new FileReader();
            reader.onloadend = () => {
                const base64Image = reader.result;
                setTempFoto(base64Image);
                setFotoNuevaSeleccionada(true);
            };
            reader.readAsDataURL(file);
        }
    };

    const handleGuardarSoloFoto = async () => {
        const usuarioId = localStorage.getItem('usuarioId');
        if (!usuarioId) {
            alert("No se encontró el ID de usuario.");
            return;
        }

        try {
            const response = await fetch(`http://localhost:8080/api/usuarios/${usuarioId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    usuario: nombreUsuario,
                    email: emailUsuario,
                    telefono: telefonoUsuario,
                    foto: tempFoto
                })
            });

            if (response.ok) {
                const data = await response.json();
                const fotoGuardada = data.foto || tempFoto;
                
                setFotoPerfil(fotoGuardada);
                localStorage.setItem('usuarioFoto', fotoGuardada);
                setFotoNuevaSeleccionada(false);
            } else {
                console.error("Error al actualizar la foto en el servidor.");
            }
        } catch (err) {
            console.error("Error de red al guardar la foto:", err);
        }
    };

    const handleGuardarPerfil = async (e) => {
        e.preventDefault();
        const usuarioId = localStorage.getItem('usuarioId');
        const fotoAGuardar = tempFoto || fotoPerfil;

        localStorage.setItem('usuarioNombre', tempNombre);
        localStorage.setItem('usuarioEmail', tempEmail);
        localStorage.setItem('usuarioTelefono', tempTelefono);
        if (fotoAGuardar) {
            try {
                localStorage.setItem('usuarioFoto', fotoAGuardar);
            } catch (err) {
                console.error("No se pudo persistir la foto en LocalStorage:", err);
            }
        }

        try {
            const response = await fetch(`http://localhost:8080/api/usuarios/${usuarioId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    usuario: tempNombre,
                    email: tempEmail,
                    telefono: tempTelefono,
                    foto: fotoAGuardar
                })
            });

            if (response.ok) {
                const data = await response.json();
                setNombreUsuario(data.usuario || tempNombre);
                setEmailUsuario(data.email || tempEmail);
                setTelefonoUsuario(data.telefono || tempTelefono);
                if (data.foto) {
                    setFotoPerfil(data.foto);
                    localStorage.setItem('usuarioFoto', data.foto);
                }
            }
        } catch (err) {
            console.error("Error al actualizar perfil en BD:", err);
        } finally {
            setNombreUsuario(tempNombre);
            setEmailUsuario(tempEmail);
            setTelefonoUsuario(tempTelefono);
            setFotoPerfil(fotoAGuardar);
            setEditandoPerfil(false);
            setFotoNuevaSeleccionada(false);
        }
    };

    const handleCancelarEdicion = () => {
        setTempNombre(nombreUsuario);
        setTempEmail(emailUsuario);
        setTempTelefono(telefonoUsuario);
        setTempFoto(fotoPerfil);
        setFotoNuevaSeleccionada(false);
        setEditandoPerfil(false);
    };

    const handleCerrarSesion = async () => {
        try {
            await fetch('http://localhost:8080/api/usuarios/logout', { method: 'POST' });
        } finally {
            const favoritosGuardados = localStorage.getItem('nowstyle_favoritos');
            localStorage.clear();
            if (favoritosGuardados) localStorage.setItem('nowstyle_favoritos', favoritosGuardados);
            navigate('/login');
        }
    };

    const obtenerTallasDisponibles = (tallasStockStr) => {
        if (!tallasStockStr || typeof tallasStockStr !== 'string') return [];
        return tallasStockStr
            .split(',')
            .map(item => item.split(':')[0].trim())
            .filter(talla => talla !== '');
    };
    const productoAgotado = (producto) => {
    if (!producto?.tallasStock || typeof producto.tallasStock !== 'string') {
        return true;
    }

    const tallas = producto.tallasStock
        .split(',')
        .map(item => {
            const partes = item.split(':');
            return Number(partes[1]?.trim() || 0);
        });

    return tallas.length === 0 || tallas.every(stock => stock <= 0);
};

    const toggleCarrito = () => setCarritoAbierto(!carritoAbierto);
    const toggleFiltros = () => setFiltrosAbiertos(!filtrosAbiertos);
    const togglePerfil = () => {
        setPerfilAbierto(!perfilAbierto);
        setEditandoPerfil(false);
        setFotoNuevaSeleccionada(false);
        setTempFoto(fotoPerfil);
    };

    const handleCategoriaCheck = (categoria) => {
        const catMin = categoria.toLowerCase().trim();
        if (categoriasSeleccionadas.includes(catMin)) {
            setCategoriasSeleccionadas(categoriasSeleccionadas.filter(c => c !== catMin));
        } else {
            setCategoriasSeleccionadas([...categoriasSeleccionadas, catMin]);
        }
    };

    const handleCambioTalla = (productoId, talla) => {
        setTallasSeleccionadas(prev => ({ ...prev, [productoId]: talla }));
    };

    const abrirResenas = async (producto) => {
        setProductoResenas(producto);
        setListaResenas([]);
        setPedidosParaResena([]);
        setPedidoResena('');
        setErrorResena('');
        setCargandoResenas(true);
        try {
            const respuestaResenas = await fetch(`http://localhost:8000/api/resenas/?producto=${encodeURIComponent(producto.id)}`);
            if (!respuestaResenas.ok) throw new Error('No se pudieron cargar las opiniones.');
            const datosResenas = await respuestaResenas.json();
            setListaResenas(datosResenas.resenas || []);

            const token = localStorage.getItem('authToken');
            if (token && emailUsuario && rolUsuario === 'CLIENTE') {
                const respuestaPedidos = await fetch(`http://localhost:8080/api/pedidos/usuario/${encodeURIComponent(emailUsuario)}`, {
                    headers: { Authorization: `Bearer ${token}` },
                });
                if (respuestaPedidos.ok) {
                    const pedidos = await respuestaPedidos.json();
                    const elegibles = pedidos.filter(pedido =>
                        String(pedido.estado || '').toUpperCase() === 'ENTREGADO'
                        && (pedido.items || []).some(item => String(item.productoId) === String(producto.id))
                    );
                    setPedidosParaResena(elegibles);
                    if (elegibles.length) setPedidoResena(String(elegibles[0].id));
                }
            }
        } catch (error) {
            setErrorResena(error.message || 'No fue posible conectar con el servicio de reseñas.');
        } finally {
            setCargandoResenas(false);
        }
    };

    const enviarResena = async (evento) => {
        evento.preventDefault();
        const token = localStorage.getItem('authToken');
        if (!token || !productoResenas || !pedidoResena) return;
        setGuardandoResena(true);
        setErrorResena('');
        try {
            const respuesta = await fetch('http://localhost:8000/api/resenas/', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    productoId: productoResenas.id,
                    pedidoId: pedidoResena,
                    email: emailUsuario,
                    token,
                    calificacion: calificacionResena,
                    comentario: comentarioResena,
                }),
            });
            const datos = await respuesta.json();
            if (!respuesta.ok) throw new Error(datos.error || 'No se pudo publicar la opinión.');
            setListaResenas(prev => [datos.resena, ...prev]);
            setComentarioResena('');
            const resumenRespuesta = await fetch('http://localhost:8000/api/resenas/?resumen=1');
            if (resumenRespuesta.ok) setResumenResenas(await resumenRespuesta.json());
        } catch (error) {
            setErrorResena(error.message || 'No fue posible publicar la opinión.');
        } finally {
            setGuardandoResena(false);
        }
    };

    const toggleFavorito = (productoId) => {
        const id = String(productoId);
        setFavoritos(prev => prev.includes(id) ? prev.filter(favorito => favorito !== id) : [...prev, id]);
    };

    const agregarAlCarrito = (producto) => {
        if (!producto) return;
        if (!localStorage.getItem('authToken')) {
            navigate('/login', { state: { mensaje: 'Inicia sesión o regístrate para comprar productos.' } });
            return;
        }

        const prodId = producto.id || producto.idProducto || producto._id;
        if (!prodId) {
            console.error("El producto no tiene un ID válido:", producto);
            return;
        }

        const tallasDisponibles = obtenerTallasDisponibles(producto.tallasStock);
        const talla = (tallasSeleccionadas && tallasSeleccionadas[prodId]) 
            || (tallasDisponibles.length > 0 ? tallasDisponibles[0] : 'Única');

        const cartItemId = `${prodId}-${talla}`;

        setCarrito(prevCarrito => {
            const existente = prevCarrito.find(item => item && item.cartItemId === cartItemId);
            if (existente) {
                return prevCarrito.map(item => 
                    item.cartItemId === cartItemId 
                        ? { ...item, cantidad: item.cantidad + 1 } 
                        : item
                );
            }
            
            return [...prevCarrito, {
                cartItemId,
                id: prodId,
                nombre: producto.nombre || 'Producto sin nombre',
                precio: Number(producto.precio) || 0,
                categoria: producto.categoria || '',
                color: producto.color || '',
                colorHex: producto.colorHex || '',
                descripcion: producto.descripcion || '',
                imagen: producto.imagen || '',
                modelo3d: producto.modelo3d || '',
                cantidad: 1,
                talla: talla,
                estampado: producto.estampado || null
            }];
        });

        setCarritoAbierto(true);
    };

    const cambiarCantidad = (cartItemId, delta) => {
        setCarrito(prevCarrito => {
            if (!Array.isArray(prevCarrito)) return [];
            return prevCarrito
                .map(item => {
                    if (item && item.cartItemId === cartItemId) {
                        const nuevaCant = (Number(item.cantidad) || 1) + delta;
                        return nuevaCant > 0 ? { ...item, cantidad: nuevaCant } : null;
                    }
                    return item;
                })
                .filter(Boolean);
        });
    };

    const eliminarDelCarrito = (cartItemId) => {
        setCarrito(carrito.filter(item => item.cartItemId !== cartItemId));
    };

    const aplicarCupon = () => {
        const codigo = cupon.trim().toUpperCase();
        if (codigo === "NOW10") {
            setDescuento(0.10);
            setMensajeCupon({ texto: "¡Cupón NOW10 aplicado! 10% de descuento.", color: "#22c55e" });
        } else if (codigo === "NOW20") {
            if (localStorage.getItem('usuarioCuponPrimeraCompra') === 'true') {
                setDescuento(0.20);
                setMensajeCupon({ texto: "¡Cupón NOW20 aplicado! 20% de descuento en tu primera compra.", color: "#22c55e" });
            } else {
                setDescuento(0);
                setMensajeCupon({ texto: "NOW20 es válido únicamente para la primera compra de una cuenta elegible.", color: "#ef4444" });
            }
        } else {
            setDescuento(0);
            setMensajeCupon({ texto: "Cupón inválido o expirado.", color: "#ef4444" });
        }
    };

    const construirMensajePedido = () => {
        const itemsConEstampado = carrito.filter(item => item.estampado).map(item => {
            const estampado = item.estampado;
            const ubicacion = estampado?.ubicacion || 'sin ubicación';
            const frases = Object.entries(estampado?.frases || {})
                .filter(([, valor]) => typeof valor === 'string' && valor.trim())
                .map(([key, valor]) => `${key}: ${valor.trim()}`)
                .join(' | ');
            const imagenes = estampado?.imagenes?.length ? `${estampado.imagenes.length} imagen(es) adjunta(s)` : 'sin imagen';
            const color = estampado?.colorTinta ? `tinta ${estampado.colorTinta}` : '';

            return `- ${item.nombre} (Talla: ${item.talla}) | Ubicación: ${ubicacion}${frases ? ` | Frases: ${frases}` : ''}${imagenes ? ` | ${imagenes}` : ''}${color ? ` | ${color}` : ''}`;
        });

        if (!itemsConEstampado.length) {
            return '';
        }

        return `Pedido con estampado personalizado. ${itemsConEstampado.join(' ; ')}`;
    };

    // 4. Función finalizarCompra depurada
    const finalizarCompra = async () => {
        setErrorCheckout('');
        const telefonoEntrega = String(telefonoEnvioInputRef.current?.value ?? telefonoEnvio ?? '').replace(/\D/g, '');
        if (nombreDestinatario.trim().length < 3) {
            alert("Escribe el nombre de la persona que recibirá el pedido.");
            return;
        }
        if (telefonoEntrega.length < 10 || telefonoEntrega.length > 15) {
            alert(`El teléfono de entrega debe tener entre 10 y 15 dígitos. El formulario está leyendo ${telefonoEntrega.length}.`);
            return;
        }
        if (!barrioEnvio.trim() || !direccion.trim()) {
            alert("Completa el barrio y la dirección de entrega.");
            return;
        }
        if (ciudadEnvio === 'nacional' && (!departamentoEnvio.trim() || !ciudadOtra.trim())) {
            alert("Completa el departamento y la ciudad de destino.");
            return;
        }
        if (metodoPagoDemo === 'TARJETA') {
            if (datosPagoDemo.nombreTarjeta.trim().length < 3 || datosPagoDemo.numeroTarjeta.replace(/\D/g, '').length !== 16
                || !/^(0[1-9]|1[0-2])\/[0-9]{2}$/.test(datosPagoDemo.vencimiento)
                || !/^[0-9]{3,4}$/.test(datosPagoDemo.cvv)) {
                setErrorCheckout('Completa los datos ficticios de la tarjeta: nombre, 16 dígitos, vencimiento MM/AA y CVV de 3 o 4 dígitos.');
                return;
            }
        } else if (metodoPagoDemo === 'NEQUI'
            && (datosPagoDemo.telefonoNequi.replace(/\D/g, '').length !== 10 || !/^[0-9]{6}$/.test(datosPagoDemo.codigoNequi))) {
            setErrorCheckout('Ingresa un celular ficticio de 10 dígitos y un código de prueba de 6 dígitos para Nequi.');
            return;
        }

        const ordenDTO = {
            usuarioEmail: emailUsuario,
            direccionEnvio: direccion,
            ciudadEnvio: ciudadEnvio === 'bogota' ? 'Bogotá' : ciudadOtra.trim(),
            departamentoEnvio: ciudadEnvio === 'bogota' ? 'Bogotá D.C.' : departamentoEnvio.trim(),
            tipoEnvio: ciudadEnvio === 'bogota' ? 'BOGOTA' : 'OTRA_CIUDAD',
            nombreDestinatario: nombreDestinatario.trim(),
            telefonoEnvio: telefonoEntrega,
            documentoEnvio: documentoEnvio.trim(),
            barrioEnvio: barrioEnvio.trim(),
            indicacionesEnvio: indicacionesEnvio.trim(),
            subtotal: subtotal,
            descuento: valorDescuento,
            costoEnvio: costoEnvio,
            total: totalFinal,
            cupon: cupon,
            metodoPago: metodoPagoDemo,
            simulacion: true,
            mensajePedido: construirMensajePedido(),
            items: carrito.map(item => {
                const precioBase = Number(item.precio) || 0;
                const extraEstampado = item.estampado && item.estampado.costoExtra ? Number(item.estampado.costoExtra) : 0;
                return {
    productoId: item.id,
    nombre: `${item.nombre} (Talla: ${item.talla})`,
    cantidad: item.cantidad,
    talla: item.talla,
    precioUnitario: precioBase + extraEstampado,
    modelo3d: item.modelo3d || '',
    colorHex: item.colorHex || item.color || '',
    categoria: item.categoria || '',
    imagen: item.imagen || '',
    personalizacion: item.estampado ? JSON.stringify(item.estampado) : null
};
            })
        };

        try {
            setEnvioModal(false);
            const response = await fetch('http://localhost:8080/api/pagos/crear-preferencia', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${localStorage.getItem('authToken') || ''}`
                },
                body: JSON.stringify(ordenDTO)
            });

            if (!response.ok) {
                if (response.status === 401 || response.status === 403) {
                    localStorage.removeItem('authToken');
                    navigate('/login', { state: { mensaje: 'Tu sesión ya no es válida. Inicia sesión nuevamente para confirmar la compra.' } });
                    return;
                }
                const body = await response.text();
                let message = '';
                try {
                    const payload = JSON.parse(body);
                    message = payload.error || payload.message || payload.details || '';
                } catch { message = body.trim(); }
                throw new Error(message || `La compra no se completó (error ${response.status}). Intenta de nuevo.`);
            }

            const data = await response.json();
            if (data.demo && data.compraAprobada) {
                localStorage.setItem('usuarioCuponPrimeraCompra', 'false');
                setCupon('');
                setDescuento(0);
                setMensajeCupon({ texto: '', color: '' });
                setCarrito([]);
                setCarritoAbierto(false);
                setCompraExitosa(data);
                setDatosPagoDemo({ nombreTarjeta: '', numeroTarjeta: '', vencimiento: '', cvv: '', telefonoNequi: '', codigoNequi: '' });
            } else {
                throw new Error('El backend todavía no está en modo simulado. Reinícialo y vuelve a intentar.');
            }
        } catch (error) {
            console.error('Error al procesar la compra:', error);
            setErrorCheckout(error instanceof TypeError
                ? 'No se pudo conectar con el servidor. Verifica que el backend y MySQL estén iniciados.'
                : error.message);
            setEnvioModal(true);
        }
    };

    const productosFiltrados = productos.filter(p => {
        const catNormalizada = (p.categoria || '').toLowerCase().trim();
        const coincideCategoria = categoriasSeleccionadas.length === 0 || categoriasSeleccionadas.includes(catNormalizada);
        const coincideFavoritos = !mostrarSoloFavoritos || favoritos.includes(String(p.id));
        return coincideCategoria && coincideFavoritos;
    }).sort((a, b) => {
        if (orden === 'menor-precio') return a.precio - b.precio;
        if (orden === 'mayor-precio') return b.precio - a.precio;
        return 0;
    });

    const subtotal = carrito.reduce((acc, item) => {
        if (!item) return acc;
        const precioBase = Number(item.precio) || 0;
        const extraEstampado = item.estampado && item.estampado.costoExtra ? Number(item.estampado.costoExtra) : 0;
        const cantidadItem = Number(item.cantidad) || 1;
        return acc + (precioBase + extraEstampado) * cantidadItem;
    }, 0);

    const valorDescuento = subtotal * descuento;
    const costoEnvio = subtotal > 0 ? (ciudadEnvio === 'bogota' ? 6000 : 12000) : 0;
    const totalFinal = subtotal - valorDescuento + costoEnvio;

    if (loading) {
        return <div style={{ backgroundColor: '#000', color: '#fff', minHeight: '100vh', display: 'flex', justifyContent: 'center', alignItems: 'center', fontFamily: 'sans-serif' }}>Cargando tienda... 🚀</div>;
    }

    return (
        <div style={{ backgroundColor: '#000000', minHeight: '100vh', color: '#ffffff', fontFamily: 'sans-serif', paddingBottom: '4rem' }}>
            {mostrarPromoPrimeraCompra && (
                <div role="presentation" style={{ position: 'fixed', inset: 0, zIndex: 2000, display: 'grid', placeItems: 'center', padding: '1.25rem', background: 'rgba(0,0,0,.76)', backdropFilter: 'blur(5px)' }}>
                    <section role="dialog" aria-modal="true" aria-labelledby="promo-primera-compra-titulo" style={{ position: 'relative', width: 'min(100%, 480px)', boxSizing: 'border-box', padding: 'clamp(1.5rem,5vw,2.5rem)', textAlign: 'center', color: '#fff', background: 'linear-gradient(145deg,#191316,#09090b 70%)', border: '1px solid #482326', borderRadius: '1.25rem', boxShadow: '0 28px 90px rgba(220,38,38,.24)' }}>
                        <button type="button" aria-label="Cerrar promoción" onClick={() => setMostrarPromoPrimeraCompra(false)} style={{ position: 'absolute', top: 12, right: 14, border: 0, background: 'transparent', color: '#a1a1aa', fontSize: 24, cursor: 'pointer' }}>×</button>
                        <div style={{ width: 58, height: 58, display: 'grid', placeItems: 'center', margin: '0 auto 1rem', borderRadius: '50%', background: 'rgba(220,38,38,.16)', color: '#f87171', fontSize: 28 }}>✦</div>
                        <p style={{ margin: '0 0 .5rem', color: '#f87171', fontSize: '.75rem', fontWeight: 800, letterSpacing: '2px' }}>UN REGALO DE BIENVENIDA</p>
                        <h2 id="promo-primera-compra-titulo" style={{ margin: '0 0 .75rem', fontSize: 'clamp(1.5rem,5vw,2rem)' }}>¡Tu primera compra tiene premio!</h2>
                        <p style={{ color: '#d4d4d8', lineHeight: 1.65, margin: '0 0 1.25rem' }}>Usa este código en el carrito y recibe <strong style={{ color: '#86efac' }}>20% de descuento</strong> en tu primera compra.</p>
                        <div style={{ padding: '.9rem 1rem', marginBottom: '1.25rem', border: '1px dashed #ef4444', borderRadius: '.75rem', background: 'rgba(127,29,29,.25)' }}>
                            <span style={{ display: 'block', color: '#a1a1aa', fontSize: '.72rem', marginBottom: '.25rem' }}>TU CÓDIGO</span>
                            <strong style={{ color: '#fff', fontSize: '1.7rem', letterSpacing: '4px' }}>NOW20</strong>
                        </div>
                        <button type="button" onClick={() => setMostrarPromoPrimeraCompra(false)} style={{ width: '100%', border: 0, borderRadius: '.65rem', padding: '.9rem 1rem', background: '#dc2626', color: '#fff', fontWeight: 800, cursor: 'pointer' }}>Entendido, ir a la tienda</button>
                    </section>
                </div>
            )}
            
            {/* Header / Navbar */}
            <div style={{ backgroundColor: '#09090b', borderBottom: '1px solid #27272a', padding: '1.2rem 2rem', marginBottom: '2rem' }}>
                <div style={{ maxWidth: '1280px', margin: '0 auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h2 style={{ fontWeight: 900, fontSize: '1.5rem', textTransform: 'uppercase', margin: 0, cursor: 'pointer' }} onClick={() => navigate('/catalogo')}>
                        Now<span style={{ color: '#dc2626' }}>Style</span> Store
                    </h2>

                    <div style={{ display: 'flex', gap: '0.85rem', alignItems: 'center' }}>
                       {rolUsuario === 'ADMIN' && (
    <button
        onClick={() => navigate('/panel')}
        style={{
            backgroundColor: '#27272a',
            border: '1px solid #3f3f46',
            color: 'white',
            padding: '0.6rem 1rem',
            borderRadius: '0.6rem',
            fontWeight: 'bold',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            fontSize: '0.85rem'
        }}
    >
        ⚙️ Panel Admin
    </button>
)}

                            {rolUsuario === 'JEFE' && (
    <button
        onClick={() => navigate('/panel-jefe')}
        style={{
            backgroundColor: '#27272a',
            border: '1px solid #dc2626',
            color: 'white',
            padding: '0.6rem 1rem',
            borderRadius: '0.6rem',
            fontWeight: 'bold',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            fontSize: '0.85rem'
        }}
    >
        👔 Panel Jefe
    </button>
)}
    {rolUsuario === 'EMPLEADO' && <button onClick={() => navigate('/panel-empleado')} style={{ backgroundColor: '#27272a', border: '1px solid #3f3f46', color: '#fff', padding: '0.6rem 1rem', borderRadius: '0.6rem', fontWeight: 'bold', cursor: 'pointer' }}>👷 Panel Empleado</button>}
                        <button 
                            onClick={() => navigate('/historial-pedidos')} 
                            style={{ backgroundColor: '#27272a', border: '1px solid #3f3f46', color: 'white', padding: '0.6rem 1rem', borderRadius: '0.6rem', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem' }}
                        >
                            � Mis pedidos
                        </button>

                        <button onClick={toggleCarrito} style={{ backgroundColor: '#000000', border: '1px solid #27272a', color: 'white', padding: '0.6rem 1rem', borderRadius: '0.6rem', fontWeight: 'bold', cursor: 'pointer', fontSize: '0.85rem' }}>
                            🛒 Carrito (<span style={{ color: '#dc2626' }}>{carrito.reduce((acc, i) => acc + (Number(i?.cantidad) || 0), 0)}</span>)
                        </button>

                        <div 
                            onClick={togglePerfil} 
                            style={{ 
                                display: 'flex', 
                                alignItems: 'center', 
                                gap: '0.6rem', 
                                backgroundColor: '#18181b', 
                                border: '2px solid #dc2626', 
                                boxShadow: '0 0 10px rgba(220, 38, 38, 0.3)',
                                padding: '0.4rem 0.9rem', 
                                borderRadius: '2rem', 
                                cursor: 'pointer',
                                transition: 'all 0.2s ease'
                            }}
                        >
                            {fotoPerfil ? (
                                <img src={fotoPerfil} alt="Perfil" style={{ width: '30px', height: '30px', borderRadius: '50%', objectFit: 'cover', border: '1.5px solid #dc2626' }} />
                            ) : (
                                <div style={{ width: '30px', height: '30px', borderRadius: '50%', backgroundColor: '#dc2626', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '900', fontSize: '0.85rem' }}>
                                    {nombreUsuario.charAt(0).toUpperCase()}
                                </div>
                            )}
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                                <span style={{ fontSize: '0.85rem', fontWeight: '800', color: '#ffffff', lineHeight: 1 }}>{nombreUsuario.split(' ')[0]}</span>
                                <span style={{ fontSize: '0.65rem', color: '#dc2626', fontWeight: 'bold', textTransform: 'uppercase' }}>Mi Perfil</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* MODAL DE PERFIL */}
            {perfilAbierto && (
                <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', backgroundColor: 'rgba(0,0,0,0.85)', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center', backdropFilter: 'blur(5px)' }}>
                    <div style={{ backgroundColor: '#09090b', border: '1px solid #27272a', borderRadius: '1.25rem', width: '90%', maxWidth: '420px', padding: '2rem', position: 'relative', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.5)' }}>
                        <button onClick={togglePerfil} style={{ position: 'absolute', top: '1rem', right: '1.25rem', background: 'none', border: 'none', color: '#a1a1aa', fontSize: '1.5rem', cursor: 'pointer' }}>&times;</button>
                        
                        <div style={{ textTransform: 'uppercase', fontSize: '0.85rem', fontWeight: 900, color: '#dc2626', letterSpacing: '1px', marginBottom: '1.5rem', textAlign: 'center' }}>
                            Perfil de Usuario
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: '1.5rem' }}>
                            <div style={{ position: 'relative', width: '90px', height: '90px', marginBottom: '0.75rem' }}>
                                {tempFoto ? (
                                    <img src={tempFoto} alt="Perfil" style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover', border: '2px solid #dc2626' }} />
                                ) : (
                                    <div style={{ width: '100%', height: '100%', borderRadius: '50%', backgroundColor: '#27272a', border: '2px dashed #dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '2rem', color: '#a1a1aa' }}>
                                        👤
                                    </div>
                                )}
                                <label htmlFor="upload-photo" style={{ position: 'absolute', bottom: 0, right: 0, backgroundColor: '#dc2626', color: 'white', borderRadius: '50%', width: '28px', height: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', fontSize: '0.8rem', border: '2px solid #09090b' }} title="Cambiar foto">
                                    ✏️
                                </label>
                                <input id="upload-photo" type="file" accept="image/*" onChange={handleFotoChange} style={{ display: 'none' }} />
                            </div>

                            {fotoNuevaSeleccionada && !editandoPerfil && (
                                <button onClick={handleGuardarSoloFoto} style={{ backgroundColor: '#dc2626', color: 'white', border: 'none', padding: '0.4rem 0.8rem', borderRadius: '0.4rem', fontWeight: 'bold', fontSize: '0.75rem', cursor: 'pointer', marginTop: '0.2rem' }}>
                                    💾 Guardar Nueva Foto
                                </button>
                            )}
                            
                            {!fotoNuevaSeleccionada && (
                                <span style={{ fontSize: '0.75rem', color: '#a1a1aa' }}>Haz clic en el lápiz para cambiar la foto</span>
                            )}
                        </div>

                        {!editandoPerfil ? (
                            <div style={{ backgroundColor: '#000000', border: '1px solid #27272a', borderRadius: '0.75rem', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.8rem', marginBottom: '1.5rem' }}>
                                <div>
                                    <span style={{ fontSize: '0.7rem', color: '#a1a1aa', textTransform: 'uppercase', fontWeight: 'bold' }}>Nombre Completo</span>
                                    <div style={{ fontSize: '0.95rem', fontWeight: 'bold', color: '#ffffff' }}>{nombreUsuario}</div>
                                </div>
                                <div>
                                    <span style={{ fontSize: '0.7rem', color: '#a1a1aa', textTransform: 'uppercase', fontWeight: 'bold' }}>Correo Electrónico</span>
                                    <div style={{ fontSize: '0.85rem', color: '#d4d4d8' }}>{emailUsuario}</div>
                                </div>
                                <div>
                                    <span style={{ fontSize: '0.7rem', color: '#a1a1aa', textTransform: 'uppercase', fontWeight: 'bold' }}>Teléfono</span>
                                    <div style={{ fontSize: '0.85rem', color: '#d4d4d8' }}>{telefonoUsuario || 'Sin registrar'}</div>
                                </div>
                                <div>
                                    <span style={{ fontSize: '0.7rem', color: '#a1a1aa', textTransform: 'uppercase', fontWeight: 'bold' }}>Rol / Rango</span>
                                    <div>
                                        <span style={{ backgroundColor: '#dc2626', color: 'white', padding: '0.2rem 0.6rem', borderRadius: '0.4rem', fontSize: '0.7rem', fontWeight: '900', textTransform: 'uppercase' }}>
                                            {rolUsuario}
                                        </span>
                                    </div>
                                </div>

                                <button onClick={() => setEditandoPerfil(true)} style={{ backgroundColor: '#18181b', border: '1px solid #3f3f46', color: '#ffffff', padding: '0.5rem', borderRadius: '0.5rem', fontSize: '0.8rem', fontWeight: 'bold', cursor: 'pointer', marginTop: '0.5rem' }}>
                                    ✏️ Editar Datos
                                </button>
                            </div>
                        ) : (
                            <form onSubmit={handleGuardarPerfil} style={{ backgroundColor: '#000000', border: '1px solid #27272a', borderRadius: '0.75rem', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.8rem', marginBottom: '1.5rem' }}>
                                <div>
                                    <label style={{ fontSize: '0.7rem', color: '#a1a1aa', textTransform: 'uppercase', fontWeight: 'bold', display: 'block', marginBottom: '0.3rem' }}>Nombre Completo</label>
                                    <input type="text" value={tempNombre} onChange={(e) => setTempNombre(e.target.value)} required style={{ width: '100%', backgroundColor: '#09090b', border: '1px solid #3f3f46', color: 'white', padding: '0.5rem', borderRadius: '0.4rem', fontSize: '0.85rem', boxSizing: 'border-box' }} />
                                </div>
                                <div>
                                    <label style={{ fontSize: '0.7rem', color: '#a1a1aa', textTransform: 'uppercase', fontWeight: 'bold', display: 'block', marginBottom: '0.3rem' }}>Correo Electrónico</label>
                                    <input type="email" value={tempEmail} onChange={(e) => setTempEmail(e.target.value)} required style={{ width: '100%', backgroundColor: '#09090b', border: '1px solid #3f3f46', color: 'white', padding: '0.5rem', borderRadius: '0.4rem', fontSize: '0.85rem', boxSizing: 'border-box' }} />
                                </div>
                                <div>
                                    <label style={{ fontSize: '0.7rem', color: '#a1a1aa', textTransform: 'uppercase', fontWeight: 'bold', display: 'block', marginBottom: '0.3rem' }}>Teléfono</label>
                                    <input type="text" value={tempTelefono} onChange={(e) => setTempTelefono(e.target.value)} placeholder="Ej: 3001234567" style={{ width: '100%', backgroundColor: '#09090b', border: '1px solid #3f3f46', color: 'white', padding: '0.5rem', borderRadius: '0.4rem', fontSize: '0.85rem', boxSizing: 'border-box' }} />
                                </div>
                                <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                                    <button type="submit" style={{ flex: 1, backgroundColor: '#dc2626', color: 'white', border: 'none', padding: '0.5rem', borderRadius: '0.4rem', fontWeight: 'bold', fontSize: '0.8rem', cursor: 'pointer' }}>Guardar Todo</button>
                                    <button type="button" onClick={handleCancelarEdicion} style={{ flex: 1, backgroundColor: '#27272a', color: 'white', border: 'none', padding: '0.5rem', borderRadius: '0.4rem', fontWeight: 'bold', fontSize: '0.8rem', cursor: 'pointer' }}>Cancelar</button>
                                </div>
                            </form>
                        )}

                        <button onClick={handleCerrarSesion} style={{ width: '100%', backgroundColor: '#27272a', border: '1px solid #ef4444', color: '#ef4444', padding: '0.75rem', borderRadius: '0.6rem', fontWeight: 'bold', cursor: 'pointer', textTransform: 'uppercase', fontSize: '0.85rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                            🚪 Cerrar Sesión
                        </button>
                    </div>
                </div>
            )}

            {/* BARRA DE HERRAMIENTAS */}
            <div style={{ padding: '0 2rem', marginBottom: '2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #27272a', paddingBottom: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                    <button onClick={toggleFiltros} style={{ background: 'none', border: 'none', color: '#ffffff', display: 'flex', alignItems: 'center', gap: '0.6rem', cursor: 'pointer', fontWeight: 'bold', textTransform: 'uppercase' }}>
                        <span style={{ fontSize: '1.1rem', color: '#dc2626' }}>⌥</span> Filtros {categoriasSeleccionadas.length > 0 && `(${categoriasSeleccionadas.length})`}
                    </button>
                    <button
                        type="button"
                        aria-pressed={mostrarSoloFavoritos}
                        onClick={() => setMostrarSoloFavoritos(actual => !actual)}
                        style={{ background: mostrarSoloFavoritos ? '#7f1d1d' : '#18181b', border: `1px solid ${mostrarSoloFavoritos ? '#dc2626' : '#3f3f46'}`, color: '#fff', display: 'flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer', fontWeight: 700, padding: '0.55rem 0.8rem', borderRadius: '0.55rem' }}
                    >
                        <span style={{ color: '#f87171', fontSize: '1.1rem' }}>{mostrarSoloFavoritos ? '♥' : '♡'}</span>
                        Favoritos <span style={{ color: '#fca5a5' }}>{favoritos.length}</span>
                    </button>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
                    <span style={{ color: '#a1a1aa', fontSize: '0.9rem' }}>
                        <strong style={{ color: '#ffffff' }}>{productosFiltrados.length}</strong> Productos
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <label style={{ color: '#a1a1aa', fontSize: '0.85rem', fontWeight: 'bold' }}>ORDENAR:</label>
                        <select value={orden} onChange={(e) => setOrden(e.target.value)} style={{ backgroundColor: '#09090b', border: '1px solid #27272a', color: 'white', padding: '0.4rem 1rem', borderRadius: '0.5rem', fontWeight: 'bold', cursor: 'pointer' }}>
                            <option value="predeterminado">Predeterminado</option>
                            <option value="menor-precio">Menor Precio</option>
                            <option value="mayor-precio">Mayor Precio</option>
                        </select>
                    </div>
                </div>
            </div>

            {/* PANEL LATERAL DE FILTROS */}
            <div style={{ 
                position: 'fixed', top: 0, left: filtrosAbiertos ? '0' : '-350px', 
                width: '320px', height: '100vh', backgroundColor: '#09090b', 
                borderRight: '1px solid #27272a', transition: 'left 0.3s ease', 
                zIndex: 9999, padding: '1.5rem', display: 'flex', flexDirection: 'column', boxSizing: 'border-box' 
            }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #27272a', paddingBottom: '1rem', marginBottom: '1.5rem' }}>
                    <h3 style={{ margin: 0, textTransform: 'uppercase', fontWeight: 900 }}>Filtros</h3>
                    <button onClick={toggleFiltros} style={{ background: 'none', border: 'none', color: '#a1a1aa', fontSize: '1.5rem', cursor: 'pointer' }}>&times;</button>
                </div>

                <div style={{ flexGrow: 1, display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                    <div>
                        <h4 style={{ color: '#dc2626', fontSize: '0.85rem', textTransform: 'uppercase', marginBottom: '1rem', fontWeight: 800 }}>Categorías</h4>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                            {['Camisetas', 'Hoodies', 'Oversize', 'Otros'].map(cat => {
                                const catMin = cat.toLowerCase();
                                const checkeado = categoriasSeleccionadas.includes(catMin);
                                return (
                                    <label key={cat} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', cursor: 'pointer', fontSize: '0.95rem', color: checkeado ? '#ffffff' : '#a1a1aa', fontWeight: checkeado ? 'bold' : 'normal' }}>
                                        <input type="checkbox" checked={checkeado} onChange={() => handleCategoriaCheck(cat)} style={{ accentColor: '#dc2626', width: '16px', height: '16px', cursor: 'pointer' }} />
                                        {cat}
                                    </label>
                                );
                            })}
                        </div>
                    </div>
                </div>

                {categoriasSeleccionadas.length > 0 && (
                    <div style={{ borderTop: '1px solid #27272a', paddingTop: '1rem' }}>
                        <button onClick={() => setCategoriasSeleccionadas([])} style={{ width: '100%', backgroundColor: '#27272a', color: '#ef4444', border: 'none', padding: '0.75rem', borderRadius: '0.5rem', fontWeight: 'bold', cursor: 'pointer', textTransform: 'uppercase', fontSize: '0.8rem' }}>
                            Limpiar Filtros
                        </button>
                    </div>
                )}
            </div>

            {/* PANEL LATERAL DEL CARRITO */}
            <div style={{ 
                position: 'fixed', top: 0, right: carritoAbierto ? '0' : '-450px', 
                width: '400px', height: '100vh', backgroundColor: '#09090b', 
                borderLeft: '1px solid #27272a', transition: 'right 0.3s ease', 
                zIndex: 9999, padding: '1.5rem', display: 'flex', flexDirection: 'column', boxSizing: 'border-box' 
            }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #27272a', paddingBottom: '1rem', marginBottom: '1rem' }}>
                    <h3 style={{ margin: 0, textTransform: 'uppercase', fontWeight: 900 }}>Tu Carrito</h3>
                    <button onClick={toggleCarrito} style={{ background: 'none', border: 'none', color: '#a1a1aa', fontSize: '1.5rem', cursor: 'pointer' }}>&times;</button>
                </div>

                <div style={{ flexGrow: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem', paddingRight: '0.5rem' }}>
                    {carrito.length === 0 ? (
                        <p style={{ color: '#a1a1aa', textAlign: 'center', marginTop: '2rem' }}>Tu carrito está vacío 🛒</p>
                    ) : (
                        carrito.map(item => (
                            <div key={item.cartItemId} style={{ backgroundColor: '#18181b', border: '1px solid #27272a', borderRadius: '0.5rem', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                    <div>
                                        <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 'bold' }}>{item.nombre}</h4>
                                        <span style={{ fontSize: '0.75rem', color: '#dc2626', fontWeight: 'bold' }}>Talla: {item.talla}</span>
                                    </div>
                                    <button onClick={() => eliminarDelCarrito(item.cartItemId)} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '0.9rem' }}>🗑️</button>
                                </div>

                                <button 
                                    onClick={() => navigate('/personalizar-estampado', { state: { producto: item, carritoActual: carrito } })}
                                    style={{
                                        width: '100%',
                                        backgroundColor: item.estampado ? '#dc2626' : '#09090b',
                                        border: '1px solid #3f3f46',
                                        color: '#ffffff',
                                        padding: '0.45rem 0.6rem',
                                        borderRadius: '0.4rem',
                                        fontSize: '0.75rem',
                                        fontWeight: '600',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justify: 'center',
                                        gap: '0.4rem',
                                        margin: '0.2rem 0'
                                    }}
                                >
                                    {item.estampado ? '✨ Estampado Personalizado Aplicado' : '✨ Personaliza tu propio estampado'}
                                </button>

                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.2rem' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', backgroundColor: '#09090b', border: '1px solid #27272a', borderRadius: '0.3rem', padding: '0.2rem 0.5rem' }}>
                                        <button onClick={() => cambiarCantidad(item.cartItemId, -1)} style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer', fontWeight: 'bold' }}>-</button>
                                        <span style={{ fontSize: '0.85rem', fontWeight: 'bold' }}>{item.cantidad}</span>
                                        <button onClick={() => cambiarCantidad(item.cartItemId, 1)} style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer', fontWeight: 'bold' }}>+</button>
                                    </div>
                                    <span style={{ fontWeight: 'bold', fontSize: '0.9rem' }}>
                                        ${((item.precio + (item.estampado ? Number(item.estampado.costoExtra || 0) : 0)) * item.cantidad).toLocaleString('es-CO')}
                                    </span>
                                </div>
                            </div>
                        ))
                    )}
                </div>

                {carrito.length > 0 && (
                    <div style={{ borderTop: '1px solid #27272a', paddingTop: '1rem', marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                            <input type="text" placeholder="Código de Cupón" value={cupon} onChange={(e) => setCupon(e.target.value)} style={{ flex: 1, backgroundColor: '#18181b', border: '1px solid #27272a', color: 'white', padding: '0.4rem 0.8rem', borderRadius: '0.4rem', fontSize: '0.8rem' }} />
                            <button onClick={aplicarCupon} style={{ backgroundColor: '#27272a', color: 'white', border: 'none', padding: '0.4rem 0.8rem', borderRadius: '0.4rem', fontWeight: 'bold', cursor: 'pointer', fontSize: '0.8rem' }}>Aplicar</button>
                        </div>
                        {mensajeCupon.texto && <span style={{ color: mensajeCupon.color, fontSize: '0.75rem', fontWeight: 'bold' }}>{mensajeCupon.texto}</span>}

                        <section style={{ display: 'none' }} aria-label="Datos de envío">
                            <strong style={{ color: 'white', fontSize: '0.9rem' }}>Datos para el envío</strong>
                            <label style={{ color: '#a1a1aa', fontSize: '0.75rem' }}>Destino</label>
                            <select value={ciudadEnvio} onChange={(e) => setCiudadEnvio(e.target.value)} style={{ backgroundColor: '#18181b', border: '1px solid #27272a', color: 'white', padding: '0.55rem', borderRadius: '0.4rem' }}>
                                <option value="bogota">Bogotá D.C. · $6.000</option>
                                <option value="nacional">Otra ciudad · $12.000</option>
                            </select>
                            {ciudadEnvio === 'nacional' && <>
                                <input aria-label="Departamento de envío" placeholder="Departamento (ej. Antioquia)" value={departamentoEnvio} onChange={e => setDepartamentoEnvio(e.target.value)} style={{ backgroundColor: '#18181b', border: '1px solid #27272a', color: 'white', padding: '0.55rem', borderRadius: '0.4rem' }} />
                                <input aria-label="Ciudad de envío" placeholder="Ciudad o municipio" value={ciudadOtra} onChange={e => setCiudadOtra(e.target.value)} style={{ backgroundColor: '#18181b', border: '1px solid #27272a', color: 'white', padding: '0.55rem', borderRadius: '0.4rem' }} />
                            </>}
                            <input aria-label="Nombre de quien recibe" placeholder="Nombre de quien recibe" value={nombreDestinatario} onChange={e => setNombreDestinatario(e.target.value)} style={{ backgroundColor: '#18181b', border: '1px solid #27272a', color: 'white', padding: '0.55rem', borderRadius: '0.4rem' }} />
                            <input aria-label="Teléfono de contacto" type="tel" placeholder="Teléfono de contacto" value={telefonoEnvio} onChange={e => setTelefonoEnvio(e.target.value)} style={{ backgroundColor: '#18181b', border: '1px solid #27272a', color: 'white', padding: '0.55rem', borderRadius: '0.4rem' }} />
                            <input aria-label="Documento de identidad" placeholder="Documento de identidad" value={documentoEnvio} onChange={e => setDocumentoEnvio(e.target.value.replace(/[^0-9]/g, ''))} minLength={6} maxLength={15} style={{ backgroundColor: '#18181b', border: '1px solid #27272a', color: 'white', padding: '0.55rem', borderRadius: '0.4rem' }} />
                            <input aria-label="Barrio" placeholder="Barrio o sector" value={barrioEnvio} onChange={e => setBarrioEnvio(e.target.value)} style={{ backgroundColor: '#18181b', border: '1px solid #27272a', color: 'white', padding: '0.55rem', borderRadius: '0.4rem' }} />
                            <input aria-label="Dirección" placeholder="Dirección (calle/carrera, número, apto/casa)" value={direccion} onChange={e => setDireccion(e.target.value)} style={{ backgroundColor: '#18181b', border: '1px solid #27272a', color: 'white', padding: '0.55rem', borderRadius: '0.4rem' }} />
                            <input aria-label="Indicaciones para la entrega" placeholder="Indicaciones adicionales (opcional)" maxLength={200} value={indicacionesEnvio} onChange={e => setIndicacionesEnvio(e.target.value)} style={{ backgroundColor: '#18181b', border: '1px solid #27272a', color: 'white', padding: '0.55rem', borderRadius: '0.4rem' }} />
                        </section>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', fontSize: '0.85rem', color: '#a1a1aa', marginTop: '0.5rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span>Subtotal:</span>
                                <span>${subtotal.toLocaleString('es-CO')}</span>
                            </div>
                            {descuento > 0 && (
                                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#22c55e' }}>
                                    <span>Descuento:</span>
                                    <span>-${valorDescuento.toLocaleString('es-CO')}</span>
                                </div>
                            )}
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span>Envío:</span>
                                <span>${costoEnvio.toLocaleString('es-CO')}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#ffffff', fontWeight: 900, fontSize: '1.1rem', marginTop: '0.5rem', borderTop: '1px solid #27272a', paddingTop: '0.5rem' }}>
                                <span>Total:</span>
                                <span style={{ color: '#dc2626' }}>${totalFinal.toLocaleString('es-CO')}</span>
                            </div>
                        </div>

                        <button 
                            style={{ width: '100%', backgroundColor: '#dc2626', color: 'white', border: 'none', padding: '0.8rem', borderRadius: '0.6rem', fontWeight: 900, textTransform: 'uppercase', cursor: 'pointer', marginTop: '0.5rem', fontSize: '0.9rem' }} 
                            onClick={() => setEnvioModal(true)}
                        >
                            Completar datos de envío
                        </button>
                        {errorCheckout && <p role="alert" style={{ color: '#fecaca', background: '#450a0a', padding: '0.7rem', borderRadius: '0.5rem', fontSize: '0.8rem', margin: 0 }}>{errorCheckout}</p>}
                    </div>
                )}
            </div>

            {/* GRILLA DE PRODUCTOS */}
            <div style={{ maxWidth: '1280px', margin: '0 auto', padding: '0 2rem' }}>
                {productosFiltrados.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '4rem 0', color: '#a1a1aa' }}>
                        {mostrarSoloFavoritos ? (
                            <>
                                <div style={{ fontSize: '2.5rem', color: '#dc2626' }}>♡</div>
                                <h3>{favoritos.length === 0 ? 'Tu lista de favoritos está vacía' : 'No hay favoritos que coincidan con estos filtros'}</h3>
                                <p style={{ maxWidth: '420px', margin: '0 auto 1.25rem', lineHeight: 1.6 }}>Guarda las prendas que te gustan con el corazón y las encontrarás aquí.</p>
                                <button onClick={() => setMostrarSoloFavoritos(false)} style={{ background: '#dc2626', color: 'white', border: 0, borderRadius: '0.55rem', padding: '0.7rem 1rem', fontWeight: 800, cursor: 'pointer' }}>Ver toda la colección</button>
                            </>
                        ) : <h3>No se encontraron productos en esta categoría</h3>}
                    </div>
                ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '2rem' }}>
                        {productosFiltrados.map(producto => {
    const tallasDisponibles = obtenerTallasDisponibles(producto.tallasStock);
    const estaAgotado = productoAgotado(producto);
    const tallaActual = estaAgotado
        ? 'Agotado'
        : (tallasSeleccionadas[producto.id] || tallasDisponibles[0]);
                            
                            return (
                                <div key={producto.id} style={{ backgroundColor: '#09090b', border: '1px solid #27272a', borderRadius: '0.75rem', overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                                    <div style={{ width: '100%', height: '280px', backgroundColor: '#18181b', position: 'relative' }}>
                                        {producto.imagenUrl || producto.imagen ? (
                                            <img src={producto.imagenUrl || producto.imagen} alt={producto.nombre} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                        ) : (
                                            <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#3f3f46' }}>Sin Imagen</div>
                                        )}
                                        <span style={{ position: 'absolute', top: '0.75rem', left: '0.75rem', backgroundColor: '#dc2626', color: 'white', padding: '0.2rem 0.6rem', borderRadius: '0.3rem', fontSize: '0.7rem', fontWeight: 900, textTransform: 'uppercase' }}>
                                            {producto.categoria || 'Moda'}
                                        </span>
                                        <button
                                            type="button"
                                            aria-label={favoritos.includes(String(producto.id)) ? `Quitar ${producto.nombre} de favoritos` : `Agregar ${producto.nombre} a favoritos`}
                                            aria-pressed={favoritos.includes(String(producto.id))}
                                            onClick={() => toggleFavorito(producto.id)}
                                            style={{ position: 'absolute', top: '0.6rem', right: '0.6rem', width: '42px', height: '42px', borderRadius: '50%', border: `1px solid ${favoritos.includes(String(producto.id)) ? '#dc2626' : '#52525b'}`, background: 'rgba(9,9,11,0.82)', color: '#f87171', fontSize: '1.5rem', cursor: 'pointer', backdropFilter: 'blur(6px)' }}
                                        >
                                            {favoritos.includes(String(producto.id)) ? '♥' : '♡'}
                                        </button>
                                    </div>

                                    <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem', flexGrow: 1 }}>
                                        <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 'bold' }}>{producto.nombre}</h3>
                                        <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#dc2626' }}>
                                            ${producto.precio ? producto.precio.toLocaleString('es-CO') : 0}
                                        </div>

                                        <button type="button" onClick={() => abrirResenas(producto)} style={{ background: 'transparent', border: '1px solid #3f3f46', color: '#fbbf24', borderRadius: '.45rem', padding: '.45rem .6rem', cursor: 'pointer', textAlign: 'left', fontSize: '.82rem' }}>
                                            {'★'.repeat(Math.round(resumenResenas[String(producto.id)]?.promedio || 0)) || '☆'}
                                            <span style={{ color: '#d4d4d8', marginLeft: '.4rem' }}>
                                                {resumenResenas[String(producto.id)]?.cantidad
                                                    ? `${resumenResenas[String(producto.id)].promedio} · ${resumenResenas[String(producto.id)].cantidad} opiniones`
                                                    : 'Ver opiniones / calificar'}
                                            </span>
                                        </button>

                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                                            <label style={{ fontSize: '0.75rem', color: '#a1a1aa', fontWeight: 'bold' }}>Talla:</label>
                                            <select 
    value={tallaActual}
    onChange={(e) => handleCambioTalla(producto.id, e.target.value)}
    disabled={estaAgotado} 
                                                style={{ backgroundColor: '#18181b', border: '1px solid #27272a', color: 'white', padding: '0.4rem', borderRadius: '0.4rem', fontSize: '0.85rem' }}
                                            >
                                                {estaAgotado ? (
    <option value="Agotado">Agotado</option>
) : (
    tallasDisponibles.map(t => (
        <option key={t} value={t}>{t}</option>
    ))
)}
                                            </select>
                                        </div>

                                        <button 
    onClick={() => agregarAlCarrito(producto)}
    disabled={estaAgotado}
                                            style={{ 
    width: '100%', 
    backgroundColor: !estaAgotado ? '#ffffff' : '#27272a', 
    color: !estaAgotado ? '#000000' : '#a1a1aa', 
    border: 'none', 
    padding: '0.65rem', 
    borderRadius: '0.5rem', 
    fontWeight: 900, 
    textTransform: 'uppercase', 
    cursor: !estaAgotado ? 'pointer' : 'not-allowed',
    marginTop: 'auto',
    fontSize: '0.8rem'
}}
                                        >
    {!estaAgotado ? 'Agregar al Carrito' : 'Agotado'}
</button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
            {productoResenas && <div role="presentation" onMouseDown={evento => { if (evento.target === evento.currentTarget) setProductoResenas(null); }} style={{ position: 'fixed', inset: 0, zIndex: 9500, background: 'rgba(0,0,0,.78)', display: 'grid', placeItems: 'center', padding: '1rem' }}>
                <section role="dialog" aria-modal="true" aria-labelledby="resenas-titulo" style={{ width: 'min(620px, 100%)', maxHeight: '88vh', overflowY: 'auto', boxSizing: 'border-box', background: '#111113', border: '1px solid #3f3f46', borderRadius: '1rem', padding: '1.4rem', color: '#fff', boxShadow: '0 24px 80px rgba(0,0,0,.55)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', borderBottom: '1px solid #27272a', paddingBottom: '1rem', marginBottom: '1rem' }}>
                        <div><p style={{ margin: '0 0 .3rem', color: '#f87171', fontSize: '.72rem', fontWeight: 800, letterSpacing: '1.5px' }}>OPINIONES DE CLIENTES</p><h2 id="resenas-titulo" style={{ margin: 0 }}>{productoResenas.nombre}</h2></div>
                        <button type="button" aria-label="Cerrar opiniones" onClick={() => setProductoResenas(null)} style={{ background: 'transparent', border: 0, color: '#a1a1aa', fontSize: '1.6rem', cursor: 'pointer' }}>×</button>
                    </div>
                    {errorResena && <p role="alert" style={{ color: '#fecaca', background: '#450a0a', padding: '.7rem', borderRadius: '.5rem' }}>{errorResena}</p>}
                    {cargandoResenas ? <p style={{ color: '#a1a1aa' }}>Cargando opiniones…</p> : listaResenas.length ? <div style={{ display: 'grid', gap: '.65rem', marginBottom: '1.2rem' }}>
                        {listaResenas.map((resena, indice) => <article key={`${resena.fecha}-${indice}`} style={{ background: '#09090b', border: '1px solid #27272a', borderRadius: '.65rem', padding: '.85rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '.7rem', marginBottom: '.4rem' }}><strong style={{ color: '#fbbf24' }}>{'★'.repeat(resena.calificacion)}{'☆'.repeat(5 - resena.calificacion)}</strong><small style={{ color: '#86efac' }}>Compra verificada</small></div>
                            <p style={{ margin: 0, color: '#e4e4e7', lineHeight: 1.5, overflowWrap: 'anywhere' }}>{resena.comentario}</p>
                            <small style={{ display: 'block', marginTop: '.45rem', color: '#71717a' }}>{resena.fecha ? new Date(resena.fecha).toLocaleDateString('es-CO') : ''}</small>
                        </article>)}
                    </div> : <p style={{ color: '#a1a1aa', marginBottom: '1.2rem' }}>Aún no hay opiniones. Sé el primero en compartir tu experiencia después de recibir tu pedido.</p>}
                    {localStorage.getItem('authToken') && rolUsuario === 'CLIENTE' ? <form onSubmit={enviarResena} style={{ borderTop: '1px solid #27272a', paddingTop: '1rem', display: 'grid', gap: '.7rem' }}>
                        <h3 style={{ margin: 0, fontSize: '1rem' }}>Tu experiencia</h3>
                        {pedidosParaResena.length ? <>
                            <label style={{ display: 'grid', gap: '.35rem', color: '#a1a1aa', fontSize: '.85rem' }}>Pedido entregado<select value={pedidoResena} onChange={evento => setPedidoResena(evento.target.value)} required style={{ background: '#09090b', color: '#fff', border: '1px solid #3f3f46', borderRadius: '.5rem', padding: '.65rem' }}>{pedidosParaResena.map(pedido => <option key={pedido.id} value={pedido.id}>Pedido #{pedido.id}</option>)}</select></label>
                            <label style={{ display: 'grid', gap: '.35rem', color: '#a1a1aa', fontSize: '.85rem' }}>Calificación<select value={calificacionResena} onChange={evento => setCalificacionResena(Number(evento.target.value))} style={{ background: '#09090b', color: '#fbbf24', border: '1px solid #3f3f46', borderRadius: '.5rem', padding: '.65rem' }}>{[5, 4, 3, 2, 1].map(valor => <option key={valor} value={valor}>{'★'.repeat(valor)}{'☆'.repeat(5 - valor)} · {valor} de 5</option>)}</select></label>
                            <label style={{ display: 'grid', gap: '.35rem', color: '#a1a1aa', fontSize: '.85rem' }}>Comentario<textarea value={comentarioResena} onChange={evento => setComentarioResena(evento.target.value)} maxLength={600} required rows={3} placeholder="¿Qué te pareció el producto?" style={{ resize: 'vertical', background: '#09090b', color: '#fff', border: '1px solid #3f3f46', borderRadius: '.5rem', padding: '.7rem', font: 'inherit' }} /></label>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '.75rem' }}><small style={{ color: '#71717a' }}>{comentarioResena.length}/600</small><button type="submit" disabled={guardandoResena || !comentarioResena.trim()} style={{ background: '#dc2626', color: '#fff', border: 0, borderRadius: '.55rem', padding: '.7rem 1rem', fontWeight: 800, cursor: 'pointer', opacity: guardandoResena ? .65 : 1 }}>{guardandoResena ? 'Publicando…' : 'Publicar opinión'}</button></div>
                        </> : <p style={{ margin: 0, color: '#a1a1aa', lineHeight: 1.5 }}>Podrás calificar este producto cuando uno de tus pedidos que lo incluya aparezca como entregado.</p>}
                    </form> : <p style={{ color: '#a1a1aa', borderTop: '1px solid #27272a', paddingTop: '1rem', marginBottom: 0 }}>Inicia sesión como cliente para escribir una opinión verificada.</p>}
                </section>
            </div>}
            {envioModal && <div role="dialog" aria-modal="true" aria-labelledby="envio-titulo" style={{ position: 'fixed', inset: 0, zIndex: 9000, background: 'rgba(0,0,0,.82)', display: 'grid', placeItems: 'center', padding: '1rem', overflowY: 'auto' }}>
                <section className="shipping-panel" style={{ width: 'min(620px, 100%)', maxHeight: '92vh', overflowY: 'auto', background: '#111113', border: '1px solid #333', borderRadius: '1rem', padding: '1.5rem', display: 'grid', gap: '.7rem' }}>
                    <h2 id="envio-titulo" style={{ margin: 0 }}>Datos para el envío</h2>
                    <label>Ciudad de destino<select value={ciudadEnvio} onChange={e => setCiudadEnvio(e.target.value)}><option value="bogota">Bogotá D.C. · $6.000</option><option value="nacional">Otra ciudad · $12.000</option></select></label>
                    {ciudadEnvio === 'nacional' && <><input placeholder="Departamento" value={departamentoEnvio} onChange={e => setDepartamentoEnvio(e.target.value)} /><input placeholder="Ciudad o municipio" value={ciudadOtra} onChange={e => setCiudadOtra(e.target.value)} /></>}
                    <input placeholder="Nombre completo de quien recibe" value={nombreDestinatario} onChange={e => setNombreDestinatario(e.target.value)} />
                    <label htmlFor="telefono-entrega" style={{ display: 'grid', gap: '.35rem' }}>
                        Teléfono de entrega · {String(telefonoEnvio || '').replace(/\D/g, '').length}/10 dígitos
                        <input id="telefono-entrega" ref={telefonoEnvioInputRef} aria-label="Teléfono de entrega" type="tel" inputMode="numeric" autoComplete="off" maxLength={15} placeholder="Escribe aquí los 10 dígitos del teléfono de entrega" value={telefonoEnvio} onChange={e => setTelefonoEnvio(e.target.value.replace(/\D/g, '').slice(0, 15))} />
                    </label>
                    <input placeholder="Documento de identidad" value={documentoEnvio} onChange={e => setDocumentoEnvio(e.target.value.replace(/[^0-9]/g, ''))} />
                    <input placeholder="Barrio o sector" value={barrioEnvio} onChange={e => setBarrioEnvio(e.target.value)} />
                    <input placeholder="Dirección completa" value={direccion} onChange={e => setDireccion(e.target.value)} />
                    <input placeholder="Indicaciones adicionales (opcional)" value={indicacionesEnvio} onChange={e => setIndicacionesEnvio(e.target.value)} />
                    <h3 style={{ margin: '12px 0 0' }}>Método de pago simulado</h3>
                    <p style={{ margin: 0, color: '#fcd34d', fontSize: 13 }}>Usa datos inventados. No escribas datos reales de tarjeta, claves ni PIN. Esta compra es una simulación.</p>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <button type="button" onClick={() => setMetodoPagoDemo('TARJETA')} style={{ padding: 11, borderRadius: 8, border: metodoPagoDemo === 'TARJETA' ? '2px solid #dc2626' : '1px solid #444', background: '#09090b', color: '#fff' }}>💳 Tarjeta de prueba</button>
                        <button type="button" onClick={() => setMetodoPagoDemo('NEQUI')} style={{ padding: 11, borderRadius: 8, border: metodoPagoDemo === 'NEQUI' ? '2px solid #dc2626' : '1px solid #444', background: '#09090b', color: '#fff' }}>📱 Nequi simulado</button>
                    </div>
                    {metodoPagoDemo === 'TARJETA' ? <>
                        <input aria-label="Nombre ficticio de la tarjeta" autoComplete="off" placeholder="Nombre ficticio en la tarjeta" value={datosPagoDemo.nombreTarjeta} onChange={e => setDatosPagoDemo(actual => ({ ...actual, nombreTarjeta: e.target.value }))} />
                        <input aria-label="Número ficticio de tarjeta" autoComplete="off" inputMode="numeric" maxLength={19} placeholder="0000 0000 0000 0000" value={datosPagoDemo.numeroTarjeta} onChange={e => setDatosPagoDemo(actual => ({ ...actual, numeroTarjeta: e.target.value.replace(/\D/g, '').slice(0, 16) }))} />
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                            <input aria-label="Vencimiento ficticio" autoComplete="off" placeholder="Vencimiento MM/AA" maxLength={5} value={datosPagoDemo.vencimiento} onChange={e => setDatosPagoDemo(actual => ({ ...actual, vencimiento: e.target.value.replace(/[^0-9/]/g, '').slice(0, 5) }))} />
                            <input aria-label="CVV ficticio" autoComplete="off" inputMode="numeric" placeholder="CVV ficticio" maxLength={4} value={datosPagoDemo.cvv} onChange={e => setDatosPagoDemo(actual => ({ ...actual, cvv: e.target.value.replace(/\D/g, '').slice(0, 4) }))} />
                        </div>
                    </> : <>
                        <input aria-label="Celular ficticio de Nequi" autoComplete="off" type="tel" inputMode="numeric" maxLength={10} placeholder="Celular ficticio (10 dígitos)" value={datosPagoDemo.telefonoNequi} onChange={e => setDatosPagoDemo(actual => ({ ...actual, telefonoNequi: e.target.value.replace(/\D/g, '').slice(0, 10) }))} />
                        <input aria-label="Código ficticio de confirmación" autoComplete="off" inputMode="numeric" maxLength={6} placeholder="Código de confirmación ficticio (6 dígitos)" value={datosPagoDemo.codigoNequi} onChange={e => setDatosPagoDemo(actual => ({ ...actual, codigoNequi: e.target.value.replace(/\D/g, '').slice(0, 6) }))} />
                        <small style={{ color: '#a1a1aa' }}>La simulación nunca solicita tu clave o PIN de Nequi.</small>
                    </>}
                    {errorCheckout && <p role="alert" style={{ color: '#fecaca', background: '#450a0a', padding: '.7rem', borderRadius: '.5rem', fontSize: '.8rem', margin: 0 }}>{errorCheckout}</p>}
                    <div style={{ display: 'flex', gap: '.75rem', justifyContent: 'flex-end', marginTop: 8 }}>
                        <button className="shipping-cancel" onClick={() => setEnvioModal(false)}>Cancelar</button>
                        <button onClick={finalizarCompra} style={{ background: '#dc2626', color: 'white', padding: '.7rem 1rem', border: 0, borderRadius: '.4rem', fontWeight: 800 }}>Simular compra · ${totalFinal.toLocaleString('es-CO')} COP</button>
                    </div>
                </section>
            </div>}
            {compraExitosa && <div role="dialog" aria-modal="true" aria-labelledby="compra-exitosa-titulo" style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,.82)', display: 'grid', placeItems: 'center', padding: '1rem' }}>
                <section style={{ width: 'min(560px, 100%)', textAlign: 'center', background: '#111113', border: '1px solid #27272a', borderRadius: '1.2rem', padding: 'clamp(2rem, 7vw, 3.5rem)', boxShadow: '0 25px 90px #000' }}>
                    <div style={{ margin: '0 auto 1.2rem', width: 76, height: 76, borderRadius: '50%', display: 'grid', placeItems: 'center', background: '#14532d', color: '#86efac', fontSize: '2.8rem', fontWeight: 900 }}>✓</div>
                    <h1 id="compra-exitosa-titulo" style={{ margin: '0 0 .7rem', fontSize: 'clamp(1.8rem, 6vw, 2.6rem)', color: '#fff' }}>¡COMPRA SIMULADA APROBADA!</h1>
                    <p style={{ color: '#d4d4d8', lineHeight: 1.6 }}>Tu pedido #{compraExitosa.pedidoId} fue aprobado en modo demostración. No se hizo ningún cobro real.</p>
                    <p style={{ color: '#a1a1aa' }}>Método elegido: {metodoPagoDemo === 'NEQUI' ? 'Nequi simulado' : 'Tarjeta de prueba'}</p>
                    <p style={{ color: compraExitosa.comprobanteEnviado ? '#86efac' : '#fcd34d', lineHeight: 1.5 }}>{compraExitosa.comprobanteEnviado ? `Enviamos el comprobante a ${emailUsuario}.` : `Pedido confirmado. No pudimos enviar el correo a ${emailUsuario}; verifica la configuración SMTP.`}</p>
                    <button onClick={() => setCompraExitosa(null)} style={{ marginTop: '1rem', background: '#dc2626', color: 'white', border: 0, borderRadius: '.6rem', padding: '.85rem 1.6rem', fontWeight: 800, cursor: 'pointer' }}>CONTINUAR COMPRANDO</button>
                </section>
            </div>}
        </div>
    );
}
