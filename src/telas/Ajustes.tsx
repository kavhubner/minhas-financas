import { useState } from 'preact/hooks';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-preact';
import { useEstado, mudar, marcarBackup, apagarTudo, hoje } from '../store';
import { V, Segmentos, Campo, InputDinheiro, toast, navegar, emit } from '../ui/base';
import { montarBackup } from '../lib/backup';
import { limiteDoCartao, plano, saldoBanco } from '../lib/motor';
import { editar } from './cadastros';
import { mesAtual } from '../lib/calendario';
import { haQuanto, dataLonga, r2 } from '../lib/formato';
import type { Dados } from '../lib/tipos';
import { hashPin } from './Pin';

export async function exportarBackup(d: Dados) {
  const json = JSON.stringify(montarBackup(d), null, 2);
  const nome = `financas-${hoje()}.json`;
  const arquivo = new File([json], nome, { type: 'application/json' });
  const nav = navigator as any;
  if (/Android|iPhone|iPad/i.test(navigator.userAgent) && nav.canShare?.({ files: [arquivo] })) {
    try { await nav.share({ files: [arquivo], title: nome }); marcarBackup(); toast('Backup pronto'); return; } catch { /* cancelado: baixa */ }
  }
  const url = URL.createObjectURL(arquivo);
  const a = document.createElement('a'); a.href = url; a.download = nome; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  marcarBackup(); toast('Backup baixado');
}

export function Ajustes({ secao }: { secao?: string }) {
  if (secao === 'guardar') return <Guardar />;
  if (secao === 'metodo') return <Metodo />;
  if (secao === 'perfil') return <Perfil />;
  if (secao === 'seguranca') return <Seguranca />;
  if (secao === 'backup') return <BackupTela />;
  if (secao === 'instalar') return <Instalar />;
  if (secao === 'apagar') return <Apagar />;
  return <Bancos />;
}

const Volta = ({ titulo }: { titulo: string }) => (
  <><header class="topo"><button class="voltar" onClick={() => navegar('/mais')}><ChevronLeft size={20} /> Menu</button></header><h1>{titulo}</h1></>
);

function Perfil() {
  const { dados: d } = useEstado();
  const [nome, setNome] = useState(d.perfil.nome);
  return (
    <div class="tela"><Volta titulo="Perfil" />
      <div class="cartao form">
        <Campo rotulo="Seu nome"><input value={nome} onInput={(e) => setNome((e.target as HTMLInputElement).value)} /></Campo>
        <button class="btn primario" onClick={() => { mudar((dd) => { dd.perfil.nome = nome.trim(); }); toast('Salvo'); }}>Salvar</button>
      </div>
    </div>
  );
}

/** Quanto guardar por mês, em reais ou em % do salário. Desconta do "Livre para gastar". */
function Guardar() {
  const { dados: d } = useEstado();
  const [modo, setModo] = useState<'valor' | 'pct'>(d.metodo.guardarPct != null ? 'pct' : 'valor');
  const [valor, setValor] = useState(d.metodo.guardarMes ?? 0);
  const [pc, setPc] = useState(d.metodo.guardarPct ?? 0);
  const renda = plano(d, mesAtual(hoje()), hoje()).renda;
  const salvar = () => {
    mudar((x) => { if (modo === 'pct') { x.metodo.guardarPct = pc; delete x.metodo.guardarMes; } else { x.metodo.guardarMes = r2(valor); delete x.metodo.guardarPct; } });
    toast('Salvo'); navegar('/');
  };
  return (
    <div class="tela"><Volta titulo="Quanto quero guardar" />
      <div class="cartao form">
        <Segmentos opcoes={[{ id: 'valor', nome: 'Valor' }, { id: 'pct', nome: 'Porcentagem' }]} valor={modo} onValor={setModo} />
        {modo === 'valor' ? <Campo rotulo="Por mês"><InputDinheiro valor={valor || undefined} onValor={setValor} /></Campo>
          : <>
            <Campo rotulo="% do salário"><input type="number" inputMode="decimal" min={0} max={100} value={pc || ''} placeholder="0" onInput={(e) => setPc(Math.min(100, Math.max(0, Number((e.target as HTMLInputElement).value) || 0)))} /></Campo>
            <div class="linha-lista compacta"><span class="ll-meio"><strong>Por mês</strong></span><span class="ll-valor"><V v={r2(renda * pc / 100)} /></span></div>
          </>}
        <button class="btn primario" onClick={salvar}>Salvar</button>
      </div>
    </div>
  );
}

