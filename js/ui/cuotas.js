// Mitades pendientes: cubrir una a una o repartir el saldo automáticamente
import { fmt, fmtFecha, esc, etiquetaCuota, modal, aviso, conCarga, barraMitades } from './comun.js';
import { repartir, hoyISO } from '../calculos.js';
import { guardarCoberturas } from '../api.js';

const POR_PAGINA = 12;
let persona = null;   // a quién está mirando John
let mostrar = POR_PAGINA;

const filaCobertura = (p, uid) => ({ cuota_id: p.q.id, usuario_id: uid, monto: p.q.mitad });

export function render(el, ctx) {
  if (!persona || !ctx.personas.some((p) => p.id === persona)) persona = ctx.yo.id;
  const quien = ctx.personas.find((p) => p.id === persona);
  const r = ctx.resumen(quien.id);
  const hoy = hoyISO();
  // Se puede cubrir: lo vencido y la próxima cuota por fecha de cada crédito (la segunda hacia adelante no)
  const proxima = new Map();
  [...ctx.cuotas].sort((x, y) => x.fecha.localeCompare(y.fecha)).forEach((q) => {
    if (q.fecha > hoy && !proxima.has(q.credito_id)) proxima.set(q.credito_id, q.id);
  });
  const habilitada = (q) => q.fecha <= hoy || proxima.get(q.credito_id) === q.id;
  const cub = r.pendientes.filter((p) => habilitada(p.q));
  const lista = r.pendientes.slice(0, mostrar);

  el.innerHTML = `
    <section class="tarjeta">
      ${ctx.esAdmin ? `
        <div class="selector">
          ${ctx.personas.map((p) => `<button class="tab ${p.id === quien.id ? 'activa' : ''}" data-persona="${p.id}">${esc(p.nombre)}</button>`).join('')}
        </div>` : ''}
      <div class="cifras">
        <div><small>Saldo disponible${quien.id !== ctx.yo.id ? ` de ${esc(quien.nombre)}` : ''}</small><b class="grande">${fmt(r.saldo)}</b></div>
        <div><small>Mitades pendientes</small><b>${r.pendientes.length}</b></div>
      </div>
      <button class="btn" id="b-repartir" ${r.saldo < 1 || !cub.length ? 'disabled' : ''}>Repartir ${quien.id === ctx.yo.id ? 'mi' : 'su'} saldo</button>
      <p class="ayuda">Cubre las cuotas en orden hasta donde alcance el saldo. También puedes cubrirlas una por una. Solo se pueden cubrir las vencidas y la próxima de cada crédito.</p>
    </section>

    <section class="tarjeta">
      <h2>Cuotas por cubrir</h2>
      ${!lista.length ? '<p class="estado ok">No hay cuotas pendientes.</p>' : `
      <ul class="cuotas">
        ${lista.map((p, i) => {
          const alcanza = p.falta <= r.saldo + 0.5;
          return `
          <li class="cuota ${p.q.fecha <= hoy ? 'vencida' : ''}">
            <div class="cuota-info">
              <b>${esc(etiquetaCuota(p.q))}</b>
              <span>${fmtFecha(p.q.fecha)} ${barraMitades(p.q, ctx)}</span>
              <span class="chips">
                ${p.q.pagada_banco ? `<span class="chip">Pagada al banco</span>` : ''}
                ${p.q.fecha <= hoy ? '<span class="chip rojo">Vencida</span>' : ''}
                ${p.estado === 'ajuste' ? '<span class="chip">Ajuste por cambio de tasa</span>' : ''}
              </span>
            </div>
            <div class="cuota-accion">
              <b>${fmt(p.falta)}</b>
              ${!habilitada(p.q)
                ? `<small class="bloq">🔒 Aún no (se habilita en su fecha)</small>`
                : alcanza
                  ? `<button class="btn btn-peq" data-cubrir="${i}">Cubrir</button>`
                  : `<small class="falta">Te faltan ${fmt(p.falta - r.saldo)}</small>`}
            </div>
          </li>`;
        }).join('')}
      </ul>
      ${cub.length > mostrar ? '<button class="btn btn-sec" id="b-mas">Ver más</button>' : ''}`}
    </section>
  `;

  el.querySelectorAll('[data-persona]').forEach((b) => b.addEventListener('click', () => {
    persona = b.dataset.persona; mostrar = POR_PAGINA; render(el, ctx);
  }));
  el.querySelector('#b-mas')?.addEventListener('click', () => { mostrar += POR_PAGINA; render(el, ctx); });

  el.querySelectorAll('[data-cubrir]').forEach((b) => b.addEventListener('click', () => {
    const p = lista[Number(b.dataset.cubrir)];
    conCarga(b, async () => {
      await guardarCoberturas([filaCobertura(p, quien.id)]);
      aviso(`${etiquetaCuota(p.q)} cubierta: ${fmt(p.falta)}`);
      await ctx.recargar();
    });
  }));

  el.querySelector('#b-repartir')?.addEventListener('click', async (e) => {
    const plan = repartir(r.saldo, cub);
    if (!plan.cubrir.length) {
      const p = plan.paradaEn;
      return modal({
        titulo: 'No alcanza el saldo',
        html: `<p>Para cubrir <b>${esc(etiquetaCuota(p.q))}</b> (${fmt(p.falta)}) te faltan <b>${fmt(plan.faltaPara)}</b>.</p>`,
        aceptar: 'Entendido', cancelar: null,
      });
    }
    const total = plan.cubrir.reduce((s, p) => s + p.falta, 0);
    const ok = await modal({
      titulo: 'Repartir saldo',
      aceptar: 'Confirmar',
      html: `
        <p>Con ${fmt(r.saldo)} se cubren estas ${plan.cubrir.length} cuota(s):</p>
        <ul class="lista">${plan.cubrir.map((p) => `<li>${esc(etiquetaCuota(p.q))} — ${fmtFecha(p.q.fecha)} <b>${fmt(p.falta)}</b></li>`).join('')}</ul>
        <p>Total: <b>${fmt(total)}</b>. Queda de saldo: <b>${fmt(plan.resto)}</b>.</p>
        ${plan.paradaEn ? `<p class="falta">Para la siguiente (${esc(etiquetaCuota(plan.paradaEn.q))}) faltan ${fmt(plan.faltaPara)}.</p>` : ''}`,
    });
    if (!ok) return;
    conCarga(e.target, async () => {
      await guardarCoberturas(plan.cubrir.map((p) => filaCobertura(p, quien.id)));
      aviso(`${plan.cubrir.length} cuota(s) cubiertas`);
      await ctx.recargar();
    });
  });
}
