import { useState } from 'preact/hooks';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-preact';
import { useDados, hoje } from '../store';
import { V, Chips, Barra, Sheet, Campo, InputDinheiro, Segmentos, emit, navegar, Vazio, toast } from '../ui/base';
import { Barras } from '../ui/graficos';
import { editar } from './cadastros';
import { LinhaLanc, PagarSheet } from './Contas';
import { preverValor } from '../acoes';
import { fatura, faturaAberta, faturasEmAberto, partesDaFatura, limiteDoCartao, tetoDoCartao, verificarGasto, nomeConta, type Conta } from '../lib/motor';
import { addMeses } from '../lib/calendario';
import { dataCurta, mesCurto, nomeMesAno } from '../lib/formato';
import type { Cartao as TCartao, YM } from '../lib/tipos';

export function Cartao({ params }: { params: URLSearchParams }) {
  const d = useDados();
  const h = hoje();
  const [id, setId] = useState(params.get('id') ?? d.metodo.cartaoDoMetodoId ?? d.cartoes[0]?.id);
  const c = d.cartoes.find((x) => x.id === id) ?? d.cartoes[0];
  if (!c) return (
    <div class="tela">
      <header class="topo"><h1>Cartão</h1></header>
      <Vazio emoji="💳" frase="Nenhum cartão de crédito cadastrado.">
        <button class="btn primario" onClick={() => editar('cartoes')}>Adicionar cartão</button>
      </Vazio>
    </div>
  );
  return <TelaCartao key={c.id} c={c} inicial={params.get('fatura') ?? undefined} trocar={d.cartoes.length > 1 ? setId : undefined} />;
}

function TelaCartao({ c, inicial, trocar }: { c: TCartao; inicial?: YM; trocar?: (id: string) => void }) {
  const d = useDados();
  const h = hoje();
  const Fa = faturaAberta(c, h);
  const fechada = faturasEmAberto(d, c, h).find((x) => x.F < Fa);
  const [F, setF] = useState<YM>(inicial ?? fechada?.F ?? Fa);
  const [pagar, setPagar] = useState<Conta | null>(null);
  const [real, setReal] = useState<Conta | null>(null);
  const [sim, setSim] = useState(false);
  const lim = limiteDoCartao(d, c, h);
  const t = tetoDoCartao(d, h);
  const doMetodo = t?.cartao.id === c.id;
  const f = fatura(d, c, F);
  const estado = F > Fa ? 'futura' : F === Fa ? 'aberta' : f.paga ? 'paga' : 'fechada';
  const conta: Conta = { chave: `fatura:${c.id}@${F}`, nome: `Fatura ${c.nome}`, valor: f.paga ? f.pagamento!.valor : f.valor, vencimento: f.vencimento, status: f.paga ? 'pago' : 'previsto', tipo: 'saida', contaId: c.bancoId, variavel: true, cartao: c, F, item: f.pagamento };
  const teto = doMetodo ? t!.teto : 0;
  const meses = Array.from({ length: 15 }, (_, i) => partesDaFatura(d, c, addMeses(Fa, i - 3), h)).filter((x) => x.valor > 0 && !x.paga && (x.F <= addMeses(Fa, 5) || x.comprado > 0));
  const prox = Array.from({ length: 6 }, (_, i) => addMeses(Fa, i)).map((m) => ({ id: m, rot: mesCurto(m), valor: fatura(d, c, m).valor }));
  const verFatura = (m: YM) => { setF(m); setTimeout(() => document.getElementById('fatura')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30); };
  const aberta = meses.find((x) => x.F === Fa);
  const itens = [...f.itens].sort((a, b) => b.data.localeCompare(a.data));
  const nomeEstado = { futura: 'Ainda não abriu', aberta: `Aberta, fecha dia ${c.diaFechamento}`, fechada: 'Fechada, falta pagar', paga: 'Paga' }[estado];

  return (
    <div class="tela">
      <header class="topo"><h1>Cartão</h1><button class="link" onClick={() => editar('cartoes', c)}>Editar</button></header>
      {trocar && <Chips rolar valor={c.id} onValor={trocar} opcoes={d.cartoes.map((x) => ({ id: x.id, nome: x.nome }))} />}

      <section>
        <span class="rotulo">Devo no cartão</span>
        <div class="numero-grande"><V v={lim.usado} /></div>
        <Barra v={c.limite ? lim.usado / c.limite : 0} cor="var(--minhas)" />
        <button class="limites" onClick={() => editar('cartoes', c)}>
          <span><small>Limite total</small><strong><V v={c.limite} /></strong></span>
          <span><small>Limite livre</small><strong><V v={lim.livre} /></strong></span>
        </button>
        {teto > 0 && aberta && <button class="linha-lista clicavel compacta teto-linha" onClick={() => navegar('/ajustes/metodo')}>
          <span class="ll-meio"><strong>{aberta.valor > teto ? `Passou do teto em ${mesCurto(Fa)}` : `Ainda cabe em ${mesCurto(Fa)}`}</strong><small>teto <V v={teto} /></small></span>
          <span class={'ll-valor' + (aberta.valor > teto ? ' nao-txt' : '')}><V v={Math.abs(teto - aberta.valor)} /></span><ChevronRight size={18} class="cinza" /></button>}
      </section>

      <div class="linha-botoes">
        <button class="btn primario" onClick={() => emit('lancar', { tipo: 'saida', contaId: c.id })}><Plus size={18} /> Nova compra</button>
        <button class="btn secundario" onClick={() => setSim(true)}>Cabe mais uma?</button>
      </div>

      {meses.length > 0 && <section class="cartao sem-pad">
        <h3 class="titulo-bloco pad">Quanto devo em cada mês</h3>
        {meses.map((x) => <button class={'linha-lista clicavel' + (x.F === F ? ' escolhida' : '')} onClick={() => verFatura(x.F)}>
          <span class="ll-meio"><strong>{nomeMesAno(x.F)}</strong><small>{x.aCair > 0 ? <><V v={x.aCair} /> ainda por vir</> : 'já comprado'}</small></span>
          <span class={'ll-valor' + (teto && x.valor > teto ? ' nao-txt' : '')}><V v={x.valor} /></span><ChevronRight size={18} class="cinza" /></button>)}
        <div class="pad"><Barras dados={prox} destaque={Fa} teto={teto || undefined} cor="var(--minhas)" /></div>
      </section>}

      {fechada && <Segmentos opcoes={[{ id: fechada.F, nome: `Para pagar (${mesCurto(fechada.F)})` }, { id: Fa, nome: `Em aberto (${mesCurto(Fa)})` }]} valor={F} onValor={setF} />}

      <section class="cartao sem-pad" id="fatura">
        <div class="seletor-mes pad">
          <button class="icone-btn" aria-label="Fatura anterior" onClick={() => setF(addMeses(F, -1))}><ChevronLeft size={22} /></button>
          <div class="seletor-mes-nome"><strong>Fatura de {nomeMesAno(F)}</strong><small class="cinza">{nomeEstado} · {c.debitoAutomatico && !f.paga ? 'débito automático' : 'vence'} {dataCurta(f.vencimento)}</small></div>
          <button class="icone-btn" aria-label="Próxima fatura" disabled={F >= addMeses(Fa, 24)} onClick={() => setF(addMeses(F, 1))}><ChevronRight size={22} /></button>
        </div>
        <div class="pad centro">
          <div class="numero-medio"><V v={conta.valor} /></div>
          {f.real && !f.paga && <small class="cinza">Valor informado do app do banco. Pelos lançamentos daria <V v={f.calculado} />.</small>}
          {f.paga && f.pagamento && <small class="ok-txt">Paga em {dataCurta(f.pagamento.data)} pelo {nomeConta(d, f.pagamento.contaId)}</small>}
        </div>
        {!f.paga && estado !== 'futura' && <div class="linha-botoes pad">
          {estado === 'fechada' && conta.valor > 0 && <button class="btn primario" onClick={() => setPagar(conta)}>Paguei</button>}
          <button class="btn secundario" onClick={() => setReal(conta)}>Corrigir valor</button>
        </div>}
        {itens.length === 0 ? <p class="cinza pad">Nada nesta fatura ainda.</p> : itens.map((l) => <LinhaLanc l={l} />)}
      </section>

      <PagarSheet conta={pagar} onFechar={() => setPagar(null)} />
      <ValorReal conta={real} onFechar={() => setReal(null)} />
      <Simulador aberto={sim} onFechar={() => setSim(false)} cartao={c} doMetodo={doMetodo} />
    </div>
  );
}

