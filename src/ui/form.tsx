import { useState } from 'preact/hooks';
import { Sheet, Campo, InputDinheiro, Confirmar } from './base';
import { CORES_BANCO } from '../lib/categorias';

export type CampoDef =
  | { k: string; rotulo: string; tipo: 'texto'; dica?: string; placeholder?: string }
  | { k: string; rotulo: string; tipo: 'dinheiro'; dica?: string }
  | { k: string; rotulo: string; tipo: 'numero'; min?: number; max?: number; dica?: string }
  | { k: string; rotulo: string; tipo: 'cor' }
  | { k: string; rotulo: string; tipo: 'select'; opcoes: { id: string; nome: string }[]; dica?: string }
  | { k: string; rotulo: string; tipo: 'bool'; dica?: string }
  | { k: string; rotulo: string; tipo: 'mes'; dica?: string }
  | { k: string; rotulo: string; tipo: 'data' };

const get = (o: any, k: string) => k.split('.').reduce((a, p) => a?.[p], o);
const set = (o: any, k: string, v: any) => {
  const ps = k.split('.'); const c = structuredClone(o); let cur = c;
  ps.slice(0, -1).forEach((p) => { cur[p] = { ...(cur[p] ?? {}) }; cur = cur[p]; });
  cur[ps.at(-1)!] = v; return c;
};

export function FormSheet<T extends object>({ aberto, titulo, inicial, campos, onSalvar, onApagar, onFechar, validar, onMudar }: {
  aberto: boolean; titulo: string; inicial: T; campos: CampoDef[]; onSalvar: (v: T) => void; onApagar?: () => void; onFechar: () => void; validar?: (v: T) => string | null; onMudar?: (v: T) => void;
}) {
  const [v, setV] = useState<T>(inicial);
  const [erro, setErro] = useState<string | null>(null);
  const [conf, setConf] = useState(false);
  const [ultimoInicial, setUltimo] = useState(inicial);
  if (ultimoInicial !== inicial) { setUltimo(inicial); setV(inicial); setErro(null); }
  const up = (k: string, x: any) => { const n = set(v, k, x); setV(n); onMudar?.(n); };
  return (
    <>
      <Sheet aberto={aberto} onFechar={onFechar} titulo={titulo}
        rodape={<div class="linha-botoes">
          {onApagar && <button class="btn secundario perigo-txt" onClick={() => setConf(true)}>Apagar</button>}
          <button class="btn primario largo" onClick={() => { const e = validar?.(v); if (e) return setErro(e); onSalvar(v); }}>Salvar</button>
        </div>}>
        <div class="form">
          {campos.map((c) => {
            const val = get(v, c.k);
            switch (c.tipo) {
              case 'texto': return <Campo rotulo={c.rotulo} dica={c.dica}><input value={val ?? ''} placeholder={c.placeholder} onInput={(e) => up(c.k, (e.target as HTMLInputElement).value)} /></Campo>;
              case 'dinheiro': return <Campo rotulo={c.rotulo} dica={c.dica}><InputDinheiro valor={val} onValor={(x) => up(c.k, x)} rotulo={c.rotulo} /></Campo>;
              case 'numero': return <Campo rotulo={c.rotulo} dica={c.dica}><input type="number" inputMode="numeric" min={c.min} max={c.max} value={val ?? ''} onInput={(e) => up(c.k, Number((e.target as HTMLInputElement).value))} /></Campo>;
              case 'mes': return <Campo rotulo={c.rotulo} dica={c.dica}><input type="month" value={val ?? ''} onInput={(e) => up(c.k, (e.target as HTMLInputElement).value)} /></Campo>;
              case 'data': return <Campo rotulo={c.rotulo}><input type="date" value={val ?? ''} onInput={(e) => up(c.k, (e.target as HTMLInputElement).value)} /></Campo>;
              case 'select': return <Campo rotulo={c.rotulo} dica={c.dica}><select value={val ?? ''} onChange={(e) => up(c.k, (e.target as HTMLSelectElement).value || undefined)}>{c.opcoes.map((o) => <option value={o.id}>{o.nome}</option>)}</select></Campo>;
              case 'bool': return <label class="interruptor-linha"><span><strong>{c.rotulo}</strong>{c.dica && <small>{c.dica}</small>}</span><input type="checkbox" role="switch" class="interruptor" checked={!!val} onChange={(e) => up(c.k, (e.target as HTMLInputElement).checked)} /></label>;
              case 'cor': return (
                <div class="campo"><span class="campo-rotulo">{c.rotulo}</span>
                  <div class="cores">{CORES_BANCO.map((cor) => <button aria-label={`Cor ${cor}`} aria-pressed={val === cor} class={'cor' + (val === cor ? ' on' : '')} style={{ background: cor }} onClick={() => up(c.k, cor)} />)}</div>
                </div>
              );
            }
          })}
          {erro && <p class="erro">{erro}</p>}
        </div>
      </Sheet>
      <Confirmar aberto={conf} titulo="Apagar?" frase="Isso não pode ser desfeito." botao="Apagar" perigo onSim={() => onApagar?.()} onFechar={() => setConf(false)} />
    </>
  );
}
