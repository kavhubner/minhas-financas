import { useState } from 'preact/hooks';
import { ChevronDown, ChevronRight, Plus } from 'lucide-preact';
import { useDados, hoje } from '../store';
import { V, SeletorMes, Segmentos, Sheet, Campo, InputDinheiro, Chips, Anel, Barra, emit, navegar, toast, useOn } from '../ui/base';
import { IconeCategoria } from '../ui/icones';
import { editar } from './cadastros';
import { pagarConta, desfazerPagamento, pularConta, preverValor } from '../acoes';
import {
  bancosDe, contasDoMes, contasPendentes, tipoConta, nomeConta, infoParcelada, numeroParcela, type Conta, type Item,
} from '../lib/motor';
import { addMeses, diffDias, mesAtual } from '../lib/calendario';
import { ddmm, dataCurta, mesCurto, nomeMesAno, pct } from '../lib/formato';
import { cat, corAssinatura } from '../lib/categorias';
import type { Dados, Recorrencia, YM } from '../lib/tipos';

type Aba = 'pagar' | 'fixos';
export function Contas({ params }: { params: URLSearchParams }) {
  const h = hoje();
  const [M, setM] = useState<YM>(params.get('mes') ?? mesAtual(h));
  const [aba, setAba] = useState<Aba>(params.get('aba') === 'fixos' ? 'fixos' : 'pagar');
  return (
    <div class="tela">
      <header class="topo"><h1>Contas</h1></header>
      <Segmentos opcoes={[{ id: 'pagar', nome: 'A pagar' }, { id: 'fixos', nome: 'Todo mês' }]} valor={aba} onValor={setAba} />
      {aba === 'pagar' && <>
        <SeletorMes mes={M} onMes={setM} max={addMeses(mesAtual(h), 12)} />
        <DoMes M={M} />
      </>}
      {aba === 'fixos' && <Fixos />}
    </div>
  );
}

/* ---------- A pagar: uma lista só, em ordem de vencimento ---------- */

const prazo = (h: string, venc: string) => {
  const n = diffDias(h, venc);
  if (n < -1) return `venceu há ${-n} dias`;
  return n === -1 ? 'venceu ontem' : n === 0 ? 'vence hoje' : n === 1 ? 'vence amanhã' : `em ${n} dias`;
};
export const comoPaga = (d: Dados, c: Conta) => {
  const banco = nomeConta(d, c.contaId);
  if (c.cartao?.debitoAutomatico || /autom/i.test(c.recorrencia?.forma ?? '')) return `automático, ${banco}`;
  return c.recorrencia?.forma ? `${c.recorrencia.forma}, ${banco}` : banco;
};

/** Uma conta: data à esquerda, o que é no meio, valor e botão à direita. */
export function LinhaConta({ c, onPagar, onAbrir }: { c: Conta; onPagar: (c: Conta) => void; onAbrir?: (c: Conta) => void }) {
  const d = useDados();
  const h = hoje();
  const n = diffDias(h, c.vencimento), pago = c.status === 'pago';
  const data = pago && c.item ? c.item.data : c.vencimento;
  const tom = pago ? ' pago' : n < 0 ? ' atrasada' : n <= 3 ? ' perto' : '';
  return (
    <div class={'conta' + tom}>
      <span class="data-bloco" aria-hidden="true"><b>{Number(data.slice(8, 10))}</b><small>{mesCurto(data.slice(0, 7))}</small></span>
      <button class="conta-meio" onClick={() => onAbrir?.(c)}>
        <strong>{c.nome}</strong>
        <small class="conta-prazo">{pago ? `${c.tipo === 'entrada' ? 'recebido' : 'pago'} em ${ddmm(data)}` : c.status === 'pulado' ? 'não tem neste mês' : prazo(h, c.vencimento)}</small>
        {!pago && <small>{comoPaga(d, c)}</small>}
      </button>
      <span class="conta-fim">
        <strong><V v={c.valor} sinal={c.tipo === 'entrada' ? '+' : undefined} /></strong>
        {pago ? <button class="mini-btn discreto" onClick={() => desfazerPagamento(c)}>Desfazer</button>
          : c.status === 'previsto' ? <button class="mini-btn" onClick={() => onPagar(c)}>{c.tipo === 'entrada' ? 'Recebi' : 'Paguei'}</button> : <button class="mini-btn discreto" onClick={() => desfazerPagamento(c)}>Voltar</button>}
      </span>
    </div>
  );
}