function Metodo() {
  const { dados: d } = useEstado();
  const [m, setM] = useState(structuredClone(d.metodo));
  const up = (fn: (x: typeof m) => void) => setM((o) => { const c = structuredClone(o); fn(c); return c; });
  const somaN = m.pct.minhas + m.pct.reserva + m.pct.desejos;
  const somaD = m.pctComDivida.minhas + m.pctComDivida.reserva + m.pctComDivida.desejos;
  const somaE = m.extras.reserva + m.extras.desejos + m.extras.livre;
  const num = (v: number, f: (n: number) => void, rot: string) => <Campo rotulo={rot}><input type="number" inputMode="numeric" min={0} max={100} value={v} onInput={(e) => f(Number((e.target as HTMLInputElement).value) || 0)} /></Campo>;
  return (
    <div class="tela"><Volta titulo="Método" />
      <section class="cartao form">
        <h3 class="titulo-bloco">Renda</h3>
        <p class="pequeno cinza">O salário vem da conta fixa do tipo Renda, em Contas &gt; Todo mês. Os percentuais abaixo valem para todos os meses; para mudar só um mês, use "Ajustar este mês" no Início. Com tudo em 0, o que sobra das contas fica livre para gastar.</p>
      </section>
      <section class="cartao form">
        <h3 class="titulo-bloco">Percentuais normais (% do salário)</h3>
        <div class="tres-col">{num(m.pct.minhas, (n) => up((x) => { x.pct.minhas = n; }), 'Minhas')}{num(m.pct.reserva, (n) => up((x) => { x.pct.reserva = n; }), 'Reserva')}{num(m.pct.desejos, (n) => up((x) => { x.pct.desejos = n; }), 'Desejos')}</div>
        {somaN > 100 && <p class="erro">A soma passa de 100% ({somaN}%).</p>}
        <h3 class="titulo-bloco">Enquanto houver dívida</h3>
        <div class="tres-col">{num(m.pctComDivida.minhas, (n) => up((x) => { x.pctComDivida.minhas = n; }), 'Minhas')}{num(m.pctComDivida.reserva, (n) => up((x) => { x.pctComDivida.reserva = n; }), 'Reserva')}{num(m.pctComDivida.desejos, (n) => up((x) => { x.pctComDivida.desejos = n; }), 'Desejos')}</div>
        {somaD > 100 && <p class="erro">A soma passa de 100% ({somaD}%).</p>}
        <h3 class="titulo-bloco">Dinheiro extra (13º, férias)</h3>
        <div class="tres-col">{num(m.extras.reserva, (n) => up((x) => { x.extras.reserva = n; }), 'Reserva')}{num(m.extras.desejos, (n) => up((x) => { x.extras.desejos = n; }), 'Desejos')}{num(m.extras.livre, (n) => up((x) => { x.extras.livre = n; }), 'Livre')}</div>
        {somaE !== 100 && <p class="erro">A divisão dos extras precisa somar 100% (agora {somaE}%).</p>}
      </section>
      <section class="cartao form">
        <h3 class="titulo-bloco">Cartão</h3>
        <Campo rotulo="Teto mensal para compras no crédito" dica="Bem menor que o limite do banco."><InputDinheiro valor={m.tetoCartao} onValor={(v) => up((x) => { x.tetoCartao = v; })} /></Campo>
        <Campo rotulo="Cartão do método"><select value={m.cartaoDoMetodoId} onChange={(e) => up((x) => { x.cartaoDoMetodoId = (e.target as HTMLSelectElement).value; })}>{d.cartoes.map((c) => <option value={c.id}>{c.nome}</option>)}</select></Campo>
      </section>
      <section class="cartao form">
        <h3 class="titulo-bloco">Caixinhas</h3>
        <Campo rotulo="Reserva: quanto já tinha guardado"><InputDinheiro valor={m.reserva.saldoInicial} onValor={(v) => up((x) => { x.reserva.saldoInicial = v; })} /></Campo>
        <Campo rotulo="Reserva: primeiro marco"><InputDinheiro valor={m.reserva.marco} onValor={(v) => up((x) => { x.reserva.marco = v; })} /></Campo>
        <Campo rotulo="Reserva: meta"><InputDinheiro valor={m.reserva.meta} onValor={(v) => up((x) => { x.reserva.meta = v; })} /></Campo>
        <Campo rotulo="Desejos: quanto já tinha guardado"><InputDinheiro valor={m.desejosSaldoInicial} onValor={(v) => up((x) => { x.desejosSaldoInicial = v; })} /></Campo>
      </section>
      <button class="btn primario" disabled={somaE !== 100} onClick={() => { mudar((dd) => { dd.metodo = m; }); toast('Método salvo'); }}>Salvar método</button>
    </div>
  );
}

