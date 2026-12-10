// Lecturas y escrituras a Supabase
import { sb } from './supabase.js';

function revisar({ data, error }) {
  if (error) throw new Error(error.message);
  return data;
}

export async function cargarTodo() {
  const [perfiles, creditos, cuotas, envios, coberturas] = await Promise.all([
    sb.from('perfiles').select('*').then(revisar),
    sb.from('creditos').select('*').order('orden').then(revisar),
    sb.from('cuotas').select('*').order('fecha').then(revisar),
    sb.from('envios').select('*').order('fecha', { ascending: false }).then(revisar),
    sb.from('coberturas').select('*').then(revisar),
  ]);
  return { perfiles, creditos, cuotas, envios, coberturas };
}

// ---- Envíos ----
export const crearEnvio = (envio) => sb.from('envios').insert(envio).then(revisar);
export const borrarEnvio = (id) => sb.from('envios').delete().eq('id', id).then(revisar);

// ---- Coberturas (una por cuota y usuario) ----
export const guardarCoberturas = (lista) =>
  sb.from('coberturas').upsert(lista, { onConflict: 'cuota_id,usuario_id' }).then(revisar);
export const borrarCobertura = (id) => sb.from('coberturas').delete().eq('id', id).then(revisar);

// ---- Solo John (RLS lo exige) ----
export const actualizarCuota = (id, cambios) =>
  sb.from('cuotas').update(cambios).eq('id', id).then(revisar);
export const actualizarCredito = (id, cambios) =>
  sb.from('creditos').update(cambios).eq('id', id).then(revisar);
export async function actualizarFechas(lista) {
  // lista = [{ id, fecha }]
  await Promise.all(lista.map(({ id, fecha }) =>
    sb.from('cuotas').update({ fecha }).eq('id', id).then(revisar)));
}

// ---- Cada usuario cambia su propio nombre ----
export const cambiarMiNombre = (id, nombre) =>
  sb.from('perfiles').update({ nombre }).eq('id', id).then(revisar);

// ---- Personalización (solo admin edita; RLS lo exige) ----
export const AJUSTES_BASE = { titulo: 'Cuotas compartidas', subtitulo: 'Control de cuotas de tarjetas', icono: '💳', llave: '', titular: '' };
export async function cargarAjustes() {
  const { data, error } = await sb.from('ajustes').select('*').eq('id', 1).maybeSingle();
  return error || !data ? AJUSTES_BASE : { ...AJUSTES_BASE, ...data };
}
export const guardarAjustes = (a) =>
  sb.from('ajustes').update({ titulo: a.titulo, subtitulo: a.subtitulo, icono: a.icono, llave: a.llave, titular: a.titular }).eq('id', 1).then(revisar);

// ---- Comprobantes (fotos) en Supabase Storage ----
export async function subirComprobante(usuarioId, blob) {
  const ruta = `${usuarioId}/${Date.now()}.jpg`;
  const { error } = await sb.storage.from('comprobantes').upload(ruta, blob, { contentType: 'image/jpeg' });
  if (error) throw new Error('No se pudo subir la foto: ' + error.message);
  return ruta;
}
export async function urlComprobante(ruta) {
  const { data, error } = await sb.storage.from('comprobantes').createSignedUrl(ruta, 3600);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}
export const borrarComprobante = (ruta) => sb.storage.from('comprobantes').remove([ruta]).catch(() => {});
