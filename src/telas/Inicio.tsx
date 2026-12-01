import { useState } from 'preact/hooks';
import { Eye, EyeOff, Settings, Plus, CircleAlert, TriangleAlert, ChevronRight } from 'lucide-preact';
import { useEstado, setPrefs, mudarMes, hoje } from '../store';
import { V, Sheet, Barra, Segmentos, InputDinheiro, Campo, Chips, emit, navegar, toast, Vazio } from '../ui/base';
import { Rosca } from '../ui/graficos';
import { IconeCategoria } from '../ui/icones';
import { editar } from './cadastros';
import { exportarBackup } from './Ajustes';
import { ajustarSaldo, separarNaCaixinha } from '../acoes';
import {
  saldoBanco, saldoTotal, saldoPrevisto, saldoCaixinha, possoGastar, alertas, verificarGasto, gastosDoMes, porCategoria,
  depositadoNoMes, periodo, type Veredito,
} from '../lib/motor';
import { mesAtual } from '../lib/calendario';
import { dataCurta, ddmm, nomeMes, pct } from '../lib/formato';
import { cat, CORES_CAIXINHA } from '../lib/categorias';
import type { Banco, CaixinhaId } from '../lib/tipos';

export function Inicio() {
  const { dados: d, prefs, ultimoBackupEm } = useEstado();
  const h = hoje();
  const M = mesAtual(h);
  const [banco, setBanco] = useState<Banco | null>(null);
  const [verif, setVerif] = useState(false);
  const [ajuste, setAjuste] = useState(false);

  if (!d.bancos.length) return (
    <div class="tela">
      <Topo nome={d.perfil.nome} M={M} />
      <Vazio emoji="🏦" frase="Vamos começar pelos seus bancos.">
        <button class="btn primario" onClick={() => editar('bancos')}>Adicionar banco</button>
        <button class="btn secundario" onClick={() => navegar('/ajustes/backup')}>Importar backup</button>
      </Vazio>
    </div>
  );

  const fim = periodo(M).fim;
  const g = possoGastar(d, h);
  const p = g.plano;
  const al = alertas(d, h, ultimoBackupEm);
  const pc = porCategoria(gastosDoMes(d, M));
  const reserva = saldoCaixinha(d, 'reserva'), desejos = saldoCaixinha(d, 'desejos');
  const corDeb = g.livreSemana <= 0 ? 'var(--nao)' : g.livreSemana < g.valorSemanal * 0.2 ? 'var(--atencao)' : 'var(--ok)';

  return (
    <div class="tela">
      <Topo nome={d.perfil.nome} M={M} />

      <section aria-label="Saldo">
        <div class="destaque-topo">
          <span class="rotulo">Nos bancos agora</span>
          <button class="icone-btn" aria-label={prefs.esconderValores ? 'Mostrar valores' : 'Esconder valores'} onClick={() => setPrefs({ esconderValores: !prefs.esconderValores })}>
            {prefs.esconderValores ? <EyeOff size={20} /> : <Eye size={20} />}
          </button>
        </div>
        <div class="numero-grande"><V v={saldoTotal(d)} /></div>
        <p class="pequeno cinza">Previsto para {ddmm(fim)}, depois das contas: <V v={d.bancos.reduce((a, b) => a + saldoPrevisto(d, b, h, fim), 0)} /></p>
        <div class="carrossel" role="list">
          {d.bancos.map((b) => (
            <button role="listitem" class="cartao-banco" style={{ '--cor': b.cor } as any} onClick={() => setBanco(b)}>
              <span class="cb-nome">{b.nome}</span>
              <span class="cb-saldo"><V v={saldoBanco(d, b)} /></span>
              <span class="cb-quando">previsto em {ddmm(fim)}: <V v={saldoPrevisto(d, b, h, fim)} /></span>
            </button>
          ))}
          <button class="cartao-banco novo" onClick={() => editar('bancos')}><Plus size={22} /><span>Adicionar banco</span></button>
        </div>
        {(reserva !== 0 || desejos !== 0 || p.reserva > 0) && <div class="duas-col">
          <div class="mini"><span class="rotulo">Reserva</span><strong class="reserva-txt"><V v={reserva} /></strong></div>
          <div class="mini"><span class="rotulo">Desejos</span><strong class="desejos-txt"><V v={desejos} /></strong></div>
        </div>}
      </section>

      <section class="cartao" aria-label="Quanto posso gastar">
        <h3 class="titulo-bloco">Quanto posso gastar até o salário</h3>
        <div class="duas-col">
          <div><span class="rotulo">Débito e Pix</span><div class="numero-medio" style={{ color: corDeb }}><V v={g.debito} /></div></div>
          <div><span class="rotulo">Crédito ({g.teto ? g.teto.cartao.nome : 'sem cartão'})</span><div class="numero-medio"><V v={g.credito} /></div></div>
        </div>
        <Barra v={p.minhas ? g.gasto / p.minhas : 0} cor="var(--minhas)" />
        <p class="pequeno cinza">{p.minhas > 0
          ? <>Nesta semana, até {dataCurta(g.fimSemana)}: <strong><V v={Math.max(0, g.livreSemana)} /></strong> · semana {g.semanaAtual} de {g.semanas}</>
          : 'Cadastre o salário em Lançamentos > Fixos para o app calcular.'}</p>
        {g.limitadoPeloSaldo && p.minhas > 0 && <p class="pequeno atencao-txt">O valor está menor porque o saldo previsto dos bancos não cobre tudo.</p>}
        {g.teto?.travado && <p class="pequeno atencao-txt">No crédito, assinaturas e parcelas já passam do teto de <V v={g.teto.teto} />.</p>}
        <button class="btn secundario" onClick={() => setVerif(true)}>Posso gastar?</button>
      </section>

      {al.length > 0 && <section aria-label="Avisos" class="pilha">
        {al.map((a) => (
          <div class={'alerta ' + a.nivel}>
            {a.nivel === 'nao' ? <CircleAlert size={20} /> : <TriangleAlert size={20} />}
            <span>{a.texto}</span>
            {a.acao === 'backup' && <button class="link" onClick={() => exportarBackup(d)}>Exportar agora</button>}
            {a.acao === 'lancamentos' && <button class="link" onClick={() => navegar('/lancamentos')}>Ver</button>}
            {a.acao === 'ajustar' && <button class="link" onClick={() => setAjuste(true)}>Ajustar</button>}
          </div>
        ))}
      </section>}

      <section class="cartao" aria-label="Plano do mês">
        <div class="destaque-topo"><h3 class="titulo-bloco">Plano de {nomeMes(M).toLowerCase()}</h3><button class="link" onClick={() => setAjuste(true)}>Ajustar este mês</button></div>
        <LinhaPlano nome="Entrou" valor={p.renda + p.extras} />
        <LinhaPlano nome="Contas" valor={p.contas} cor={CORES_CAIXINHA.contas} />
        <LinhaPlano nome="Minhas coisas" valor={p.minhas} cor={CORES_CAIXINHA.minhas} alvo={p.alvo.minhas} />
        <LinhaPlano nome="Reserva" valor={p.reserva} cor={CORES_CAIXINHA.reserva} alvo={p.alvo.reserva} feito={depositadoNoMes(d, 'reserva', M)} cx="reserva" />
        <LinhaPlano nome="Desejos" valor={p.desejos} cor={CORES_CAIXINHA.desejos} alvo={p.alvo.desejos} feito={depositadoNoMes(d, 'desejos', M)} cx="desejos" />
        {p.deficit > 0 && <p class="pequeno nao-txt">As contas passam do que entrou em <V v={p.deficit} />.</p>}
        {p.ajustado && <p class="pequeno cinza">Valores ajustados só para este mês.</p>}
      </section>

      {pc.total > 0 && <section class="cartao" aria-label="Gastos do mês">
        <div class="destaque-topo"><h3 class="titulo-bloco">Gastos do mês</h3><button class="link" onClick={() => navegar('/insights')}>Ver extrato</button></div>
        <div class="rosca-mini">
          <Rosca total={pc.total} fatias={pc.itens.map((i) => ({ id: i.categoria, nome: cat(i.categoria).nome, valor: i.valor, cor: cat(i.categoria).cor }))} onFatia={(c) => navegar(`/insights?cat=${c}`)} />
          <div class="legenda">
            {pc.itens.slice(0, 4).map((i) => (
              <div class="linha-lista compacta"><IconeCategoria id={i.categoria} tam={28} /><span class="ll-meio"><strong>{cat(i.categoria).nome}</strong><small>{pct(i.pct * 100)}</small></span><span class="ll-valor"><V v={i.valor} /></span></div>
            ))}
          </div>
        </div>
      </section>}

      <PainelBanco banco={banco} onFechar={() => setBanco(null)} />
      <Verificador aberto={verif} onFechar={() => setVerif(false)} />
      <AjusteMes aberto={ajuste} onFechar={() => setAjuste(false)} />
    </div>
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
      {cx && guardar && <GuardarSheet cx={cx} valor={falta} onFechar={() => setGuardar(false)} bancos={d.bancos} />}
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

function Topo({ nome, M }: { nome: string; M: string }) {
  const p = periodo(M);
  return (
    <header class="topo">
      <div><h1>{nome ? `Oi, ${nome}` : 'Oi!'}</h1><span class="cinza">{nomeMes(M)} · {ddmm(p.ini)} a {ddmm(p.fim)}</span></div>
      <button class="icone-btn" aria-label="Ajustes" onClick={() => navegar('/ajustes')}><Settings size={22} /></button>
    </header>
  );
}

function PainelBanco({ banco, onFechar }: { banco: Banco | null; onFechar: () => void }) {
  const { dados: d } = useEstado();
  const [novo, setNovo] = useState<number | null>(null);
  if (!banco) return null;
  const b = d.bancos.find((x) => x.id === banco.id) ?? banco;
  const h = hoje();
  const atual = saldoBanco(d, b);
  const movs = d.lancamentos.filter((m) => m.status === 'pago' && (m.contaId === b.id || m.paraId === b.id) && m.data > b.inicioEm).sort((a, c) => c.data.localeCompare(a.data)).slice(0, 6);
  return (
    <Sheet aberto onFechar={() => { setNovo(null); onFechar(); }} titulo={b.nome}>
      <div class="pilha">
        <div class="duas-col">
          <div><span class="rotulo">Agora</span><div class="numero-medio"><V v={atual} /></div></div>
          <div><span class="rotulo">Previsto em {ddmm(periodo(mesAtual(h)).fim)}</span><div class="numero-medio cinza"><V v={saldoPrevisto(d, b, h, periodo(mesAtual(h)).fim)} /></div></div>
        </div>
        {novo == null
          ? <button class="btn secundario" onClick={() => setNovo(atual)}>O app do banco mostra outro valor</button>
          : <div class="pilha">
              <Campo rotulo="Saldo que aparece no app do banco"><InputDinheiro valor={novo} onValor={setNovo} autoFocus /></Campo>
              <p class="pequeno cinza">Diferença de <V v={novo - atual} />. Talvez falte lançar algum gasto. Se preferir, o app cria um "ajuste de saldo" com a diferença.</p>
              <div class="linha-botoes">
                <button class="btn secundario" onClick={() => { setNovo(null); onFechar(); emit('lancar', { contaId: b.id, valor: Math.abs(novo - atual) }); }}>Lançar o que falta</button>
                <button class="btn primario" onClick={() => { ajustarSaldo(b.id, novo - atual); setNovo(null); }}>Criar ajuste</button>
              </div>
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
        <button class="link" onClick={() => { onFechar(); navegar('/lancamentos?aba=contas'); }}>Editar bancos <ChevronRight size={16} /></button>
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
          {res.ok && forma !== 'desejo' && <button class="btn secundario" onClick={() => { fechar(); emit('lancar', { tipo: 'saida', valor, descricao: desc, contaId: forma === 'credito' ? d.metodo.cartaoDoMetodoId || d.cartoes[0]?.id : d.bancos[0]?.id }); }}>Comprei, lançar</button>}
        </div>}
      </div>
    </Sheet>
  );
}
