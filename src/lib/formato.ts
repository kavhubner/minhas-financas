import type { ISODate, YM } from './tipos';
import { toDate } from './calendario';

export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

const fmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const brl = (v: number) => fmt.format(r2(v || 0)).replace(/ /g, ' ');
export const brlCurto = (v: number) => {
  const a = Math.abs(v);
  if (a >= 1000) return 'R$ ' + (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil';
  return 'R$ ' + Math.round(v).toLocaleString('pt-BR');
};

/** Aceita "1.234,56", "1234,56", "R$ 50", "50.5". Retorna NaN se não der. */
export function parseValorBR(s: string): number {
  let t = String(s ?? '').replace(/[R$\s]/g, '').trim();
  if (!t) return NaN;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  const n = Number(t);
  return isFinite(n) ? r2(n) : NaN;
}
export const valorParaCampo = (v?: number) =>
  v == null || isNaN(v) ? '' : r2(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export const nomeMes = (m: YM) => cap(MESES[Number(m.slice(5, 7)) - 1]);
export const nomeMesAno = (m: YM) => `${MESES[Number(m.slice(5, 7)) - 1]} de ${m.slice(0, 4)}`;
export const mesCurto = (m: YM) => MESES_CURTOS[Number(m.slice(5, 7)) - 1];
export const ddmm = (d: ISODate) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
export const diaSemana = (d: ISODate) => DIAS[toDate(d).getUTCDay()];
export const dataCurta = (d: ISODate) => `${diaSemana(d)}, ${ddmm(d)}`;
export const dataLonga = (d: ISODate) => `${Number(d.slice(8, 10))} de ${MESES[Number(d.slice(5, 7)) - 1]}`;

export function haQuanto(iso: string, agora = new Date()): string {
  const dias = Math.floor((agora.getTime() - new Date(iso).getTime()) / 86400000);
  if (dias <= 0) return 'hoje';
  if (dias === 1) return 'ontem';
  return `há ${dias} dias`;
}

export const novoId = (p = 'id') => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
export const pct = (v: number) => `${Math.round(v)}%`;
