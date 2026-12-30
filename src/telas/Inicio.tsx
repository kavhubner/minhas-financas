import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { Eye, EyeOff, CircleAlert, ChevronRight, Plus, Settings, Wallet, CalendarCheck, ChartColumn } from 'lucide-preact';
import { useEstado, setPrefs, mudar, mudarMes, hoje } from '../store';
import { V, Sheet, Segmentos, InputDinheiro, Campo, Chips, emit, navegar, toast, Vazio } from '../ui/base';
import { IconeCategoria } from '../ui/icones';
import { editar } from './cadastros';
import { MenuApp } from './Mais';
import { ajustarSaldo, atualizarVale, separarNaCaixinha } from '../acoes';
import {
  saldoBanco, saldoTotal, saldoPrevisto, ultimoMesPago, fatura, faturaAberta, faturasEmAberto, possoGastar, alertas, verificarGasto, gastosDoMes, porCategoria,
  depositadoNoMes, periodo, bancosDe, contasPendentes, correntes, semMetodo, vales, type Veredito,
} from '../lib/motor';
import { addMeses, mesAtual, ymDe } from '../lib/calendario';
import { dataCurta, dataLonga, ddmm, diaSemana, nomeMes, r2 } from '../lib/formato';
import { CORES_CAIXINHA } from '../lib/categorias';
import type { Banco, CaixinhaId } from '../lib/tipos';

