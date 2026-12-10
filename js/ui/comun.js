// Utilidades de interfaz compartidas

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export const fmt = (x) => '$ ' + Math.round(Number(x) || 0).toLocaleString('es-CO');

export function fmtFecha(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${MESES[m - 1]} ${y}`;
}

export const fmtTasa = (t) => `${Number(t).toLocaleString('es-CO', { minimumFractionDigits: 4, maximumFractionDigits: 4 })} %`;

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Convierte "1.250.000" o "1250000,5" en número. */
export function leerMonto(texto) {
  const limpio = String(texto).replace(/[^\d,]/g, '').replace(',', '.');
  return Number(limpio);
}

export function etiquetaCuota(q) {
  return `${q.credito?.nombre ?? q.credito_id} · cuota ${q.numero}`;
}

export function aviso(texto, tipo = 'ok') {
  const el = document.createElement('div');
  el.className = `aviso aviso-${tipo}`;
  el.textContent = texto;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

/** Ventana modal. Devuelve una promesa con true (Aceptar) o false (Cancelar). */
export function modal({ titulo, html, aceptar = 'Aceptar', cancelar = 'Cancelar', alAbrir }) {
  return new Promise((resolve) => {
    const fondo = document.createElement('div');
    fondo.className = 'modal-fondo';
    fondo.innerHTML = `
      <div class="modal">
        <h3>${esc(titulo)}</h3>
        <div class="modal-cuerpo">${html}</div>
        <div class="modal-botones">
          ${cancelar ? `<button class="btn btn-sec" data-r="0">${esc(cancelar)}</button>` : ''}
          ${aceptar ? `<button class="btn" data-r="1">${esc(aceptar)}</button>` : ''}
        </div>
      </div>`;
    document.body.appendChild(fondo);
    const caja = fondo.querySelector('.modal');
    alAbrir?.(caja);
    fondo.addEventListener('click', (e) => {
      const b = e.target.closest('[data-r]');
      if (!b && e.target !== fondo) return;
      const ok = b ? b.dataset.r === '1' : false;
      if (ok && caja.dataset.invalido === '1') return;
      fondo.remove();
      resolve(ok ? caja : false);
    });
  });
}

/** Barra partida en dos: mitad John | mitad Leonel. */
export function barraMitades(q, ctx) {
  const parte = (p) => {
    const st = ctx.estado(q, p.id);
    const clase = st.estado === 'cubierta' ? 'ok' : st.estado === 'ajuste' ? 'parcial' : '';
    return `<span class="mitad ${clase}" title="${esc(p.nombre)}: ${st.estado}">${esc(p.nombre[0])}</span>`;
  };
  return `<span class="barra">${ctx.personas.map(parte).join('')}</span>`;
}

export async function conCarga(boton, fn) {
  const txt = boton.textContent;
  boton.disabled = true;
  boton.textContent = 'Guardando…';
  try { await fn(); }
  catch (e) { aviso(e.message || 'Error', 'error'); }
  finally { boton.disabled = false; boton.textContent = txt; }
}

/** Reduce la foto (lado mayor 1600 px, JPEG 80 %) para que pese poco. */
export async function comprimirImagen(archivo, max = 1600, calidad = 0.8) {
  const bmp = await createImageBitmap(archivo);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((ok, mal) => c.toBlob((b) => (b ? ok(b) : mal(new Error('No se pudo leer la imagen'))), 'image/jpeg', calidad));
}
