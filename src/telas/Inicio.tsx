import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { Eye, EyeOff, CircleAlert, TriangleAlert, ChevronRight, ChevronDown, RefreshCw, ShoppingCart, UtensilsCrossed } from 'lucide-preact';
import { useEstado, setPrefs, mudarMes, hoje } from '../store';
import { V, Sheet, Barra, Segmentos, InputDinheiro, Campo, Chips, emit, navegar, toast, Vazio } from '../ui/base';
import { IconeCategoria } from '../ui/icones';
import { editar } from './cadastros';
import { exportarBackup } from './Ajustes';
import { LinhaConta, PagarSheet } from './Contas';
import { ajustarSaldo, atualizarVale, separarNaCaixinha } from '../acoes';
import {
  saldoBanco, saldoTotal, saldoPrevisto, saldoCaixinha, possoGastar, alertas, verificarGasto, gastosDoMes, porCategoria,
  depositadoNoMes, periodo, bancosDe, contasPendentes, correntes, semMetodo, vales, type Conta, type Veredito,
} from '../lib/motor';
import { mesAtual, ymDe } from '../lib/calendario';
import { dataCurta, dataLonga, ddmm, diaSemana, nomeMes, pct, r2 } from '../lib/formato';
import { cat, CORES_CAIXINHA } from '../lib/categorias';
import type { Banco, CaixinhaId } from '../lib/tipos';