export function Inicio({ menu = false }: { menu?: boolean }) {
  const { dados: d, prefs, ultimoBackupEm } = useEstado();
  const h = hoje();
  const [banco, setBanco] = useState<Banco | null>(null);
  const [livre, setLivre] = useState(false);
  const [verif, setVerif] = useState(false);
  const [ajuste, setAjuste] = useState(false);

  if (!d.bancos.length) return (
    <div class="tela">
      <Topo nome={d.perfil.nome} menu={menu} />
      <Vazio emoji="🏦" frase="Vamos começar pelos seus bancos.">
        <button class="btn primario" onClick={() => navegar('/atualizar')}>Tenho um arquivo com meus dados</button>
        <button class="btn secundario" onClick={() => editar('bancos')}>Adicionar banco</button>
      </Vazio>
    </div>
  );

  const g = possoGastar(d, h);
  const mesCal = ymDe(h);
  const gastos = porCategoria(gastosDoMes(d, mesCal)).total;
  const pendentes = contasPendentes(d, h).filter((c) => c.tipo === 'saida');
  const totalContas = pendentes.reduce((a, c) => a + c.valor, 0);
  const pagoAte = ultimoMesPago(d, h);
  const atrasadas = pendentes.filter((c) => c.vencimento < h).length;
  const desejos = d.desejos.filter((x) => !x.realizadoEm).sort((a, b) => a.ordem - b.ordem);
  const negativo = g.depoisDasContas < 0;
  const urgentes = alertas(d, h, ultimoBackupEm).filter((a) => a.nivel === 'nao' && !/venceu/.test(a.texto));

  return (
    <div class="tela">
      <Topo nome={d.perfil.nome} menu={menu}>
        <button class="icone-btn" aria-label={prefs.esconderValores ? 'Mostrar valores' : 'Esconder valores'} onClick={() => setPrefs({ esconderValores: !prefs.esconderValores })}>
          {prefs.esconderValores ? <EyeOff size={22} /> : <Eye size={22} />}
        </button>
      </Topo>

      <section aria-label="Contas e cartões">
        <span class="rotulo">Saldo total</span>
        <div class="numero-grande"><V v={saldoTotal(d)} /></div>
        <div class="carrossel">
          {bancosDe(d).map((b) => <CardConta cor={b.cor} nome={b.nome} tipo={b.tipo === 'poupanca' ? 'Poupança' : 'Conta'} valor={saldoBanco(d, b)} onClick={() => setBanco(b)} />)}
          {d.cartoes.map((c) => {
            const Fa = faturaAberta(c, h);
            const f = faturasEmAberto(d, c, h).find((x) => x.F < Fa) ?? fatura(d, c, Fa);
            const cor = d.bancos.find((b) => b.id === c.bancoId)?.cor ?? '#3F3F46';
            return <CardConta cor={`color-mix(in srgb, ${cor} 45%, #18181B)`} nome={c.nome} tipo={`Fatura de ${nomeMes(f.F).toLowerCase()}`} valor={f.valor} onClick={() => navegar('/cartao')} />;
          })}
          {vales(d).map((b) => <CardConta cor={b.cor} nome={b.nome} tipo="Vale" valor={saldoBanco(d, b)} onClick={() => setBanco(b)} />)}
          <button class="cartao-banco novo" onClick={() => editar('bancos')} aria-label="Adicionar conta"><Plus size={24} /></button>
        </div>
      </section>

      {urgentes.map((a) => <button class={'alerta ' + a.nivel} onClick={() => navegar('/contas')}><CircleAlert size={20} /><span>{a.texto}</span></button>)}

      <div class="botoes-inicio">
        <Bloco I={Wallet} nome={negativo ? 'Falta para as contas' : 'Livre para gastar'} valor={negativo ? -g.depoisDasContas : g.debito} nota={negativo ? undefined : <><V v={g.porDia} /> por dia</>} alerta={negativo} onClick={() => setLivre(true)} />
        <Bloco I={CalendarCheck} nome="Próximas contas" valor={totalContas} nota={atrasadas ? `${atrasadas} ${atrasadas === 1 ? 'atrasada' : 'atrasadas'}` : pendentes.length ? `${pendentes.length} a pagar` : pagoAte ? `${nomeMes(pagoAte).toLowerCase()} pago` : 'nada a pagar'} alerta={atrasadas > 0} onClick={() => navegar(pagoAte ? `/contas?mes=${addMeses(pagoAte, 1)}` : '/contas')} />
        <Bloco I={ChartColumn} nome={`Gastos de ${nomeMes(mesCal).toLowerCase()}`} valor={gastos} nota="ver gráficos" onClick={() => navegar('/insights')} />
      </div>

      <section class="cartao sem-pad" aria-label="Lista de desejos">
        <button class="linha-lista clicavel titulo-link" onClick={() => navegar('/desejos')}><span class="ll-meio"><strong>Lista de desejos</strong></span><span class="cinza pequeno">{desejos.length}</span><ChevronRight size={18} class="cinza" /></button>
        <div class="desejos-faixa">
          {desejos.map((x) => <button class="desejo-mini" onClick={() => navegar('/desejos/' + x.id)}><span aria-hidden="true">{x.emoji ?? '✨'}</span><strong>{x.nome}</strong><small><V v={x.valor} /></small></button>)}
          {!desejos.length && <button class="btn secundario" onClick={() => navegar('/desejos')}><Plus size={18} /> Novo desejo</button>}
        </div>
      </section>

      <DetalheLivre aberto={livre} onFechar={() => setLivre(false)} onVerificar={() => { setLivre(false); setVerif(true); }} onAjustar={() => { setLivre(false); setAjuste(true); }} />
      <PainelBanco banco={banco} onFechar={() => setBanco(null)} />
      <Verificador aberto={verif} onFechar={() => setVerif(false)} />
      <AjusteMes aberto={ajuste} onFechar={() => setAjuste(false)} />
    </div>
  );
}

function CardConta({ cor, nome, tipo, valor, onClick }: { cor: string; nome: string; tipo: string; valor: number; onClick: () => void }) {
  return (
    <button class="cartao-banco" style={{ '--cor': cor } as any} onClick={onClick}>
      <span class="cb-nome">{nome}<small>{tipo}</small></span>
      <span class="cb-saldo"><V v={valor} /></span>
    </button>
  );
}

function Bloco({ I, nome, valor, nota, alerta, onClick }: { I: any; nome: string; valor?: number; nota?: any; alerta?: boolean; onClick: () => void }) {
  return (
    <button class="bloco" onClick={onClick}>
      <span class="bloco-topo"><I size={20} /><ChevronRight size={16} /></span>
      <span class="bloco-nome">{nome}</span>
      {valor != null && <strong><V v={valor} /></strong>}
      {nota && <small class={alerta ? 'nao-txt' : ''}>{nota}</small>}
    </button>
  );
}