function DoMes({ M }: { M: YM }) {
  const d = useDados();
  const h = hoje();
  const atual = M === mesAtual(h);
  const doMes = contasDoMes(d, M, h);
  const antigas = atual ? contasPendentes(d, h).filter((c) => !doMes.some((x) => x.chave === c.chave)) : [];
  const contas = [...antigas, ...doMes];
  const [pagar, setPagar] = useState<Conta | null>(null);
  const [menu, setMenu] = useState<Conta | null>(null);
  const [verPagas, setVerPagas] = useState(false);
  const saidas = contas.filter((c) => c.tipo === 'saida' && c.status !== 'pulado');
  const pendentes = saidas.filter((c) => c.status === 'previsto').sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const pagas = contas.filter((c) => c.status === 'pago');
  const puladas = contas.filter((c) => c.status === 'pulado');
  const aReceber = contas.filter((c) => c.tipo === 'entrada' && c.status === 'previsto');
  const soma = (xs: Conta[]) => xs.reduce((a, c) => a + c.valor, 0);
  const nPagas = saidas.length - pendentes.length;
  const dias = (c: Conta) => diffDias(h, c.vencimento);
  const grupos = [
    { t: 'Atrasadas', cls: 'nao-txt', xs: pendentes.filter((c) => dias(c) < 0) },
    { t: 'Próximos 7 dias', xs: pendentes.filter((c) => dias(c) >= 0 && dias(c) <= 7) },
    { t: 'Mais para a frente', xs: pendentes.filter((c) => dias(c) > 7) },
    { t: 'Para receber', cls: 'ok-txt', xs: aReceber },
  ].filter((g) => g.xs.length);

  return (
    <div class="pilha">
      <section class="cartao">
        <span class="rotulo">Falta pagar</span>
        <div class="numero-grande"><V v={soma(pendentes)} /></div>
        <Barra v={saidas.length ? nPagas / saidas.length : 0}  />
        <p class="pequeno cinza">{saidas.length === 0 ? 'Nenhuma conta neste mês.' : pendentes.length === 0 ? 'Tudo pago neste mês. 🎉' : `${nPagas} de ${saidas.length} contas pagas`}</p>
      </section>

      {grupos.map((g) => (
        <section class="cartao sem-pad" aria-label={g.t}>
          <div class="destaque-topo pad"><h3 class={'titulo-bloco ' + (g.cls ?? '')}>{g.t}</h3><span class="cinza pequeno"><V v={soma(g.xs)} /></span></div>
          {g.xs.map((c) => <LinhaConta key={c.chave} c={c} onPagar={setPagar} onAbrir={setMenu} />)}
        </section>
      ))}

      {pagas.length + puladas.length > 0 && <section class="cartao sem-pad">
        <button class="recolhivel pad" aria-expanded={verPagas} onClick={() => setVerPagas(!verPagas)}>
          <h3 class="titulo-bloco">Já resolvidas ({pagas.length + puladas.length})</h3><ChevronDown size={20} style={{ transform: verPagas ? 'rotate(180deg)' : '' }} />
        </button>
        {verPagas && [...pagas, ...puladas].map((c) => <LinhaConta key={c.chave} c={c} onPagar={setPagar} onAbrir={(x) => x.status === 'pago' && x.item && emit('lancar', { mov: x.item })} />)}
      </section>}

      <button class="btn secundario" onClick={() => editar('recorrencias')}><Plus size={18} /> Nova conta de todo mês</button>

      <PagarSheet conta={pagar} onFechar={() => setPagar(null)} />
      <MenuConta conta={menu} onFechar={() => setMenu(null)} />
    </div>
  );
}

export function LinhaLanc({ l, semData, conta }: { l: Item; semData?: boolean; conta?: string }) {
  const d = useDados();
  const detalhe = [
    l.tipo !== 'transferencia' ? (l.categoria === 'ajuste' ? 'Ajuste' : cat(l.categoria).nome) : null,
    conta && conta === l.contaId && l.tipo !== 'transferencia' ? null : nomeConta(d, l.contaId) + (l.tipo === 'transferencia' && l.paraId ? ' → ' + nomeConta(d, l.paraId) : ''),
    l.status === 'previsto' || l.data > hoje() ? 'previsto' : null,
    l.local || null,
  ].filter(Boolean).join(' · ');
  // vendo uma conta só, a transferência entra ou sai dela
  const sentido = l.tipo === 'transferencia' && conta ? (l.paraId === conta ? 'entrada' : 'saida') : l.tipo;
  const entrada = sentido === 'entrada';
  return (
    <button class="linha-lista clicavel" onClick={() => l.faturaPaga && l.virtual ? navegar(`/cartao?fatura=${l.faturaPaga}&id=${l.paraId}`) : l.virtual || (l.status === 'previsto' && l.recorrenciaId) ? emit('previsto', l) : emit('lancar', { mov: l })}>
      <IconeCategoria id={l.categoria} transf={l.tipo === 'transferencia'} tam={36} />
      <span class="ll-meio"><strong>{l.descricao}</strong><small>{semData ? '' : dataCurta(l.data) + ' · '}{detalhe}</small></span>
      <span class={'ll-valor' + (entrada ? ' ok-txt' : sentido === 'transferencia' ? ' cinza' : '')}><V v={l.valor} sinal={entrada ? '+' : sentido === 'saida' ? '−' : undefined} /></span>
    </button>
  );
}

