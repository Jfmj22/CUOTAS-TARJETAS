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
