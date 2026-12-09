// Tablas de cada crédito. John puede editar tasas, intereses, fechas y "pagada al banco".
import { fmt, fmtFecha, fmtTasa, esc, modal, aviso, barraMitades } from './comun.js';
import { totalesCredito, generarFechas, hoyISO } from '../calculos.js';
import { actualizarCuota, actualizarCredito, actualizarFechas } from '../api.js';

let creditoSel = null;

const numONull = (v) => (v === '' || v == null ? null : Number(String(v).replace(',', '.')));

async function editarCuota(q, ctx) {
  const c = q.credito;
  const caja = await modal({
    titulo: `${c.nombre} · cuota ${q.numero}`,
    aceptar: 'Guardar',
    html: `
      <form class="form">
        <label>Fecha de pago <input name="fecha" type="date" value="${q.fecha}"></label>
        ${c.con_interes ? `
          <label>Tasa mensual % (vacío = ${fmtTasa(c.tasa_defecto)} por defecto)
            <input name="tasa" inputmode="decimal" value="${q.tasaPropia ? q.tasa : ''}" placeholder="${c.tasa_defecto}">
          </label>
          <label>Interés manual $ (vacío = saldo × tasa)
            <input name="interes" inputmode="numeric" value="${q.interesManual ? Math.round(q.interes) : ''}" placeholder="${Math.round(q.saldoAntes * q.tasa / 100)}">
          </label>` : ''}
        <label class="check"><input name="banco" type="checkbox" ${q.pagada_banco ? 'checked' : ''}> Pagada al banco</label>
        <label>Fecha del pago al banco <input name="fbanco" type="date" value="${q.fecha_pago_banco ?? hoyISO()}"></label>
      </form>`,
  });
  if (!caja) return;
  const f = new FormData(caja.querySelector('form'));
  const banco = f.get('banco') === 'on';
  const cambios = {
    fecha: f.get('fecha') || q.fecha,
    pagada_banco: banco,
    fecha_pago_banco: banco ? (f.get('fbanco') || hoyISO()) : null,
  };
  if (c.con_interes) {
    cambios.tasa = numONull(f.get('tasa'));
    const i = f.get('interes');
    cambios.interes_manual = i ? Number(String(i).replace(/\D/g, '')) : null;
  }
  try {
    await actualizarCuota(q.id, cambios);
    aviso('Cuota actualizada');
    await ctx.recargar();
  } catch (e) { aviso(e.message, 'error'); }
}

async function editarCredito(c, ctx) {
  const caja = await modal({
    titulo: `Editar ${c.nombre}`,
    aceptar: 'Guardar',
    html: `
      <form class="form">
        ${c.con_interes ? `<label>Tasa mensual por defecto % <input name="tasa" inputmode="decimal" value="${c.tasa_defecto}"></label>` : ''}
        <label>Fecha de la primera cuota <input name="primera" type="date" value="${c.fecha_primera_cuota}"></label>
        <label>Día de pago de cada mes <input name="dia" type="number" min="1" max="31" value="${c.dia_pago}"></label>
        <p class="ayuda">Si cambias la primera fecha o el día de pago, las ${c.num_cuotas} cuotas se recorren desde ahí (se pierden las fechas ajustadas a mano).</p>
      </form>`,
  });
  if (!caja) return;
  const f = new FormData(caja.querySelector('form'));
  const primera = f.get('primera') || c.fecha_primera_cuota;
  const dia = Number(f.get('dia')) || c.dia_pago;
  const cambios = { fecha_primera_cuota: primera, dia_pago: dia };
  if (c.con_interes) cambios.tasa_defecto = numONull(f.get('tasa')) ?? c.tasa_defecto;
  try {
    await actualizarCredito(c.id, cambios);
    if (primera !== c.fecha_primera_cuota || dia !== c.dia_pago) {
      const fechas = generarFechas(primera, dia, c.num_cuotas);
      const qs = ctx.cuotas.filter((q) => q.credito_id === c.id);
      await actualizarFechas(qs.map((q) => ({ id: q.id, fecha: fechas[q.numero - 1] })));
    }
    aviso('Crédito actualizado');
    await ctx.recargar();
  } catch (e) { aviso(e.message, 'error'); }
}

