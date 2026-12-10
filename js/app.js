// Arranque, sesión y navegación entre pantallas
import { sb } from './supabase.js';
import { iniciarSesion, cerrarSesion, sesionActual } from './auth.js';
import { cargarTodo, cambiarMiNombre, cargarAjustes, guardarAjustes } from './api.js';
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
  const [datos, ajustes] = await Promise.all([cargarTodo(), cargarAjustes()]);
  const yo = datos.perfiles.find((p) => p.id === uid);
  if (!yo) throw new Error('Tu usuario no tiene perfil. Corre supabase/usuarios.sql.');
  // John primero, luego Leonel
  const personas = [...datos.perfiles].sort((a, b) => (b.es_admin - a.es_admin) || a.nombre.localeCompare(b.nombre));
  const lista = construirCuotas(datos.creditos, datos.cuotas);
  const idx = indexarCoberturas(datos.coberturas);
  return {
    datos, yo, personas, ajustes,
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
  const a = ctx.ajustes;
  document.title = a.titulo;
  raiz.innerHTML = `
    <aside class="menu">
      <div class="marca">
        <span class="marca-ico">${esc(a.icono)}</span>
        <span class="marca-txt"><b>${esc(a.titulo)}</b><small>${esc(a.subtitulo)}</small></span>
      </div>
      <nav class="menu-nav">
        ${Object.entries(VISTAS).map(([k, x]) => `<a href="#${k}" class="${k === v ? 'activa' : ''}"><span class="ico">${x.ico}</span><span>${x.titulo}</span></a>`).join('')}
      </nav>
      <div class="menu-pie">
        ${ctx.esAdmin ? '<button class="btn-x" data-acc="personalizar">🎨 Personalizar</button>' : ''}
        <button class="usuario" data-acc="nombre" title="Cambiar mi nombre"><span class="avatar">${esc(ctx.yo.nombre[0] || '?')}</span><span>${esc(ctx.yo.nombre)} ✎</span></button>
        <button class="btn-x" data-acc="salir">Salir</button>
      </div>
    </aside>
    <div class="contenido">
      <header class="cabecera">
        <span class="cab-ico">${esc(a.icono)}</span>
        <div class="cab-tit"><h1>${VISTAS[v].titulo}</h1><small>${esc(a.titulo)}</small></div>
        ${a.llave ? `<button class="cab-llave" data-acc="llave" title="Llave para transferir"><span>🔑</span><span class="llave-txt">Llave <b>${esc(a.llave)}</b></span></button>` : ''}
        <div class="cab-acciones">
          ${ctx.esAdmin ? '<button class="btn-x" data-acc="personalizar" title="Personalizar">🎨</button>' : ''}
          <button class="btn-x" data-acc="nombre">${esc(ctx.yo.nombre)} ✎</button>
          <button class="btn-x" data-acc="salir">Salir</button>
        </div>
      </header>
      <main id="vista"></main>
    </div>`;
  const acciones = {};
  acciones.llave = async () => {
    const r = await modal({
      titulo: 'Llave para transferir',
      aceptar: 'Copiar llave', cancelar: 'Cerrar',
      html: `<p class="llave-grande">${esc(a.llave)}</p><p>A nombre de <b>${esc(a.titular || ctx.admin.nombre)}</b></p>`,
    });
    if (!r) return;
    try { await navigator.clipboard.writeText(a.llave); aviso('Llave copiada'); }
    catch { aviso('No se pudo copiar; cópiala a mano', 'error'); }
  };
  acciones.nombre = async () => {
    const r = await modal({ titulo: 'Mi nombre', html: `<label>Nombre <input id="n-nombre" maxlength="30" value="${esc(ctx.yo.nombre)}"></label>` });
    if (!r) return;
    const n = r.querySelector('#n-nombre').value.trim();
    if (!n || n === ctx.yo.nombre) return;
    try { await cambiarMiNombre(ctx.yo.id, n); aviso('Nombre actualizado'); await recargar(); }
    catch (e) { aviso(e.message, 'error'); }
  };
  acciones.personalizar = async () => {
    const r = await modal({
      titulo: 'Personalizar la app',
      html: `<div class="form">
        <label>Ícono (un emoji) <input id="p-ico" maxlength="4" value="${esc(a.icono)}"></label>
        <label>Título <input id="p-tit" maxlength="40" value="${esc(a.titulo)}"></label>
        <label>Subtítulo <input id="p-sub" maxlength="60" value="${esc(a.subtitulo)}"></label>
        <label>Llave para transferir <input id="p-llave" maxlength="40" value="${esc(a.llave)}"></label>
        <label>A nombre de <input id="p-titular" maxlength="60" value="${esc(a.titular)}"></label>
      </div>`,
    });
    if (!r) return;
    const nuevo = {
      icono: r.querySelector('#p-ico').value.trim() || a.icono,
      titulo: r.querySelector('#p-tit').value.trim() || a.titulo,
      subtitulo: r.querySelector('#p-sub').value.trim(),
      llave: r.querySelector('#p-llave').value.trim(),
      titular: r.querySelector('#p-titular').value.trim(),
    };
    try { await guardarAjustes(nuevo); aviso('Guardado'); await recargar(); }
    catch (e) { aviso('No se pudo guardar. ¿Corriste supabase/ajustes.sql y llave.sql?', 'error'); }
  };
  acciones.salir = async () => {
    await cerrarSesion();
    ctx = null;
    pantallaLogin();
  };
  raiz.querySelectorAll('[data-acc]').forEach((b) => b.addEventListener('click', acciones[b.dataset.acc]));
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
