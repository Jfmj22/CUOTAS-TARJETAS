// Cálculos puros: cuotas, intereses, saldos, reparto. Sin acceso a Supabase ni al DOM.

export const r2 = (x) => Math.round(x * 100) / 100;
const TOLERANCIA = 1; // diferencias de menos de $1 se ignoran

export function hoyISO() {
  const d = new Date();
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

/** 36 fechas: la 1 es la fecha inicial; las demás el día de pago de cada mes siguiente. */
export function generarFechas(primeraISO, diaPago, n) {
  const [y, m] = primeraISO.split('-').map(Number);
  const fechas = [];
  for (let k = 0; k < n; k++) {
    if (k === 0) { fechas.push(primeraISO); continue; }
    const mes0 = m - 1 + k;
    const anio = y + Math.floor(mes0 / 12);
    const mes = (mes0 % 12) + 1;
    const diasMes = new Date(anio, mes, 0).getDate();
    const dia = Math.min(diaPago, diasMes);
    fechas.push(`${anio}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`);
  }
  return fechas;
}

/** Agrega capital, tasa, interés, total y mitad a cada cuota. */
export function construirCuotas(creditos, cuotas) {
  const porCredito = new Map(creditos.map((c) => [c.id, c]));
  const res = [];
  for (const c of creditos) {
    const monto = Number(c.monto);
    const n = c.num_cuotas;
    const capitalBase = r2(monto / n);
    const lista = cuotas.filter((q) => q.credito_id === c.id).sort((a, b) => a.numero - b.numero);
    for (const q of lista) {
      const k = q.numero;
      const capital = k === n ? r2(monto - capitalBase * (n - 1)) : capitalBase;
      const saldoAntes = r2(monto - capitalBase * (k - 1));
      const tasa = c.con_interes ? Number(q.tasa ?? c.tasa_defecto) : 0;
      const interes = !c.con_interes ? 0
        : q.interes_manual != null ? Number(q.interes_manual)
        : r2(saldoAntes * tasa / 100);
      const total = r2(capital + interes);
      res.push({
        ...q,
        credito: porCredito.get(q.credito_id),
        capital, saldoAntes, tasa, interes, total,
        mitad: r2(total / 2),
        saldoDespues: r2(saldoAntes - capital),
        tasaPropia: q.tasa != null,
        interesManual: q.interes_manual != null,
      });
    }
  }
  return res;
}

export const indexarCoberturas = (coberturas) =>
  new Map(coberturas.map((c) => [`${c.cuota_id}|${c.usuario_id}`, c]));

/** Estado de la mitad de un usuario en una cuota. */
export function estadoMitad(cuota, uid, idx) {
  const cob = idx.get(`${cuota.id}|${uid}`);
  if (!cob) return { estado: 'pendiente', falta: cuota.mitad, cubierto: 0, cob: null };
  const monto = Number(cob.monto);
  const diff = r2(cuota.mitad - monto);
  if (diff > TOLERANCIA) return { estado: 'ajuste', falta: diff, cubierto: monto, cob };
  // Si la cuota bajó (tasa menor), lo cubierto de más vuelve al saldo
  return { estado: 'cubierta', falta: 0, cubierto: Math.min(monto, cuota.mitad), cob };
}

const ordenCredito = (q) => q.credito?.orden ?? 0;

/** Mitades pendientes de un usuario: primero las ya pagadas al banco, luego por fecha. */
export function pendientesDe(uid, cuotasEnr, idx) {
  return cuotasEnr
    .map((q) => ({ q, ...estadoMitad(q, uid, idx) }))
    .filter((x) => x.estado !== 'cubierta')
    .sort((a, b) =>
      (b.q.pagada_banco - a.q.pagada_banco) ||
      a.q.fecha.localeCompare(b.q.fecha) ||
      (ordenCredito(a.q) - ordenCredito(b.q)));
}

export function saldoDe(uid, envios, cuotasEnr, idx) {
  const aportado = envios.filter((e) => e.usuario_id === uid).reduce((s, e) => s + Number(e.monto), 0);
  const cubierto = cuotasEnr.reduce((s, q) => s + estadoMitad(q, uid, idx).cubierto, 0);
  return { aportado: r2(aportado), cubierto: r2(cubierto), saldo: r2(aportado - cubierto) };
}

export function resumenDe(uid, envios, cuotasEnr, idx, hoy = hoyISO()) {
  const { aportado, cubierto, saldo } = saldoDe(uid, envios, cuotasEnr, idx);
  let totalMitades = 0, vencido = 0, cubiertoVencido = 0;
  for (const q of cuotasEnr) {
    totalMitades += q.mitad;
    if (q.fecha <= hoy) {
      vencido += q.mitad;
      cubiertoVencido += estadoMitad(q, uid, idx).cubierto;
    }
  }
  const pend = pendientesDe(uid, cuotasEnr, idx);
  const deudaVencida = r2(vencido - cubiertoVencido);
  return {
    aportado, cubierto, saldo,
    totalMitades: r2(totalMitades),
    falta: r2(totalMitades - cubierto),
    vencido: r2(vencido),
    deudaVencida,
    alDia: deudaVencida < TOLERANCIA,
    proxima: pend[0] || null,
    pendientes: pend,
  };
}

/** Reparte el saldo cubriendo mitades en orden hasta donde alcance. */
export function repartir(saldo, pendientes) {
  let resto = saldo;
  const cubrir = [];
  for (const p of pendientes) {
    if (p.falta <= resto + 0.5) {
      cubrir.push(p);
      resto = r2(resto - p.falta);
    } else {
      return { cubrir, paradaEn: p, faltaPara: r2(p.falta - resto), resto };
    }
  }
  return { cubrir, paradaEn: null, faltaPara: 0, resto };
}

/** Totales proyectados de un crédito. */
export function totalesCredito(creditoId, cuotasEnr) {
  const qs = cuotasEnr.filter((q) => q.credito_id === creditoId);
  const intereses = qs.reduce((s, q) => s + q.interes, 0);
  const total = qs.reduce((s, q) => s + q.total, 0);
  return { intereses: r2(intereses), total: r2(total), mitad: r2(total / 2) };
}