export function render(el, ctx) {
  const creditos = ctx.datos.creditos;
  if (!creditoSel || !creditos.some((c) => c.id === creditoSel)) creditoSel = creditos[0]?.id;
  const c = creditos.find((x) => x.id === creditoSel);
  if (!c) { el.innerHTML = '<p>No hay créditos.</p>'; return; }
  const qs = ctx.cuotas.filter((q) => q.credito_id === c.id);
  const t = totalesCredito(c.id, ctx.cuotas);
  const hoy = hoyISO();

  el.innerHTML = `
    <div class="selector">
      ${creditos.map((x) => `<button class="tab ${x.id === c.id ? 'activa' : ''}" data-credito="${x.id}">${esc(x.nombre)}</button>`).join('')}
    </div>
    <section class="tarjeta">
      <h2>${esc(c.nombre)} <small>${esc(c.tarjeta ?? '')}</small></h2>
      <div class="cifras">
        <div><small>Monto</small><b>${fmt(c.monto)}</b></div>
        <div><small>Tasa por defecto</small><b>${c.con_interes ? fmtTasa(c.tasa_defecto) : 'Sin interés'}</b></div>
        <div><small>Intereses proyectados</small><b>${fmt(t.intereses)}</b></div>
        <div><small>Total / mitad c/u</small><b>${fmt(t.total)} / ${fmt(t.mitad)}</b></div>
      </div>
      ${c.fecha_compra ? `<p class="ayuda">Compra: ${fmtFecha(c.fecha_compra)} · ${c.num_cuotas} cuotas · pago día ${c.dia_pago}</p>` : `<p class="ayuda">${c.num_cuotas} cuotas · pago día ${c.dia_pago}</p>`}
      ${ctx.esAdmin ? `<button class="btn btn-sec" id="b-editar-credito">Editar tasa y fechas</button>
        <p class="ayuda">Toca una cuota para cambiar su tasa, interés, fecha o marcarla pagada al banco.</p>` : ''}
    </section>
    <section class="tarjeta tabla-cont">
      <table class="tabla">
        <thead><tr>
          <th>#</th><th>Fecha</th><th>Capital</th>${c.con_interes ? '<th>Tasa</th><th>Interés</th>' : ''}
          <th>Total</th><th>Mitad</th><th>Cubierta</th><th>Banco</th>
        </tr></thead>
        <tbody>
          ${qs.map((q) => `
            <tr data-cuota="${q.id}" class="${ctx.esAdmin ? 'editable' : ''} ${q.fecha <= hoy && !q.pagada_banco ? 'vencida' : ''}">
              <td>${q.numero}</td>
              <td>${fmtFecha(q.fecha)}</td>
              <td>${fmt(q.capital)}</td>
              ${c.con_interes ? `<td>${fmtTasa(q.tasa)}${q.tasaPropia ? '' : '*'}</td><td>${fmt(q.interes)}${q.interesManual ? ' ✎' : ''}</td>` : ''}
              <td>${fmt(q.total)}</td>
              <td>${fmt(q.mitad)}</td>
              <td>${barraMitades(q, ctx)}</td>
              <td>${q.pagada_banco ? '✔' : ''}</td>
            </tr>`).join('')}
        </tbody>
      </table>
      ${c.con_interes ? '<p class="ayuda">* tasa por defecto (proyectada) · ✎ interés ingresado a mano</p>' : ''}
    </section>
  `;

  el.querySelectorAll('[data-credito]').forEach((b) => b.addEventListener('click', () => {
    creditoSel = b.dataset.credito; render(el, ctx);
  }));
  if (ctx.esAdmin) {
    el.querySelector('#b-editar-credito').addEventListener('click', () => editarCredito(c, ctx));
    el.querySelectorAll('tr[data-cuota]').forEach((tr) => tr.addEventListener('click', () => {
      const q = qs.find((x) => String(x.id) === tr.dataset.cuota);
      editarCuota(q, ctx);
    }));
  }
}
