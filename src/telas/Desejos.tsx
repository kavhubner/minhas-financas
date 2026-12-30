import { useState } from 'preact/hooks';
import { ArrowUp, ArrowDown, ChevronLeft, ChevronDown, Plus } from 'lucide-preact';
import { useDados, mudar, hoje } from '../store';
import type { Lancamento } from '../lib/tipos';
import { V, Barra, Sheet, Campo, InputDinheiro, Confirmar, Chips, navegar, toast, Vazio } from '../ui/base';
import { LinhaMeta } from '../ui/graficos';
import { bancosDe, previsaoDesejos, ritmoDesejos, saldoCaixinha, projecao, verificarGasto, depositadoNoMes, plano } from '../lib/motor';
import { separarNaCaixinha } from '../acoes';
import { addMeses, mesAtual } from '../lib/calendario';
import { brl, nomeMesAno, mesCurto, novoId, r2, dataLonga } from '../lib/formato';
import { EMOJIS } from '../lib/categorias';
import type { Desejo } from '../lib/tipos';

export function Desejos({ id }: { id?: string }) {
  const d = useDados();
  const h = hoje();
  const [novo, setNovo] = useState<Desejo | null>(null);
  const [verRealizados, setVerRealizados] = useState(false);
  const [guardar, setGuardar] = useState<number | null>(null);
  if (id) return <Simulacao id={id} />;
  const saldo = saldoCaixinha(d, 'desejos');
  const prev = previsaoDesejos(d, h);
  const ritmo = ritmoDesejos(d, h);
  const realizados = d.desejos.filter((x) => x.realizadoEm);
  const mover = (i: number, dir: -1 | 1) => mudar((dd) => {
    const ativos = dd.desejos.filter((x) => !x.realizadoEm).sort((a, b) => a.ordem - b.ordem);
    const j = i + dir; if (j < 0 || j >= ativos.length) return;
    [ativos[i], ativos[j]] = [ativos[j], ativos[i]];
    ativos.forEach((x, k) => (x.ordem = k + 1));
  });
  const fraseRitmo = ritmo.atual > 0
    ? <>Recebe <V v={ritmo.atual} /> por mês.</>
    : ritmo.depois > 0 && ritmo.comecaEm
      ? <>Por enquanto não recebe nada: o dinheiro do mês vai para a dívida e as parcelas. A partir de {nomeMesAno(ritmo.comecaEm)} recebe <V v={ritmo.depois} /> por mês.</>
      : <>Hoje nada é separado por mês para os desejos. Defina um valor e o app calcula quando cada um dá.</>;
  const M = mesAtual(h);
  const pl = plano(d, M, h);
  const falta = Math.max(0, r2(pl.desejos - depositadoNoMes(d, 'desejos', M)));

  return (
    <div class="tela">
      <header class="topo"><button class="voltar" onClick={() => navegar('/mais')}><ChevronLeft size={20} /> Mais</button></header>
      <header class="topo"><h1>Desejos</h1><button class="icone-btn" aria-label="Novo desejo" onClick={() => setNovo(novoDesejo(d.desejos))}><Plus size={22} /></button></header>
      <section>
        <span class="rotulo">Guardado na caixinha</span>
        <div class="numero-grande desejos-txt"><V v={saldo} /></div>
        <p class="cinza pequeno">{fraseRitmo}</p>
        {ritmo.atual <= 0 && ritmo.depois <= 0 && <button class="btn secundario" onClick={() => navegar('/ajustes/metodo')}>Definir quanto guardar por mês</button>}
        {falta > 0 && <button class="btn secundario" onClick={() => setGuardar(falta)}>Guardar <V v={falta} /> deste mês</button>}
      </section>

      {prev.length === 0 && <Vazio emoji="✨" frase="O que você quer conquistar?"><button class="btn primario" onClick={() => setNovo(novoDesejo(d.desejos))}>Novo desejo</button></Vazio>}

      {prev.map((p, i) => (
        <article class="cartao desejo">
          <button class="desejo-corpo" onClick={() => navegar('/desejos/' + p.desejo.id)}>
            <span class="desejo-emoji" aria-hidden="true">{p.desejo.emoji ?? '✨'}</span>
            <span class="pilha-mini">
              <strong class="desejo-nome">{p.desejo.nome}</strong>
              <span><V v={p.desejo.valor} /></span>
            </span>
          </button>
          <div class="desejo-ordem">
            <button class="icone-btn" aria-label={`Subir ${p.desejo.nome}`} disabled={i === 0} onClick={() => mover(i, -1)}><ArrowUp size={18} /></button>
            <button class="icone-btn" aria-label={`Descer ${p.desejo.nome}`} disabled={i === prev.length - 1} onClick={() => mover(i, 1)}><ArrowDown size={18} /></button>
          </div>
          <div class="desejo-rodape">
            <Barra v={p.desejo.valor ? p.guardado / p.desejo.valor : 0} cor="var(--desejos)" />
            <div class="destaque-topo pequeno">
              <span>{p.falta > 0 ? <>Faltam <V v={p.falta} /></> : 'Completo'}</span>
              <span class={p.pronto ? 'ok-txt' : 'cinza'}>{p.pronto ? 'Já dá para realizar! 🎉' : p.quando ? `Previsto para ${nomeMesAno(p.quando)}` : ritmo.atual > 0 || ritmo.depois > 0 ? 'Mais de 5 anos no ritmo atual' : 'Sem valor por mês definido'}</span>
            </div>
          </div>
        </article>
      ))}

      {realizados.length > 0 && <section class="cartao">
        <button class="recolhivel" aria-expanded={verRealizados} onClick={() => setVerRealizados(!verRealizados)}><h3 class="titulo-bloco">Realizados ({realizados.length})</h3><ChevronDown size={20} style={{ transform: verRealizados ? 'rotate(180deg)' : '' }} /></button>
        {verRealizados && realizados.map((x) => <div class="linha-lista"><span aria-hidden="true">{x.emoji}</span><span class="ll-meio"><strong>{x.nome}</strong><small>{dataLonga(x.realizadoEm!)}</small></span><span class="ll-valor"><V v={x.valor} /></span></div>)}
      </section>}

      <EditorDesejo desejo={novo} onFechar={() => setNovo(null)} />
      <GuardarDesejos valor={guardar} onFechar={() => setGuardar(null)} />
    </div>
  );
}

