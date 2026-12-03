import { useEffect, useRef, useState } from 'react';

const GOOGLE_SCRIPT = 'https://accounts.google.com/gsi/client';

export default function GoogleAuthButton({ onCredential }) {
  const containerRef = useRef(null);
  const onCredentialRef = useRef(onCredential);
  onCredentialRef.current = onCredential;
  const [mensaje, setMensaje] = useState('');
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  useEffect(() => {
    if (!clientId) {
      setMensaje('Para habilitar Google, configura VITE_GOOGLE_CLIENT_ID en frontend/.env.');
      return undefined;
    }

    let activo = true;
    const mostrarBoton = () => {
      if (!activo || !window.google?.accounts?.id || !containerRef.current) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: ({ credential }) => credential && onCredentialRef.current(credential),
      });
      window.google.accounts.id.renderButton(containerRef.current, {
        theme: 'outline',
        size: 'large',
        text: 'continue_with',
        shape: 'rectangular',
        width: Math.min(containerRef.current.clientWidth || 320, 360),
      });
      setMensaje('');
    };

    const scriptExistente = document.querySelector(`script[src="${GOOGLE_SCRIPT}"]`);
    if (window.google?.accounts?.id) {
      mostrarBoton();
    } else if (scriptExistente) {
      scriptExistente.addEventListener('load', mostrarBoton);
    } else {
      const script = document.createElement('script');
      script.src = GOOGLE_SCRIPT;
      script.async = true;
      script.defer = true;
      script.onload = mostrarBoton;
      script.onerror = () => activo && setMensaje('No se pudo cargar el acceso de Google.');
      document.head.appendChild(script);
    }

    return () => {
      activo = false;
      scriptExistente?.removeEventListener('load', mostrarBoton);
    };
  }, [clientId]);

  return (
    <div style={{ display: 'grid', justifyItems: 'center', gap: '0.5rem', marginTop: '1rem' }}>
      <div ref={containerRef} />
      {mensaje && <small style={{ color: '#a1a1aa', textAlign: 'center' }}>{mensaje}</small>}
    </div>
  );
}
