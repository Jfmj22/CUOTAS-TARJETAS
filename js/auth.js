import { sb } from './supabase.js';
import { DOMINIO_USUARIOS } from './config.js';

export async function iniciarSesion(usuario, clave) {
  const u = usuario.trim().toLowerCase();
  const email = u.includes('@') ? u : `${u}@${DOMINIO_USUARIOS}`;
  const { error } = await sb.auth.signInWithPassword({ email, password: clave });
  if (error) throw new Error('Usuario o contraseña incorrectos');
}

export async function cerrarSesion() {
  await sb.auth.signOut();
}

export async function sesionActual() {
  const { data } = await sb.auth.getSession();
  return data.session;
}