function GuardarDesejos({ valor, onFechar }: { valor: number | null; onFechar: () => void }) {
  const d = useDados();
  const [v, setV] = useState(0);
  const [banco, setBanco] = useState('');
  const [ultimo, setUltimo] = useState<number | null>(null);
  if (valor !== ultimo) { setUltimo(valor); if (valor != null) { setV(valor); setBanco(d.bancos[0]?.id ?? ''); } }
  if (valor == null) return null;
  return (
    <Sheet aberto onFechar={onFechar} titulo="Guardar na caixinha Desejos"
      rodape={<button class="btn primario largo" onClick={() => { if (!(v > 0) || !banco) return toast('Preencha o valor e o banco.'); separarNaCaixinha('desejos', v, banco, mesAtual(hoje())); onFechar(); }}>Guardar</button>}>
      <div class="form">
        <InputDinheiro valor={v} onValor={setV} grande rotulo="Valor" />
        <Campo rotulo="Sai do banco"><Chips rolar opcoes={bancosDe(d).map((b) => ({ id: b.id, nome: b.nome, cor: b.cor }))} valor={banco} onValor={setBanco} /></Campo>
        <p class="pequeno cinza">O dinheiro continua no banco, mas sai do saldo livre para não ser gasto.</p>
      </div>
    </Sheet>
  );
}

const novoDesejo = (lista: Desejo[]): Desejo => ({ id: novoId('w'), nome: '', valor: 0, emoji: '✨', ordem: Math.max(0, ...lista.map((x) => x.ordem)) + 1, criadoEm: hoje() });

