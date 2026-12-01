import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { ChevronLeft, ChevronRight, X } from 'lucide-preact';
import { brl, parseValorBR, valorParaCampo, nomeMesAno } from '../lib/formato';
import { addMeses } from '../lib/calendario';
import { useEstado } from '../store';
import type { YM } from '../lib/tipos';

/* ---------- pequenos eventos globais ---------- */
type Fn = (...a: any[]) => void;
const bus = new Map<string, Set<Fn>>();
export const emit = (ev: string, ...a: any[]) => bus.get(ev)?.forEach((f) => f(...a));
export function useOn(ev: string, f: Fn) {
  const ref = useRef(f); ref.current = f;
  useEffect(() => {
    const h = (...a: any[]) => ref.current(...a);
    if (!bus.has(ev)) bus.set(ev, new Set());
    bus.get(ev)!.add(h);
    return () => { bus.get(ev)!.delete(h); };
  }, [ev]);
}

/* ---------- toast ---------- */
export function toast(texto: string, acao?: { rotulo: string; fn: () => void }) { emit('toast', { texto, acao, id: Math.random() }); }
export function Toasts() {
  const [t, setT] = useState<{ texto: string; acao?: { rotulo: string; fn: () => void }; id: number } | null>(null);
  const timer = useRef<any>();
  useOn('toast', (x) => { setT(x); clearTimeout(timer.current); timer.current = setTimeout(() => setT(null), x.acao ? 5000 : 2500); });
  if (!t) return null;
  return (
    <div class="toast" role="status" key={t.id}>
      <span>{t.texto}</span>
      {t.acao && <button class="toast-acao" onClick={() => { t.acao!.fn(); setT(null); }}>{t.acao.rotulo}</button>}
    </div>
  );
}

/* ---------- valores (respeita "esconder valores") ---------- */
export function V({ v, sinal }: { v: number; sinal?: '+' | '−' }) {
  const { prefs } = useEstado();
  if (prefs.esconderValores) return <span class="oculto">R$ •••</span>;
  return <span class="num">{sinal ? sinal + ' ' : ''}{brl(v)}</span>;
}

/* ---------- painel que sobe de baixo ---------- */
export function Sheet({ aberto, onFechar, titulo, children, rodape }: { aberto: boolean; onFechar: () => void; titulo?: string; children: ComponentChildren; rodape?: ComponentChildren }) {
  useEffect(() => {
    if (!aberto) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onFechar();
    window.addEventListener('keydown', k);
    document.body.classList.add('travado');
    return () => { window.removeEventListener('keydown', k); document.body.classList.remove('travado'); };
  }, [aberto]);
  if (!aberto) return null;
  return (
    <div class="sheet-fundo" onClick={(e) => e.target === e.currentTarget && onFechar()}>
      <div class="sheet" role="dialog" aria-modal="true" aria-label={titulo}>
        <div class="sheet-alca" />
        <div class="sheet-topo">
          <h2>{titulo}</h2>
          <button class="icone-btn" aria-label="Fechar" onClick={onFechar}><X size={20} /></button>
        </div>
        <div class="sheet-corpo">{children}</div>
        {rodape && <div class="sheet-rodape">{rodape}</div>}
      </div>
    </div>
  );
}