export function Inicio() {
  const { dados: d, prefs, ultimoBackupEm } = useEstado();
  const h = hoje();
  const M = mesAtual(h);
  const [banco, setBanco] = useState<Banco | null>(null);
  const [verif, setVerif] = useState(false);
  const [ajuste, setAjuste] = useState(false);
  const [pagar, setPagar] = useState<Conta | null>(null);
  const [conta, setConta] = useState(false);

  if (!d.bancos.length) return (
    <div class="tela">
      <Topo nome={d.perfil.nome} />
      <Vazio emoji="🏦" frase="Vamos começar pelos seus bancos.">
        <button class="btn primario" onClick={() => navegar('/atualizar')}>Tenho um arquivo com meus dados</button>
        <button class="btn secundario" onClick={() => editar('bancos')}>Adicionar banco</button>
      </Vazio>
    </div>
  );

  const g = possoGastar(d, h);
  const p = g.plano;
  const al = alertas(d, h, ultimoBackupEm);
  const mesCal = ymDe(h);
  const pc = porCategoria(gastosDoMes(d, mesCal));
  const reserva = saldoCaixinha(d, 'reserva'), desejos = saldoCaixinha(d, 'desejos');
  const pendentes = contasPendentes(d, h).filter((c) => c.tipo === 'saida');
  const usaMetodo = !semMetodo(d, p.comDivida) || p.ajustado;
  const negativo = g.previstoFim < 0;
  const vs = vales(d);
  const t = g.teto;
  const usado = t ? t.fixo + t.compras : 0;
  const conferido = Object.values(d.conferido ?? {}).sort().at(-1);

  return (
    <div class="tela">
      <Topo nome={d.perfil.nome}>
        <button class="icone-btn" aria-label={prefs.esconderValores ? 'Mostrar valores' : 'Esconder valores'} onClick={() => setPrefs({ esconderValores: !prefs.esconderValores })}>
          {prefs.esconderValores ? <EyeOff size={22} /> : <Eye size={22} />}
        </button>
      </Topo>

      <section class={'heroi' + (negativo ? ' negativo' : '')} aria-label="Quanto posso gastar">
        <span>{negativo ? 'Falta para pagar as contas' : `Livre para gastar até ${ddmm(g.fim)}`}</span>
        <strong class="heroi-valor"><V v={negativo ? -g.previstoFim : g.debito} /></strong>
        {!negativo && <span class="heroi-dia">cerca de <V v={g.porDia} /> por dia, por {g.diasRestantes} {g.diasRestantes === 1 ? 'dia' : 'dias'}</span>}
        <button class="heroi-conta" aria-expanded={conta} onClick={() => setConta(!conta)}>De onde vem esse número <ChevronDown size={16} style={{ transform: conta ? 'rotate(180deg)' : '' }} /></button>
        {conta && <dl class="heroi-linhas">
          <div><dt>Tenho nas contas</dt><dd><V v={g.tenho} /></dd></div>
          {g.aReceber > 0 && <div><dt>Ainda vai entrar</dt><dd><V v={g.aReceber} sinal="+" /></dd></div>}
          <div><dt>Contas que faltam pagar</dt><dd><V v={g.aPagar} sinal="−" /></dd></div>
          {g.guardar > 0 && <div><dt>Para guardar</dt><dd><V v={g.guardar} sinal="−" /></dd></div>}
        </dl>}
        <button class="heroi-btn" onClick={() => setVerif(true)}>Posso gastar?</button>
      </section>

      {al.length > 0 && <section aria-label="Avisos" class="pilha">
        {al.map((a) => (
          <div class={'alerta ' + a.nivel}>
            {a.nivel === 'nao' ? <CircleAlert size={20} /> : <TriangleAlert size={20} />}
            <span>{a.texto}</span>
            {a.acao === 'backup' && <button class="link" onClick={() => exportarBackup(d)}>Exportar agora</button>}
            {a.acao === 'lancamentos' && <button class="link" onClick={() => navegar('/contas')}>Ver</button>}
            {a.acao === 'ajustar' && <button class="link" onClick={() => setAjuste(true)}>Ajustar</button>}
          </div>
        ))}
      </section>}

      <section class="cartao sem-pad" aria-label="Próximas contas">
        <div class="destaque-topo pad"><h3 class="titulo-bloco">Próximas contas</h3><button class="link" onClick={() => navegar('/contas')}>{pendentes.length > 3 ? `Ver todas (${pendentes.length})` : 'Ver contas'}</button></div>
        {pendentes.length === 0 && <p class="cinza pad">Nenhuma conta para pagar agora. 🎉</p>}
        {pendentes.slice(0, 3).map((c) => <LinhaConta key={c.chave} c={c} onPagar={setPagar} onAbrir={() => navegar('/contas')} />)}
      </section>

      <section class="cartao sem-pad" aria-label="Meu dinheiro">
        <div class="destaque-topo pad"><h3 class="titulo-bloco">Meu dinheiro</h3><strong><V v={saldoTotal(d)} /></strong></div>
        {bancosDe(d).map((b) => <LinhaSaldo b={b} onClick={() => setBanco(b)} />)}
        {(reserva !== 0 || desejos !== 0) && <p class="pequeno cinza pad">Separado: Reserva <V v={reserva} /> e Desejos <V v={desejos} />.</p>}
        {vs.length > 0 && <>
          <div class="destaque-topo pad divisor"><h3 class="titulo-bloco">Vales</h3><strong><V v={vs.reduce((a, b) => a + saldoBanco(d, b), 0)} /></strong></div>
          {vs.map((b) => <LinhaSaldo b={b} onClick={() => setBanco(b)} />)}
        </>}
        <button class="linha-atualizar" onClick={() => navegar('/atualizar')}><RefreshCw size={16} /><span>{conferido ? `Conferido com o banco até ${ddmm(conferido)}` : 'Atualize com o extrato do banco'}</span><strong>Atualizar</strong></button>
      </section>

      {t && <button class="cartao cartao-resumo" onClick={() => navegar('/cartao')} aria-label="Ver cartão">
        <div class="destaque-topo"><h3 class="titulo-bloco">{t.cartao.nome}</h3><ChevronRight size={18} class="cinza" /></div>
        <div class="destaque-topo"><span class="cinza pequeno">Fatura de {nomeMes(t.Fa).toLowerCase()} até agora</span><strong><V v={usado} /></strong></div>
        {t.teto > 0 && <><Barra v={usado / t.teto} cor={usado > t.teto ? 'var(--nao)' : 'var(--minhas)'} />
          <span class="pequeno cinza">{t.espaco! > 0 ? <>Ainda pode gastar <strong class="forte"><V v={g.credito} /></strong> do teto de <V v={t.teto} /></> : <>Já passou do teto de <V v={t.teto} /></>}</span></>}
      </button>}

      {usaMetodo && <section class="cartao" aria-label="Plano do mês">
        <div class="destaque-topo"><h3 class="titulo-bloco">Plano de {nomeMes(M).toLowerCase()}</h3><button class="link" onClick={() => setAjuste(true)}>Ajustar este mês</button></div>
        <LinhaPlano nome="Entrou" valor={p.renda + p.extras} />
        <LinhaPlano nome="Contas" valor={p.contas} cor={CORES_CAIXINHA.contas} />
        <LinhaPlano nome="Minhas coisas" valor={p.minhas} cor={CORES_CAIXINHA.minhas} alvo={p.alvo.minhas} />
        <LinhaPlano nome="Reserva" valor={p.reserva} cor={CORES_CAIXINHA.reserva} alvo={p.alvo.reserva} feito={depositadoNoMes(d, 'reserva', M)} cx="reserva" />
        <LinhaPlano nome="Desejos" valor={p.desejos} cor={CORES_CAIXINHA.desejos} alvo={p.alvo.desejos} feito={depositadoNoMes(d, 'desejos', M)} cx="desejos" />
        {p.deficit > 0 && <p class="pequeno nao-txt">As contas passam do que entrou em <V v={p.deficit} />.</p>}
        {p.ajustado && <p class="pequeno cinza">Valores ajustados só para este mês.</p>}
      </section>}

      {pc.total > 0 && <section class="cartao" aria-label="Gastos do mês">
        <div class="destaque-topo"><h3 class="titulo-bloco">Gastos de {nomeMes(mesCal).toLowerCase()}</h3><button class="link" onClick={() => navegar('/insights')}>Ver mais</button></div>
        <strong class="numero-medio"><V v={pc.total} /></strong>
        <div class="barra-dividida" aria-hidden="true">{pc.itens.map((i) => <span style={{ flex: i.valor, background: cat(i.categoria).cor }} />)}</div>
        <div>{pc.itens.slice(0, 4).map((i) => (
          <button class="linha-lista compacta clicavel" onClick={() => navegar(`/extrato?mes=${mesCal}&cat=${i.categoria}`)}><IconeCategoria id={i.categoria} tam={30} /><span class="ll-meio"><strong>{cat(i.categoria).nome}</strong></span><span class="cinza pequeno">{pct(i.pct * 100)}</span><span class="ll-valor"><V v={i.valor} /></span></button>
        ))}</div>
      </section>}

      <PagarSheet conta={pagar} onFechar={() => setPagar(null)} />
      <PainelBanco banco={banco} onFechar={() => setBanco(null)} />
      <Verificador aberto={verif} onFechar={() => setVerif(false)} />
      <AjusteMes aberto={ajuste} onFechar={() => setAjuste(false)} />
    </div>
  );
}

function LinhaSaldo({ b, onClick }: { b: Banco; onClick: () => void }) {
  const { dados: d } = useEstado();
  return (
    <button class="linha-lista clicavel" onClick={onClick}>
      <span class="sigla" style={{ background: b.cor }} aria-hidden="true">{b.tipo === 'vale' ? (/aliment|mercado/i.test(b.nome) ? <ShoppingCart size={18} /> : <UtensilsCrossed size={18} />) : b.nome[0]?.toUpperCase()}</span>
      <span class="ll-meio"><strong>{b.nome}</strong><small>{b.tipo === 'poupanca' ? 'Poupança' : b.tipo === 'vale' ? 'Só para comida' : 'Conta corrente'}</small></span>
      <span class="ll-valor"><V v={saldoBanco(d, b)} /></span><ChevronRight size={18} class="cinza" />
    </button>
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

function Topo({ nome, children }: { nome: string; children?: ComponentChildren }) {
  const h = hoje();
  return <header class="topo"><div><h1>{nome ? `Oi, ${nome}` : 'Oi!'}</h1><span class="cinza">{diaSemana(h)}, {dataLonga(h)}</span></div>{children}</header>;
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