function EditorDesejo({ desejo, onFechar }: { desejo: Desejo | null; onFechar: () => void }) {
  const [v, setV] = useState<Desejo | null>(desejo);
  const [ultimo, setUltimo] = useState(desejo);
  if (ultimo !== desejo) { setUltimo(desejo); setV(desejo); }
  if (!desejo || !v) return null;
  const up = (p: Partial<Desejo>) => setV({ ...v, ...p });
  return (
    <Sheet aberto onFechar={onFechar} titulo={v.nome ? v.nome : 'Novo desejo'}
      rodape={<button class="btn primario largo" onClick={() => {
        if (!v.nome.trim() || !(v.valor > 0)) return toast('Preencha o nome e o valor.');
        mudar((dd) => { const i = dd.desejos.findIndex((x) => x.id === v.id); if (i >= 0) dd.desejos[i] = v; else dd.desejos.push(v); });
        toast('Salvo'); onFechar();
      }}>Salvar</button>}>
      <div class="form">
        <Campo rotulo="O que você quer"><input value={v.nome} onInput={(e) => up({ nome: (e.target as HTMLInputElement).value })} placeholder="Ex.: Viagem para a praia" /></Campo>
        <Campo rotulo="Quanto custa"><InputDinheiro valor={v.valor || undefined} onValor={(x) => up({ valor: x })} /></Campo>
        <div class="campo"><span class="campo-rotulo">Emoji</span>
          <div class="emojis">{EMOJIS.map((e) => <button class={'emoji' + (v.emoji === e ? ' on' : '')} aria-pressed={v.emoji === e} onClick={() => up({ emoji: e })}>{e}</button>)}</div>
        </div>
        <Campo rotulo="Link (opcional)"><input type="url" value={v.link ?? ''} onInput={(e) => up({ link: (e.target as HTMLInputElement).value || undefined })} placeholder="https://" /></Campo>
      </div>
    </Sheet>
  );
}

