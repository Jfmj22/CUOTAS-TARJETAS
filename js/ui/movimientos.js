// Historial de envíos y coberturas de ambos
import { fmt, fmtFecha, esc, etiquetaCuota, modal, aviso } from './comun.js';
import { borrarEnvio, borrarCobertura, urlComprobante, borrarComprobante } from '../api.js';

let filtro = 'todos';

export function render(el, ctx) {
  const porId = new Map(ctx.cuotas.map((q) => [q.id, q]));
  const movs = [
    ...ctx.datos.envios.map((e) => ({
      tipo: 'envio', id: e.id, usuario_id: e.usuario_id, monto: Number(e.monto),
      fecha: e.fecha, orden: e.creado_en, comprobante: e.comprobante, texto: e.nota ? `Envío · ${e.nota}` : 'Envío',
    })),
    ...ctx.datos.coberturas.map((c) => ({
      tipo: 'cobertura', id: c.id, usuario_id: c.usuario_id, monto: Number(c.monto),
      fecha: c.creado_en.slice(0, 10), orden: c.creado_en,
      texto: `Cubrió ${porId.get(c.cuota_id) ? etiquetaCuota(porId.get(c.cuota_id)) : 'cuota'}`,
    })),
  ]
    .filter((m) => filtro === 'todos' || m.usuario_id === filtro)
    .sort((a, b) => b.orden.localeCompare(a.orden));

  const puedeBorrar = (m) => ctx.esAdmin || m.usuario_id === ctx.yo.id;

  el.innerHTML = `
    <div class="selector">
      <button class="tab ${filtro === 'todos' ? 'activa' : ''}" data-filtro="todos">Todos</button>
      ${ctx.personas.map((p) => `<button class="tab ${filtro === p.id ? 'activa' : ''}" data-filtro="${p.id}">${esc(p.nombre)}</button>`).join('')}
    </div>
    <section class="tarjeta">
      ${!movs.length ? '<p>No hay movimientos todavía.</p>' : `
      <ul class="movs">
        ${movs.map((m, i) => `
          <li class="mov mov-${m.tipo}">
            <div>
              <b>${esc(ctx.nombre(m.usuario_id))}</b> · ${esc(m.texto)}<br>
              <small>${fmtFecha(m.fecha)}</small>
            </div>
            <div class="mov-der">
              <b>${m.tipo === 'envio' ? '+' : '−'} ${fmt(m.monto)}</b>
              ${m.comprobante ? `<button class="btn-x" data-ver="${i}" title="Ver comprobante">📎</button>` : ''}
              ${puedeBorrar(m) ? `<button class="btn-x" data-borrar="${i}" title="Borrar">✕</button>` : ''}
            </div>
          </li>`).join('')}
      </ul>`}
    </section>
  `;

  el.querySelectorAll('[data-filtro]').forEach((b) => b.addEventListener('click', () => {
    filtro = b.dataset.filtro; render(el, ctx);
  }));
  el.querySelectorAll('[data-ver]').forEach((b) => b.addEventListener('click', async () => {
    const m = movs[Number(b.dataset.ver)];
    try {
      const url = await urlComprobante(m.comprobante);
      modal({ titulo: 'Comprobante', aceptar: null, cancelar: 'Cerrar',
        html: `<a href="${esc(url)}" target="_blank" rel="noopener"><img class="comp-grande" src="${esc(url)}" alt="Comprobante"></a>` });
    } catch (e) { aviso(e.message, 'error'); }
  }));
  el.querySelectorAll('[data-borrar]').forEach((b) => b.addEventListener('click', async () => {
    const m = movs[Number(b.dataset.borrar)];
    const ok = await modal({
      titulo: m.tipo === 'envio' ? 'Borrar envío' : 'Quitar cobertura',
      aceptar: 'Borrar',
      html: `<p>${esc(m.texto)} de ${esc(ctx.nombre(m.usuario_id))} por <b>${fmt(m.monto)}</b>.</p>
        <p class="ayuda">${m.tipo === 'envio'
          ? 'Se resta del saldo. Si ya se usó para cubrir cuotas, el saldo puede quedar negativo hasta quitar coberturas.'
          : 'La cuota vuelve a quedar pendiente y el monto regresa al saldo.'}</p>`,
    });
    if (!ok) return;
    try {
      await (m.tipo === 'envio' ? borrarEnvio(m.id) : borrarCobertura(m.id));
      if (m.comprobante) await borrarComprobante(m.comprobante);
      aviso('Borrado');
      await ctx.recargar();
    } catch (e) { aviso(e.message, 'error'); }
  }));
}
