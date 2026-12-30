import { useRef, useState } from 'preact/hooks';
import { ChevronLeft, FileUp, CircleCheck, TriangleAlert } from 'lucide-preact';
import { useDados, mudar, mudarMes, substituirTudo, mesclarLancamentos, hoje } from '../store';
import { V, InputDinheiro, Sheet, Campo, toast, navegar } from '../ui/base';
import { lerBackup, lerLancamentos } from '../lib/backup';
import { conferir, contaSugerida, juntar, lerOfx, lerPdf, type Leitura, type Linha } from '../lib/leitor';
import { fatura, saldoBanco } from '../lib/motor';
import { ajustarSaldo, atualizarVale } from '../acoes';
import { ddmm, dataCurta, nomeMesAno, r2 } from '../lib/formato';
import { CATEGORIAS } from '../lib/categorias';
import type { Banco, Categoria, Dados } from '../lib/tipos';

export function Atualizar() {
  const d = useDados();
  const arq = useRef<HTMLInputElement>(null);
  const [lendo, setLendo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [leitura, setLeitura] = useState<Leitura | null>(null);
  const [backup, setBackup] = useState<Dados | null>(null);

  async function abrir(f: File) {
    setErro(null); setLendo(true);
    try {
      const bytes = await f.arrayBuffer();
      const inicio = new TextDecoder('latin1').decode(bytes.slice(0, 2000));
      if (inicio.includes('%PDF')) {
        const { abrirPdf } = await import('../lib/pdf');
        const pedacos = await abrirPdf(bytes);
        if (pedacos.length < 5) return setErro('Este PDF é uma imagem, sem texto para ler. Mande no chat do Claude que ele prepara o arquivo.');
        const l = lerPdf(pedacos);
        if (!l || !l.txs.length) return setErro('Ainda não sei ler este PDF. Sei ler o extrato e a fatura do Itaú e o extrato do Bradesco. Para outros, use o formato OFX ou mande no chat do Claude.');
        return setLeitura(l);
      }
      let texto = new TextDecoder('utf-8').decode(bytes);
      if (/<OFX>/i.test(texto)) {
        if (texto.includes('\uFFFD')) texto = new TextDecoder('latin1').decode(bytes);
        const l = lerOfx(texto);
        return l?.txs.length ? setLeitura(l) : setErro('O arquivo do banco está vazio.');
      }
      let j: any; try { j = JSON.parse(texto); } catch { return setErro('Não reconheci esse arquivo. Escolha um PDF do banco, um OFX ou um arquivo do Claude (.json).'); }
      if (j?.tipo === 'lancamentos') {
        const r = lerLancamentos(j); if (!r.ok) return setErro(r.erro);
        const res = mesclarLancamentos(r.lancamentos);
        const cartaoId = r.fatura?.cartaoId ?? d.metodo.cartaoDoMetodoId ?? d.cartoes[0]?.id;
        if (r.fatura && cartaoId) mudarMes(r.fatura.mes, (m) => { m.faturaReal = { ...(m.faturaReal ?? {}), [cartaoId]: r.fatura!.total }; });
        toast(`${res.novos} novos e ${res.atualizados} atualizados`); return;
      }
      const r = lerBackup(j); if (!r.ok) return setErro(r.erro);
      setBackup(r.dados);
    } catch { setErro('Não consegui abrir esse arquivo. Se o PDF tiver senha, salve uma cópia sem senha e tente de novo.'); }
    finally { setLendo(false); }
  }

  const manuais = d.bancos.filter((b) => b.tipo === 'vale' || b.tipo === 'poupanca');
  const conferidos = [...d.bancos, ...d.cartoes].filter((x) => d.conferido?.[x.id]);
  return (
    <div class="tela">
      <header class="topo"><button class="voltar" onClick={() => navegar('/mais')}><ChevronLeft size={20} /> Mais</button><button class="link" onClick={() => navegar('/guia')}>Como fazer</button></header>
      <h1>Atualizar</h1>
      <section class="cartao centro caixa-arquivo">
        <span class="atalho-ic grande"><FileUp size={28} /></span>
        <strong>Extrato, fatura ou arquivo do Claude</strong>
        <p class="pequeno cinza">O app lê o PDF aqui mesmo no aparelho e mostra o que é novo antes de lançar.</p>
        <button class="btn primario" disabled={lendo} onClick={() => arq.current?.click()}>{lendo ? 'Lendo...' : 'Escolher arquivo'}</button>
        <input ref={arq} type="file" accept=".pdf,.ofx,.json,application/pdf,application/json,application/x-ofx" hidden onChange={(e) => { const i = e.target as HTMLInputElement; const f = i.files?.[0]; if (f) abrir(f).finally(() => { i.value = ''; }); }} />
        {erro && <p class="erro" role="alert">{erro}</p>}
      </section>

      {manuais.length > 0 && <section class="cartao">
        <h3 class="titulo-bloco">Acertar saldos</h3>
        <p class="pequeno cinza">Digite o saldo que aparece no app do vale ou da poupança.</p>
        {manuais.map((b) => <SaldoManual key={b.id + saldoBanco(d, b)} b={b} />)}
      </section>}

      {conferidos.length > 0 && <section class="cartao sem-pad">
        <h3 class="titulo-bloco pad">Conferido com o banco</h3>
        {conferidos.map((x) => <div class="linha-lista compacta"><CircleCheck size={18} class="ok-txt" /><span class="ll-meio"><strong>{x.nome}</strong></span><span class="cinza pequeno">até {ddmm(d.conferido![x.id])}</span></div>)}
      </section>}

      {leitura && <Conferencia l={leitura} onFechar={() => setLeitura(null)} />}
      {backup && <ImportarBackup novo={backup} onFechar={() => setBackup(null)} />}
    </div>
  );
}

function SaldoManual({ b }: { b: Banco }) {
  const d = useDados();
  const atual = saldoBanco(d, b);
  const [v, setV] = useState(atual);
  const dif = r2(v - atual);
  return (
    <div class="saldo-manual">
      <span class="pilha-mini"><strong>{b.nome}</strong>{dif !== 0 && <small class="cinza">{b.tipo === 'vale' ? (dif < 0 ? 'gastou ' : 'recebeu ') : 'diferença de '}<V v={Math.abs(dif)} /></small>}</span>
      <InputDinheiro valor={atual} onValor={setV} rotulo={`Saldo de ${b.nome}`} />
      <button class="mini-btn" disabled={dif === 0} onClick={() => { if (b.tipo === 'vale') atualizarVale(b, dif); else ajustarSaldo(b.id, dif); }}>Salvar</button>
    </div>
  );
}

function Conferencia({ l, onFechar }: { l: Leitura; onFechar: () => void }) {
  const d = useDados();
  const [conta, setConta] = useState(contaSugerida(d, l));
  const [fora, setFora] = useState<Set<number>>(new Set());
  const [cats, setCats] = useState<Record<number, Categoria>>({});
  const [k, setK] = useState(() => (conta ? conferir(d, l, conta) : null));
  const trocar = (id: string) => { setConta(id); setK(id ? conferir(d, l, id) : null); setFora(new Set()); setCats({}); };
  const opcoes = l.origem === 'itau-fatura' ? d.cartoes : l.origem === 'ofx' ? [...d.bancos.filter((b) => b.tipo !== 'vale'), ...d.cartoes] : d.bancos.filter((b) => b.tipo !== 'vale');
  const novas = k ? k.linhas.map((x, i) => ({ x, i })).filter(({ x }) => x.novos.length) : [];
  const escolhidas = novas.filter(({ i }) => !fora.has(i));
  const banco = d.bancos.find((b) => b.id === conta), cartao = d.cartoes.find((c) => c.id === conta);
  const linhasDe = ({ x, i }: { x: Linha; i: number }) => x.novos.map((n) => (cats[i] ? { ...n, categoria: cats[i] } : n));

  // depois de lançar, o app bate com o banco?
  const depois: Dados = { ...d, lancamentos: [...d.lancamentos, ...escolhidas.flatMap(linhasDe)] };
  const alvo = cartao ? l.total : l.saldo;
  const noApp = cartao && l.fatura ? fatura(depois, cartao, l.fatura).calculado : banco ? saldoBanco(depois, banco, l.ate || undefined) : undefined;
  const dif = alvo != null && noApp != null ? r2(alvo - noApp) : null;

  function lancar() {
    const lista = escolhidas.flatMap(linhasDe);
    mudar((dd) => {
      dd.lancamentos.push(...lista);
      for (const x of k!.linhas) if (x.existente) { const e = dd.lancamentos.find((y) => y.id === x.existente!.id); if (e) e.bruto ??= x.tx.bruto; }
      // hoje ainda pode ter movimento depois do extrato: confere até ontem
      const ate = l.ate >= hoje() ? r1(hoje()) : l.ate;
      if (ate > (dd.conferido?.[conta] ?? '')) dd.conferido = { ...(dd.conferido ?? {}), [conta]: ate };
    });
    toast(lista.length ? `${escolhidas.length} lançados` : 'Tudo certo, nada novo'); onFechar(); navegar(`/extrato?conta=${conta}`);
  }
  return (
    <Sheet aberto onFechar={onFechar} titulo={l.origem === 'itau-fatura' && l.fatura ? `Fatura de ${nomeMesAno(l.fatura)}` : 'Conferir extrato'}
      rodape={<button class="btn primario largo" disabled={!k} onClick={lancar}>{escolhidas.length ? `Lançar ${escolhidas.length} ${escolhidas.length === 1 ? 'novo' : 'novos'}` : 'Concluir'}</button>}>
      <div class="form">
        <Campo rotulo="É de qual conta?"><select value={conta} onChange={(e) => trocar((e.target as HTMLSelectElement).value)}><option value="">Escolha</option>{opcoes.map((b) => <option value={b.id}>{b.nome}</option>)}</select></Campo>
        {k && <>
          <p class="texto">{k.iguais > 0 && <><strong>{k.iguais}</strong> já estavam no app. </>}{novas.length ? <><strong>{novas.length}</strong> {novas.length === 1 ? 'é novo' : 'são novos'}. Desmarque o que não quiser.</> : 'Nada novo para lançar.'}</p>
          {dif != null && (Math.abs(dif) < 0.02
            ? <div class="alerta ok"><CircleCheck size={20} /><span>{cartao ? 'O total da fatura bate' : 'O saldo bate'} com o banco: <V v={alvo!} />.</span></div>
            : <div class="alerta atencao"><TriangleAlert size={20} /><span>O banco mostra <V v={alvo!} /> e o app ficaria com <V v={noApp!} />. Pode haver algo repetido ou faltando.</span></div>)}
          {novas.length > 0 && <div class="cartao sem-pad">
            {novas.map(({ x, i }) => {
              const n = x.novos[0], on = !fora.has(i), transf = n.tipo === 'transferencia';
              return (
                <div class={'linha-lista' + (on ? '' : ' inativa')} key={i}>
                  <input type="checkbox" class="caixa" checked={on} aria-label={`Lançar ${n.descricao}`} onChange={() => setFora((s) => { const c = new Set(s); if (c.has(i)) c.delete(i); else c.add(i); return c; })} />
                  <span class="ll-meio"><strong>{n.descricao}</strong><small>{dataCurta(x.tx.data)}{x.novos.length > 1 ? ` · mais ${x.novos.length - 1} parcelas` : ''}</small>
                    {!transf && !n.recorrenciaId && <select class="mini-select" aria-label={`Categoria de ${n.descricao}`} value={cats[i] ?? n.categoria} onChange={(e) => setCats({ ...cats, [i]: (e.target as HTMLSelectElement).value as Categoria })}>{CATEGORIAS.map((c) => <option value={c.id}>{c.nome}</option>)}</select>}
                    {transf && <small>entre suas contas</small>}{n.recorrenciaId && <small class="ok-txt">marca a conta do mês como {x.tx.valor > 0 ? 'recebida' : 'paga'}</small>}
                  </span>
                  <span class={'ll-valor' + (x.tx.valor > 0 ? ' ok-txt' : '')}><V v={Math.abs(x.tx.valor)} sinal={x.tx.valor > 0 ? '+' : '−'} /></span>
                </div>
              );
            })}
          </div>}
        </>}
      </div>
    </Sheet>
  );
}
const r1 = (h: string) => { const t = new Date(h + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() - 1); return t.toISOString().slice(0, 10); };

function ImportarBackup({ novo, onFechar }: { novo: Dados; onFechar: () => void }) {
  const d = useDados();
  const vazio = !d.bancos.length;
  const j = juntar(d, novo);
  const usar = (x: Dados, msg: string) => { substituirTudo(x); toast(msg); onFechar(); navegar('/'); };
  return (
    <Sheet aberto onFechar={onFechar} titulo="Arquivo com seus dados"
      rodape={<div class="pilha">
        <button class="btn primario" onClick={() => usar(vazio ? novo : j.dados, 'App atualizado')}>{vazio ? 'Colocar no app' : 'Juntar com o que já tenho'}</button>
        {!vazio && <button class="btn secundario" onClick={() => usar(novo, 'Dados trocados')}>Trocar tudo pelo arquivo</button>}
      </div>}>
      <div class="pilha">
        <p class="texto">O arquivo tem <strong>{novo.bancos.length}</strong> contas e vales, <strong>{novo.cartoes.length}</strong> {novo.cartoes.length === 1 ? 'cartão' : 'cartões'} e <strong>{novo.lancamentos.length}</strong> lançamentos.</p>
        {!vazio && <>
          <p class="texto"><strong>Juntar</strong> mantém seus desejos, ajustes e o que você anotou depois do último extrato, sem repetir.</p>
          {j.mantidos.length > 0 && <div class="cartao"><h3 class="titulo-bloco">Seus, que continuam ({j.mantidos.length})</h3>{j.mantidos.map((l) => <small>{ddmm(l.data)} · {l.descricao} · <V v={l.valor} /></small>)}</div>}
          {j.deFora.length > 0 && <div class="cartao"><h3 class="titulo-bloco atencao-txt">Não aparecem no banco e vão sair ({j.deFora.length})</h3>{j.deFora.map((l) => <small>{ddmm(l.data)} · {l.descricao} · <V v={l.valor} /></small>)}</div>}
        </>}
      </div>
    </Sheet>
  );
}