/** De onde vem o "livre para gastar", com o simulador e, se ela usa, o plano do mês. */
function DetalheLivre({ aberto, onFechar, onVerificar, onAjustar }: { aberto: boolean; onFechar: () => void; onVerificar: () => void; onAjustar: () => void }) {
  const { dados: d } = useEstado();
  if (!aberto) return null;
  const h = hoje(), M = mesAtual(h);
  const g = possoGastar(d, h), p = g.plano;
  const poupado = r2(saldoTotal(d) - g.tenho);
  const falta = g.depoisDasContas < 0;
  const livre = falta ? g.depoisDasContas : g.debito;
  const linha = (nome: string, v: number, sinal?: '+' | '−') => <div class="linha-lista compacta"><span class="ll-meio"><strong>{nome}</strong></span><span class="ll-valor"><V v={v} sinal={sinal} /></span></div>;
  return (
    <Sheet aberto onFechar={onFechar} titulo={falta ? 'Falta para as contas' : 'Livre para gastar'} rodape={<button class="btn primario" onClick={onVerificar}>Posso gastar?</button>}>
      <div class="pilha">
        <div class={'numero-grande' + (falta ? ' nao-txt' : '')}><V v={livre} /></div>
        <div class="cartao">
          {linha('Total nas contas', saldoTotal(d))}
          {poupado > 0 && linha('Na poupança', poupado, '−')}
          {g.aReceber > 0 && linha('Vai entrar', g.aReceber, '+')}
          {linha('Contas a pagar', g.aPagar, '−')}
          <label class="linha-lista compacta guardar-linha"><span class="ll-meio"><strong>Quero guardar</strong>{d.metodo.guardarPct != null && <small>{d.metodo.guardarPct}% do salário</small>}{g.guardado > 0 && <small>já guardou <V v={g.guardado} /></small>}</span>
            <InputDinheiro valor={(g.metaGuardar ?? r2(g.guardar + g.guardado)) || undefined} onValor={(v) => mudar((x) => { x.metodo.guardarMes = r2(v || 0); delete x.metodo.guardarPct; })} rotulo="Quanto quero guardar este mês" /></label>
        </div>
        {!falta && <div class="ritmo">
          <div><small>Por dia</small><strong><V v={g.porDia} /></strong></div>
          <div><small>Por semana</small><strong><V v={r2(Math.min(g.debito, g.porDia * 7))} /></strong></div>
          <div><small>Até o salário</small><strong>{g.diasRestantes} {g.diasRestantes === 1 ? 'dia' : 'dias'}</strong></div>
        </div>}
        {!falta && g.guardar > g.depoisDasContas && <p class="pequeno nao-txt">Só dá para guardar <V v={g.depoisDasContas} />.</p>}
        {(!semMetodo(d, p.comDivida) || p.ajustado) && <div class="cartao">
          <div class="destaque-topo"><h3 class="titulo-bloco">Plano de {nomeMes(M).toLowerCase()}</h3><button class="link" onClick={onAjustar}>Ajustar</button></div>
          <LinhaPlano nome="Entrou" valor={p.renda + p.extras} />
          <LinhaPlano nome="Contas" valor={p.contas} cor={CORES_CAIXINHA.contas} />
          <LinhaPlano nome="Minhas coisas" valor={p.minhas} cor={CORES_CAIXINHA.minhas} alvo={p.alvo.minhas} />
          <LinhaPlano nome="Reserva" valor={p.reserva} cor={CORES_CAIXINHA.reserva} alvo={p.alvo.reserva} feito={depositadoNoMes(d, 'reserva', M)} cx="reserva" />
          <LinhaPlano nome="Desejos" valor={p.desejos} cor={CORES_CAIXINHA.desejos} alvo={p.alvo.desejos} feito={depositadoNoMes(d, 'desejos', M)} cx="desejos" />
          {p.deficit > 0 && <p class="pequeno nao-txt">As contas passam do que entrou em <V v={p.deficit} />.</p>}
        </div>}
      </div>
    </Sheet>
  );
}

