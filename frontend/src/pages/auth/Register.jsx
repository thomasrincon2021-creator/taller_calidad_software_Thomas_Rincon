import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import '../../App.css';

export default function Register() {
  const [usuario, setUsuario] = useState('');
  const [nombreCompleto, setNombreCompleto] = useState('');
  const [email, setEmail] = useState('');
  const [telefono, setTelefono] = useState('');
  const [password, setPassword] = useState('');
  
  // Estado para controlar la visibilidad de la contraseña
  const [mostrarPassword, setMostrarPassword] = useState(false);

  // Estados para controlar el paso del código de verificación
  const [pasoVerificacion, setPasoVerificacion] = useState(false);
  const [codigoIngresado, setCodigoIngresado] = useState('');
  
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleSolicitarCodigo = async (e) => {
    e.preventDefault();
    setError('');

    const nombreLimpio = nombreCompleto.trim();
    const usuarioLimpio = usuario.trim();
    const emailLimpio = email.trim().toLowerCase();
    const telClean = telefono.replace(/\D/g, '');
    if (nombreLimpio.length < 5 || nombreLimpio.length > 100 || !/^[\p{L}\p{M}]+(?:[ .'-][\p{L}\p{M}]+)*$/u.test(nombreLimpio)) {
      setError('Escribe un nombre de 5 a 100 caracteres usando letras, espacios, puntos, apóstrofes o guiones.');
      return;
    }
    if (!/^[A-Za-z0-9._-]{4,60}$/.test(usuarioLimpio)) {
      setError('El usuario debe tener de 4 a 60 caracteres: letras, números, punto, guion o guion bajo.');
      return;
    }
    if (!/^[A-Za-z0-9][A-Za-z0-9._%+-]{0,63}@gmail\.com$/i.test(emailLimpio) || emailLimpio.split('@')[0].includes('..')) {
      setError('Ingresa un correo Gmail válido.');
      return;
    }
    if (!/^3\d{9}$/.test(telClean)) {
      setError('El celular debe tener 10 dígitos y empezar por 3.');
      return;
    }
    if (password.trim().length < 8 || new TextEncoder().encode(password).length > 72) {
      setError('La contraseña debe tener al menos 8 caracteres y no superar 72 bytes.');
      return;
    }

    const telefonoCompleto = `+57 ${telClean}`;

    try {
      const response = await fetch('http://localhost:8080/api/usuarios/registro', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usuario: usuarioLimpio, nombreCompleto: nombreLimpio, email: emailLimpio, telefono: telefonoCompleto, password }),
      });

      if (response.ok) {
        setPasoVerificacion(true);
      } else {
        const errorData = await response.text();
        setError(errorData || 'Error al solicitar el código.');
      }
    } catch (err) {
      console.error(err);
      setError('No se pudo conectar con el servidor backend.');
    }
  };

  const handleVerificarCodigo = async (e) => {
    e.preventDefault();
    setError('');

    if (!/^\d{6}$/.test(codigoIngresado)) {
      setError('El código debe tener exactamente 6 números.');
      return;
    }
    const telClean = telefono.replace(/\D/g, '');
    const telefonoCompleto = `+57 ${telClean}`;
    const emailLimpio = email.trim().toLowerCase();

    try {
      const response = await fetch('http://localhost:8080/api/usuarios/verificar-registro', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: emailLimpio,
          codigo: codigoIngresado,
          usuarioData: { usuario: usuario.trim(), nombreCompleto: nombreCompleto.trim(), email: emailLimpio, telefono: telefonoCompleto, password }
        }),
      });

      if (response.ok) {
        navigate('/login');
      } else {
        const errorData = await response.text();
        setError(errorData || 'Código incorrecto.');
      }
    } catch (err) {
      console.error(err);
      setError('Error al verificar el código.');
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-card">
        <div className="auth-header">
          <h2 className="auth-title">Now<span>Style</span></h2>
          <p className="auth-subtitle">
            {pasoVerificacion ? 'Ingresa el código' : 'Crea tu nueva cuenta'}
          </p>
        </div>

        {error && (
          <div style={{ backgroundColor: '#7f1d1d', color: '#fca5a5', padding: '0.75rem', borderRadius: '0.5rem', marginBottom: '1rem', fontSize: '0.8rem', textAlign: 'center' }}>
            {error}
          </div>
        )}

        {!pasoVerificacion ? (
          <form onSubmit={handleSolicitarCodigo} className="auth-form">
            <div className="auth-group">
              <label>Nombre completo</label>
              <input type="text" value={nombreCompleto} onChange={(e) => setNombreCompleto(e.target.value)} required minLength={5} maxLength={100} placeholder="Ej: Juan Carlos Pérez" />
            </div>
            <div className="auth-group">
              <label>Nombre de usuario</label>
              <input type="text" value={usuario} onChange={(e) => setUsuario(e.target.value)} required minLength={4} maxLength={60} pattern="[A-Za-z0-9._-]+" placeholder="Ej: juanperez99" />
            </div>

            <div className="auth-group">
              <label>Correo Electrónico (Gmail)</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={75} placeholder="tucorreo@gmail.com" />
            </div>

            <div className="auth-group">
              <label>Número de Teléfono</label>
              <div style={{ display: 'flex', alignItems: 'center', backgroundColor: '#18181b', border: '1px solid #27272a', borderRadius: '0.5rem', overflow: 'hidden' }}>
                <span style={{ padding: '0 0.75rem', color: '#e4e4e7', fontSize: '0.9rem', borderRight: '1px solid #27272a' }}>🇨🇴 +57</span>
                <input type="tel" inputMode="numeric" pattern="3[0-9]{9}" maxLength="10" value={telefono} onChange={(e) => setTelefono(e.target.value.replace(/\D/g, '').slice(0, 10))} required placeholder="3001234567" style={{ width: '100%', padding: '0.75rem 1rem', backgroundColor: 'transparent', border: 'none', color: '#ffffff', outline: 'none' }} />
              </div>
            </div>

            <div className="auth-group">
              <label>Contraseña</label>
              <div style={{ display: 'flex', alignItems: 'center', backgroundColor: '#18181b', border: '1px solid #27272a', borderRadius: '0.5rem', overflow: 'hidden' }}>
                <input 
                  type={mostrarPassword ? "text" : "password"} 
                  value={password} 
                  onChange={(e) => setPassword(e.target.value)} 
                  required 
                  minLength={8}
                  maxLength={72}
                  placeholder="Mínimo 8 caracteres" 
                  style={{ width: '100%', padding: '0.75rem 1rem', backgroundColor: 'transparent', border: 'none', color: '#ffffff', outline: 'none' }}
                />
                <button
                  type="button"
                  onClick={() => setMostrarPassword(!mostrarPassword)}
                  style={{ background: 'none', border: 'none', color: '#a1a1aa', padding: '0 0.75rem', cursor: 'pointer', fontSize: '0.85rem' }}
                >
                  {mostrarPassword ? 'Ocultar' : 'Mostrar'}
                </button>
              </div>
            </div>

            <button type="submit" className="auth-button">Continuar y Verificar</button>
          </form>
        ) : (
          <form onSubmit={handleVerificarCodigo} className="auth-form">
            <div className="auth-group">
              <label>Código de Verificación enviado a tu gmail</label>
              <input type="text" inputMode="numeric" pattern="[0-9]{6}" maxLength="6" value={codigoIngresado} onChange={(e) => setCodigoIngresado(e.target.value.replace(/\D/g, '').slice(0, 6))} required placeholder="123456" style={{ textAlign: 'center', letterSpacing: '0.2rem', fontSize: '1.2rem' }} />
            </div>
            <button type="submit" className="auth-button">Confirmar Registro</button>
          </form>
        )}

        <div className="auth-footer">
          <Link to="/">← Volver al catálogo</Link>
        </div>
      </div>
    </div>
  );
}