export function PagarSheet({ conta, onFechar }: { conta: Conta | null; onFechar: () => void }) {
  const d = useDados();
  const [valor, setValor] = useState(0);
  const [banco, setBanco] = useState('');
  const [data, setData] = useState(hoje());
  const [ultimo, setUltimo] = useState<Conta | null>(null);
  if (conta !== ultimo) { setUltimo(conta); if (conta) { setValor(conta.valor); setBanco(conta.contaId && tipoConta(d, conta.contaId) === 'banco' ? conta.contaId : d.bancos[0]?.id ?? ''); setData(hoje() < conta.vencimento ? hoje() : hoje()); } }
  if (!conta) return null;
  const entrada = conta.tipo === 'entrada';
  return (
    <Sheet aberto onFechar={onFechar} titulo={entrada ? `Recebi: ${conta.nome}` : `Paguei: ${conta.nome}`}
      rodape={<button class="btn primario largo" onClick={() => { if (!(valor > 0)) return toast('Digite o valor.'); pagarConta(conta, { valor, contaId: banco, data }); onFechar(); }}>{entrada ? 'Confirmar recebimento' : 'Confirmar pagamento'}</button>}>
      <div class="form">
        <InputDinheiro valor={valor} onValor={setValor} grande rotulo="Valor" />
        {conta.variavel && <p class="pequeno cinza centro">Confira o valor da conta deste mês.</p>}
        <Campo rotulo={entrada ? 'Entrou em' : conta.cartao ? 'Pago com o banco' : 'Pago com'}><Chips rolar opcoes={bancosDe(d).map((b) => ({ id: b.id, nome: b.nome, cor: b.cor }))} valor={banco} onValor={setBanco} /></Campo>
        <Campo rotulo="Data"><input type="date" value={data} onInput={(e) => setData((e.target as HTMLInputElement).value || hoje())} /></Campo>
      </div>
    </Sheet>
  );
}

/** Toque em algo previsto (extrato ou fatura): muda valor e data do mês, marca como pago, pula ou edita a conta fixa. */
export function EditorPrevisto() {
  const d = useDados();
  const [conta, setConta] = useState<Conta | null>(null);
  const [pagar, setPagar] = useState<Conta | null>(null);
  useOn('previsto', (l: Item) => setConta({
    chave: l.id, nome: l.descricao, valor: l.valor, vencimento: l.data, status: 'previsto', tipo: l.tipo === 'entrada' ? 'entrada' : 'saida', contaId: l.contaId,
    recorrencia: d.recorrencias.find((r) => r.id === l.recorrenciaId), item: l,
  }));
  return <>
    <MenuConta conta={conta} onFechar={() => setConta(null)} onPagar={conta && tipoConta(d, conta.contaId) === 'banco' ? () => { setPagar(conta); setConta(null); } : undefined} />
    <PagarSheet conta={pagar} onFechar={() => setPagar(null)} />
  </>;
}

function MenuConta({ conta, onFechar, onPagar }: { conta: Conta | null; onFechar: () => void; onPagar?: () => void }) {
  const [data, setData] = useState('');
  const [valor, setValor] = useState(0);
  const [ultimo, setUltimo] = useState<Conta | null>(null);
  if (conta !== ultimo) { setUltimo(conta); if (conta) { setValor(conta.valor); setData(conta.vencimento); } }
  if (!conta) return null;
  return (
    <Sheet aberto onFechar={onFechar} titulo={conta.nome}>
      <div class="form">
        {onPagar && <button class="btn primario" onClick={onPagar}>{conta.tipo === 'entrada' ? 'Recebi' : 'Paguei'}</button>}
        <Campo rotulo="Valor só deste mês"><InputDinheiro valor={valor} onValor={setValor} /></Campo>
        {!conta.cartao && <Campo rotulo="Data só deste mês"><input type="date" value={data} onInput={(e) => setData((e.target as HTMLInputElement).value)} /></Campo>}
        <button class="btn secundario" onClick={() => { preverValor(conta, valor, conta.cartao ? undefined : data || conta.vencimento); toast('Salvo só neste mês'); onFechar(); }}>Salvar só neste mês</button>
        {conta.recorrencia && <button class="btn secundario" onClick={() => { pularConta(conta); onFechar(); }}>Não tem neste mês (pular)</button>}
        {conta.recorrencia && <button class="link" onClick={() => { onFechar(); editar('recorrencias', conta.recorrencia); }}>Editar a conta fixa (todos os meses)</button>}
      </div>
    </Sheet>
  );
}