function LinhaPlano({ nome, valor, cor, alvo, feito, cx }: { nome: string; valor: number; cor?: string; alvo?: number; feito?: number; cx?: CaixinhaId }) {
  const { dados: d } = useEstado();
  const [guardar, setGuardar] = useState(false);
  const falta = cx ? Math.max(0, valor - (feito ?? 0)) : 0;
  return (
    <div class="linha-lista compacta">
      {cor ? <i class="bolinha" style={{ background: cor }} /> : <i class="bolinha" style={{ background: 'transparent' }} />}
      <span class="ll-meio"><strong>{nome}</strong>{alvo != null && valor < alvo - 0.005 && <small class="atencao-txt">o método pede <V v={alvo} /></small>}{cx && feito ? <small class="ok-txt">guardado <V v={feito} /></small> : null}</span>
      <span class="ll-valor"><V v={valor} /></span>
      {cx && falta > 0.005 && <button class="link" onClick={() => setGuardar(true)}>Guardar</button>}
      {cx && guardar && <GuardarSheet cx={cx} valor={falta} onFechar={() => setGuardar(false)} bancos={correntes(d)} />}
    </div>
  );
}

function GuardarSheet({ cx, valor, onFechar, bancos }: { cx: CaixinhaId; valor: number; onFechar: () => void; bancos: Banco[] }) {
  const [v, setV] = useState(valor);
  const [b, setB] = useState(bancos[0]?.id ?? '');
  return (
    <Sheet aberto onFechar={onFechar} titulo={cx === 'reserva' ? 'Guardar na Reserva' : 'Guardar para Desejos'}
      rodape={<button class="btn primario largo" onClick={() => { separarNaCaixinha(cx, v, b, mesAtual(hoje())); onFechar(); }}>Guardar</button>}>
      <div class="form">
        <InputDinheiro valor={v} onValor={setV} grande />
        <Campo rotulo="Sai de qual banco"><Chips rolar opcoes={bancos.map((x) => ({ id: x.id, nome: x.nome, cor: x.cor }))} valor={b} onValor={setB} /></Campo>
        <p class="pequeno cinza">O dinheiro continua no banco, mas sai do disponível e fica separado na caixinha.</p>
      </div>
    </Sheet>
  );
}

function AjusteMes({ aberto, onFechar }: { aberto: boolean; onFechar: () => void }) {
  const { dados: d } = useEstado();
  const h = hoje(); const M = mesAtual(h);
  const g = possoGastar(d, h); const p = g.plano;
  const [v, setV] = useState({ reserva: p.reserva, desejos: p.desejos, minhas: p.minhas });
  const [chave, setChave] = useState(0);
  const [era, setEra] = useState(false);
  if (aberto !== era) { setEra(aberto); if (aberto) { setV({ reserva: p.reserva, desejos: p.desejos, minhas: p.minhas }); setChave((k) => k + 1); } }
  if (!aberto) return null;
  const disponivel = Math.max(0, p.renda + p.extras - p.contas);
  const soma = v.reserva + v.desejos + v.minhas;
  return (
    <Sheet aberto onFechar={onFechar} titulo={`Ajustar ${nomeMes(M).toLowerCase()}`}
      rodape={<div class="linha-botoes">
        {p.ajustado && <button class="btn secundario" onClick={() => { mudarMes(M, (m) => { delete m.ajustes; }); toast('Voltou ao método'); onFechar(); }}>Voltar ao método</button>}
        <button class="btn primario largo" onClick={() => { mudarMes(M, (m) => { m.ajustes = { ...v }; }); toast('Ajuste salvo só para este mês'); onFechar(); }}>Salvar só este mês</button>
      </div>}>
      <div class="form" key={chave}>
        <p class="texto">Depois das contas, sobram <strong><V v={disponivel} /></strong> neste mês. Escolha quanto vai para cada caixinha. No mês que vem volta ao normal.</p>
        <Campo rotulo={`Reserva (o método pede ${p.alvo.reserva.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })})`}><InputDinheiro valor={v.reserva} onValor={(x) => setV({ ...v, reserva: x })} /></Campo>
        <Campo rotulo={`Desejos (o método pede ${p.alvo.desejos.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })})`}><InputDinheiro valor={v.desejos} onValor={(x) => setV({ ...v, desejos: x })} /></Campo>
        <Campo rotulo="Minhas coisas (gastos do dia a dia)"><InputDinheiro valor={v.minhas} onValor={(x) => setV({ ...v, minhas: x })} /></Campo>
        {soma > disponivel + 0.005 && <p class="erro">A soma (<V v={soma} />) passa do que sobra no mês.</p>}
      </div>
    </Sheet>
  );
}

