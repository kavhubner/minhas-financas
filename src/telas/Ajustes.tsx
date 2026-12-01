import { useRef, useState } from 'preact/hooks';
import { ChevronLeft, ChevronRight } from 'lucide-preact';
import { useEstado, mudar, mudarMes, substituirTudo, marcarBackup, apagarTudo, mesclarLancamentos, hoje } from '../store';
import { Campo, InputDinheiro, Sheet, toast, navegar, emit } from '../ui/base';
import { lerBackup, lerLancamentos, montarBackup } from '../lib/backup';
import { haQuanto, dataLonga } from '../lib/formato';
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
  if (secao === 'metodo') return <Metodo />;
  if (secao === 'perfil') return <Perfil />;
  if (secao === 'seguranca') return <Seguranca />;
  if (secao === 'backup') return <BackupTela />;
  if (secao === 'instalar') return <Instalar />;
  if (secao === 'apagar') return <Apagar />;
  return <Menu />;
}

function Menu() {
  const { dados: d, ultimoBackupEm } = useEstado();
  const item = (rota: string, nome: string, info?: string) => (
    <button class="linha-lista clicavel" onClick={() => navegar('/ajustes/' + rota)}><span class="ll-meio"><strong>{nome}</strong></span>{info && <span class="cinza pequeno">{info}</span>}<ChevronRight size={18} /></button>
  );
  return (
    <div class="tela">
      <header class="topo"><button class="voltar" onClick={() => navegar('/')}><ChevronLeft size={20} /> Início</button></header>
      <h1>Ajustes</h1>
      <div class="cartao sem-pad grupo">{item('perfil', 'Perfil', d.perfil.nome)}{item('metodo', 'Método')}</div>
      <div class="cartao sem-pad grupo">
        <button class="linha-lista clicavel" onClick={() => navegar('/lancamentos?aba=fixos')}><span class="ll-meio"><strong>Contas fixas, salário e parcelas</strong></span><span class="cinza pequeno">{d.recorrencias.length}</span><ChevronRight size={18} /></button>
        <button class="linha-lista clicavel" onClick={() => navegar('/lancamentos?aba=contas')}><span class="ll-meio"><strong>Bancos e cartões</strong></span><span class="cinza pequeno">{d.bancos.length + d.cartoes.length}</span><ChevronRight size={18} /></button>
      </div>
      <div class="cartao sem-pad grupo">{item('backup', 'Backup', ultimoBackupEm ? haQuanto(ultimoBackupEm) : 'nunca')}{item('seguranca', 'Segurança', d.perfil.pinHash ? 'PIN ligado' : 'sem PIN')}{item('instalar', 'Instalar o app')}</div>
      <div class="cartao sem-pad grupo"><button class="linha-lista clicavel perigo-txt" onClick={() => navegar('/ajustes/apagar')}><span class="ll-meio"><strong>Apagar todos os dados</strong></span></button></div>
      <p class="cinza pequeno centro">Seus dados ficam só neste aparelho.</p>
    </div>
  );
}

const Volta = ({ titulo }: { titulo: string }) => (
  <><header class="topo"><button class="voltar" onClick={() => navegar('/ajustes')}><ChevronLeft size={20} /> Ajustes</button></header><h1>{titulo}</h1></>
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
        <p class="pequeno cinza">O salário vem da conta fixa do tipo Renda, em Lançamentos &gt; Fixos. Os percentuais abaixo valem para todos os meses; para mudar só um mês, use "Ajustar este mês" no Início.</p>
        <Campo rotulo="VR (vale-refeição)"><InputDinheiro valor={m.vr} onValor={(v) => up((x) => { x.vr = v; })} /></Campo>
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
  const inBackup = useRef<HTMLInputElement>(null);
  const inLanc = useRef<HTMLInputElement>(null);
  const [previa, setPrevia] = useState<Dados | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [convertido, setConvertido] = useState(false);

  async function ler(f: File) { try { return JSON.parse(await f.text()); } catch { return null; } }
  return (
    <div class="tela"><Volta titulo="Backup" />
      <p class="texto">Sem servidor, cada aparelho guarda a própria cópia. O backup é um arquivo com tudo, para guardar ou passar para o outro aparelho.</p>
      <div class="cartao pilha">
        <button class="btn primario" onClick={() => exportarBackup(d)}>Exportar backup</button>
        <small class="cinza centro">Último backup: {ultimoBackupEm ? `${dataLonga(ultimoBackupEm.slice(0, 10))} (${haQuanto(ultimoBackupEm)})` : 'nunca'}</small>
      </div>
      <div class="cartao pilha">
        <button class="btn secundario" onClick={() => inBackup.current?.click()}>Importar backup</button>
        <small class="cinza">Substitui tudo neste aparelho pelos dados do arquivo.</small>
        <button class="btn secundario" onClick={() => inLanc.current?.click()}>Importar lançamentos</button>
        <small class="cinza">Para o arquivo da fatura que o Claude preparar. Junta ao extrato sem apagar nada.</small>
      </div>
      {erro && <p class="erro">{erro}</p>}
      <input ref={inBackup} type="file" accept=".json,application/json" hidden onChange={async (e) => {
        const f = (e.target as HTMLInputElement).files?.[0]; (e.target as HTMLInputElement).value = ''; if (!f) return;
        const j = await ler(f); const r = lerBackup(j);
        if (!r.ok) { setErro(j ? r.erro : 'Não consegui ler esse arquivo.'); return; }
        setErro(null); setPrevia(r.dados); setConvertido(r.convertido);
      }} />
      <input ref={inLanc} type="file" accept=".json,application/json" hidden onChange={async (e) => {
        const f = (e.target as HTMLInputElement).files?.[0]; (e.target as HTMLInputElement).value = ''; if (!f) return;
        const j = await ler(f); const r = lerLancamentos(j);
        if (!r.ok) { setErro(j ? r.erro : 'Não consegui ler esse arquivo.'); return; }
        setErro(null);
        const res = mesclarLancamentos(r.lancamentos);
        const fat = r.fatura;
        const cartaoId = fat?.cartaoId ?? d.metodo.cartaoDoMetodoId ?? d.cartoes[0]?.id;
        if (fat && cartaoId) mudarMes(fat.mes, (m) => { m.faturaReal = { ...(m.faturaReal ?? {}), [cartaoId]: fat.total }; });
        toast(`${res.novos} novos e ${res.atualizados} atualizados`);
      }} />
      <Sheet aberto={!!previa} onFechar={() => setPrevia(null)} titulo="Importar backup"
        rodape={<div class="linha-botoes"><button class="btn secundario" onClick={() => setPrevia(null)}>Cancelar</button><button class="btn primario" onClick={() => { substituirTudo(previa!); setPrevia(null); toast('Dados importados'); navegar('/'); }}>Substituir tudo</button></div>}>
        {previa && <div class="pilha">
          <p class="texto">O arquivo tem:</p>
          <ul class="resumo">
            <li><strong>{previa.bancos.length}</strong> bancos</li><li><strong>{previa.cartoes.length}</strong> cartões</li>
            <li><strong>{previa.lancamentos.length}</strong> lançamentos</li><li><strong>{previa.recorrencias.length}</strong> contas fixas</li>
            <li><strong>{previa.desejos.length}</strong> desejos</li>
          </ul>
          {convertido && <p class="pequeno cinza">Este backup é da versão antiga do app e foi convertido para a nova.</p>}
          <p class="pequeno atencao-txt">O que está neste aparelho agora será substituído.</p>
        </div>}
      </Sheet>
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
