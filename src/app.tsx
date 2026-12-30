import { useEffect, useState } from 'preact/hooks';
import { House, ReceiptText, CalendarCheck, CreditCard, Plus } from 'lucide-preact';
import { useEstado, pedirArmazenamentoPersistente } from './store';
import { Toasts, emit, useOn } from './ui/base';
import { Inicio } from './telas/Inicio';
import { Extrato } from './telas/Extrato';
import { Contas, EditorPrevisto } from './telas/Contas';
import { Guia } from './telas/Mais';
import { Atualizar } from './telas/Atualizar';
import { Cartao } from './telas/Cartao';
import { Desejos } from './telas/Desejos';
import { Insights } from './telas/Insights';
import { Ajustes } from './telas/Ajustes';
import { Lancar } from './telas/Lancar';
import { EditorGlobal } from './telas/cadastros';
import { Trava } from './telas/Pin';

function useRota() {
  const ler = () => location.hash.replace(/^#/, '') || '/';
  const [r, setR] = useState(ler());
  useEffect(() => {
    const f = () => { setR(ler()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f);
  }, []);
  return r;
}

const ABAS = [
  { rota: '/', nome: 'Início', I: House },
  { rota: '/extrato', nome: 'Extrato', I: ReceiptText },
  { rota: '/contas', nome: 'Contas', I: CalendarCheck },
  { rota: '/cartao', nome: 'Cartão', I: CreditCard },
];

const CINCO_MIN = 5 * 60 * 1000;

export function App() {
  const { dados } = useEstado();
  const rota = useRota();
  const [caminho, qs] = rota.split('?');
  const params = new URLSearchParams(qs ?? '');
  const partes = caminho.split('/').filter(Boolean);
  const [travado, setTravado] = useState(!!dados.perfil.pinHash);
  const [, setInst] = useState(0);
  useOn('instalado', () => setInst((x) => x + 1));

  useEffect(() => {
    pedirArmazenamentoPersistente();
    let saiuEm = 0;
    const vis = () => {
      if (document.hidden) saiuEm = Date.now();
      else if (saiuEm && Date.now() - saiuEm > CINCO_MIN) setTravado(true);
    };
    document.addEventListener('visibilitychange', vis);
    return () => document.removeEventListener('visibilitychange', vis);
  }, []);

  if (travado && dados.perfil.pinHash) return <Trava hash={dados.perfil.pinHash} onAbrir={() => setTravado(false)} />;

  let tela;
  switch (partes[0]) {
    case 'extrato': tela = <Extrato key={rota} params={params} />; break;
    case 'contas': case 'lancamentos': tela = <Contas key={rota} params={params} />; break;
    case 'mais': tela = <Inicio menu />; break;
    case 'guia': tela = <Guia />; break;
    case 'atualizar': tela = <Atualizar key={rota} saldos={params.has('saldos')} />; break;
    case 'cartao': tela = <Cartao key={rota} params={params} />; break;
    case 'desejos': tela = <Desejos id={partes[1]} />; break;
    case 'insights': tela = <Insights key={rota} params={params} />; break;
    case 'ajustes': tela = <Ajustes secao={partes[1]} />; break;
    default: tela = <Inicio />;
  }
  const p0 = partes[0] ?? '';
  const ativa = ['mais', 'ajustes', 'desejos', 'insights', 'guia', 'atualizar'].includes(p0) ? '/' : p0 === 'lancamentos' ? '/contas' : '/' + p0;

  return (
    <div class="app">
      <nav class="nav" aria-label="Principal">
        <div class="nav-marca"><span class="logo">R$</span> Minhas Finanças</div>
        {ABAS.map(({ rota: r, nome, I }, i) => <>
          {i === 2 && <button class="nav-mais" aria-label="Lançar gasto ou entrada" onClick={() => emit('lancar')}><Plus size={26} /></button>}
          <a href={'#' + r} class={'nav-item' + (ativa === r ? ' on' : '')} aria-current={ativa === r ? 'page' : undefined}>
            <I size={22} /><span>{nome}</span>
          </a>
        </>)}
        <button class="nav-lancar" onClick={() => emit('lancar')}><Plus size={20} /> Lançar</button>
      </nav>
      <main class="conteudo">{tela}</main>
      <Lancar />
      <EditorGlobal />
      <EditorPrevisto />
      <Toasts />
    </div>
  );
}