function Topo({ nome, menu, children }: { nome: string; menu: boolean; children?: ComponentChildren }) {
  const h = hoje();
  return <header class="topo"><div><h1>{nome ? `Oi, ${nome}` : 'Oi!'}</h1><span class="cinza">{diaSemana(h)}, {dataLonga(h)}</span></div><div class="topo-acoes">{children}<button class="icone-btn" aria-label="Menu" onClick={() => navegar('/mais')}><Settings size={22} /></button></div><MenuApp aberto={menu} /></header>;
}

function PainelBanco({ banco, onFechar }: { banco: Banco | null; onFechar: () => void }) {
  const { dados: d } = useEstado();
  const [novo, setNovo] = useState<number | null>(null);
  if (!banco) return null;
  const b = d.bancos.find((x) => x.id === banco.id) ?? banco;
  const h = hoje();
  const atual = saldoBanco(d, b);
  const ehCorrente = !b.tipo || b.tipo === 'corrente', vale = b.tipo === 'vale';
  const movs = d.lancamentos.filter((m) => m.status === 'pago' && (m.contaId === b.id || m.paraId === b.id) && m.data > b.inicioEm).sort((a, c) => c.data.localeCompare(a.data)).slice(0, 6);
  return (
    <Sheet aberto onFechar={() => { setNovo(null); onFechar(); }} titulo={b.nome}>
      <div class="pilha">
        <div class={ehCorrente ? 'duas-col' : ''}>
          <div><span class="rotulo">Agora</span><div class="numero-medio"><V v={atual} /></div></div>
          {ehCorrente && <div><span class="rotulo">Previsto em {ddmm(periodo(mesAtual(h)).fim)}</span><div class="numero-medio cinza"><V v={saldoPrevisto(d, b, h, periodo(mesAtual(h)).fim)} /></div></div>}
        </div>
        {novo == null
          ? <button class="btn secundario" onClick={() => setNovo(atual)}>{vale ? 'Atualizar o saldo do vale' : 'O app do banco mostra outro valor'}</button>
          : <div class="pilha">
              <Campo rotulo="Saldo que aparece no app do banco"><InputDinheiro valor={novo} onValor={setNovo} autoFocus /></Campo>
              <p class="pequeno cinza">{vale ? <>{novo < atual ? 'Você gastou ' : 'Entrou '}<V v={Math.abs(novo - atual)} /> desde a última vez. O app lança essa diferença sozinho.</> : <>Diferença de <V v={novo - atual} />. Talvez falte lançar algum gasto. Se preferir, o app cria um "ajuste de saldo" com a diferença.</>}</p>
              {vale ? <button class="btn primario" onClick={() => { atualizarVale(b, r2(novo - atual)); setNovo(null); }}>Salvar saldo</button> : <div class="linha-botoes">
                <button class="btn secundario" onClick={() => { setNovo(null); onFechar(); emit('lancar', { contaId: b.id, valor: Math.abs(novo - atual) }); }}>Lançar o que falta</button>
                <button class="btn primario" onClick={() => { ajustarSaldo(b.id, novo - atual); setNovo(null); }}>Criar ajuste</button>
              </div>}
            </div>}
        <div class="cartao sem-pad">
          <h3 class="titulo-bloco pad">Últimas movimentações</h3>
          {movs.length ? movs.map((m) => {
            const entra = m.tipo === 'entrada' || m.paraId === b.id;
            return (
              <button class="linha-lista clicavel" onClick={() => { onFechar(); emit('lancar', { mov: m }); }}>
                <IconeCategoria id={m.categoria} transf={m.tipo === 'transferencia'} tam={34} />
                <span class="ll-meio"><strong>{m.descricao}</strong><small>{dataCurta(m.data)}</small></span>
                <span class={'ll-valor' + (entra ? ' ok-txt' : '')}><V v={m.valor} sinal={entra ? '+' : '−'} /></span>
              </button>
            );
          }) : <p class="cinza pad">Nada lançado ainda.</p>}
        </div>
        <button class="btn secundario" onClick={() => { onFechar(); navegar(`/extrato?conta=${vale ? 'vales' : b.id}`); }}>Ver extrato completo</button>
        <button class="link" onClick={() => { onFechar(); editar('bancos', { ...b, tipo: b.tipo ?? 'corrente' }); }}>Editar {b.nome}</button>
      </div>
    </Sheet>
  );
}

