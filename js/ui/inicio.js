import { fmt, fmtFecha, esc, etiquetaCuota, leerMonto, aviso, conCarga, barraMitades, comprimirImagen } from './comun.js';
import { hoyISO, totalesCredito } from '../calculos.js';
import { crearEnvio, subirComprobante } from '../api.js';

function tarjetaResumen(p, ctx, titulo) {
  const r = ctx.resumen(p.id);
  const prox = r.proxima;
  return `
    <section class="tarjeta">
      <h2>${esc(titulo)}</h2>
      <div class="cifras">
        <div><small>Saldo disponible</small><b class="grande">${fmt(r.saldo)}</b></div>
        <div><small>Total aportado</small><b>${fmt(r.aportado)}</b></div>
        <div><small>Cuotas cubiertas</small><b>${fmt(r.cubierto)}</b></div>
        <div><small>Falta por cubrir</small><b>${fmt(r.falta)}</b></div>
      </div>
      ${r.alDia
        ? `<p class="estado ok">✔ Al día con las cuotas vencidas</p>`
        : `<p class="estado mal">Debe ${fmt(r.deudaVencida)} de cuotas ya vencidas</p>`}
      ${prox ? `
        <p class="proxima">
          <small>Próxima a cubrir</small><br>
          <b>${esc(etiquetaCuota(prox.q))}</b> — ${fmtFecha(prox.q.fecha)}<br>
          ${prox.estado === 'ajuste' ? 'Ajuste pendiente' : 'Su mitad'}: <b>${fmt(prox.falta)}</b>
          ${prox.q.pagada_banco ? `<span class="chip">Pagada al banco</span>` : ''}
        </p>` : '<p class="estado ok">¡Todas las cuotas cubiertas!</p>'}
    </section>`;
}

function progreso(p, ctx) {
  return ctx.datos.creditos.map((c) => {
    const qs = ctx.cuotas.filter((q) => q.credito_id === c.id);
    const total = totalesCredito(c.id, ctx.cuotas).mitad;
    const cubierto = qs.reduce((s, q) => s + ctx.estado(q, p.id).cubierto, 0);
    const pct = total ? Math.min(100, (cubierto / total) * 100) : 0;
    return `
      <div class="prog">
        <div class="prog-tit"><span>${esc(c.nombre)}</span><span>${fmt(cubierto)} / ${fmt(total)}</span></div>
        <div class="prog-barra"><span style="width:${pct.toFixed(1)}%"></span></div>
      </div>`;
  }).join('');
}

function deudasConJohn(ctx) {
  const leonel = ctx.otro;
  const lista = ctx.cuotas.filter((q) => q.pagada_banco && ctx.estado(q, leonel.id).estado !== 'cubierta');
  if (!lista.length) return `<p class="estado ok">${esc(leonel.nombre)} no te debe cuotas que ya pagaste al banco.</p>`;
  const total = lista.reduce((s, q) => s + ctx.estado(q, leonel.id).falta, 0);
  return `
    <p class="estado mal">${esc(leonel.nombre)} te debe su mitad de ${lista.length} cuota(s) ya pagada(s): <b>${fmt(total)}</b></p>
    <ul class="lista">
      ${lista.map((q) => `<li>${esc(etiquetaCuota(q))} — ${fmtFecha(q.fecha)} <b>${fmt(ctx.estado(q, leonel.id).falta)}</b> ${barraMitades(q, ctx)}</li>`).join('')}
    </ul>`;
}

export function render(el, ctx) {
  const yo = ctx.yo;
  el.innerHTML = `
    ${tarjetaResumen(yo, ctx, `Hola, ${yo.nombre}`)}

    <section class="tarjeta">
      <h2>Registrar envío / aporte</h2>
      <form id="f-envio" class="form">
        ${ctx.esAdmin ? `
          <label>De quién
            <select name="usuario">
              ${ctx.personas.map((p) => `<option value="${p.id}" ${p.id === yo.id ? 'selected' : ''}>${esc(p.nombre)}</option>`).join('')}
            </select>
          </label>` : ''}
        <label>Monto <input name="monto" inputmode="numeric" placeholder="500.000" required></label>
        <label>Fecha <input name="fecha" type="date" value="${hoyISO()}" required></label>
        <label>Nota (opcional) <input name="nota" maxlength="120" placeholder="Ej: transferencia Nequi"></label>
        <div class="comprobante">
          <small>Comprobante de pago (opcional)</small>
          <div class="comp-botones">
            <button type="button" class="btn btn-sec btn-peq" id="b-cam">📷 Tomar foto</button>
            <button type="button" class="btn btn-sec btn-peq" id="b-gal">🖼️ Subir imagen</button>
          </div>
          <input type="file" id="f-cam" accept="image/*" capture="environment" hidden>
          <input type="file" id="f-gal" accept="image/*" hidden>
          <div id="comp-prev"></div>
        </div>
        <button class="btn" type="submit">Guardar envío</button>
      </form>
    </section>

    <section class="tarjeta">
      <h2>Mi avance por crédito</h2>
      ${progreso(yo, ctx)}
    </section>

    ${ctx.esAdmin ? `
      ${tarjetaResumen(ctx.otro, ctx, `Resumen de ${ctx.otro.nombre}`)}
      <section class="tarjeta">
        <h2>Cuotas que pagaste al banco</h2>
        ${deudasConJohn(ctx)}
      </section>` : ''}
  `;

  const form = el.querySelector('#f-envio');
  let foto = null;
  const prev = el.querySelector('#comp-prev');
  const elegir = (e) => {
    foto = e.target.files[0] || null;
    e.target.value = '';
    prev.innerHTML = foto
      ? `<div class="comp-prev"><img src="${URL.createObjectURL(foto)}" alt="Comprobante"><button type="button" class="btn-x" id="b-quitar">✕ Quitar</button></div>`
      : '';
    prev.querySelector('#b-quitar')?.addEventListener('click', () => { foto = null; prev.innerHTML = ''; });
  };
  el.querySelector('#f-cam').addEventListener('change', elegir);
  el.querySelector('#f-gal').addEventListener('change', elegir);
  el.querySelector('#b-cam').addEventListener('click', () => el.querySelector('#f-cam').click());
  el.querySelector('#b-gal').addEventListener('click', () => el.querySelector('#f-gal').click());
  form.addEventListener('input', (e) => {
    if (e.target.name !== 'monto') return;
    const n = leerMonto(e.target.value);
    e.target.value = n ? Math.round(n).toLocaleString('es-CO') : '';
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const monto = leerMonto(fd.get('monto'));
    if (!monto || monto <= 0) return aviso('Escribe un monto válido', 'error');
    conCarga(form.querySelector('button'), async () => {
      const uid = fd.get('usuario') || yo.id;
      const comprobante = foto ? await subirComprobante(uid, await comprimirImagen(foto)) : null;
      await crearEnvio({
        comprobante,
        usuario_id: uid,
        monto,
        fecha: fd.get('fecha'),
        nota: fd.get('nota')?.trim() || null,
      });
      aviso(`Envío de ${fmt(monto)} guardado. Ve a "Cuotas" para repartirlo.`);
      await ctx.recargar();
    });
  });
}
