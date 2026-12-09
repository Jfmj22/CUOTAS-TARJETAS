// Arranque, sesión y navegación entre pantallas
import { sb } from './supabase.js';
import { iniciarSesion, cerrarSesion, sesionActual } from './auth.js';
import { cargarTodo, cambiarMiNombre } from './api.js';
import { construirCuotas, indexarCoberturas, estadoMitad, resumenDe } from './calculos.js';
import { esc, aviso, modal } from './ui/comun.js';
import * as inicio from './ui/inicio.js';
import * as cuotas from './ui/cuotas.js';
import * as creditos from './ui/creditos.js';
import * as movimientos from './ui/movimientos.js';

const VISTAS = {
  inicio: { ico: '🏠', titulo: 'Inicio', mod: inicio },
  cuotas: { ico: '✅', titulo: 'Cuotas', mod: cuotas },
  creditos: { ico: '💳', titulo: 'Créditos', mod: creditos },
  movimientos: { ico: '📒', titulo: 'Movimientos', mod: movimientos },
};

const raiz = document.getElementById('app');
let ctx = null;

function pantallaLogin(error = '') {
  raiz.innerHTML = `
    <div class="login">
      <h1>Cuotas compartidas</h1>
      <form id="f-login" class="form tarjeta">
        <label>Usuario <input name="u" autocomplete="username" placeholder="usuario" value="${esc(localStorage.getItem('cuotas_usuario') || '')}" required></label>
        <label>Contraseña <input name="c" type="password" autocomplete="current-password" required></label>
        ${error ? `<p class="estado mal">${esc(error)}</p>` : ''}
        <button class="btn" type="submit">Entrar</button>
      </form>
    </div>`;
  const f = raiz.querySelector('#f-login');
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(f);
    f.querySelector('button').disabled = true;
    try {
      await iniciarSesion(fd.get('u'), fd.get('c'));
      localStorage.setItem('cuotas_usuario', String(fd.get('u')).trim());
      await arrancar();
    } catch (err) {
      pantallaLogin(err.message);
    }
  });
}

async function construirCtx(uid) {
  const datos = await cargarTodo();
  const yo = datos.perfiles.find((p) => p.id === uid);
  if (!yo) throw new Error('Tu usuario no tiene perfil. Corre supabase/usuarios.sql.');
  // John primero, luego Leonel
  const personas = [...datos.perfiles].sort((a, b) => (b.es_admin - a.es_admin) || a.nombre.localeCompare(b.nombre));
  const lista = construirCuotas(datos.creditos, datos.cuotas);
  const idx = indexarCoberturas(datos.coberturas);
  return {
    datos, yo, personas,
    esAdmin: !!yo.es_admin,
    admin: personas.find((p) => p.es_admin) || yo,
    otro: personas.find((p) => p.id !== uid) || yo,
    cuotas: lista,
    idx,
    nombre: (id) => personas.find((p) => p.id === id)?.nombre ?? '¿?',
    estado: (q, id) => estadoMitad(q, id, idx),
    resumen: (id) => resumenDe(id, datos.envios, lista, idx),
    recargar,
  };
}

async function recargar() {
  ctx = await construirCtx(ctx.yo.id);
  pintar();
}

function vistaActual() {
  const v = location.hash.replace('#', '');
  return VISTAS[v] ? v : 'inicio';
}

function pintar() {
  const v = vistaActual();
  raiz.innerHTML = `
    <header class="cabecera">
      <h1>${VISTAS[v].titulo}</h1>
      <button class="btn-x" id="b-nombre" title="Cambiar mi nombre">${esc(ctx.yo.nombre)} ✎</button>
      <button class="btn-x" id="b-salir" title="Cerrar sesión">Salir</button>
    </header>
    <main id="vista"></main>
    <nav class="menu">
      <div class="menu-marca">Cuotas<br>compartidas</div>
      ${Object.entries(VISTAS).map(([k, x]) => `<a href="#${k}" class="${k === v ? 'activa' : ''}"><span class="ico">${x.ico}</span>${x.titulo}</a>`).join('')}
    </nav>`;
  raiz.querySelector('#b-nombre').addEventListener('click', async () => {
    const r = await modal({ titulo: 'Mi nombre', html: `<label>Nombre <input id="n-nombre" maxlength="30" value="${esc(ctx.yo.nombre)}"></label>` });
    if (!r) return;
    const n = r.querySelector('#n-nombre').value.trim();
    if (!n || n === ctx.yo.nombre) return;
    try { await cambiarMiNombre(ctx.yo.id, n); aviso('Nombre actualizado'); await recargar(); }
    catch (e) { aviso(e.message, 'error'); }
  });
  raiz.querySelector('#b-salir').addEventListener('click', async () => {
    await cerrarSesion();
    ctx = null;
    pantallaLogin();
  });
  VISTAS[v].mod.render(raiz.querySelector('#vista'), ctx);
  window.scrollTo(0, 0);
}

async function arrancar() {
  const sesion = await sesionActual();
  if (!sesion) return pantallaLogin();
  raiz.innerHTML = '<p class="cargando">Cargando…</p>';
  try {
    ctx = await construirCtx(sesion.user.id);
    pintar();
  } catch (e) {
    aviso(e.message, 'error');
    pantallaLogin(e.message);
  }
}

window.addEventListener('hashchange', () => { if (ctx) pintar(); });
sb.auth.onAuthStateChange((evento) => { if (evento === 'SIGNED_OUT') { ctx = null; pantallaLogin(); } });
arrancar();