function BackupTela() {
  const { dados: d, ultimoBackupEm } = useEstado();
  return (
    <div class="tela"><Volta titulo="Backup" />
      <p class="texto">Seus dados ficam só neste aparelho. O backup é um arquivo com tudo, para guardar, passar para outro aparelho ou mandar no chat do Claude.</p>
      <div class="cartao pilha">
        <button class="btn primario" onClick={() => exportarBackup(d)}>Exportar backup</button>
        <small class="cinza centro">Último backup: {ultimoBackupEm ? `${dataLonga(ultimoBackupEm.slice(0, 10))} (${haQuanto(ultimoBackupEm)})` : 'nunca'}</small>
      </div>
      <button class="btn secundario" onClick={() => navegar('/atualizar')}>Colocar um backup no app</button>
    </div>
  );
}

function Bancos() {
  const { dados: d } = useEstado();
  const h = hoje();
  const nomeTipo = { corrente: 'conta corrente', poupanca: 'poupança', vale: 'vale' };
  return (
    <div class="tela"><Volta titulo="Bancos, cartões e vales" />
      <section class="cartao sem-pad">
        <div class="destaque-topo pad"><h3 class="titulo-bloco">Contas e vales</h3><button class="link" onClick={() => editar('bancos')}><Plus size={18} /> Nova</button></div>
        {d.bancos.map((b) => (
          <button class="linha-lista clicavel" onClick={() => editar('bancos', { ...b, tipo: b.tipo ?? 'corrente' })}>
            <i class="bolinha grande" style={{ background: b.cor }} />
            <span class="ll-meio"><strong>{b.nome}</strong><small>{nomeTipo[b.tipo ?? 'corrente']}</small></span>
            <span class="ll-valor"><V v={saldoBanco(d, b)} /></span><ChevronRight size={18} />
          </button>
        ))}
      </section>
      <section class="cartao sem-pad">
        <div class="destaque-topo pad"><h3 class="titulo-bloco">Cartões de crédito</h3><button class="link" onClick={() => editar('cartoes')}><Plus size={18} /> Novo</button></div>
        {d.cartoes.length === 0 && <p class="cinza pad">Nenhum cartão.</p>}
        {d.cartoes.map((c) => (
          <button class="linha-lista clicavel" onClick={() => editar('cartoes', c)}>
            <span class="ll-meio"><strong>{c.nome}</strong><small>fecha dia {c.diaFechamento} · vence dia {c.diaVencimento}</small></span>
            <span class="ll-valor"><V v={limiteDoCartao(d, c, h).livre} /></span><ChevronRight size={18} />
          </button>
        ))}
      </section>
    </div>
  );
}