/* ---------- Fixos ---------- */

function Fixos() {
  const d = useDados();
  const h = hoje();
  const M = mesAtual(h);
  const grupo = (e: Recorrencia['especie']) => d.recorrencias.filter((r) => r.especie === e);
  const consorcios = grupo('consorcio');
  const assin = grupo('assinatura');
  const totalAss = assin.filter((a) => a.ativa).reduce((s, a) => s + a.valor, 0);
  const linha = (r: Recorrencia) => {
    const n = numeroParcela(r, M);
    const regra = r.dia.tipo === 'salario' ? 'no dia do salário' : r.dia.tipo === 'util' ? `${r.dia.n}º dia útil` : `dia ${r.dia.n}`;
    return (
      <button class={'linha-lista clicavel' + (r.ativa ? '' : ' inativa')} onClick={() => editar('recorrencias', r)}>
        <span class="ll-meio"><strong>{r.nome}</strong><small>{regra} · {nomeConta(d, r.contaId)}{r.variavel ? ' · varia' : ''}{n && r.parcelas ? ` · parcela ${Math.min(n, r.parcelas.total)} de ${r.parcelas.total}` : ''}{r.ativa ? '' : ' · desligada'}</small></span>
        <span class={'ll-valor' + (r.tipo === 'entrada' ? ' ok-txt' : '')}><V v={r.valor} /></span><ChevronRight size={18} />
      </button>
    );
  };
  return (
    <div class="pilha">
      <button class="btn primario" onClick={() => editar('recorrencias')}><Plus size={18} /> Nova conta de todo mês</button>

      {consorcios.map((r) => {
        const i = infoParcelada(d, r, h);
        return (
          <button class="cartao consorcio" onClick={() => editar('recorrencias', r)}>
            <Anel v={i.percentual} tam={104}><strong>{pct(i.percentual * 100)}</strong><small>pago</small></Anel>
            <div class="pilha-mini">
              <span class="rotulo">{r.nome}</span>
              <strong>Parcela {Math.min(i.atual ?? 0, i.total)} de {i.total}</strong>
              <span class="ok-txt">Já paguei <V v={i.valorPago} /></span>
              <span class="cinza">Faltam <V v={i.faltaValor} /></span>
              {i.ultimo && <small class="cinza">Última em {nomeMesAno(i.ultimo)}</small>}
            </div>
          </button>
        );
      })}

      {(['renda', 'conta', 'divida', 'parcela'] as const).map((e) => {
        const rs = grupo(e);
        if (!rs.length) return null;
        return (
          <section class="cartao sem-pad">
            <h3 class="titulo-bloco pad">{{ renda: 'Renda', conta: 'Contas', divida: 'Dívidas', parcela: 'Parcelas fora do cartão' }[e]}</h3>
            {rs.map((r) => {
              if (e !== 'divida' && e !== 'parcela') return linha(r);
              const i = infoParcelada(d, r, h);
              return <div>{linha(r)}<div class="pad-x"><Barra v={i.percentual} cor="var(--divida)" /><small class="cinza">Faltam <V v={i.faltaValor} />{i.ultimo ? `, termina em ${nomeMesAno(i.ultimo)}` : ''}.</small></div></div>;
            })}
          </section>
        );
      })}

      {assin.length > 0 && <section class="cartao">
        <h3 class="titulo-bloco">Assinaturas</h3>
        <div class="grade-ass">
          {assin.map((a) => (
            <button class={'ass' + (a.ativa ? '' : ' inativa')} onClick={() => editar('recorrencias', a)}>
              <span class="ass-letra" style={{ background: corAssinatura(a.nome) }}>{a.nome[0]?.toUpperCase()}</span>
              <strong>{a.nome}</strong><span><V v={a.valor} /></span>
              <small class="cinza">{nomeConta(d, a.contaId)}{a.ativa ? '' : ' · desligada'}</small>
            </button>
          ))}
        </div>
        <p class="pequeno"><strong><V v={totalAss} /></strong> por mês · <V v={totalAss * 12} /> por ano</p>
      </section>}
    </div>
  );
}

