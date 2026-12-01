import { useState } from 'preact/hooks';
import { brl, brlCurto } from '../lib/formato';

/** Rosca com total no meio. */
export function Rosca({ fatias, total, onFatia }: { fatias: { id: string; valor: number; cor: string; nome: string }[]; total: number; onFatia?: (id: string) => void }) {
  const r = 40, c = 2 * Math.PI * r;
  let acc = 0;
  return (
    <svg viewBox="0 0 100 100" class="rosca" role="img" aria-label={`Gastos por categoria, total ${brl(total)}`}>
      <circle cx="50" cy="50" r={r} fill="none" stroke="var(--trilho)" stroke-width="14" />
      {fatias.map((f) => {
        const frac = total ? f.valor / total : 0;
        const el = (
          <circle cx="50" cy="50" r={r} fill="none" stroke={f.cor} stroke-width="14"
            stroke-dasharray={`${Math.max(0, c * frac - 0.6)} ${c}`} stroke-dashoffset={-c * acc}
            transform="rotate(-90 50 50)" style={{ cursor: onFatia ? 'pointer' : undefined }}
            onClick={() => onFatia?.(f.id)}><title>{`${f.nome}: ${brl(f.valor)}`}</title></circle>
        );
        acc += frac;
        return el;
      })}
      <text x="50" y="47" text-anchor="middle" class="rosca-rot">Total</text>
      <text x="50" y="58" text-anchor="middle" class="rosca-val">{brlCurto(total)}</text>
    </svg>
  );
}

/** Barras verticais com rótulo. */
export function Barras({ dados, destaque, teto, cor = 'var(--destaque)' }: { dados: { rot: string; valor: number; id: string }[]; destaque?: string; teto?: number; cor?: string }) {
  const [sel, setSel] = useState<string | undefined>(destaque);
  const W = 320, H = 170, pb = 22, pt = 22;
  const max = Math.max(1, teto ?? 0, ...dados.map((d) => d.valor)) * 1.08;
  const bw = W / dados.length;
  const y = (v: number) => H - pb - (v / max) * (H - pb - pt);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} class="grafico" role="img" aria-label={dados.map((d) => `${d.rot}: ${brl(d.valor)}`).join(', ')}>
      {dados.map((d, i) => {
        const on = d.id === (sel ?? destaque);
        const x = i * bw + bw * 0.2;
        return (
          <g onClick={() => setSel(d.id)} style={{ cursor: 'pointer' }}>
            <rect x={x} y={y(d.valor)} width={bw * 0.6} height={Math.max(0, H - pb - y(d.valor))} rx="6" fill={cor} opacity={on ? 1 : 0.35} />
            <text x={x + bw * 0.3} y={H - 6} text-anchor="middle" class="eixo">{d.rot}</text>
            {on && <text x={x + bw * 0.3} y={y(d.valor) - 6} text-anchor="middle" class="rotulo">{brlCurto(d.valor)}</text>}
          </g>
        );
      })}
      {teto != null && teto > 0 && <>
        <line x1="0" x2={W} y1={y(teto)} y2={y(teto)} stroke="var(--atencao)" stroke-dasharray="5 4" stroke-width="1.5" />
        <text x={W - 2} y={y(teto) - 4} text-anchor="end" class="eixo" fill="var(--atencao)">teto {brlCurto(teto)}</text>
      </>}
    </svg>
  );
}

/** Linha do saldo até a meta. */
export function LinhaMeta({ pontos, meta, cor = 'var(--desejos)' }: { pontos: { rot: string; valor: number }[]; meta: number; cor?: string }) {
  const W = 320, H = 160, p = 24;
  if (pontos.length < 2) return null;
  const max = Math.max(meta, ...pontos.map((x) => x.valor)) * 1.1 || 1;
  const x = (i: number) => p + (i / (pontos.length - 1)) * (W - 2 * p);
  const y = (v: number) => H - p - (v / max) * (H - 2 * p);
  const d = pontos.map((pt, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(pt.valor).toFixed(1)}`).join(' ');
  const iMeta = pontos.findIndex((pt) => pt.valor >= meta);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} class="grafico" role="img" aria-label={`Saldo guardado mês a mês até ${brl(meta)}`}>
      <line x1={p} x2={W - p} y1={y(meta)} y2={y(meta)} stroke="var(--texto-2)" stroke-dasharray="5 4" />
      <text x={W - p} y={y(meta) - 5} text-anchor="end" class="eixo">meta {brlCurto(meta)}</text>
      <path d={d} fill="none" stroke={cor} stroke-width="3" stroke-linejoin="round" stroke-linecap="round" />
      {iMeta >= 0 && <circle cx={x(iMeta)} cy={y(pontos[iMeta].valor)} r="5" fill={cor} />}
      <text x={p} y={H - 6} class="eixo">{pontos[0].rot}</text>
      <text x={W - p} y={H - 6} text-anchor="end" class="eixo">{pontos[pontos.length - 1].rot}</text>
    </svg>
  );
}

/** Área empilhada (projeção). */
export function AreaEmpilhada({ series, rotulos }: { series: { nome: string; cor: string; valores: number[] }[]; rotulos: string[] }) {
  const W = 320, H = 180, p = 20;
  const n = rotulos.length;
  const tot = rotulos.map((_, i) => series.reduce((a, s) => a + s.valores[i], 0));
  const max = Math.max(1, ...tot) * 1.08;
  const x = (i: number) => p + (i / Math.max(1, n - 1)) * (W - 2 * p);
  const y = (v: number) => H - p - (v / max) * (H - 2 * p);
  const base = Array(n).fill(0);
  const [sel, setSel] = useState<number | null>(null);
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} class="grafico" role="img" aria-label="Projeção dos próximos meses">
        {series.map((s) => {
          const topo = s.valores.map((v, i) => base[i] + v);
          const dTopo = topo.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${y(v)}`).join(' ');
          const dBase = base.map((v, i) => `L${x(i)},${y(v)}`).reverse().join(' ');
          const el = <path d={`${dTopo} ${dBase} Z`} fill={s.cor} opacity="0.85" />;
          topo.forEach((v, i) => (base[i] = v));
          return el;
        })}
        {rotulos.map((r, i) => (i % 2 === 0 || i === n - 1) && <text x={x(i)} y={H - 4} text-anchor="middle" class="eixo">{r}</text>)}
        {rotulos.map((_, i) => <rect x={x(i) - 10} y="0" width="20" height={H} fill="transparent" onClick={() => setSel(i)} />)}
        {sel != null && <line x1={x(sel)} x2={x(sel)} y1={p} y2={H - p} stroke="var(--texto)" stroke-width="1" />}
      </svg>
      {sel != null && (
        <div class="dica-grafico">
          <strong>{rotulos[sel]}</strong>
          {series.map((s) => <span><i class="bolinha" style={{ background: s.cor }} />{s.nome}: {brl(s.valores[sel])}</span>)}
        </div>
      )}
    </div>
  );
}
