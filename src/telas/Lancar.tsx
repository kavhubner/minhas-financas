import { useState } from 'preact/hooks';
import { Sheet, Segmentos, InputDinheiro, Campo, Chips, toast, useOn } from '../ui/base';
import { IconeCategoria } from '../ui/icones';
import { useDados, mudar, hoje } from '../store';
import { apagarLancamento } from '../acoes';
import { CATEGORIAS, sugerirCategoria } from '../lib/categorias';
import type { Categoria, Lancamento, Recorrencia } from '../lib/tipos';
import { novoId, r2, nomeMesAno, brl } from '../lib/formato';
import { addMeses, faturaDaCompra, mesAtual } from '../lib/calendario';
import { tipoConta } from '../lib/motor';

type Tipo = Lancamento['tipo'];
export interface AbrirLancar { mov?: Lancamento; tipo?: Tipo; valor?: number; descricao?: string; contaId?: string; paraId?: string }

export function Lancar() {
  const d = useDados();
  const [aberto, setAberto] = useState(false);
  const [edit, setEdit] = useState<Lancamento | null>(null);
  const [tipo, setTipo] = useState<Tipo>('saida');
  const [valor, setValor] = useState(0);
  const [desc, setDesc] = useState('');
  const [categoria, setCategoria] = useState<Categoria>('outros');
  const [catManual, setCatManual] = useState(false);
  const [conta, setConta] = useState('');
  const [para, setPara] = useState('');
  const [data, setData] = useState(hoje());
  const [local, setLocal] = useState('');
  const [agendar, setAgendar] = useState(false);
  const [fat, setFat] = useState(''); // fatura escolhida à mão; vazio segue a data
  const [repete, setRepete] = useState(false);
  const [parcelas, setParcelas] = useState(1);
  const [chave, setChave] = useState(0);

  useOn('lancar', (x?: AbrirLancar) => {
    const m = x?.mov;
    setEdit(m ?? null);
    setTipo(m?.tipo ?? x?.tipo ?? 'saida');
    setValor(m?.valor ?? x?.valor ?? 0);
    setDesc(m?.descricao ?? x?.descricao ?? '');
    setCategoria(m?.categoria ?? (x?.descricao ? sugerirCategoria(x.descricao) : null) ?? 'outros');
    setCatManual(!!m);
    setConta(m?.contaId ?? x?.contaId ?? d.bancos[0]?.id ?? '');
    setPara(m?.paraId ?? x?.paraId ?? '');
    setData(m?.data ?? hoje());
    setLocal(m?.local ?? '');
    setAgendar(m?.status === 'previsto');
    { const c = d.cartoes.find((k) => k.id === m?.contaId); setFat(m?.fatura && c && m.fatura !== faturaDaCompra(m.data, c.diaFechamento) ? m.fatura : ''); }
    setRepete(false); setParcelas(1);
    setChave((k) => k + 1);
    setAberto(true);
  });

  const bancos = d.bancos.map((b) => ({ id: b.id, nome: b.nome, cor: b.cor }));
  const correntesEPoup = d.bancos.filter((b) => b.tipo !== 'vale').map((b) => ({ id: b.id, nome: b.nome, cor: b.cor }));
  const cartoes = d.cartoes.map((c) => ({ id: c.id, nome: c.nome, cor: d.bancos.find((b) => b.id === c.bancoId)?.cor }));
  const caixinhas = [{ id: 'reserva', nome: 'Reserva', cor: '#0EA5E9' }, { id: 'desejos', nome: 'Desejos', cor: '#EC4899' }];
  const origens = tipo === 'saida' ? [...correntesEPoup, ...cartoes, ...bancos.filter((b) => !correntesEPoup.some((x) => x.id === b.id))] : tipo === 'entrada' ? bancos : [...correntesEPoup, ...caixinhas];
  const destinos = [...correntesEPoup, ...caixinhas, ...d.cartoes.map((c) => ({ id: c.id, nome: 'Fatura ' + c.nome }))].filter((x) => x.id !== conta);
  const cartao = tipo === 'saida' ? d.cartoes.find((c) => c.id === conta) : undefined;
  const Fcompra = cartao ? faturaDaCompra(data, cartao.diaFechamento) : null;
  const sugestoes = [...new Set(d.lancamentos.map((m) => m.descricao))].slice(0, 200);

  function onDesc(t: string) {
    setDesc(t);
    if (catManual) return;
    const anterior = [...d.lancamentos].reverse().find((m) => m.descricao.toLowerCase() === t.toLowerCase());
    const s = anterior?.categoria ?? sugerirCategoria(t);
    if (s) setCategoria(s);
  }

  function salvar() {
    if (!(valor > 0)) return toast('Digite um valor maior que zero.');
    if (!conta) return toast('Cadastre um banco primeiro, em Menu > Bancos, cartões e vales.');
    if (tipo === 'transferencia' && !para) return toast('Escolha para onde vai.');
    const nome = desc.trim() || (tipo === 'transferencia' ? 'Transferência' : tipo === 'entrada' ? 'Entrada' : 'Gasto');
    const cat: Categoria = tipo === 'transferencia' ? 'pix' : tipo === 'entrada' && categoria === 'outros' ? 'renda' : categoria;
    const base: Lancamento = {
      id: edit?.id ?? novoId('l'), data, valor: r2(valor), tipo, descricao: nome, categoria: cat, contaId: conta,
      status: agendar && !cartao ? 'previsto' : 'pago', origem: edit?.origem ?? 'manual', criadoEm: edit?.criadoEm ?? new Date().toISOString(),
    };
    if (tipo === 'transferencia') {
      base.paraId = para;
      const cDest = d.cartoes.find((c) => c.id === para);
      if (cDest) { base.faturaPaga = (edit?.paraId === para ? edit?.faturaPaga : undefined) ?? addMeses(faturaDaCompra(data, cDest.diaFechamento), -1); base.categoria = 'contas'; }
    }
    if (local.trim()) base.local = local.trim();
    if (cartao && !edit && fat) base.fatura = fat;
    if (edit) {
      if (cartao) base.fatura = fat || Fcompra!;
      for (const k of [...(cartao ? ['parcela'] as const : []), 'recorrenciaId', 'competencia', 'observacao', 'bruto'] as const) if (edit[k] != null) (base as any)[k] = edit[k];
      if (edit.faturaPaga && base.paraId === edit.paraId) base.faturaPaga = edit.faturaPaga;
      mudar((dd) => { dd.lancamentos = dd.lancamentos.map((m) => (m.id === edit.id ? base : m)); });
      toast('Salvo');
    } else if (cartao && parcelas > 1) {
      const pv = r2(valor / parcelas);
      const grupo = novoId('g');
      mudar((dd) => {
        for (let i = 0; i < parcelas; i++) dd.lancamentos.push({ ...base, id: novoId('l'), valor: pv, descricao: `${nome} (parcela ${i + 1} de ${parcelas})`, data: i === 0 ? data : `${addMeses(fat || Fcompra!, i - 1)}-01`, fatura: addMeses(fat || Fcompra!, i), parcela: { n: i + 1, total: parcelas, grupo } });
      });
      toast(`Lançado em ${parcelas}x de ${brl(pv)}`);
    } else if (repete && tipo !== 'transferencia') {
      const M = tipoConta(d, conta) === 'cartao' ? data.slice(0, 7) : mesAtual(data);
      const rec: Recorrencia = { id: novoId('r'), nome, especie: tipo === 'entrada' ? 'renda' : cartao ? 'assinatura' : 'conta', tipo, valor: r2(valor), variavel: false, categoria: cat, contaId: conta, dia: { tipo: 'fixo', n: Number(data.slice(8, 10)) }, inicio: M, ativa: true };
      mudar((dd) => {
        dd.recorrencias.push(rec);
        if (!agendar) dd.lancamentos.push({ ...base, recorrenciaId: rec.id, competencia: M, origem: 'recorrencia' });
      });
      toast('Salvo. Ele vai aparecer todo mês em Contas.');
    } else {
      mudar((dd) => { dd.lancamentos.push(base); });
      toast(base.status === 'previsto' ? 'Agendado' : 'Lançado');
    }
    setAberto(false);
  }

  return (
    <Sheet aberto={aberto} onFechar={() => setAberto(false)} titulo={edit ? 'Editar lançamento' : 'Novo lançamento'}
      rodape={<div class="linha-botoes">
        {edit && <button class="btn secundario perigo-txt" onClick={() => { apagarLancamento(edit.id); setAberto(false); }}>Apagar</button>}
        <button class="btn primario largo" onClick={salvar}>Salvar</button>
      </div>}>
      <div key={chave} class="form">
        {!edit?.recorrenciaId && <Segmentos opcoes={[{ id: 'saida', nome: 'Gasto' }, { id: 'entrada', nome: 'Entrada' }, { id: 'transferencia', nome: 'Transferência' }]} valor={tipo}
          onValor={(t) => { setTipo(t); if (t !== 'saida' && !d.bancos.some((b) => b.id === conta)) setConta(d.bancos[0]?.id ?? ''); }} />}
        <InputDinheiro valor={valor || undefined} onValor={setValor} grande autoFocus={!edit} rotulo="Valor" />

        {(tipo !== 'transferencia' || edit) && <Campo rotulo="Descrição">
          <input list="sugestoes-desc" value={desc} onInput={(e) => onDesc((e.target as HTMLInputElement).value)} placeholder={tipo === 'entrada' ? 'Ex.: Salário, freela' : 'Ex.: Uber, mercado, iFood'} />
          <datalist id="sugestoes-desc">{sugestoes.map((s) => <option value={s} />)}</datalist>
        </Campo>}

        <Campo rotulo={tipo === 'transferencia' ? 'De' : tipo === 'entrada' ? 'Entrou em' : 'Pago com'}>
          {origens.length ? <Chips opcoes={origens} valor={conta} onValor={setConta} rolar /> : <p class="dica">Cadastre um banco no Menu.</p>}
        </Campo>
        {cartao && Fcompra && <Campo rotulo="Fatura"><select value={fat || Fcompra} onChange={(e) => { const v = (e.target as HTMLSelectElement).value; setFat(v === Fcompra ? '' : v); }}>
          {[...new Set([fat || Fcompra, ...Array.from({ length: 5 }, (_, i) => addMeses(Fcompra, i - 2))])].sort().map((m) => <option value={m}>{nomeMesAno(m)}</option>)}</select></Campo>}

        {tipo === 'transferencia' && <Campo rotulo="Para"><Chips opcoes={destinos} valor={para} onValor={setPara} rolar /></Campo>}

        {tipo === 'saida' && <div class="campo">
          <span class="campo-rotulo">Categoria</span>
          <div class="grade-cat">
            {CATEGORIAS.filter((c) => c.id !== 'renda' && c.id !== 'ajuste').map((c) => (
              <button class={'cat-btn' + (categoria === c.id ? ' on' : '')} aria-pressed={categoria === c.id} onClick={() => { setCategoria(c.id); setCatManual(true); }}>
                <IconeCategoria id={c.id} tam={36} /><span>{c.nome}</span>
              </button>
            ))}
          </div>
        </div>}

        {cartao && !edit && <Campo rotulo="Parcelado em">
          <select value={parcelas} onChange={(e) => setParcelas(Number((e.target as HTMLSelectElement).value))}>
            {Array.from({ length: 24 }, (_, i) => <option value={i + 1}>{i === 0 ? 'À vista' : `${i + 1}x de ${brl(valor / (i + 1))}`}</option>)}
          </select>
        </Campo>}

        <Campo rotulo="Data"><input type="date" value={data} onInput={(e) => setData((e.target as HTMLInputElement).value || hoje())} /></Campo>

        {!cartao && tipo !== 'transferencia' && <label class="interruptor-linha"><span><strong>Ainda não aconteceu</strong><small>Fica como previsto até você marcar pago.</small></span>
          <input type="checkbox" role="switch" class="interruptor" checked={agendar} onChange={(e) => setAgendar((e.target as HTMLInputElement).checked)} /></label>}
        {!edit && tipo !== 'transferencia' && parcelas === 1 && <label class="interruptor-linha"><span><strong>Repete todo mês</strong><small>Vira uma conta fixa, com o botão Pago todo mês.</small></span>
          <input type="checkbox" role="switch" class="interruptor" checked={repete} onChange={(e) => setRepete((e.target as HTMLInputElement).checked)} /></label>}

        {tipo !== 'transferencia' && <Campo rotulo="Local (opcional)"><input value={local} onInput={(e) => setLocal((e.target as HTMLInputElement).value)} placeholder="Ex.: Shopping" /></Campo>}
      </div>
    </Sheet>
  );
}
