import { useState } from 'preact/hooks';
import { ChevronRight, Plus, MoreHorizontal } from 'lucide-preact';
import { useDados, hoje } from '../store';
import { V, SeletorMes, Segmentos, Sheet, Campo, InputDinheiro, Chips, Anel, Barra, emit, toast } from '../ui/base';
import { IconeCategoria } from '../ui/icones';
import { editar, ESPECIES } from './cadastros';
import { pagarConta, desfazerPagamento, pularConta, preverValor } from '../acoes';
import {
  contasDoMes, periodo, tipoConta, nomeConta, infoParcelada, numeroParcela, saldoBanco, limiteDoCartao, type Conta, type Item,
} from '../lib/motor';
import { addMeses, diffDias, mesAtual } from '../lib/calendario';
import { dataCurta, ddmm, nomeMesAno, pct } from '../lib/formato';
import { cat, corAssinatura } from '../lib/categorias';
import type { Recorrencia, YM } from '../lib/tipos';

type Aba = 'mes' | 'fixos' | 'contas';
export function Lancamentos({ params }: { params: URLSearchParams }) {
  const h = hoje();
  const [M, setM] = useState<YM>(params.get('mes') ?? mesAtual(h));
  const [aba, setAba] = useState<Aba>((params.get('aba') as Aba) ?? 'mes');
  const p = periodo(M);
  return (
    <div class="tela">
      <header class="topo"><h1>Lançamentos</h1><button class="icone-btn" aria-label="Novo lançamento" onClick={() => emit('lancar')}><Plus size={22} /></button></header>
      <Segmentos opcoes={[{ id: 'mes', nome: 'Do mês' }, { id: 'fixos', nome: 'Fixos' }, { id: 'contas', nome: 'Bancos e cartões' }]} valor={aba} onValor={setAba} />
      {aba === 'mes' && <>
        <SeletorMes mes={M} onMes={setM} max={addMeses(mesAtual(h), 12)} extra={<small class="cinza">Salário de {ddmm(p.ini)} até {ddmm(p.fim)}</small>} />
        <DoMes M={M} />
      </>}
      {aba === 'fixos' && <Fixos />}
      {aba === 'contas' && <BancosCartoes />}
    </div>
  );
}

/* ---------- Do mês: a pagar, a receber e o que já foi lançado ---------- */

function DoMes({ M }: { M: YM }) {
  const d = useDados();
  const h = hoje();
  const contas = contasDoMes(d, M, h).filter((c) => c.status !== 'pulado' || true);
  const [pagar, setPagar] = useState<Conta | null>(null);
  const [menu, setMenu] = useState<Conta | null>(null);
  const aPagar = contas.filter((c) => c.tipo === 'saida' && c.status === 'previsto');
  const aReceber = contas.filter((c) => c.tipo === 'entrada' && c.status === 'previsto');
  const falta = aPagar.reduce((a, c) => a + c.valor, 0);
  const receber = aReceber.reduce((a, c) => a + c.valor, 0);
  const avulsos = d.lancamentos.filter((l) => !l.recorrenciaId && !l.faturaPaga && l.status === 'pago' && l.data >= periodo(M).ini && l.data <= periodo(M).fim && tipoConta(d, l.contaId) !== 'cartao')
    .sort((a, b) => b.data.localeCompare(a.data));
  const noCartao = d.lancamentos.filter((l) => tipoConta(d, l.contaId) === 'cartao' && !l.recorrenciaId && l.data >= periodo(M).ini && l.data <= periodo(M).fim && !(l.parcela && l.parcela.n > 1));

  return (
    <div class="pilha">
      <div class="duas-col">
        <div class="mini"><span class="rotulo">Falta pagar</span><strong><V v={falta} /></strong></div>
        <div class="mini"><span class="rotulo">Falta receber</span><strong class="ok-txt"><V v={receber} /></strong></div>
      </div>

      <section class="cartao sem-pad">
        <h3 class="titulo-bloco pad">Contas do mês</h3>
        {contas.length === 0 && <p class="cinza pad">Nenhuma conta fixa neste mês. Cadastre em Fixos.</p>}
        {contas.map((c) => {
          const atrasada = c.status === 'previsto' && diffDias(h, c.vencimento) < 0;
          const pago = c.status === 'pago', pulado = c.status === 'pulado';
          return (
            <div class={'linha-lista' + (pago ? ' pago' : '') + (pulado ? ' pulado' : '')}>
              <input type="checkbox" class="caixa" aria-label={`${c.nome} ${c.tipo === 'entrada' ? 'recebido' : 'pago'}`} checked={pago} disabled={pulado}
                onChange={(e) => (e.target as HTMLInputElement).checked ? setPagar(c) : desfazerPagamento(c)} />
              <span class="ll-meio">
                <strong>{c.nome}{atrasada && <span class="selo nao">atrasada</span>}{pulado && <span class="selo">pulada</span>}</strong>
                <small>{pago ? 'pago' : 'vence'} {dataCurta(pago && c.item ? c.item.data : c.vencimento)} · {nomeConta(d, pago && c.item ? c.item.contaId : c.contaId)}{c.variavel && !pago ? ' · previsto' : ''}</small>
              </span>
              <span class={'ll-valor' + (c.tipo === 'entrada' ? ' ok-txt' : '')}><V v={c.valor} sinal={c.tipo === 'entrada' ? '+' : undefined} /></span>
              {!pago && <button class="icone-btn" aria-label={`Mais opções de ${c.nome}`} onClick={() => setMenu(c)}><MoreHorizontal size={18} /></button>}
            </div>
          );
        })}
      </section>

      <section class="cartao sem-pad">
        <div class="destaque-topo pad"><h3 class="titulo-bloco">Gastos e entradas avulsos</h3><button class="link" onClick={() => emit('lancar')}>+ Lançar</button></div>
        {avulsos.length === 0 && <p class="cinza pad">Nada lançado neste mês.</p>}
        {avulsos.map((l) => <LinhaLanc l={l} />)}
      </section>

      {noCartao.length > 0 && <section class="cartao sem-pad">
        <h3 class="titulo-bloco pad">Compras no cartão</h3>
        {noCartao.map((l) => <LinhaLanc l={l} />)}
      </section>}

      <PagarSheet conta={pagar} onFechar={() => setPagar(null)} />
      <MenuConta conta={menu} onFechar={() => setMenu(null)} />
    </div>
  );
}