function Verificador({ aberto, onFechar }: { aberto: boolean; onFechar: () => void }) {
  const { dados: d } = useEstado();
  const [forma, setForma] = useState<'debito' | 'credito' | 'desejo'>('debito');
  const [valor, setValor] = useState(0);
  const [desc, setDesc] = useState('');
  const [parc, setParc] = useState(1);
  const [juros, setJuros] = useState(false);
  const [res, setRes] = useState<Veredito | null>(null);
  const fechar = () => { setRes(null); setValor(0); setDesc(''); setParc(1); onFechar(); };
  return (
    <Sheet aberto={aberto} onFechar={fechar} titulo="Posso gastar?">
      <div class="form">
        <Segmentos opcoes={[{ id: 'debito', nome: 'Débito/Pix' }, { id: 'credito', nome: 'Cartão' }, { id: 'desejo', nome: 'Desejo' }]} valor={forma} onValor={(t) => { setForma(t); setRes(null); }} />
        <InputDinheiro valor={valor || undefined} onValor={(v) => { setValor(v); setRes(null); }} grande autoFocus rotulo="Valor total" />
        <Campo rotulo="O que é"><input value={desc} onInput={(e) => setDesc((e.target as HTMLInputElement).value)} placeholder="Ex.: tênis novo" /></Campo>
        {forma === 'credito' && <div class="duas-col">
          <Campo rotulo="Parcelas"><select value={parc} onChange={(e) => { setParc(Number((e.target as HTMLSelectElement).value)); setRes(null); }}>{Array.from({ length: 24 }, (_, i) => <option value={i + 1}>{i ? `${i + 1}x` : 'À vista'}</option>)}</select></Campo>
          {parc > 1 && <label class="interruptor-linha"><span><strong>Tem juros?</strong></span><input type="checkbox" role="switch" class="interruptor" checked={juros} onChange={(e) => setJuros((e.target as HTMLInputElement).checked)} /></label>}
        </div>}
        <button class="btn primario" onClick={() => valor > 0 ? setRes(verificarGasto(d, hoje(), { forma, valor, parcelas: parc, temJuros: juros })) : toast('Digite o valor.')}>Verificar</button>
        {res && <div class={'resposta ' + res.nivel}>
          <strong>{res.titulo}</strong><p>{res.frase}</p>
          {res.ok && forma !== 'desejo' && <button class="btn secundario" onClick={() => { fechar(); emit('lancar', { tipo: 'saida', valor, descricao: desc, contaId: forma === 'credito' ? d.metodo.cartaoDoMetodoId || d.cartoes[0]?.id : correntes(d)[0]?.id }); }}>Comprei, lançar</button>}
        </div>}
      </div>
    </Sheet>
  );
}
