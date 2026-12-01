import { useState } from 'preact/hooks';
import { Search, X, ChevronDown } from 'lucide-preact';
import { useDados, hoje } from '../store';
import { V, SeletorMes, Barra, Chips, Vazio } from '../ui/base';
import { Rosca, Barras, AreaEmpilhada } from '../ui/graficos';
import { IconeCategoria } from '../ui/icones';
import { LinhaLanc } from './Lancamentos';
import {
  gastosDoMes, entradasDoMes, porCategoria, porDia, ondeMaisGastei, infoParcelada, projecao, saldoCaixinha, limparDescricao, periodo, noPeriodo,
} from '../lib/motor';
import { addDias, addMeses, diffDias, mesAtual, toDate } from '../lib/calendario';
import { brlCurto, ddmm, dataCurta, dataLonga, mesCurto, nomeMesAno, pct, r2 } from '../lib/formato';
import { cat, CATEGORIAS, CORES_CAIXINHA } from '../lib/categorias';
import type { ComponentChildren } from 'preact';
import type { YM } from '../lib/tipos';

const soma = (xs: { valor: number }[]) => r2(xs.reduce((a, x) => a + x.valor, 0));

export function Insights({ params }: { params: URLSearchParams }) {
  const d = useDados();
  const h = hoje();
  const [M, setM] = useState<YM>(params.get('mes') ?? mesAtual(h));
  const [dia, setDia] = useState<string | null>(null);
  const [extrato, setExtrato] = useState(!!params.get('cat'));
  const [categoria, setCategoria] = useState(params.get('cat') ?? 'todas');
  const [busca, setBusca] = useState('');

  const p = periodo(M);
  const gastos = gastosDoMes(d, M), gastosAnt = gastosDoMes(d, addMeses(M, -1));
  const saiu = soma(gastos), saiuAnt = soma(gastosAnt);
  const entrou = soma(entradasDoMes(d, M));
  const pc = porCategoria(gastos);
  const pd = porDia(gastos);
  const maxDia = Math.max(1, ...pd.values());
  const seis = Array.from({ length: 6 }, (_, i) => addMeses(M, i - 5)).map((m) => ({ id: m, rot: mesCurto(m), valor: soma(gastosDoMes(d, m)) }));
  const lugares = ondeMaisGastei(gastos);
  const proj = projecao(d, h, 12);
  const reserva = saldoCaixinha(d, 'reserva');

  // todos os lançamentos do período (o extrato)
  const doPeriodo = d.lancamentos.filter((l) => l.status !== 'pulado' && noPeriodo(l.data, M));
  const doDia = dia ? doPeriodo.filter((l) => l.data === dia) : [];
  const q = busca.toLowerCase().trim();
  const lista = doPeriodo
    .filter((l) => categoria === 'todas' || l.categoria === categoria)
    .filter((l) => !q || l.descricao.toLowerCase().includes(q) || (l.local ?? '').toLowerCase().includes(q))
    .sort((a, b) => b.data.localeCompare(a.data) || (b.criadoEm ?? '').localeCompare(a.criadoEm ?? ''));
  const grupos = new Map<string, typeof lista>();
  lista.forEach((l) => grupos.set(l.data, [...(grupos.get(l.data) ?? []), l]));

  // calendário: do dia do salário até o fim do mês, começando no domingo
  const pad = toDate(p.ini).getUTCDay();
  const nDias = diffDias(p.ini, p.fim) + 1;
  const celulas = [...Array(pad).fill(null), ...Array.from({ length: nDias }, (_, i) => addDias(p.ini, i))];

  const frases: { t: string; x: ComponentChildren }[] = [];
  if (pc.itens[0]) frases.push({ t: `${cat(pc.itens[0].categoria).nome} foi o que mais pesou`, x: <>{pct(pc.itens[0].pct * 100)} dos gastos do mês, <V v={pc.itens[0].valor} />.</> });
  const diasComGasto = [...pd.keys()].length;
  if (diasComGasto) frases.push({ t: `Gastou em ${diasComGasto} de ${nDias} dias`, x: <>Média de <V v={saiu / diasComGasto} /> nos dias com gasto.</> });
  const comida = soma(gastos.filter((l) => l.categoria === 'restaurante' || l.categoria === 'mercado'));
  if (comida > 0) frases.push({ t: 'Comida fora do VR', x: <><V v={comida} /> em restaurante e mercado{d.metodo.vr ? <>, além do VR de <V v={d.metodo.vr} /></> : ''}.</> });
  const ass = d.recorrencias.filter((r) => r.ativa && r.especie === 'assinatura').reduce((a, r) => a + r.valor, 0);
  if (ass) frases.push({ t: 'Assinaturas por ano', x: <>Juntas custam <V v={ass * 12} /> por ano.</> });
  for (const r of d.recorrencias.filter((r) => r.ativa && r.especie === 'consorcio')) {
    const i = infoParcelada(d, r, h);
    frases.push({ t: `${pct(i.percentual * 100)} do ${r.nome} pago`, x: <>Já foram <V v={i.valorPago} />. Faltam {i.faltam} parcelas{i.ultimo ? `, até ${nomeMesAno(i.ultimo)}` : ''}.</> });
  }
  if (proj[0]?.comDivida) {
    const livre = proj.find((x) => !x.comDivida);
    frases.push({ t: livre ? `Sem dívida a partir de ${nomeMesAno(livre.M)}` : 'Dívida por mais de um ano', x: 'Depois disso, o método volta aos percentuais normais.' });
  }
  if (reserva < d.metodo.reserva.marco) frases.push({ t: 'Reserva', x: <>Faltam <V v={d.metodo.reserva.marco - reserva} /> para o primeiro marco.</> });

  const variacao = (a: number, b: number) => {
    if (!b) return null;
    const v = (a - b) / b * 100;
    return <span class={v > 0 ? 'nao-txt' : 'ok-txt'}>{v > 0 ? '↑' : '↓'} {pct(Math.abs(v))} que o mês anterior</span>;
  };
  const abrirCategoria = (c: string) => { setCategoria(c); setExtrato(true); setTimeout(() => document.getElementById('extrato')?.scrollIntoView({ behavior: 'smooth' }), 50); };

  return (
    <div class="tela">
      <header class="topo"><h1>Insights</h1></header>
      <SeletorMes mes={M} onMes={(m) => { setM(m); setDia(null); }} max={addMeses(mesAtual(h), 1)} extra={<small class="cinza">Salário de {ddmm(p.ini)} até {ddmm(p.fim)}</small>} />
      <div class="duas-col">
        <div class="mini"><span class="rotulo">Gastei</span><strong><V v={saiu} /></strong><small>{variacao(saiu, saiuAnt)}</small></div>
        <div class="mini"><span class="rotulo">Entrou</span><strong class="ok-txt"><V v={entrou} /></strong></div>
      </div>

      <section class="cartao" aria-label="Calendário de gastos">
        <h3 class="titulo-bloco">Dia a dia</h3>
        <div class="calendario" role="grid">
          {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((x) => <span class="cal-sem" aria-hidden="true">{x}</span>)}
          {celulas.map((c) => {
            if (!c) return <span />;
            const v = pd.get(c) ?? 0;
            const int = v ? 0.15 + 0.85 * (v / maxDia) : 0;
            return (
              <button class={'cal-dia' + (c === dia ? ' on' : '') + (c === h ? ' hoje' : '') + (c > h ? ' futuro' : '')} style={{ '--int': String(int) } as any}
                aria-label={`${dataLonga(c)}: ${v ? brlCurto(v) : 'sem gastos'}`} onClick={() => setDia(c === dia ? null : c)}>
                <span class="cal-n">{Number(c.slice(8, 10))}</span>
                {v > 0 && <span class="cal-v">{brlCurto(v).replace('R$', '').trim()}</span>}
              </button>
            );
          })}
        </div>
        {dia ? <div class="cal-detalhe">
          <div class="destaque-topo"><strong>{dataCurta(dia)}</strong>{pd.get(dia) ? <span><V v={pd.get(dia)!} sinal="−" /></span> : null}</div>
          {doDia.length ? <div class="sem-pad">{doDia.map((l) => <LinhaLanc l={l} />)}</div> : <p class="cinza pequeno">Nada lançado neste dia.</p>}
        </div> : <p class="pequeno cinza">Toque num dia para ver o que saiu. Quanto mais forte a cor, mais gasto.</p>}
      </section>

      <section class="cartao sem-pad" id="extrato">
        <button class="recolhivel pad" aria-expanded={extrato} onClick={() => setExtrato(!extrato)}>
          <h3 class="titulo-bloco">Extrato completo ({doPeriodo.length})</h3><ChevronDown size={20} style={{ transform: extrato ? 'rotate(180deg)' : '' }} />
        </button>
        {extrato && <div class="pilha">
          <div class="busca pad-x"><Search size={18} /><input placeholder="Buscar por nome ou local" value={busca} onInput={(e) => setBusca((e.target as HTMLInputElement).value)} />{busca && <button class="icone-btn" aria-label="Limpar busca" onClick={() => setBusca('')}><X size={18} /></button>}</div>
          <div class="pad-x"><Chips rolar valor={categoria} onValor={setCategoria} opcoes={[{ id: 'todas', nome: 'Todas' }, ...CATEGORIAS.map((c) => ({ id: c.id, nome: c.nome, cor: c.cor }))]} /></div>
          {lista.length === 0 ? <p class="cinza pad">Nada com esses filtros.</p> : [...grupos.entries()].map(([x, ls]) => (
            <div>
              <div class="grupo-topo pad-x"><span>{x === h ? 'Hoje' : dataCurta(x)}</span></div>
              {ls.map((l) => <LinhaLanc l={l} />)}
            </div>
          ))}
        </div>}
      </section>

      {pc.total > 0 ? <section class="cartao">
        <h3 class="titulo-bloco">Por categoria</h3>
        <div class="rosca-wrap">
          <Rosca total={pc.total} fatias={pc.itens.map((i) => ({ id: i.categoria, nome: cat(i.categoria).nome, valor: i.valor, cor: cat(i.categoria).cor }))} onFatia={abrirCategoria} />
          <div class="legenda">
            {pc.itens.map((i) => (
              <button class="linha-lista clicavel compacta" onClick={() => abrirCategoria(i.categoria)}>
                <IconeCategoria id={i.categoria} tam={30} />
                <span class="ll-meio"><strong>{cat(i.categoria).nome}</strong><small>{pct(i.pct * 100)}</small></span>
                <span class="ll-valor"><V v={i.valor} /></span>
              </button>
            ))}
          </div>
        </div>
      </section> : <Vazio emoji="📊" frase="Sem gastos neste mês." />}

      {seis.some((s) => s.valor > 0) && <section class="cartao"><h3 class="titulo-bloco">Últimos 6 meses</h3><Barras dados={seis} destaque={M} /></section>}

      {frases.length > 0 && <section class="cartao">
        <h3 class="titulo-bloco">O que os números dizem</h3>
        {frases.slice(0, 6).map((f) => <div class="frase"><strong>{f.t}</strong><p>{f.x}</p></div>)}
      </section>}

      {lugares.length > 0 && <section class="cartao">
        <h3 class="titulo-bloco">Onde mais gastei</h3>
        {lugares.map((l) => <div class="linha-lista compacta"><span class="ll-meio"><strong>{limparDescricao(l.nome)}</strong><small>{l.vezes}x</small></span><span class="ll-valor"><V v={l.total} /></span></div>)}
      </section>}

      <section class="cartao">
        <h3 class="titulo-bloco">Reserva</h3>
        <div class="numero-medio reserva-txt"><V v={reserva} /></div>
        <small class="cinza">Marco de <V v={d.metodo.reserva.marco} /></small>
        <Barra v={d.metodo.reserva.marco ? reserva / d.metodo.reserva.marco : 0} cor="var(--reserva)" />
        <small class="cinza">Meta de <V v={d.metodo.reserva.meta} /></small>
        <Barra v={d.metodo.reserva.meta ? reserva / d.metodo.reserva.meta : 0} cor="var(--reserva)" />
      </section>

      {proj.some((x) => x.renda > 0) && <section class="cartao">
        <h3 class="titulo-bloco">Projeção dos próximos 12 meses</h3>
        <p class="pequeno cinza">Toque no gráfico para ver cada mês.</p>
        <AreaEmpilhada rotulos={proj.map((x) => mesCurto(x.M))} series={[
          { nome: 'Contas', cor: CORES_CAIXINHA.contas, valores: proj.map((x) => r2(Math.min(x.contas, x.renda + x.extras))) },
          { nome: 'Minhas coisas', cor: CORES_CAIXINHA.minhas, valores: proj.map((x) => x.minhas) },
          { nome: 'Reserva', cor: CORES_CAIXINHA.reserva, valores: proj.map((x) => x.reserva) },
          { nome: 'Desejos', cor: CORES_CAIXINHA.desejos, valores: proj.map((x) => x.desejos) },
        ]} />
        <div class="legenda-linha">{Object.entries({ Contas: CORES_CAIXINHA.contas, 'Minhas coisas': CORES_CAIXINHA.minhas, Reserva: CORES_CAIXINHA.reserva, Desejos: CORES_CAIXINHA.desejos }).map(([n, c]) => <span><i class="bolinha" style={{ background: c }} />{n}</span>)}</div>
      </section>}
    </div>
  );
}
