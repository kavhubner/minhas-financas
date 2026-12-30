import { useState } from 'preact/hooks';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-preact';
import { useDados, hoje } from '../store';
import { V, Chips, Barra, Sheet, Campo, InputDinheiro, Segmentos, emit, Vazio, toast } from '../ui/base';
import { Barras } from '../ui/graficos';
import { editar } from './cadastros';
import { LinhaLanc, PagarSheet } from './Contas';
import { preverValor } from '../acoes';
import { fatura, faturaAberta, faturasEmAberto, limiteDoCartao, tetoDoCartao, verificarGasto, nomeConta, type Conta } from '../lib/motor';
import { addMeses } from '../lib/calendario';
import { dataCurta, mesCurto, nomeMesAno } from '../lib/formato';
import type { Cartao as TCartao, YM } from '../lib/tipos';

export function Cartao() {
  const d = useDados();
  const h = hoje();
  const [id, setId] = useState(d.metodo.cartaoDoMetodoId ?? d.cartoes[0]?.id);
  const c = d.cartoes.find((x) => x.id === id) ?? d.cartoes[0];
  if (!c) return (
    <div class="tela">
      <header class="topo"><h1>Cartão</h1></header>
      <Vazio emoji="💳" frase="Nenhum cartão de crédito cadastrado.">
        <button class="btn primario" onClick={() => editar('cartoes')}>Adicionar cartão</button>
      </Vazio>
    </div>
  );
  return <TelaCartao key={c.id} c={c} trocar={d.cartoes.length > 1 ? setId : undefined} />;
}

function TelaCartao({ c, trocar }: { c: TCartao; trocar?: (id: string) => void }) {
  const d = useDados();
  const h = hoje();
  const Fa = faturaAberta(c, h);
  const fechada = faturasEmAberto(d, c, h).find((x) => x.F < Fa);
  const [F, setF] = useState<YM>(fechada?.F ?? Fa);
  const [pagar, setPagar] = useState<Conta | null>(null);
  const [real, setReal] = useState<Conta | null>(null);
  const [sim, setSim] = useState(false);
  const lim = limiteDoCartao(d, c, h);
  const t = tetoDoCartao(d, h);
  const doMetodo = t?.cartao.id === c.id;
  const espaco = doMetodo && t!.espaco != null ? Math.max(0, Math.min(t!.espaco!, lim.livre)) : lim.livre;
  const f = fatura(d, c, F);
  const estado = F > Fa ? 'futura' : F === Fa ? 'aberta' : f.paga ? 'paga' : 'fechada';
  const conta: Conta = { chave: `fatura:${c.id}@${F}`, nome: `Fatura ${c.nome}`, valor: f.paga ? f.pagamento!.valor : f.valor, vencimento: f.vencimento, status: f.paga ? 'pago' : 'previsto', tipo: 'saida', contaId: c.bancoId, variavel: true, cartao: c, F, item: f.pagamento };
  const prox = Array.from({ length: 6 }, (_, i) => addMeses(Fa, i)).map((m) => ({ id: m, rot: mesCurto(m), valor: fatura(d, c, m).valor }));
  const itens = [...f.itens].sort((a, b) => b.data.localeCompare(a.data));
  const nomeEstado = { futura: 'Ainda não abriu', aberta: `Aberta, fecha dia ${c.diaFechamento}`, fechada: 'Fechada, falta pagar', paga: 'Paga' }[estado];

  return (
    <div class="tela">
      <header class="topo"><h1>Cartão</h1><button class="link" onClick={() => editar('cartoes', c)}>Editar</button></header>
      {trocar && <Chips rolar valor={c.id} onValor={trocar} opcoes={d.cartoes.map((x) => ({ id: x.id, nome: x.nome }))} />}

      <section>
        <span class="rotulo">{doMetodo && t!.teto ? `Ainda pode gastar na fatura de ${nomeMesAno(Fa).split(' ')[0]}` : 'Limite livre'}</span>
        <div class={'numero-grande' + (espaco <= 0 ? ' nao-txt' : '')}><V v={espaco} /></div>
        {doMetodo && t!.teto ? <>
          <Barra v={t!.teto ? (t!.fixo + t!.compras) / t!.teto : 0} cor={espaco <= 0 ? 'var(--nao)' : 'var(--minhas)'} />
          <p class="pequeno cinza">Teto do método <V v={t!.teto} />: <V v={t!.fixo} /> de assinaturas e parcelas + <V v={t!.compras} /> de compras nesta fatura.</p>
          {t!.travado && <p class="pequeno atencao-txt">Assinaturas e parcelas já ocupam o teto inteiro desta fatura.</p>}
        </> : null}
        <p class="pequeno cinza">Limite do banco: <V v={lim.livre} /> livres de <V v={c.limite} /> · paga pelo {nomeConta(d, c.bancoId)}</p>
      </section>

      <div class="linha-botoes">
        <button class="btn primario" onClick={() => emit('lancar', { tipo: 'saida', contaId: c.id })}><Plus size={18} /> Nova compra</button>
        <button class="btn secundario" onClick={() => setSim(true)}>Cabe mais uma?</button>
      </div>

      {fechada && <Segmentos opcoes={[{ id: fechada.F, nome: `Para pagar (${mesCurto(fechada.F)})` }, { id: Fa, nome: `Em aberto (${mesCurto(Fa)})` }]} valor={F} onValor={setF} />}

      <section class="cartao sem-pad">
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
          {estado === 'fechada' && conta.valor > 0 && <button class="btn primario" onClick={() => setPagar(conta)}>Paguei esta fatura</button>}
          <button class="btn secundario" onClick={() => setReal(conta)}>O banco mostra outro valor</button>
        </div>}
        {itens.length === 0 ? <p class="cinza pad">Nada nesta fatura ainda.</p> : itens.map((l) => <LinhaLanc l={l} />)}
      </section>

      {prox.some((p) => p.valor > 0) && <section class="cartao">
        <h3 class="titulo-bloco">Próximas faturas</h3>
        <p class="pequeno cinza">O que já está comprometido com parcelas e assinaturas.</p>
        <Barras dados={prox} destaque={Fa} teto={doMetodo ? t!.teto || undefined : undefined} cor="var(--minhas)" />
      </section>}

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
