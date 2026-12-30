import { useState } from 'preact/hooks';
import { Search, X, SlidersHorizontal } from 'lucide-preact';
import { useDados, hoje } from '../store';
import { V, SeletorMes, Chips, Segmentos, Campo, Vazio, navegar, emit } from '../ui/base';
import { LinhaLanc } from './Contas';
import { bancosDe, efeito, mesDoGasto, previstosDoMes, itensDaFatura, type Item, saldoBanco, saldoPrevisto, tipoConta, vales } from '../lib/motor';
import { addMeses, ymDe, addDias } from '../lib/calendario';
import { dataCurta, r2 } from '../lib/formato';
import { CATEGORIAS } from '../lib/categorias';
import type { Lancamento, YM } from '../lib/tipos';

type Sentido = 'tudo' | 'entrou' | 'saiu';

/** O extrato geral: todos os bancos, cartão e vales numa lista só, como no app do banco. */
export function Extrato({ params }: { params: URLSearchParams }) {
  const d = useDados();
  const h = hoje();
  const [M, setM] = useState<YM>(params.get('mes') ?? ymDe(h));
  const [conta, setConta] = useState(params.get('conta') ?? 'todas');
  const [sentido, setSentido] = useState<Sentido>('tudo');
  const [categoria, setCategoria] = useState(params.get('cat') ?? 'todas');
  const [busca, setBusca] = useState('');
  const [filtros, setFiltros] = useState(!!params.get('cat'));

  const banco = d.bancos.find((b) => b.id === conta);
  const q = busca.toLowerCase().trim();
  // meses à frente: o cartão entra pelo pagamento da fatura, como em Contas, com as parcelas listadas embaixo
  const porFatura = M > ymDe(h) && conta === 'todas' && !q && categoria === 'todas';
  const ehFatura = (l: Item) => !!l.virtual && !!l.faturaPaga;
  const val = (l: Item) => {
    if (banco) return efeito(l, banco.id);
    if (ehFatura(l) && porFatura) return -l.valor;
    if (l.tipo === 'transferencia') return 0; // só trocou de lugar
    return l.tipo === 'entrada' ? l.valor : -l.valor;
  };
  // vindo dos Insights, as contas de todo mês seguem o mês delas, para o total bater
  const mesDe = (l: Lancamento) => (params.get('gastos') && categoria !== 'todas' && l.tipo === 'saida' ? mesDoGasto(l) : ymDe(l.data));
  const fimM = addDias(addMeses(M, 1) + '-01', -1);
  const futuro = M > ymDe(h), agora = M === ymDe(h);
  const lancados = d.lancamentos.filter((l) => l.status === 'pago' && mesDe(l) === M);
  const daConta = [...lancados, ...(M >= ymDe(h) && !params.get('gastos') ? previstosDoMes(d, h, M) : [])].filter((l: Item) => (porFatura ? tipoConta(d, l.contaId) !== 'cartao' : true) && (
    conta === 'todas' ? tipoConta(d, l.contaId) !== 'vale' : conta === 'vales' ? tipoConta(d, l.contaId) === 'vale' : l.contaId === conta || l.paraId === conta)
    && !(banco && l.data <= banco.inicioEm));
  const todos = daConta
    .filter((l) => sentido === 'tudo' || (sentido === 'entrou' ? val(l) > 0 : val(l) < 0))
    .filter((l) => categoria === 'todas' || l.categoria === categoria)
    .filter((l) => !q || `${l.descricao} ${l.local ?? ''} ${l.bruto ?? ''}`.toLowerCase().includes(q))
    .sort((a, b) => futuro ? a.data.localeCompare(b.data) : b.data.localeCompare(a.data) || (b.criadoEm ?? '').localeCompare(a.criadoEm ?? ''));
  const vaiCair = agora ? todos.filter((l) => l.status === 'previsto' || l.data > h).sort((a, b) => a.data.localeCompare(b.data)) : [];
  const lista = agora ? todos.filter((l) => !vaiCair.includes(l)) : todos;
  const dias = new Map<string, Item[]>();
  lista.forEach((l) => dias.set(l.data, [...(dias.get(l.data) ?? []), l]));
  const semAjuste = (l: Lancamento) => banco || l.categoria !== 'ajuste';
  const entrou = r2(lista.filter(semAjuste).reduce((a, l) => a + Math.max(0, val(l)), 0));
  const saiu = r2(lista.filter(semAjuste).reduce((a, l) => a - Math.min(0, val(l)), 0));
  const filtrado = sentido !== 'tudo' || categoria !== 'todas' || !!q;
  const opcoes = [
    { id: 'todas', nome: 'Todas' }, ...bancosDe(d).map((b) => ({ id: b.id, nome: b.nome, cor: b.cor })),
    ...d.cartoes.map((c) => ({ id: c.id, nome: c.nome, cor: '#7C3AED' })),
    ...(vales(d).length ? [{ id: 'vales', nome: 'Vales', cor: '#A16207' }] : []),
  ];

  return (
    <div class="tela">
      <header class="topo"><h1>Extrato</h1><button class="link" onClick={() => navegar('/atualizar')}>Atualizar</button></header>
      <SeletorMes mes={M} onMes={setM} max={addMeses(ymDe(h), 12)} />
      <Chips rolar valor={conta} onValor={setConta} opcoes={opcoes} />

      <section class="cartao resumo-extrato">
        <div><span class="rotulo">{futuro ? 'Vai entrar' : 'Entrou'}</span><strong class="ok-txt"><V v={entrou} /></strong></div>
        <div><span class="rotulo">{futuro ? 'Vai sair' : 'Saiu'}</span><strong><V v={saiu} /></strong></div>
        {banco && !filtrado ? <div><span class="rotulo">{futuro ? 'Saldo previsto' : M < ymDe(h) ? 'Saldo no fim' : 'Saldo hoje'}</span><strong><V v={futuro ? saldoPrevisto(d, banco, h, fimM) : saldoBanco(d, banco, M < ymDe(h) ? addDias(addMeses(M, 1) + '-01', -1) : undefined)} /></strong></div>
          : <div><span class="rotulo">Diferença</span><strong class={entrou - saiu < 0 ? 'nao-txt' : ''}><V v={entrou - saiu} /></strong></div>}
      </section>

      <div class="linha-busca">
        <div class="busca"><Search size={18} /><input placeholder="Buscar: Uber, farmácia, João..." aria-label="Buscar no extrato" value={busca} onInput={(e) => setBusca((e.target as HTMLInputElement).value)} />
          {busca && <button class="icone-btn" aria-label="Limpar busca" onClick={() => setBusca('')}><X size={18} /></button>}</div>
        <button class={'icone-btn filtro' + (filtros ? ' on' : '')} aria-label="Filtros" aria-expanded={filtros} onClick={() => setFiltros(!filtros)}><SlidersHorizontal size={20} /></button>
      </div>
      {filtros && <div class="cartao form">
        <Segmentos opcoes={[{ id: 'tudo', nome: 'Tudo' }, { id: 'entrou', nome: 'Entrou' }, { id: 'saiu', nome: 'Saiu' }]} valor={sentido} onValor={setSentido} />
        <Campo rotulo="Categoria"><select value={categoria} onChange={(e) => setCategoria((e.target as HTMLSelectElement).value)}><option value="todas">Todas as categorias</option>{CATEGORIAS.map((c) => <option value={c.id}>{c.nome}</option>)}</select></Campo>
        {filtrado && <button class="link" onClick={() => { setSentido('tudo'); setCategoria('todas'); setBusca(''); }}>Limpar filtros</button>}
      </div>}

      {vaiCair.length > 0 && <section class="grupo-dia">
        <div class="grupo-topo"><span>Ainda vai cair</span></div>
        <div class="cartao sem-pad">{vaiCair.map((l) => <LinhaLanc key={l.id} l={l} conta={banco?.id} />)}</div>
      </section>}
      {todos.length === 0 && <Vazio emoji="🧾" frase={filtrado ? 'Nada com esses filtros.' : 'Nada lançado neste mês.'}>{!filtrado && <button class="btn secundario" onClick={() => emit('lancar')}>Lançar</button>}</Vazio>}
      {[...dias.entries()].map(([dia, ls]) => {
        const s = r2(ls.reduce((a, l) => a + val(l), 0));
        return (
          <section class="grupo-dia" key={dia}>
            <div class="grupo-topo"><span>{dia === h ? 'Hoje' : dia === addDias(h, -1) ? 'Ontem' : dataCurta(dia)}</span>
              <span class="cinza">{banco && !filtrado ? <>saldo <V v={futuro ? saldoPrevisto(d, banco, h, dia) : saldoBanco(d, banco, dia)} /></> : s !== 0 ? <V v={Math.abs(s)} sinal={s > 0 ? '+' : '−'} /> : null}</span></div>
            <div class="cartao sem-pad">{ls.map((l) => porFatura && ehFatura(l) ? <><LinhaLanc key={l.id} l={l} semData conta={l.contaId} /><NaFatura l={l} /></> : <LinhaLanc key={l.id} l={l} semData conta={banco?.id} />)}</div>
          </section>
        );
      })}
    </div>
  );
}

/** O que forma a fatura: parcelas e assinaturas uma a uma, e o resto somado. */
function NaFatura({ l }: { l: Item }) {
  const d = useDados();
  const c = d.cartoes.find((x) => x.id === l.paraId);
  if (!c || !l.faturaPaga) return null;
  const itens = itensDaFatura(d, c, l.faturaPaga);
  const fixos = itens.filter((x) => x.parcela || x.recorrenciaId), outros = itens.filter((x) => !x.parcela && !x.recorrenciaId);
  const soma = r2(outros.reduce((a, x) => a + (x.tipo === 'entrada' ? -x.valor : x.valor), 0));
  const linha = (nome: string, v: number, abrir: () => void) => <button class="na-fatura" onClick={abrir}><span>{nome}</span><span><V v={v} /></span></button>;
  return <div class="na-fatura-lista">
    {fixos.map((x) => linha(x.descricao, x.valor, () => emit(x.virtual || x.status === 'previsto' ? 'previsto' : 'lancar', x.virtual || x.status === 'previsto' ? x : { mov: x })))}
    {outros.length > 0 && linha(`Outras compras (${outros.length})`, soma, () => navegar(`/cartao?fatura=${l.faturaPaga}&id=${c.id}`))}
  </div>;
}
