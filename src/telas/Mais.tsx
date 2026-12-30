import type { ComponentChildren } from 'preact';
import { RefreshCw, Scale, PiggyBank, Landmark, Repeat, SlidersHorizontal, Save, Lock, Smartphone, User, BookOpen, ChevronLeft, ChevronRight, Trash2 } from 'lucide-preact';
import { useEstado } from '../store';
import { V, Sheet, navegar } from '../ui/base';
import { haQuanto } from '../lib/formato';

/** Menu suspenso da tela inicial: atualizar, guardar, backup e ajustes. */
export function MenuApp({ aberto }: { aberto: boolean }) {
  const { dados: d, ultimoBackupEm } = useEstado();
  const item = (rota: string, I: any, nome: string, info?: ComponentChildren) => (
    <button class="linha-lista clicavel" onClick={() => navegar(rota)}><I size={20} class="cinza" /><span class="ll-meio"><strong>{nome}</strong></span>{info && <span class="cinza pequeno">{info}</span>}<ChevronRight size={18} class="cinza" /></button>
  );
  const m = d.metodo;
  return (
    <Sheet aberto={aberto} onFechar={() => navegar('/')} titulo="Menu">
      <div class="pilha">
        <div class="cartao sem-pad grupo">
          {item('/atualizar', RefreshCw, 'Atualizar com extrato')}
          {item('/atualizar?saldos=1', Scale, 'Acertar saldos')}
          {item('/ajustes/guardar', PiggyBank, 'Quanto quero guardar', m.guardarPct != null ? `${m.guardarPct}%` : m.guardarMes ? <V v={m.guardarMes} /> : undefined)}
          {item('/ajustes/backup', Save, 'Backup', ultimoBackupEm ? haQuanto(ultimoBackupEm) : 'nunca')}
        </div>
        <div class="cartao sem-pad grupo">
          {item('/ajustes/bancos', Landmark, 'Bancos, cartões e vales', String(d.bancos.length + d.cartoes.length))}
          {item('/contas?aba=fixos', Repeat, 'Contas de todo mês e salário', String(d.recorrencias.length))}
          {item('/ajustes/metodo', SlidersHorizontal, 'Teto do cartão e método')}
        </div>
        <div class="cartao sem-pad grupo">
          {item('/ajustes/perfil', User, 'Perfil', d.perfil.nome)}
          {item('/ajustes/seguranca', Lock, 'PIN', d.perfil.pinHash ? 'ligado' : 'desligado')}
          {item('/ajustes/instalar', Smartphone, 'Instalar o app')}
          {item('/guia', BookOpen, 'Como usar')}
          {item('/ajustes/apagar', Trash2, 'Apagar todos os dados')}
        </div>
      </div>
    </Sheet>
  );
}

const Passo = ({ titulo, children }: { titulo: string; children: ComponentChildren }) => <section class="cartao"><h3 class="titulo-bloco">{titulo}</h3><ol class="passos">{children}</ol></section>;
export function Guia() {
  return (
    <div class="tela">
      <header class="topo"><button class="voltar" onClick={() => navegar('/mais')}><ChevronLeft size={20} /> Menu</button></header>
      <h1>Como usar</h1>
      <p class="texto">Você não precisa anotar tudo. Uma vez por semana, mostre o extrato do banco para o app e ele faz o resto.</p>
      <Passo titulo="1. Atualizar com o extrato (uma vez por semana)">
        <li>No app do banco, abra o <strong>extrato</strong> (ou a fatura), toque em <strong>compartilhar</strong> ou <strong>salvar em PDF</strong> e escolha <strong>Salvar em Arquivos</strong>.</li>
        <li>No <strong>Início</strong>, toque na <strong>engrenagem</strong>, no alto, e em <strong>Atualizar com extrato</strong>.</li>
        <li>Toque em <strong>Escolher arquivo</strong> e selecione o PDF.</li>
        <li>Confira a lista do que é novo e toque em <strong>Lançar</strong>. O que já estava no app não repete.</li>
      </Passo>
      <Passo titulo="2. Vales e poupança">
        <li>No <strong>Início</strong>, toque na <strong>engrenagem</strong> e em <strong>Acertar saldos</strong>.</li>
        <li>Digite o saldo que aparece no app do vale e toque em <strong>Salvar</strong>.</li>
      </Passo>
      <Passo titulo="3. Quando pagar uma conta">
        <li>Toque em <strong>Contas</strong>.</li>
        <li>Na conta que você pagou, toque em <strong>Paguei</strong>, confira o valor e confirme.</li>
      </Passo>
      <Passo titulo="4. Se quiser anotar na hora">
        <li>Toque no botão redondo <strong>+</strong>, embaixo, no meio.</li>
        <li>Digite o valor, o que foi e com o que pagou. Toque em <strong>Salvar</strong>.</li>
      </Passo>
      <Passo titulo="5. Guardar uma cópia">
        <li>No <strong>Início</strong>, toque na <strong>engrenagem</strong>, em <strong>Backup</strong> e em <strong>Exportar backup</strong>.</li>
        <li>Salve o arquivo. Se trocar de celular, é ele que traz tudo de volta.</li>
      </Passo>
      <button class="btn primario" onClick={() => navegar('/atualizar')}>Atualizar agora</button>
    </div>
  );
}