function Simulacao({ id }: { id: string }) {
  const d = useDados();
  const h = hoje();
  const [meses, setMeses] = useState(6);
  const [mensal, setMensal] = useState(0);
  const [editar, setEditar] = useState<Desejo | null>(null);
  const [remover, setRemover] = useState(false);
  const [festa, setFesta] = useState(false);
  const x = d.desejos.find((w) => w.id === id);
  if (!x) return <div class="tela"><Voltar /><Vazio emoji="🤔" frase="Esse desejo não existe mais." /></div>;
  const prev = previsaoDesejos(d, h).find((p) => p.desejo.id === id);
  const falta = prev?.falta ?? 0;
  const guardado = prev?.guardado ?? 0;
  const M0 = mesAtual(h);
  const ritmoMetodo = projecao(d, h, 1)[0]?.desejos ?? 0;
  const precisa = r2(falta / meses);
  const diferenca = r2(precisa - ritmoMetodo);
  const mesesInverso = mensal > 0 ? Math.ceil(falta / mensal) : null;
  const porMes = mensal > 0 ? mensal : precisa;
  const pontos = Array.from({ length: Math.min(37, Math.ceil(falta / Math.max(porMes, 0.01)) + 1) }, (_, i) => ({ rot: i === 0 ? 'hoje' : mesCurto(addMeses(M0, i)), valor: Math.min(x.valor, guardado + porMes * i) }));

  return (
    <div class="tela">
      <Voltar />
      <section class="centro">
        <div class="desejo-emoji grande" aria-hidden="true">{x.emoji ?? '✨'}</div>
        <h1>{x.nome}</h1>
        <div class="numero-medio"><V v={x.valor} /></div>
        <Barra v={x.valor ? guardado / x.valor : 0} cor="var(--desejos)" />
        <p class="cinza pequeno">{falta > 0 ? <>Guardado <V v={guardado} />. Faltam <V v={falta} />.</> : 'O dinheiro já está guardado!'}</p>
        {x.link && <a class="link" href={x.link} target="_blank" rel="noopener">Abrir link</a>}
      </section>

      {falta > 0 && <>
        <section class="cartao">
          <label class="campo"><span class="campo-rotulo">Quero realizar em <strong>{meses} {meses === 1 ? 'mês' : 'meses'}</strong></span>
            <input type="range" min={1} max={36} value={meses} onInput={(e) => { setMeses(Number((e.target as HTMLInputElement).value)); setMensal(0); }} />
          </label>
          <p>Guardando <strong><V v={precisa} /></strong> por mês, dá em {nomeMesAno(addMeses(M0, meses))}.</p>
          <p class={diferenca <= 0 ? 'ok-txt' : 'atencao-txt'}>
            {diferenca <= 0 ? <>O método já guarda <V v={ritmoMetodo} /> por mês. Cabe!</> : ritmoMetodo <= 0 ? <>Hoje o método não guarda nada para Desejos (está pausado até quitar a dívida). Os <V v={precisa} /> por mês sairiam de Minhas coisas ou de um extra.</> : <>O método já guarda <V v={ritmoMetodo} />. Faltariam <V v={diferenca} /> por mês, que sairiam de Minhas coisas ou de um extra.</>}
          </p>
        </section>
        <section class="cartao">
          <Campo rotulo="Ou: se eu guardar por mês"><InputDinheiro valor={mensal || undefined} onValor={setMensal} /></Campo>
          {mesesInverso && <p>Dá em <strong>{mesesInverso} {mesesInverso === 1 ? 'mês' : 'meses'}</strong>, em {nomeMesAno(addMeses(M0, mesesInverso))}.</p>}
          <LinhaMeta pontos={pontos} meta={x.valor} />
        </section>
      </>}

      {!x.realizadoEm && falta > 0 && <section class="cartao">
        <h3 class="titulo-bloco">E se eu comprar agora?</h3>
        {(() => {
          const deb = verificarGasto(d, h, { forma: 'debito', valor: x.valor });
          return <div class={'resposta ' + deb.nivel}><strong>No débito ou Pix: {deb.titulo.toLowerCase()}</strong><p>{deb.frase}</p></div>;
        })()}
        {(() => {
          const cred = verificarGasto(d, h, { forma: 'credito', valor: x.valor });
          return <div class={'resposta ' + cred.nivel}><strong>No crédito à vista: {cred.titulo.toLowerCase()}</strong><p>{cred.frase}</p></div>;
        })()}
      </section>}

      <p class="dica-fixa">Espere 72 horas antes de comprar. Parcelar só sem juros e com o dinheiro já guardado.</p>

      <div class="pilha">
        {!x.realizadoEm && <button class="btn primario" onClick={() => {
          const saldoCx = saldoCaixinha(d, 'desejos');
          const daCaixinha = r2(Math.max(0, Math.min(x.valor, saldoCx)));
          const doBanco = r2(x.valor - daCaixinha);
          mudar((dd) => {
            const w = dd.desejos.find((y) => y.id === id)!; w.realizadoEm = h;
            const base = { data: h, descricao: w.nome, tipo: 'saida', categoria: 'compras', status: 'pago', origem: 'manual', criadoEm: new Date().toISOString() } as const;
            if (daCaixinha > 0) dd.lancamentos.push({ ...base, id: novoId('l'), valor: daCaixinha, contaId: 'desejos' } as Lancamento);
            if (doBanco > 0 && dd.bancos[0]) dd.lancamentos.push({ ...base, id: novoId('l'), valor: doBanco, contaId: dd.bancos[0].id, observacao: 'Parte que faltou na caixinha Desejos' } as Lancamento);
          });
          if (doBanco > 0) toast(`${brl(daCaixinha)} saíram da caixinha e ${brl(doBanco)} do ${d.bancos[0]?.nome ?? 'banco'}. Dá para mudar no lançamento.`);
          setFesta(true); setTimeout(() => { setFesta(false); navegar('/desejos'); }, 1800);
        }}>Realizei!</button>}
        <div class="linha-botoes">
          <button class="btn secundario" onClick={() => setEditar(x)}>Editar</button>
          <button class="btn secundario perigo-txt" onClick={() => setRemover(true)}>Remover</button>
        </div>
      </div>
      {festa && <div class="festa" aria-live="polite"><span>🎉</span><strong>Parabéns! Você realizou {x.nome}.</strong></div>}
      <EditorDesejo desejo={editar} onFechar={() => setEditar(null)} />
      <Confirmar aberto={remover} titulo={`Remover ${x.nome}?`} frase="O desejo sai da lista. O dinheiro da caixinha continua lá." botao="Remover" perigo onFechar={() => setRemover(false)}
        onSim={() => { mudar((dd) => { dd.desejos = dd.desejos.filter((y) => y.id !== id); }); navegar('/desejos'); }} />
    </div>
  );
}

const Voltar = () => <button class="voltar" onClick={() => navegar('/desejos')}><ChevronLeft size={20} /> Desejos</button>;
export { brl };
