// Aviso de cambios sin guardar. El editor dice si hay cambios con vigilarCambios(); app.js pregunta antes de cambiar
// de pantalla y el navegador avisa al recargar o cerrar la pestaña.
import { confirmDialog } from './ui.js';

let revisar = null, preguntando = false;

export const vigilarCambios = fn => { revisar = fn; };
export const hayCambios = () => !!revisar?.();

// true = se puede salir (no hay cambios o el docente aceptó perderlos).
export async function puedeSalir() {
  if (!hayCambios()) return true;
  if (preguntando) return false;
  preguntando = true;
  const ok = await confirmDialog('Tienes cambios sin guardar. Si sales, se pierden.', 'Salir sin guardar', true, 'Seguir editando');
  preguntando = false;
  if (ok) revisar = null;
  return ok;
}

addEventListener('beforeunload', e => { if (hayCambios()) { e.preventDefault(); e.returnValue = ''; } });