export function LinhaLanc({ l }: { l: Item }) {
  const d = useDados();
  const tc = tipoConta(d, l.contaId);
  const detalhe = [
    nomeConta(d, l.contaId) + (l.tipo === 'transferencia' && l.paraId ? ' → ' + nomeConta(d, l.paraId) : ''),
    l.tipo !== 'transferencia' ? cat(l.categoria).nome : null,
    l.status === 'previsto' ? 'previsto' : null,
    l.local || null,
  ].filter(Boolean).join(' · ');
  const entrada = l.tipo === 'entrada' || (l.tipo === 'transferencia' && tipoConta(d, l.paraId) === 'banco' && tc !== 'banco');
  return (
    <button class="linha-lista clicavel" onClick={() => !l.virtual && emit('lancar', { mov: l })}>
      <IconeCategoria id={l.categoria} transf={l.tipo === 'transferencia'} tam={36} />
      <span class="ll-meio"><strong>{l.descricao}</strong><small>{dataCurta(l.data)} · {detalhe}</small></span>
      <span class={'ll-valor' + (entrada ? ' ok-txt' : l.tipo === 'transferencia' ? ' cinza' : '')}><V v={l.valor} sinal={l.tipo === 'entrada' ? '+' : l.tipo === 'saida' ? '−' : undefined} /></span>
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
        <Campo rotulo={entrada ? 'Entrou em' : conta.cartao ? 'Pago com o banco' : 'Pago com'}><Chips rolar opcoes={d.bancos.map((b) => ({ id: b.id, nome: b.nome, cor: b.cor }))} valor={banco} onValor={setBanco} /></Campo>
        <Campo rotulo="Data"><input type="date" value={data} onInput={(e) => setData((e.target as HTMLInputElement).value || hoje())} /></Campo>
      </div>
    </Sheet>
  );
}

function MenuConta({ conta, onFechar }: { conta: Conta | null; onFechar: () => void }) {
  const [valor, setValor] = useState(0);
  const [ultimo, setUltimo] = useState<Conta | null>(null);
  if (conta !== ultimo) { setUltimo(conta); if (conta) setValor(conta.valor); }
  if (!conta) return null;
  return (
    <Sheet aberto onFechar={onFechar} titulo={conta.nome}>
      <div class="form">
        <Campo rotulo="Valor previsto só deste mês"><InputDinheiro valor={valor} onValor={setValor} /></Campo>
        <button class="btn secundario" onClick={() => { preverValor(conta, valor); toast('Valor do mês salvo'); onFechar(); }}>Salvar valor do mês</button>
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
      <button class="btn primario" onClick={() => editar('recorrencias')}><Plus size={18} /> Nova conta fixa</button>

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
            <h3 class="titulo-bloco pad">{{ renda: 'Renda', conta: 'Contas fixas', divida: 'Dívidas', parcela: 'Parcelas fora do cartão' }[e]}</h3>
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
      <p class="pequeno cinza">Tipos: {ESPECIES.map((e) => e.nome.split(' (')[0]).join(', ')}.</p>
    </div>
  );
}

/* ---------- Bancos e cartões ---------- */

function BancosCartoes() {
  const d = useDados();
  const h = hoje();
  return (
    <div class="pilha">
      <section class="cartao sem-pad">
        <div class="destaque-topo pad"><h3 class="titulo-bloco">Bancos</h3><button class="icone-btn" aria-label="Novo banco" onClick={() => editar('bancos')}><Plus size={20} /></button></div>
        {d.bancos.map((b) => (
          <button class="linha-lista clicavel" onClick={() => editar('bancos', b)}>
            <i class="bolinha grande" style={{ background: b.cor }} />
            <span class="ll-meio"><strong>{b.nome}</strong><small>começou em {ddmm(b.inicioEm)} com <V v={b.saldoInicial} /></small></span>
            <span class="ll-valor"><V v={saldoBanco(d, b)} /></span><ChevronRight size={18} />
          </button>
        ))}
      </section>
      <section class="cartao sem-pad">
        <div class="destaque-topo pad"><h3 class="titulo-bloco">Cartões de crédito</h3><button class="icone-btn" aria-label="Novo cartão" onClick={() => editar('cartoes')}><Plus size={20} /></button></div>
        {d.cartoes.length === 0 && <p class="cinza pad">Nenhum cartão.</p>}
        {d.cartoes.map((c) => (
          <button class="linha-lista clicavel" onClick={() => editar('cartoes', c)}>
            <span class="ll-meio"><strong>{c.nome}</strong><small>fecha dia {c.diaFechamento} · vence dia {c.diaVencimento}</small></span>
            <span class="ll-valor"><V v={limiteDoCartao(d, c, h).livre} /></span><ChevronRight size={18} />
          </button>
        ))}
      </section>
      <p class="pequeno cinza">O saldo de cada banco é calculado pelo saldo do dia de início mais tudo o que você lança depois.</p>
    </div>
  );
}