function ValorReal({ conta, onFechar }: { conta: Conta | null; onFechar: () => void }) {
  const [v, setV] = useState(0);
  const [ultimo, setUltimo] = useState<Conta | null>(null);
  if (conta !== ultimo) { setUltimo(conta); if (conta) setV(conta.valor); }
  if (!conta) return null;
  return (
    <Sheet aberto onFechar={onFechar} titulo="Valor da fatura no app do banco"
      rodape={<button class="btn primario largo" onClick={() => { preverValor(conta, v); toast('Valor da fatura salvo'); onFechar(); }}>Usar este valor</button>}>
      <div class="form">
        <InputDinheiro valor={v} onValor={setV} grande rotulo="Valor da fatura" />
        <p class="pequeno cinza">O app passa a usar este valor nas contas do mês e no saldo previsto. As compras lançadas continuam no extrato.</p>
      </div>
    </Sheet>
  );
}

function Simulador({ aberto, onFechar, cartao, doMetodo }: { aberto: boolean; onFechar: () => void; cartao: TCartao; doMetodo: boolean }) {
  const d = useDados();
  const [valor, setValor] = useState(0);
  const [parcelas, setParcelas] = useState(1);
  const [juros, setJuros] = useState<'nao' | 'sim'>('nao');
  const v = valor > 0 ? verificarGasto(d, hoje(), { forma: 'credito', valor, parcelas, temJuros: juros === 'sim' }) : null;
  return (
    <Sheet aberto={aberto} onFechar={onFechar} titulo="Cabe mais uma compra?"
      rodape={v?.ok ? <button class="btn primario largo" onClick={() => { onFechar(); emit('lancar', { tipo: 'saida', contaId: cartao.id, valor }); }}>Comprei, lançar</button> : undefined}>
      <div class="form">
        <InputDinheiro valor={valor || undefined} onValor={setValor} grande autoFocus rotulo="Valor da compra" />
        <Campo rotulo="Em quantas vezes"><input type="number" inputMode="numeric" min={1} max={24} value={parcelas} onInput={(e) => setParcelas(Math.max(1, Math.min(24, Number((e.target as HTMLInputElement).value) || 1)))} /></Campo>
        {parcelas > 1 && <Campo rotulo="Tem juros?"><Segmentos opcoes={[{ id: 'nao', nome: 'Sem juros' }, { id: 'sim', nome: 'Com juros' }]} valor={juros} onValor={setJuros} /></Campo>}
        {!doMetodo && <p class="pequeno cinza">A conta usa o cartão do método ({d.cartoes.find((x) => x.id === d.metodo.cartaoDoMetodoId)?.nome ?? '—'}).</p>}
        {v && <div class={'resposta ' + v.nivel} aria-live="polite"><strong>{v.titulo}</strong><p>{v.frase}</p></div>}
      </div>
    </Sheet>
  );
}
