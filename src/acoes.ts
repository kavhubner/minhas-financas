import { mudar, mudarMes, hoje } from './store';
import { toast } from './ui/base';
import type { Banco, CaixinhaId, Lancamento, YM } from './lib/tipos';
import type { Conta } from './lib/motor';
import { novoId, r2 } from './lib/formato';

/** Marca uma conta do mês como paga (ou recebida), criando o lançamento real. */
export function pagarConta(c: Conta, op: { valor: number; contaId: string; data: string }) {
  mudar((d) => {
    if (c.cartao && c.F) {
      d.lancamentos.push({ id: novoId('l'), data: op.data, descricao: `Pagamento da fatura ${c.cartao.nome}`, valor: r2(op.valor), tipo: 'transferencia', categoria: 'contas', contaId: op.contaId, paraId: c.cartao.id, faturaPaga: c.F, status: 'pago', origem: 'manual', criadoEm: new Date().toISOString() });
      return;
    }
    const base = c.item!;
    const novo: Lancamento = {
      id: base.virtual ? novoId('l') : base.id, data: op.data, descricao: base.descricao, valor: r2(op.valor), tipo: base.tipo, categoria: base.categoria,
      contaId: op.contaId, status: 'pago', origem: base.recorrenciaId ? 'recorrencia' : base.origem, criadoEm: new Date().toISOString(),
      ...(base.recorrenciaId ? { recorrenciaId: base.recorrenciaId, competencia: base.competencia } : {}),
    };
    d.lancamentos = d.lancamentos.filter((l) => l.id !== base.id);
    d.lancamentos.push(novo);
  });
  toast(c.tipo === 'entrada' ? `Recebido: ${c.nome}` : `Pago: ${c.nome}`);
}

/** Volta uma conta paga para "previsto" (apaga o lançamento real da recorrência). */
export function desfazerPagamento(c: Conta) {
  const it = c.item;
  if (!it) return;
  mudar((d) => {
    if (c.cartao || !it.recorrenciaId) {
      if (!c.cartao && !it.recorrenciaId) { const l = d.lancamentos.find((x) => x.id === it.id); if (l) l.status = 'previsto'; return; }
      d.lancamentos = d.lancamentos.filter((l) => l.id !== it.id);
      return;
    }
    d.lancamentos = d.lancamentos.filter((l) => l.id !== it.id);
  });
  toast('Voltou para "a pagar"');
}

/** Este mês não tem essa conta (ou já foi resolvida de outro jeito). */
export function pularConta(c: Conta) {
  const it = c.item!;
  mudar((d) => {
    d.lancamentos = d.lancamentos.filter((l) => l.id !== it.id);
    d.lancamentos.push({ ...it, id: it.virtual ? novoId('l') : it.id, status: 'pulado', virtual: undefined } as Lancamento);
  });
  toast('Pulada neste mês', { rotulo: 'Desfazer', fn: () => mudar((d) => { d.lancamentos = d.lancamentos.filter((l) => !(l.recorrenciaId === it.recorrenciaId && l.competencia === it.competencia && l.status === 'pulado')); }) });
}

/** Muda o valor previsto só deste mês (a conta continua "a pagar"). */
export function preverValor(c: Conta, valor: number, data?: string) {
  if (c.cartao && c.F) { mudarMes(c.F, (m) => { m.faturaReal = { ...(m.faturaReal ?? {}), [c.cartao!.id]: r2(valor) }; }); return; }
  const it = c.item!;
  mudar((d) => {
    d.lancamentos = d.lancamentos.filter((l) => l.id !== it.id);
    d.lancamentos.push({ ...it, id: it.virtual ? novoId('l') : it.id, valor: r2(valor), ...(data ? { data } : {}), virtual: undefined } as Lancamento);
  });
}

export function apagarLancamento(id: string) {
  let antigo: Lancamento | undefined;
  mudar((d) => { antigo = d.lancamentos.find((m) => m.id === id); d.lancamentos = d.lancamentos.filter((m) => m.id !== id); });
  toast('Apagado', { rotulo: 'Desfazer', fn: () => antigo && mudar((d) => { d.lancamentos.push(antigo!); }) });
}

export function separarNaCaixinha(c: CaixinhaId, valor: number, bancoId: string, M: YM) {
  void M;
  mudar((d) => { d.lancamentos.push({ id: novoId('l'), data: hoje(), descricao: `Guardado na ${c === 'reserva' ? 'Reserva' : 'caixinha Desejos'}`, valor: r2(valor), tipo: 'transferencia', categoria: 'pix', contaId: bancoId, paraId: c, status: 'pago', origem: 'manual', criadoEm: new Date().toISOString() }); });
  toast('Guardado');
}

/** Corrige o saldo de um banco para bater com o app do banco, criando um lançamento de ajuste. */
export function ajustarSaldo(bancoId: string, diferenca: number) {
  if (!diferenca) return;
  mudar((d) => { d.lancamentos.push({ id: novoId('l'), data: hoje(), descricao: 'Ajuste de saldo', valor: r2(Math.abs(diferenca)), tipo: diferenca > 0 ? 'entrada' : 'saida', categoria: 'ajuste', contaId: bancoId, status: 'pago', origem: 'manual', criadoEm: new Date().toISOString() }); });
  toast('Saldo ajustado');
}

/** O saldo do vale mudou: a diferença vira gasto no vale (ou recarga), sem precisar anotar cada almoço. */
export function atualizarVale(b: Banco, diferenca: number) {
  if (!diferenca) return;
  const gastou = diferenca < 0, comida = /aliment|mercado/i.test(b.nome) ? 'mercado' : 'restaurante';
  mudar((d) => { d.lancamentos.push({ id: novoId('l'), data: hoje(), descricao: gastou ? `Gastos no ${b.nome}` : `Recarga ${b.nome}`, valor: r2(Math.abs(diferenca)), tipo: gastou ? 'saida' : 'entrada', categoria: gastou ? comida : 'renda', contaId: b.id, status: 'pago', origem: 'manual', criadoEm: new Date().toISOString() }); });
  toast('Vale atualizado');
}