/* ---------- campos ---------- */
export function Campo({ rotulo, children, dica }: { rotulo: string; children: ComponentChildren; dica?: string }) {
  return <label class="campo"><span class="campo-rotulo">{rotulo}</span>{children}{dica && <span class="campo-dica">{dica}</span>}</label>;
}
export function InputDinheiro({ valor, onValor, grande, autoFocus, rotulo }: { valor?: number; onValor: (v: number) => void; grande?: boolean; autoFocus?: boolean; rotulo?: string }) {
  const [txt, setTxt] = useState(valorParaCampo(valor));
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (autoFocus) setTimeout(() => ref.current?.focus(), 80); }, []);
  return (
    <div class={'dinheiro' + (grande ? ' grande' : '')}>
      <span class="dinheiro-rs">R$</span>
      <input ref={ref} inputMode="decimal" aria-label={rotulo ?? 'Valor'} placeholder="0,00" value={txt}
        onInput={(e) => { const t = (e.target as HTMLInputElement).value.replace(/[^\d.,]/g, ''); setTxt(t); const n = parseValorBR(t); onValor(isNaN(n) ? 0 : n); }}
        onBlur={() => { const n = parseValorBR(txt); if (!isNaN(n)) setTxt(valorParaCampo(n)); }} />
    </div>
  );
}
export function Chips<T extends string>({ opcoes, valor, onValor, rolar }: { opcoes: { id: T; nome: string; cor?: string }[]; valor: T; onValor: (v: T) => void; rolar?: boolean }) {
  return (
    <div class={'chips' + (rolar ? ' rolar' : '')} role="radiogroup">
      {opcoes.map((o) => (
        <button role="radio" aria-checked={o.id === valor} class={'chip' + (o.id === valor ? ' on' : '')} onClick={() => onValor(o.id)}>
          {o.cor && <span class="bolinha" style={{ background: o.cor }} />}{o.nome}
        </button>
      ))}
    </div>
  );
}
export function Segmentos<T extends string>({ opcoes, valor, onValor }: { opcoes: { id: T; nome: string }[]; valor: T; onValor: (v: T) => void }) {
  return (
    <div class="segmentos" role="tablist">
      {opcoes.map((o) => <button role="tab" aria-selected={o.id === valor} class={o.id === valor ? 'on' : ''} onClick={() => onValor(o.id)}>{o.nome}</button>)}
    </div>
  );
}
export function SeletorMes({ mes, onMes, min, max, extra }: { mes: YM; onMes: (m: YM) => void; min?: YM; max?: YM; extra?: ComponentChildren }) {
  return (
    <div class="seletor-mes">
      <button class="icone-btn" aria-label="Mês anterior" disabled={!!min && mes <= min} onClick={() => onMes(addMeses(mes, -1))}><ChevronLeft size={22} /></button>
      <div class="seletor-mes-nome"><strong>{nomeMesAno(mes).replace(/^./, (c) => c.toUpperCase())}</strong>{extra}</div>
      <button class="icone-btn" aria-label="Próximo mês" disabled={!!max && mes >= max} onClick={() => onMes(addMeses(mes, 1))}><ChevronRight size={22} /></button>
    </div>
  );
}
export function Barra({ v, cor, alto }: { v: number; cor?: string; alto?: boolean }) {
  return <div class={'barra' + (alto ? ' alta' : '')}><div style={{ width: `${Math.max(0, Math.min(100, v * 100))}%`, background: cor }} /></div>;
}
export function Anel({ v, cor = 'var(--destaque)', tam = 120, children }: { v: number; cor?: string; tam?: number; children?: ComponentChildren }) {
  const r = 42, c = 2 * Math.PI * r;
  return (
    <div class="anel" style={{ width: tam, height: tam }}>
      <svg viewBox="0 0 100 100" width={tam} height={tam} aria-hidden="true">
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--trilho)" stroke-width="9" />
        <circle cx="50" cy="50" r={r} fill="none" stroke={cor} stroke-width="9" stroke-linecap="round"
          stroke-dasharray={`${c * Math.min(1, v)} ${c}`} transform="rotate(-90 50 50)" />
      </svg>
      <div class="anel-meio">{children}</div>
    </div>
  );
}
export function Vazio({ emoji, frase, children }: { emoji: string; frase: string; children?: ComponentChildren }) {
  return <div class="vazio"><div class="vazio-emoji" aria-hidden="true">{emoji}</div><p>{frase}</p>{children}</div>;
}
export function Confirmar({ aberto, titulo, frase, botao, perigo, onSim, onFechar }: { aberto: boolean; titulo: string; frase: string; botao: string; perigo?: boolean; onSim: () => void; onFechar: () => void }) {
  return (
    <Sheet aberto={aberto} onFechar={onFechar} titulo={titulo}
      rodape={<div class="linha-botoes"><button class="btn secundario" onClick={onFechar}>Cancelar</button><button class={'btn ' + (perigo ? 'perigo' : 'primario')} onClick={() => { onSim(); onFechar(); }}>{botao}</button></div>}>
      <p class="texto">{frase}</p>
    </Sheet>
  );
}
export const navegar = (rota: string) => { location.hash = '#' + rota; };
