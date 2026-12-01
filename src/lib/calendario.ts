import type { ISODate, YM } from './tipos';

// Datas são tratadas como texto AAAA-MM-DD e calculadas em UTC para não sofrer com fuso.
const pad = (n: number) => String(n).padStart(2, '0');
export const toDate = (d: ISODate) => new Date(d + 'T00:00:00Z');
export const fromDate = (dt: Date): ISODate => `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
export const addDias = (d: ISODate, n: number): ISODate => {
  const dt = toDate(d); dt.setUTCDate(dt.getUTCDate() + n); return fromDate(dt);
};
export const diffDias = (a: ISODate, b: ISODate) => Math.round((toDate(b).getTime() - toDate(a).getTime()) / 86400000);
export const ymDe = (d: ISODate): YM => d.slice(0, 7);
export const addMeses = (m: YM, n: number): YM => {
  const [y, mo] = m.split('-').map(Number);
  const t = y * 12 + (mo - 1) + n;
  return `${Math.floor(t / 12)}-${pad((t % 12) + 1)}`;
};
export const diffMeses = (a: YM, b: YM) => {
  const [ya, ma] = a.split('-').map(Number); const [yb, mb] = b.split('-').map(Number);
  return (yb * 12 + mb) - (ya * 12 + ma);
};
export const diasNoMes = (m: YM) => {
  const [y, mo] = m.split('-').map(Number);
  return new Date(Date.UTC(y, mo, 0)).getUTCDate();
};
export const dataDe = (m: YM, dia: number): ISODate => `${m}-${pad(Math.min(dia, diasNoMes(m)))}`;
/** Data local de hoje (do aparelho) como AAAA-MM-DD. */
export const hojeISO = (agora = new Date()): ISODate =>
  `${agora.getFullYear()}-${pad(agora.getMonth() + 1)}-${pad(agora.getDate())}`;

function pascoa(y: number): ISODate {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return `${y}-${pad(mes)}-${pad(dia)}`;
}

const cacheFeriados = new Map<number, Set<ISODate>>();
export function feriados(y: number): Set<ISODate> {
  let s = cacheFeriados.get(y);
  if (s) return s;
  const fixos = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'];
  const p = pascoa(y);
  s = new Set([...fixos.map((f) => `${y}-${f}`), addDias(p, -48), addDias(p, -47), addDias(p, -2), addDias(p, 60)]);
  cacheFeriados.set(y, s);
  return s;
}

export function ehDiaUtil(d: ISODate) {
  const dow = toDate(d).getUTCDay();
  if (dow === 0 || dow === 6) return false;
  return !feriados(Number(d.slice(0, 4))).has(d);
}

/** n > 0 conta do começo do mês; n < 0 conta do fim (-1 = último dia útil). */
export function nesimoDiaUtil(m: YM, n: number): ISODate {
  const total = diasNoMes(m);
  let cont = 0;
  if (n > 0) {
    for (let dia = 1; dia <= total; dia++) {
      const d = dataDe(m, dia);
      if (ehDiaUtil(d) && ++cont === n) return d;
    }
    // se pedir mais dias úteis do que existem, usa o último
    return nesimoDiaUtil(m, -1);
  }
  for (let dia = total; dia >= 1; dia--) {
    const d = dataDe(m, dia);
    if (ehDiaUtil(d) && ++cont === -n) return d;
  }
  return dataDe(m, 1);
}

export const proximoDiaUtil = (d: ISODate) => { let x = d; while (!ehDiaUtil(x)) x = addDias(x, 1); return x; };

/** Dia em que cai o salário que paga o mês do dinheiro M: penúltimo dia útil do mês anterior. */
export const diaDoSalario = (M: YM) => nesimoDiaUtil(addMeses(M, -1), -2);
export const fimDoMes = (M: YM) => addDias(diaDoSalario(addMeses(M, 1)), -1);
export function mesAtual(hoje: ISODate): YM {
  let M = addMeses(ymDe(hoje), 1);
  while (diaDoSalario(M) > hoje) M = addMeses(M, -1);
  return M;
}

/** Fatura em que uma compra feita na data d entra. */
export function faturaDaCompra(d: ISODate, diaFechamento: number): YM {
  const dia = Number(d.slice(8, 10));
  return addMeses(ymDe(d), dia <= diaFechamento ? 1 : 2);
}
export const vencimentoFatura = (F: YM, diaVencimento: number) => proximoDiaUtil(dataDe(F, diaVencimento));
export const vencimentoConta = (M: YM, diaUtil: number) => nesimoDiaUtil(M, diaUtil);
