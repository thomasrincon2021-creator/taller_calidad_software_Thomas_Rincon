import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import './PagoDemo.css';

const API = 'http://localhost:8080/api/pagos/demo';
const pesos = (value) => new Intl.NumberFormat('es-CO', {
  style: 'currency', currency: 'COP', maximumFractionDigits: 0,
}).format(Number(value) || 0);

export default function PagoDemo() {
  const { pedidoId } = useParams();
  const navigate = useNavigate();
  const [pedido, setPedido] = useState(null);
  const [metodo, setMetodo] = useState('tarjeta');
  const [estado, setEstado] = useState('cargando');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!localStorage.getItem('authToken')) {
      navigate('/login', { replace: true });
      return;
    }
    fetch(`${API}/${pedidoId}`)
      .then(async (response) => {
        if (!response.ok) throw new Error('No encontramos este pedido de demostración.');
        return response.json();
      })
      .then((data) => {
        setPedido(data);
        setEstado(data.estado === 'APROBADO_SIMULADO' ? 'aprobado'
          : data.estado === 'RECHAZADO_SIMULADO' ? 'rechazado'
            : data.estado === 'PENDIENTE' ? 'listo' : 'procesado');
      })
      .catch((e) => { setError(e.message); setEstado('error'); });
  }, [pedidoId, navigate]);

  const simular = async (resultado) => {
    setEstado('procesando');
    setError('');
    try {
      const response = await fetch(`${API}/${pedidoId}/confirmar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resultado, metodo }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudo completar la simulación.');
      setPedido((actual) => ({ ...actual, estado: data.estado, comprobanteEnviado: data.comprobanteEnviado }));
      setEstado(resultado === 'APROBAR' ? 'aprobado' : 'rechazado');
    } catch (e) {
      setError(e.message);
      setEstado('listo');
    }
  };

  if (estado === 'cargando') return <main className="demo-checkout"><p className="demo-loading">Preparando checkout…</p></main>;

  const procesado = ['aprobado', 'rechazado', 'procesado'].includes(estado);
  return (
    <main className="demo-checkout">
      <header className="demo-topbar">
        <button className="demo-brand" onClick={() => navigate('/catalogo')} aria-label="Volver a NowStyle">
          NOW<span>STYLE</span>
        </button>
        <div className="demo-secure"><span aria-hidden="true">▣</span> Checkout seguro <b>•</b> Pedido #{pedidoId}</div>
      </header>

      <div className="demo-banner">
        <span className="demo-banner-dot" />
        <div><strong>ENTORNO DE DEMOSTRACIÓN</strong><small>No se hará ningún cobro real. No ingreses datos de tarjeta.</small></div>
      </div>

      {error && <div className="demo-error" role="alert">{error}</div>}

      {pedido && procesado ? (
        <section className={`demo-result ${estado}`}>
          <div className="demo-result-icon">{estado === 'aprobado' ? '✓' : estado === 'rechazado' ? '×' : 'i'}</div>
          <p className="demo-eyebrow">PEDIDO #{pedido.id}</p>
          <h1>{estado === 'aprobado' ? 'Pago aprobado en la simulación' : estado === 'rechazado' ? 'Pago rechazado en la simulación' : 'Este pedido ya fue procesado'}</h1>
          <p>{estado === 'aprobado'
            ? 'El pedido quedó marcado como APROBADO_SIMULADO. No se procesó ningún pago real.'
            : estado === 'rechazado'
              ? 'La simulación se rechazó y el inventario reservado fue liberado.'
              : `Estado actual: ${pedido.estado}.`}</p>
          {estado === 'aprobado' && <p>{pedido.comprobanteEnviado
            ? `Enviamos el comprobante al correo ${localStorage.getItem('usuarioEmail') || 'registrado en tu cuenta'}.`
            : 'El pedido quedó aprobado, pero no se pudo enviar el comprobante. Revisa la configuración SMTP del backend.'}</p>}
          <button className="demo-primary" onClick={() => navigate('/historial-pedidos')}>Ver mis pedidos</button>
          <button className="demo-link-button" onClick={() => navigate('/catalogo')}>Volver a la tienda</button>
        </section>
      ) : pedido ? (
        <div className="demo-layout">
          <section className="demo-payment-card">
            <div className="demo-title-row"><div><p className="demo-eyebrow">NOWSTYLE CHECKOUT</p><h1>Completa tu compra</h1></div><span className="demo-step">1 de 1</span></div>
            <p className="demo-subtitle">Elige un método para simular el resultado del pago.</p>

            <div className="demo-methods" role="tablist" aria-label="Método de pago de demostración">
              <button className={metodo === 'tarjeta' ? 'selected' : ''} onClick={() => setMetodo('tarjeta')}><span className="demo-method-icon">▰</span><span>Tarjeta<small>Crédito o débito</small></span>{metodo === 'tarjeta' && <b>✓</b>}</button>
              <button className={metodo === 'pse' ? 'selected' : ''} onClick={() => setMetodo('pse')}><span className="demo-method-icon">🏦</span><span>PSE<small>Débito bancario</small></span>{metodo === 'pse' && <b>✓</b>}</button>
              <button className={metodo === 'efectivo' ? 'selected' : ''} onClick={() => setMetodo('efectivo')}><span className="demo-method-icon">▤</span><span>Efectivo<small>Pago en punto</small></span>{metodo === 'efectivo' && <b>✓</b>}</button>
            </div>

            <div className="demo-method-detail">
              <div className="demo-method-heading"><span>{metodo === 'tarjeta' ? 'Tarjeta de crédito o débito' : metodo === 'pse' ? 'Transferencia PSE' : 'Pago en efectivo'}</span><span className="demo-brands">{metodo === 'tarjeta' ? 'VISA　●●●' : metodo === 'pse' ? 'PSE' : 'COP'}</span></div>
              <p>{metodo === 'tarjeta'
                ? 'Simulación protegida. No pediremos ni guardaremos números de tarjeta.'
                : metodo === 'pse' ? 'Se simulará el retorno de una transferencia bancaria.' : 'Se simulará el resultado de un pago en efectivo.'}</p>
              <div className="demo-fake-input"><span>{metodo === 'tarjeta' ? '••••  ••••  ••••  ••••' : metodo === 'pse' ? 'Banco seleccionado en modo demo' : 'Referencia de pago de prueba'}</span><b>DEMO</b></div>
            </div>

            <div className="demo-actions">
              <button className="demo-primary" disabled={estado === 'procesando'} onClick={() => simular('APROBAR')}>
                {estado === 'procesando' ? 'Procesando…' : `Simular pago aprobado · ${pesos(pedido.total)}`}
              </button>
              <button className="demo-decline" disabled={estado === 'procesando'} onClick={() => simular('RECHAZAR')}>Probar un pago rechazado</button>
            </div>
            <div className="demo-reassurance"><span>✓</span> No se enviarán datos financieros a ningún proveedor.</div>
          </section>

          <aside className="demo-summary">
            <div className="demo-summary-head"><h2>Resumen del pedido</h2><span>#{pedido.id}</span></div>
            <div className="demo-items">{pedido.items.map((item, index) => <div className="demo-item" key={`${item.nombre}-${index}`}><div className="demo-item-thumb">{item.cantidad}×</div><div className="demo-item-name"><strong>{item.nombre}</strong><small>Talla {item.talla} · Cantidad {item.cantidad}</small></div><b>{pesos(item.precioUnitario * item.cantidad)}</b></div>)}</div>
            <div className="demo-totals"><div><span>Subtotal</span><b>{pesos(pedido.subtotal)}</b></div>{Number(pedido.descuento) > 0 && <div><span>Descuento</span><b className="demo-discount">−{pesos(pedido.descuento)}</b></div>}<div><span>Envío</span><b>{pesos(pedido.costoEnvio)}</b></div></div>
            <div className="demo-grand-total"><span>Total</span><strong>{pesos(pedido.total)} <small>COP</small></strong></div>
            <div className="demo-delivery"><span>⌖</span><div><small>ENTREGA A {pedido.nombreDestinatario || 'DESTINATARIO'}</small><strong>{pedido.barrioEnvio} · {pedido.direccionEnvio}</strong><small>{pedido.ciudadEnvio}, {pedido.departamentoEnvio} · {pedido.telefonoEnvio}</small>{pedido.indicacionesEnvio && <small>Indicaciones: {pedido.indicacionesEnvio}</small>}</div></div>
            <div className="demo-summary-note">La compra y el estado de pago son simulados para demostración.</div>
          </aside>
        </div>
      ) : (
        <section className="demo-result"><h1>No se pudo cargar el pedido</h1><p>{error || 'Verifica que el pedido exista y pertenezca a tu cuenta.'}</p><button className="demo-primary" onClick={() => navigate('/catalogo')}>Volver al catálogo</button></section>
      )}
    </main>
  );
}