function Seguranca() {
  const { dados: d } = useEstado();
  const [pin, setPin] = useState('');
  const tem = !!d.perfil.pinHash;
  return (
    <div class="tela"><Volta titulo="Segurança" />
      <p class="texto">O PIN é uma trava de privacidade para quem pegar seu aparelho. Ele não criptografa os dados.</p>
      <div class="cartao form">
        <Campo rotulo={tem ? 'Novo PIN de 4 dígitos' : 'Crie um PIN de 4 dígitos'}>
          <input inputMode="numeric" type="password" maxLength={4} autoComplete="off" value={pin} onInput={(e) => setPin((e.target as HTMLInputElement).value.replace(/\D/g, '').slice(0, 4))} />
        </Campo>
        <button class="btn primario" onClick={async () => { if (pin.length !== 4) return toast('O PIN precisa ter 4 dígitos.'); const h = await hashPin(pin); mudar((dd) => { dd.perfil.pinHash = h; }); setPin(''); toast(tem ? 'PIN trocado' : 'PIN criado'); }}>{tem ? 'Trocar PIN' : 'Criar PIN'}</button>
        {tem && <button class="btn secundario perigo-txt" onClick={() => { mudar((dd) => { delete dd.perfil.pinHash; }); toast('PIN removido'); }}>Remover PIN</button>}
      </div>
      <p class="cinza pequeno">Com PIN, o app pede a senha ao abrir e depois de 5 minutos fechado.</p>
    </div>
  );
}

function Instalar() {
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  const instalado = matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone;
  const pronto = (window as any).__eventoInstalar;
  return (
    <div class="tela"><Volta titulo="Instalar o app" />
      {instalado ? <p class="texto ok-txt">O app já está instalado neste aparelho. 🎉</p> : <>
        {pronto && <button class="btn primario" onClick={async () => { pronto.prompt(); await pronto.userChoice; (window as any).__eventoInstalar = null; emit('instalado'); }}>Instalar agora</button>}
        <div class="cartao pilha">
          {ios ? <ol class="passos">
            <li>Abra este link no <strong>Safari</strong>.</li>
            <li>Toque no botão <strong>Compartilhar</strong> (quadrado com seta para cima).</li>
            <li>Escolha <strong>Adicionar à Tela de Início</strong> e toque em <strong>Adicionar</strong>.</li>
          </ol> : <ol class="passos">
            <li><strong>Android:</strong> no Chrome, menu ⋮ e depois <strong>Instalar app</strong> ou <strong>Adicionar à tela inicial</strong>.</li>
            <li><strong>PC:</strong> no Chrome ou Edge, clique no ícone de instalar na barra de endereço (um monitor com seta) ou no menu ⋮, <strong>Transmitir, salvar e compartilhar</strong>, <strong>Instalar página como app</strong>.</li>
          </ol>}
        </div>
        {ios && <p class="pequeno atencao-txt">No iPhone, o app da tela de início guarda os dados separado do Safari. Importe o backup depois de instalar, já dentro do app.</p>}
      </>}
    </div>
  );
}

function Apagar() {
  const [txt, setTxt] = useState('');
  return (
    <div class="tela"><Volta titulo="Apagar todos os dados" />
      <p class="texto">Isso apaga bancos, cartões, lançamentos, contas fixas e desejos deste aparelho. Exporte um backup antes, se quiser guardar.</p>
      <div class="cartao form">
        <Campo rotulo='Digite APAGAR para confirmar'><input value={txt} onInput={(e) => setTxt((e.target as HTMLInputElement).value)} autoCapitalize="characters" /></Campo>
        <button class="btn perigo" disabled={txt.trim().toUpperCase() !== 'APAGAR'} onClick={() => { apagarTudo(); toast('Tudo apagado'); navegar('/'); }}>Apagar tudo</button>
      </div>
    </div>
  );
}
