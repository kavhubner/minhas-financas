import type { ComponentChildren } from 'preact';
import { RefreshCw, Sparkles, ChartColumn, Landmark, Repeat, SlidersHorizontal, Save, Lock, Smartphone, User, BookOpen, ChevronLeft, ChevronRight, Trash2 } from 'lucide-preact';
import { useEstado } from '../store';
import { navegar } from '../ui/base';
import { haQuanto } from '../lib/formato';

export function Mais() {
  const { dados: d, ultimoBackupEm } = useEstado();
  const grande = (rota: string, I: any, nome: string, frase: string, cor: string) => (
    <button class="atalho" onClick={() => navegar(rota)}><span class="atalho-ic" style={{ color: cor, background: cor + '1F' }}><I size={22} /></span><strong>{nome}</strong><small>{frase}</small></button>
  );
  const item = (rota: string, I: any, nome: string, info?: string) => (
    <button class="linha-lista clicavel" onClick={() => navegar(rota)}><I size={20} class="cinza" /><span class="ll-meio"><strong>{nome}</strong></span>{info && <span class="cinza pequeno">{info}</span>}<ChevronRight size={18} /></button>
  );
  return (
    <div class="tela">
      <header class="topo"><h1>Mais</h1></header>
      <div class="atalhos">
        {grande('/atualizar', RefreshCw, 'Atualizar', 'Extratos, faturas e vales', '#0F766E')}
        {grande('/insights', ChartColumn, 'Insights', 'Gráficos e calendário', '#7C3AED')}
        {grande('/desejos', Sparkles, 'Desejos', `${d.desejos.filter((x) => !x.realizadoEm).length} na lista`, '#DB2777')}
        {grande('/guia', BookOpen, 'Como usar', 'O passo a passo', '#B45309')}
      </div>
      <div class="cartao sem-pad grupo">
        {item('/ajustes/bancos', Landmark, 'Bancos, cartões e vales', String(d.bancos.length + d.cartoes.length))}
        {item('/contas?aba=fixos', Repeat, 'Contas de todo mês e salário', String(d.recorrencias.length))}
        {item('/ajustes/metodo', SlidersHorizontal, 'Método e teto do cartão')}
      </div>
      <div class="cartao sem-pad grupo">
        {item('/ajustes/backup', Save, 'Backup', ultimoBackupEm ? haQuanto(ultimoBackupEm) : 'nunca')}
        {item('/ajustes/perfil', User, 'Perfil', d.perfil.nome)}
        {item('/ajustes/seguranca', Lock, 'PIN', d.perfil.pinHash ? 'ligado' : 'desligado')}
        {item('/ajustes/instalar', Smartphone, 'Instalar o app')}
      </div>
      <div class="cartao sem-pad grupo">{item('/ajustes/apagar', Trash2, 'Apagar todos os dados')}</div>
      <p class="cinza pequeno centro">Seus dados ficam só neste aparelho.</p>
    </div>
  );
}

const Passo = ({ titulo, children }: { titulo: string; children: ComponentChildren }) => <section class="cartao"><h3 class="titulo-bloco">{titulo}</h3><ol class="passos">{children}</ol></section>;
export function Guia() {
  return (
    <div class="tela">
      <header class="topo"><button class="voltar" onClick={() => navegar('/mais')}><ChevronLeft size={20} /> Mais</button></header>
      <h1>Como usar</h1>
      <p class="texto">Você não precisa anotar tudo. Uma vez por semana, mostre o extrato do banco para o app e ele faz o resto.</p>
      <Passo titulo="1. Atualizar com o extrato (uma vez por semana)">
        <li>No app do banco, abra o <strong>extrato</strong> (ou a fatura), toque em <strong>compartilhar</strong> ou <strong>salvar em PDF</strong> e escolha <strong>Salvar em Arquivos</strong>.</li>
        <li>Aqui, toque em <strong>Mais</strong> e depois em <strong>Atualizar</strong>.</li>
        <li>Toque em <strong>Escolher arquivo</strong> e selecione o PDF.</li>
        <li>Confira a lista do que é novo e toque em <strong>Lançar</strong>. O que já estava no app não repete.</li>
      </Passo>
      <Passo titulo="2. Vales e poupança">
        <li>Em <strong>Mais</strong>, toque em <strong>Atualizar</strong>.</li>
        <li>Em <strong>Acertar saldos</strong>, digite o saldo que aparece no app do vale e toque em <strong>Salvar</strong>.</li>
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
        <li>Em <strong>Mais</strong>, toque em <strong>Backup</strong> e em <strong>Exportar backup</strong>.</li>
        <li>Salve o arquivo. Se trocar de celular, é ele que traz tudo de volta.</li>
      </Passo>
      <button class="btn primario" onClick={() => navegar('/atualizar')}>Atualizar agora</button>
    </div>
  );
}
