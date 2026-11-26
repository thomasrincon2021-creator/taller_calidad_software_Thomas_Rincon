import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { obtenerProductos } from '../../services/productoService';

export default function PanelEmpleadoNuevo(){
 const navigate=useNavigate(); const [productos,setProductos]=useState([]);
 useEffect(()=>{obtenerProductos().then(data=>setProductos(data||[])).catch(()=>setProductos([]));},[]);
 const card={background:'linear-gradient(145deg,#141418,#0b0b0e)',border:'1px solid #292930',borderRadius:16,padding:24,color:'#fff',textAlign:'left',cursor:'pointer',minHeight:150};
 const stockDe = producto => String(producto?.tallasStock || '').split(',').map(par => {
  const [talla, cantidad] = par.split(':').map(valor => valor?.trim());
  return { talla, cantidad: Number(cantidad) };
 }).filter(item => item.talla && Number.isFinite(item.cantidad));
 const productosStockCritico = productos.filter(producto => {
  const existencias = stockDe(producto);
  return existencias.length === 0 || existencias.some(item => item.cantidad <= 5);
 });
 return <main style={{minHeight:'100vh',background:'radial-gradient(ellipse at top,#1a1012,#050506 65%)',color:'#f4f4f5',padding:'clamp(20px,4vw,52px)',fontFamily:'Inter,Arial,sans-serif'}}><div style={{maxWidth:1120,margin:'auto'}}>
  <header style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:20,flexWrap:'wrap',borderBottom:'1px solid #292930',paddingBottom:24}}><div><span style={{color:'#f87171',fontSize:12,fontWeight:800,letterSpacing:2}}>NOWSTYLE · OPERACIONES</span><h1 style={{fontSize:'clamp(30px,5vw,44px)',margin:'8px 0'}}>Panel de Empleado</h1><p style={{color:'#a1a1aa',margin:0}}>Inventario y atención de pedidos</p></div><button onClick={()=>navigate('/catalogo')} style={{background:'#242429',color:'#fff',border:'1px solid #393940',borderRadius:9,padding:'11px 16px',cursor:'pointer'}}>Ir a la tienda</button></header>
  <section style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:14,margin:'26px 0'}}>
   <div style={{background:'#101014',border:'1px solid #292930',borderRadius:14,padding:20}}><small style={{color:'#a1a1aa'}}>PRODUCTOS EN CATÁLOGO</small><div style={{fontSize:32,fontWeight:900,marginTop:6}}>{productos.length}</div></div>
   <button onClick={()=>navigate('/inventario')} style={{background:productosStockCritico.length?'linear-gradient(145deg,#351416,#171012)':'#101014',border:`1px solid ${productosStockCritico.length?'#7f1d1d':'#292930'}`,borderRadius:14,padding:20,color:'#fff',textAlign:'left',cursor:'pointer'}}><small style={{color:'#fca5a5'}}>⚠ STOCK CRÍTICO · 5 O MENOS</small><div style={{fontSize:32,fontWeight:900,marginTop:6}}>{productosStockCritico.length}</div><span style={{color:'#a1a1aa',fontSize:13}}>Productos que requieren revisión</span></button>
  </section>
  <section style={{background:'#101014',border:'1px solid #292930',borderRadius:14,padding:20,marginBottom:28}}><div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,flexWrap:'wrap'}}><div><h2 style={{fontSize:19,margin:'0 0 5px'}}>Alertas de stock crítico</h2><p style={{color:'#a1a1aa',margin:0,fontSize:13}}>Productos con 5 unidades o menos en alguna talla</p></div><button onClick={()=>navigate('/inventario')} style={{background:'#242429',color:'#fff',border:'1px solid #393940',borderRadius:8,padding:'9px 12px',cursor:'pointer'}}>Revisar inventario</button></div>
   {productosStockCritico.length===0?<p style={{color:'#86efac',marginBottom:0}}>No hay productos con stock crítico.</p>:<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:10,marginTop:16}}>{productosStockCritico.slice(0,6).map((producto,index)=><div key={producto.id??index} style={{background:'#09090b',border:'1px solid #292930',borderRadius:10,padding:13}}><strong>{producto.nombre||'Producto sin nombre'}</strong><div style={{color:'#fca5a5',fontSize:13,marginTop:5}}>{stockDe(producto).filter(item=>item.cantidad<=5).map(item=>`${item.talla}: ${item.cantidad}`).join(' · ')||'Sin existencias registradas'}</div></div>)}</div>}
  </section>
  <h2 style={{fontSize:19,marginBottom:14}}>Herramientas de trabajo</h2><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(230px,1fr))',gap:14}}>
   <button onClick={()=>navigate('/inventario')} style={card}><span style={{fontSize:26}}>🧵</span><h3>Inventario</h3><p style={{color:'#aaa'}}>Consultar y actualizar productos y existencias.</p></button>
   <button onClick={()=>navigate('/crear-producto')} style={card}><span style={{fontSize:26}}>＋</span><h3>Crear producto</h3><p style={{color:'#aaa'}}>Agregar una prenda al catálogo.</p></button>
   <button onClick={()=>navigate('/historial-pedidos?vista=admin')} style={card}><span style={{fontSize:26}}>📦</span><h3>Pedidos y chat</h3><p style={{color:'#aaa'}}>Atender pedidos y conversar con clientes.</p></button>
  </div>
 </div></main>
}
