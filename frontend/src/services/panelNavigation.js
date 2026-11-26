export function obtenerRutaPanel(rol = localStorage.getItem('usuarioRol')) {
  if (rol === 'ADMIN') return '/panel';
  if (rol === 'JEFE') return '/panel-jefe';
  if (rol === 'EMPLEADO') return '/panel-empleado';
  return '/catalogo';
}

