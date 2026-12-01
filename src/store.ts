import { useEffect, useState } from 'preact/hooks';
import type { Dados, Lancamento, Mes, YM } from './lib/tipos';
import { dadosVazios } from './lib/tipos';
import { migrarV1 } from './lib/backup';
import { hojeISO } from './lib/calendario';

const CHAVE = 'minhas-financas-v2';
const CHAVE_V1 = 'minhas-financas-v1';

export interface Prefs { esconderValores: boolean }
interface Estado { dados: Dados; ultimoBackupEm?: string; prefs: Prefs }

function carregar(): Estado {
  try {
    const raw = localStorage.getItem(CHAVE);
    if (raw) {
      const p = JSON.parse(raw);
      const base = dadosVazios();
      return { dados: { ...base, ...p.dados, metodo: { ...base.metodo, ...(p.dados?.metodo ?? {}) } }, ultimoBackupEm: p.ultimoBackupEm, prefs: { esconderValores: false, ...(p.prefs ?? {}) } };
    }
    // primeira abertura da versão nova: converte o que estava salvo na versão antiga
    const antigo = localStorage.getItem(CHAVE_V1);
    if (antigo) {
      const p = JSON.parse(antigo);
      return { dados: migrarV1(p.dados ?? {}), ultimoBackupEm: p.ultimoBackupEm, prefs: { esconderValores: false, ...(p.prefs ?? {}) } };
    }
  } catch { /* começa vazio */ }
  return { dados: dadosVazios(), prefs: { esconderValores: false } };
}

let estado = carregar();
const ouvintes = new Set<() => void>();
function salvar() {
  try { localStorage.setItem(CHAVE, JSON.stringify(estado)); } catch { /* sem espaço */ }
  ouvintes.forEach((f) => f());
}

export const getEstado = () => estado;
export function useEstado() {
  const [, set] = useState(0);
  useEffect(() => { const f = () => set((x) => x + 1); ouvintes.add(f); return () => { ouvintes.delete(f); }; }, []);
  return estado;
}
export const useDados = () => useEstado().dados;

/** Aplica uma mudança nos dados (receita "copiar e alterar"). */
export function mudar(fn: (d: Dados) => void) {
  const d: Dados = structuredClone(estado.dados);
  fn(d);
  estado = { ...estado, dados: d };
  salvar();
}
export function mudarMes(M: YM, fn: (m: Mes, d: Dados) => void) {
  mudar((d) => { const m: Mes = structuredClone(d.meses[M] ?? {}); fn(m, d); d.meses[M] = m; });
}
export function setPrefs(p: Partial<Prefs>) { estado = { ...estado, prefs: { ...estado.prefs, ...p } }; salvar(); }
export function substituirTudo(d: Dados) { estado = { ...estado, dados: d }; salvar(); }
export function marcarBackup() { estado = { ...estado, ultimoBackupEm: new Date().toISOString() }; salvar(); }
export function apagarTudo() { estado = { dados: dadosVazios(), prefs: estado.prefs }; salvar(); }

export function mesclarLancamentos(lista: Lancamento[]) {
  let novos = 0, atualizados = 0;
  mudar((d) => {
    const idx = new Map(d.lancamentos.map((m, i) => [m.id, i]));
    for (const m of lista) {
      const i = idx.get(m.id);
      if (i == null) { d.lancamentos.push(m); novos++; } else { d.lancamentos[i] = m; atualizados++; }
    }
  });
  return { novos, atualizados };
}

export const hoje = () => hojeISO();

export function pedirArmazenamentoPersistente() {
  try { (navigator as any).storage?.persist?.(); } catch { /* ok */ }
}
