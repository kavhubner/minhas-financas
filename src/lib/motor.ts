/**
 * Motor do app: tudo sai de UMA lista de lançamentos (pagos ou previstos)
 * mais as contas que se repetem, que geram lançamentos previstos todo mês.
 * Todas as telas leem daqui. Nenhuma função lê a data do relógio: `hoje` vem de fora.
 */
import type { Banco, Cartao, CaixinhaId, Dados, ISODate, Lancamento, Recorrencia, YM } from './tipos';
import { CAIXINHAS } from './tipos';
import {
  addDias, addMeses, dataDe, diaDoSalario, diffDias, diffMeses, faturaDaCompra, fimDoMes, mesAtual,
  nesimoDiaUtil, proximoDiaUtil, vencimentoFatura, ymDe,
} from './calendario';
import { r2 } from './formato';

export type Item = Lancamento & { virtual?: boolean };
const soma = (xs: number[]) => r2(xs.reduce((a, b) => a + b, 0));

/* ---------------- contas ---------------- */

export type TipoConta = 'banco' | 'vale' | 'cartao' | 'caixinha' | null;
export function tipoConta(d: Dados, id?: string): TipoConta {
  if (!id) return null;
  if ((CAIXINHAS as readonly string[]).includes(id)) return 'caixinha';
  const b = d.bancos.find((x) => x.id === id);
  if (b) return b.tipo === 'vale' ? 'vale' : 'banco';
  if (d.cartoes.some((c) => c.id === id)) return 'cartao';
  return null;
}
export const correntes = (d: Dados) => d.bancos.filter((b) => !b.tipo || b.tipo === 'corrente');
export const vales = (d: Dados) => d.bancos.filter((b) => b.tipo === 'vale');
/** Bancos de verdade (corrente e poupança), sem os vales. */
export const bancosDe = (d: Dados) => d.bancos.filter((b) => b.tipo !== 'vale');
export const NOME_CAIXINHA: Record<CaixinhaId, string> = { reserva: 'Reserva', desejos: 'Desejos' };
export function nomeConta(d: Dados, id?: string) {
  if (!id) return '';
  if (id in NOME_CAIXINHA) return 'Caixinha ' + NOME_CAIXINHA[id as CaixinhaId];
  return d.bancos.find((b) => b.id === id)?.nome ?? d.cartoes.find((c) => c.id === id)?.nome ?? '';
}
export const cartaoDoMetodo = (d: Dados) => d.cartoes.find((c) => c.id === d.metodo.cartaoDoMetodoId) ?? d.cartoes[0];

/** Intervalo de datas do mês do dinheiro M (do salário até a véspera do próximo). */
export const periodo = (M: YM) => ({ ini: diaDoSalario(M), fim: fimDoMes(M) });
export const noPeriodo = (data: ISODate, M: YM) => { const p = periodo(M); return data >= p.ini && data <= p.fim; };

/* ---------------- recorrências ---------------- */

export function numeroParcela(r: Recorrencia, M: YM) { return r.parcelas ? r.parcelas.primeiraN + diffMeses(r.inicio, M) : null; }
export function ultimoMes(r: Recorrencia): YM | null { return r.parcelas ? addMeses(r.inicio, r.parcelas.total - r.parcelas.primeiraN) : null; }
export function recorrenciaNoMes(r: Recorrencia, M: YM) {
  if (!r.ativa || M < r.inicio) return false;
  const u = ultimoMes(r);
  return !u || M <= u;
}
export function dataDaRecorrencia(d: Dados, r: Recorrencia, M: YM): ISODate {
  if (r.dia.tipo === 'salario') return diaDoSalario(M);
  if (r.dia.tipo === 'util') return nesimoDiaUtil(M, r.dia.n);
  const dt = dataDe(M, r.dia.n);
  if (tipoConta(d, r.contaId) === 'cartao') return dt;
  const util = proximoDiaUtil(dt);
  return ymDe(util) === M ? util : dt; // no fim do mês, não empurra a conta para o mês seguinte
}
export function descricaoRecorrencia(r: Recorrencia, M: YM) {
  const n = numeroParcela(r, M);
  return n && r.parcelas ? `${r.nome} (parcela ${n} de ${r.parcelas.total})` : r.nome;
}
/** A ocorrência de uma recorrência num mês: o lançamento real, se existir, ou um previsto "virtual". */
export function ocorrencia(d: Dados, r: Recorrencia, M: YM): Item | null {
  const real = d.lancamentos.find((l) => l.recorrenciaId === r.id && l.competencia === M);
  if (real) return real;
  if (!recorrenciaNoMes(r, M)) return null;
  const data = dataDaRecorrencia(d, r, M);
  const cartao = d.cartoes.find((c) => c.id === r.contaId);
  return {
    id: `v:${r.id}@${M}`, virtual: true, data, descricao: descricaoRecorrencia(r, M), valor: r.valor, tipo: r.tipo,
    categoria: r.categoria, contaId: r.contaId, status: 'previsto', recorrenciaId: r.id, competencia: M, origem: 'recorrencia',
    ...(cartao ? { fatura: faturaDaCompra(data, cartao.diaFechamento) } : {}),
  };
}

/** Todos os lançamentos (reais + previstos virtuais) até o mês do dinheiro `ate`. */
export function linhaDoTempo(d: Dados, hoje: ISODate, ate: YM): Item[] {
  const desde = addMeses(mesAtual(hoje), -1);
  const out: Item[] = [...d.lancamentos];
  for (const r of d.recorrencias) {
    for (let M = r.inicio < desde ? desde : r.inicio; M <= ate; M = addMeses(M, 1)) {
      const o = ocorrencia(d, r, M);
      if (o?.virtual) out.push(o);
    }
  }
  return out;
}

/* ---------------- saldos ---------------- */

export function efeito(l: Item, conta: string): number {
  if (l.status === 'pulado') return 0;
  if (l.contaId === conta) return l.tipo === 'entrada' ? l.valor : -l.valor;
  if (l.tipo === 'transferencia' && l.paraId === conta) return l.valor;
  return 0;
}
export function saldoBanco(d: Dados, b: Banco, ate?: ISODate): number {
  return r2(b.saldoInicial + soma(d.lancamentos.filter((l) => l.status === 'pago' && l.data > b.inicioEm && (!ate || l.data <= ate)).map((l) => efeito(l, b.id))));
}
export const saldoTotal = (d: Dados) => soma(bancosDe(d).map((b) => saldoBanco(d, b)));
export function saldoCaixinha(d: Dados, c: CaixinhaId): number {
  const ini = c === 'reserva' ? d.metodo.reserva.saldoInicial : d.metodo.desejosSaldoInicial;
  return r2(ini + soma(d.lancamentos.filter((l) => l.status === 'pago').map((l) => efeito(l, c))));
}

/** Saldo previsto do banco até a data: o atual + tudo o que ainda vai entrar e sair (inclusive faturas). */
export function saldoPrevisto(d: Dados, b: Banco, hoje: ISODate, ate: ISODate): number {
  const pend = linhaDoTempo(d, hoje, mesAtual(ate)).filter((l) => l.status === 'previsto' && l.data <= ate && l.data > b.inicioEm);
  let s = saldoBanco(d, b) + soma(pend.map((l) => efeito(l, b.id)));
  for (const c of d.cartoes.filter((x) => x.bancoId === b.id)) {
    for (const f of faturasEmAberto(d, c, hoje)) if (f.vencimento <= ate) s -= f.valor;
  }
  return r2(s);
}
export const saldoPrevistoTotal = (d: Dados, hoje: ISODate, ate: ISODate) => soma(correntes(d).map((b) => saldoPrevisto(d, b, hoje, ate)));

/** Primeiro dia em que o saldo previsto dos bancos fica negativo, até o fim do mês seguinte. */
export function diaQueFura(d: Dados, hoje: ISODate): { data: ISODate; saldo: number } | null {
  if (!correntes(d).length) return null;
  const fim = fimDoMes(addMeses(mesAtual(hoje), 1));
  const eventos = new Set<ISODate>();
  linhaDoTempo(d, hoje, mesAtual(fim)).forEach((l) => l.status === 'previsto' && l.data >= hoje && l.data <= fim && eventos.add(l.data));
  d.cartoes.forEach((c) => faturasEmAberto(d, c, hoje).forEach((f) => f.vencimento >= hoje && f.vencimento <= fim && eventos.add(f.vencimento)));
  for (const dia of [...eventos].sort()) {
    const s = saldoPrevistoTotal(d, hoje, dia);
    if (s < 0) return { data: dia, saldo: s };
  }
  return null;
}

/* ---------------- cartão ---------------- */

export const faturaDoLancamento = (l: Item, c: Cartao) => l.fatura ?? faturaDaCompra(l.data, c.diaFechamento);
export function itensDaFatura(d: Dados, c: Cartao, F: YM): Item[] {
  const reais = d.lancamentos.filter((l) => l.contaId === c.id && l.tipo !== 'transferencia' && l.status !== 'pulado' && faturaDoLancamento(l, c) === F);
  const virt: Item[] = [];
  for (const r of d.recorrencias.filter((x) => x.contaId === c.id)) {
    for (const M of [addMeses(F, -2), addMeses(F, -1), F]) {
      const o = ocorrencia(d, r, M);
      if (o?.virtual && faturaDoLancamento(o, c) === F) virt.push(o);
    }
  }
  return [...reais, ...virt].sort((a, b) => b.data.localeCompare(a.data));
}
export function fatura(d: Dados, c: Cartao, F: YM) {
  const itens = itensDaFatura(d, c, F);
  const calculado = soma(itens.map((l) => (l.tipo === 'entrada' ? -l.valor : l.valor)));
  const real = d.meses[F]?.faturaReal?.[c.id];
  const pagamento = d.lancamentos.find((l) => l.tipo === 'transferencia' && l.paraId === c.id && l.faturaPaga === F && l.status === 'pago');
  return { F, itens, calculado, valor: r2(real ?? calculado), real: real != null, paga: !!pagamento, pagamento, vencimento: vencimentoFatura(F, c.diaVencimento) };
}
export const faturaAberta = (c: Cartao, hoje: ISODate) => faturaDaCompra(hoje, c.diaFechamento);
/** Faturas fechadas ou abertas ainda não pagas (com valor), das mais antigas às mais novas. */
export function faturasEmAberto(d: Dados, c: Cartao, hoje: ISODate) {
  const Fa = faturaAberta(c, hoje);
  const out = [];
  for (let F = addMeses(Fa, -3); F <= addMeses(Fa, 12); F = addMeses(F, 1)) {
    const f = fatura(d, c, F);
    if (!f.paga && f.valor > 0) out.push(f);
  }
  return out;
}
/** O que já foi comprado nesta fatura e o que ainda deve cair nela (assinaturas do mês). */
export function partesDaFatura(d: Dados, c: Cartao, F: YM, hoje: ISODate) {
  const f = fatura(d, c, F);
  const aCair = soma(f.itens.filter((l) => l.status === 'previsto' && l.data > hoje).map((l) => (l.tipo === 'entrada' ? -l.valor : l.valor)));
  return { ...f, comprado: f.real ? f.valor : r2(f.valor - aCair), aCair: f.real ? 0 : aCair };
}
/** Limite: compras feitas e parcelas futuras ocupam o limite; assinaturas que ainda não caíram, não. */
export function limiteDoCartao(d: Dados, c: Cartao, hoje: ISODate) {
  const Fa = faturaAberta(c, hoje);
  const usado = soma(Array.from({ length: 28 }, (_, i) => partesDaFatura(d, c, addMeses(Fa, i - 3), hoje)).filter((f) => !f.paga).map((f) => f.comprado));
  return { usado, livre: Math.max(0, r2(c.limite - usado)) };
}
/** O teto do método: quanto ainda dá para gastar no cartão neste ciclo. */
export function tetoDoCartao(d: Dados, hoje: ISODate) {
  const c = cartaoDoMetodo(d);
  if (!c) return null;
  const Fa = faturaAberta(c, hoje);
  const itens = itensDaFatura(d, c, Fa);
  const fixo = soma(itens.filter((l) => l.recorrenciaId || l.parcela && l.parcela.n > 1).map((l) => l.valor));
  const compras = soma(itens.filter((l) => !l.recorrenciaId && !(l.parcela && l.parcela.n > 1) && l.tipo === 'saida').map((l) => l.valor));
  const teto = d.metodo.tetoCartao;
  const espaco = teto ? r2(teto - fixo - compras) : null;
  return { cartao: c, Fa, teto, fixo, compras, espaco, travado: !!teto && fixo >= teto };
}

/* ---------------- o que pagar / receber no mês ---------------- */

export interface Conta {
  chave: string; nome: string; valor: number; vencimento: ISODate; status: 'pago' | 'previsto' | 'pulado';
  tipo: 'entrada' | 'saida'; contaId: string; variavel?: boolean;
  recorrencia?: Recorrencia; item?: Item; cartao?: Cartao; F?: YM;
}
export function contasDoMes(d: Dados, M: YM, hoje: ISODate): Conta[] {
  const out: Conta[] = [];
  for (const r of d.recorrencias) {
    if (tipoConta(d, r.contaId) === 'cartao') continue; // assinaturas no cartão entram pela fatura
    const o = ocorrencia(d, r, M);
    if (!o) continue;
    out.push({ chave: o.id, nome: o.descricao, valor: o.valor, vencimento: o.data, status: o.status, tipo: o.tipo === 'entrada' ? 'entrada' : 'saida', contaId: o.contaId, variavel: r.variavel, recorrencia: r, item: o });
  }
  for (const c of d.cartoes) {
    const f = fatura(d, c, M);
    if (f.valor <= 0 && !f.paga) continue;
    out.push({ chave: `fatura:${c.id}@${M}`, nome: `Fatura ${c.nome}`, valor: f.paga ? f.pagamento!.valor : f.valor, vencimento: f.vencimento, status: f.paga ? 'pago' : 'previsto', tipo: 'saida', contaId: c.bancoId, variavel: true, cartao: c, F: M, item: f.pagamento });
  }
  // avulsos agendados (previstos sem recorrência) que vencem neste mês
  for (const l of d.lancamentos) {
    if (l.status !== 'previsto' || l.recorrenciaId || !noPeriodo(l.data, M)) continue;
    out.push({ chave: l.id, nome: l.descricao, valor: l.valor, vencimento: l.data, status: 'previsto', tipo: l.tipo === 'entrada' ? 'entrada' : 'saida', contaId: l.contaId, item: l });
  }
  void hoje;
  return out.sort((a, b) => a.vencimento.localeCompare(b.vencimento));
}

/* ---------------- plano do mês (método das caixinhas) ---------------- */

/** Contas ainda não pagas do mês e as que ficaram para trás, em ordem de vencimento. */
export function contasPendentes(d: Dados, hoje: ISODate): Conta[] {
  const M = mesAtual(hoje);
  return [addMeses(M, -1), M].flatMap((m) => contasDoMes(d, m, hoje)).filter((c) => c.status === 'previsto' && c.valor > 0)
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento));
}
/** Último mês com todas as contas pagas, a partir do atual. Nulo se ainda falta alguma. */
export function ultimoMesPago(d: Dados, hoje: ISODate): YM | null {
  let ult: YM | null = null;
  if (contasPendentes(d, hoje).some((c) => c.tipo === 'saida')) return ult;
  for (let M = mesAtual(hoje), i = 0; i < 12; i++, M = addMeses(M, 1)) {
    const saidas = contasDoMes(d, M, hoje).filter((c) => c.tipo === 'saida' && c.status !== 'pulado');
    if (!saidas.length || saidas.some((c) => c.status !== 'pago')) break;
    ult = M;
  }
  return ult;
}
/** Sem percentuais, o que sobra das contas fica livre em vez de ir para as caixinhas. */
export const semMetodo = (d: Dados, comDivida = false) => { const p = comDivida ? d.metodo.pctComDivida : d.metodo.pct; return !p.minhas && !p.reserva && !p.desejos; };

export interface Plano {
  M: YM; renda: number; rendaConfirmada: boolean; extras: number; contas: number;
  minhas: number; reserva: number; desejos: number; sobra: number; deficit: number; comDivida: boolean;
  alvo: { minhas: number; reserva: number; desejos: number }; ajustado: boolean;
}
export function plano(d: Dados, M: YM, hoje: ISODate): Plano {
  const contas = contasDoMes(d, M, hoje);
  const rendaItens = contas.filter((c) => c.tipo === 'entrada' && c.recorrencia?.especie === 'renda' && c.status !== 'pulado');
  const renda = soma(rendaItens.map((c) => c.valor));
  const rendaConfirmada = rendaItens.length > 0 && rendaItens.every((c) => c.status === 'pago');
  const extras = soma(d.lancamentos.filter((l) => l.tipo === 'entrada' && l.categoria === 'renda' && !l.recorrenciaId && l.status !== 'pulado' && noPeriodo(l.data, M) && tipoConta(d, l.contaId) === 'banco').map((l) => l.valor));
  const saidas = soma(contas.filter((c) => c.tipo === 'saida' && c.status !== 'pulado').map((c) => c.valor));
  const comDivida = d.recorrencias.some((r) => r.especie === 'divida' && recorrenciaNoMes(r, M));
  const p = comDivida ? d.metodo.pctComDivida : d.metodo.pct;
  const alvo = { minhas: r2(renda * p.minhas / 100), reserva: r2(renda * p.reserva / 100), desejos: r2(renda * p.desejos / 100) };
  let resto = Math.max(0, r2(renda + extras - saidas));
  const tira = (q: number) => { const v = r2(Math.min(resto, q)); resto = r2(resto - v); return v; };
  let minhas = tira(alvo.minhas), reserva = tira(alvo.reserva), desejos = tira(alvo.desejos);
  const sobra = resto;
  if (sobra > 0) {
    if (semMetodo(d, comDivida) && !(extras > 0)) minhas = r2(minhas + sobra);
    else if (extras > 0) {
      reserva = r2(reserva + sobra * d.metodo.extras.reserva / 100);
      desejos = r2(desejos + sobra * d.metodo.extras.desejos / 100);
      minhas = r2(minhas + sobra * d.metodo.extras.livre / 100);
    } else reserva = r2(reserva + sobra);
  }
  const aj = d.meses[M]?.ajustes;
  if (aj?.minhas != null) minhas = aj.minhas;
  if (aj?.reserva != null) reserva = aj.reserva;
  if (aj?.desejos != null) desejos = aj.desejos;
  return { M, renda, rendaConfirmada, extras, contas: saidas, minhas, reserva, desejos, sobra, deficit: Math.max(0, r2(saidas - renda - extras)), comDivida, alvo, ajustado: !!aj && Object.values(aj).some((v) => v != null) };
}
export const projecao = (d: Dados, hoje: ISODate, n: number) => Array.from({ length: n }, (_, i) => {
  const p = plano(d, addMeses(mesAtual(hoje), i), hoje), meta = metaGuardar(d, p.renda);
  // sem percentuais, o que ela disse que quer guardar vai para os desejos
  return meta != null && semMetodo(d, p.comDivida) ? { ...p, desejos: meta } : p;
});

/** Quanto já foi separado para a caixinha dentro do mês M. */
export function depositadoNoMes(d: Dados, c: CaixinhaId, M: YM) {
  return soma(d.lancamentos.filter((l) => l.status === 'pago' && l.tipo === 'transferencia' && l.paraId === c && noPeriodo(l.data, M)).map((l) => l.valor));
}

/** Quanto ela quer guardar no mês (valor fixo ou % do salário). Nulo se não definiu. */
export const metaGuardar = (d: Dados, renda: number): number | null =>
  d.metodo.guardarPct != null ? r2(renda * d.metodo.guardarPct / 100) : d.metodo.guardarMes ?? null;
/** Tudo o que saiu das contas do dia a dia para caixinhas ou poupança no mês, menos o que voltou. */
export function guardadoNoMes(d: Dados, M: YM) {
  const cofre = (id?: string) => !!id && (tipoConta(d, id) === 'caixinha' || d.bancos.some((b) => b.id === id && b.tipo === 'poupanca'));
  return Math.max(0, r2(soma(d.lancamentos.filter((l) => l.status === 'pago' && l.tipo === 'transferencia' && noPeriodo(l.data, M))
    .map((l) => (cofre(l.paraId) ? l.valor : 0) - (cofre(l.contaId) ? l.valor : 0)))));
}

/* ---------------- quanto posso gastar ---------------- */

/** Gastos do dia a dia no débito/pix: saídas de banco que não são contas fixas. */
export function gastosLivres(d: Dados, M: YM): Item[] {
  return d.lancamentos.filter((l) => l.tipo === 'saida' && l.status !== 'pulado' && !l.recorrenciaId && l.categoria !== 'ajuste' && tipoConta(d, l.contaId) === 'banco' && noPeriodo(l.data, M));
}
export function possoGastar(d: Dados, hoje: ISODate) {
  const M = mesAtual(hoje);
  const p = plano(d, M, hoje);
  const { ini, fim } = periodo(M);
  const gasto = soma(gastosLivres(d, M).map((l) => l.valor));
  const livreMinhas = r2(p.minhas - gasto);
  const meta = metaGuardar(d, p.renda);
  const guardado = guardadoNoMes(d, M);
  const guardar = meta != null ? r2(Math.max(0, meta - guardado)) : r2(Math.max(0, p.reserva - depositadoNoMes(d, 'reserva', M)) + Math.max(0, p.desejos - depositadoNoMes(d, 'desejos', M)));
  // o que tenho hoje menos TODAS as contas do mês que faltam pagar
  const tenho = soma(correntes(d).map((b) => saldoBanco(d, b)));
  const pend = contasPendentes(d, hoje).filter((c) => tipoConta(d, c.contaId) === 'banco');
  const aPagar = soma(pend.filter((c) => c.tipo === 'saida').map((c) => c.valor));
  const aReceber = soma(pend.filter((c) => c.tipo === 'entrada' && c.vencimento <= fim).map((c) => c.valor));
  const depoisDasContas = r2(tenho + aReceber - aPagar);
  const previstoFim = r2(depoisDasContas - guardar);
  const livreTudo = semMetodo(d, p.comDivida);
  const debito = r2(Math.max(0, livreTudo ? previstoFim : Math.min(livreMinhas, previstoFim)));
  const semanas = Math.max(1, Math.ceil((diffDias(ini, fim) + 1) / 7));
  const semanaAtual = Math.min(semanas, Math.floor(diffDias(ini, hoje) / 7) + 1);
  const diasRestantes = Math.max(1, diffDias(hoje, fim) + 1);
  const porDia = r2(debito / diasRestantes);
  const valorSemanal = livreTudo ? r2(Math.min(debito, porDia * 7)) : r2(p.minhas / semanas);
  const livreSemana = livreTudo ? valorSemanal : r2(Math.min(valorSemanal * semanaAtual - gasto, debito));
  const fimSemana = livreTudo ? (diasRestantes <= 7 ? fim : addDias(hoje, 6)) : semanaAtual === semanas ? fim : addDias(ini, semanaAtual * 7 - 1);
  const t = tetoDoCartao(d, hoje);
  const lim = t ? limiteDoCartao(d, t.cartao, hoje) : null;
  const credito = t ? r2(Math.max(0, t.espaco == null ? lim!.livre : Math.min(t.espaco, lim!.livre))) : 0;
  return { M, plano: p, fim, tenho, aPagar, aReceber, guardar, guardado, metaGuardar: meta, depoisDasContas, diasRestantes, porDia, gasto, livreMinhas, previstoFim, debito, credito, semanas, semanaAtual, valorSemanal, livreSemana, fimSemana, teto: t, limite: lim, limitadoPeloSaldo: livreTudo || previstoFim < livreMinhas };
}

export type Veredito = { ok: boolean; nivel: 'ok' | 'atencao' | 'nao'; titulo: string; frase: string };
const fmt = (v: number) => 'R$ ' + r2(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export function verificarGasto(d: Dados, hoje: ISODate, q: { forma: 'debito' | 'credito' | 'desejo'; valor: number; parcelas?: number; temJuros?: boolean }): Veredito {
  const g = possoGastar(d, hoje);
  if (q.forma === 'debito') {
    if (q.valor <= g.livreSemana) return { ok: true, nivel: 'ok', titulo: 'Pode', frase: `Cabe na semana. Ainda sobram ${fmt(g.livreSemana - q.valor)} até ${g.fimSemana.slice(8, 10)}/${g.fimSemana.slice(5, 7)}.` };
    if (q.valor <= g.debito) return { ok: true, nivel: 'atencao', titulo: 'Cabe no mês, mas passa da semana', frase: `Depois disso, sobram ${fmt(g.debito - q.valor)} até o próximo salário.` };
    return { ok: false, nivel: 'nao', titulo: 'Melhor não agora', frase: g.limitadoPeloSaldo ? `Depois das contas previstas, sobram só ${fmt(Math.max(0, g.previstoFim))} nos bancos até o salário.` : `Minhas coisas tem ${fmt(Math.max(0, g.livreMinhas))} livres até o próximo salário.` };
  }
  if (q.forma === 'desejo') {
    const saldo = saldoCaixinha(d, 'desejos');
    if (q.valor <= saldo) return { ok: true, nivel: 'ok', titulo: 'Pode', frase: `A caixinha Desejos tem ${fmt(saldo)}. Sobram ${fmt(saldo - q.valor)}.` };
    const m = mesesAte(d, hoje, q.valor);
    return { ok: false, nivel: 'nao', titulo: 'Ainda não', frase: `Faltam ${fmt(q.valor - saldo)}. ${m ? `No ritmo do plano, dá em ${m} ${m === 1 ? 'mês' : 'meses'}.` : 'No ritmo atual leva mais de 5 anos.'}` };
  }
  const n = Math.max(1, q.parcelas ?? 1);
  const parcela = r2(q.valor / n);
  const t = g.teto;
  const problemas: string[] = [];
  if (q.temJuros) problemas.push('tem juros');
  if (g.limite && q.valor > g.limite.livre) problemas.push(`passa do limite livre do cartão (${fmt(g.limite.livre)})`);
  if (t?.teto) {
    const c = t.cartao;
    for (let i = 0; i < n; i++) {
      const F = addMeses(t.Fa, i);
      const fixo = soma(itensDaFatura(d, c, F).map((l) => l.valor));
      if (fixo + parcela > t.teto) { problemas.push(`em ${F.slice(5, 7)}/${F.slice(2, 4)} a fatura passa do teto de ${fmt(t.teto)}`); break; }
    }
  }
  if (n === 1 && problemas.length === 0) return { ok: true, nivel: 'ok', titulo: 'Pode', frase: `Cabe no cartão. Ainda sobram ${fmt(g.credito - q.valor)} para este ciclo.` };
  return problemas.length
    ? { ok: false, nivel: 'nao', titulo: n > 1 ? 'Melhor não parcelar' : 'Melhor não', frase: `Porque ${problemas.join(' e ')}.` }
    : { ok: true, nivel: 'ok', titulo: 'Cabe mais essa', frase: `${n}x de ${fmt(parcela)} cabem no teto do cartão em todos os meses.` };
}

/* ---------------- desejos ---------------- */

export function mesesAte(d: Dados, hoje: ISODate, alvo: number): number | null {
  let acc = saldoCaixinha(d, 'desejos');
  if (acc >= alvo) return 0;
  const proj = projecao(d, hoje, 60);
  for (let i = 0; i < proj.length; i++) {
    acc += Math.max(0, proj[i].desejos - (i === 0 ? depositadoNoMes(d, 'desejos', proj[0].M) : 0));
    if (acc >= alvo) return i + 1;
  }
  return null;
}
export function previsaoDesejos(d: Dados, hoje: ISODate) {
  const saldo = saldoCaixinha(d, 'desejos');
  const ativos = d.desejos.filter((x) => !x.realizadoEm).sort((a, b) => a.ordem - b.ordem);
  let acum = 0, restante = saldo;
  const M0 = mesAtual(hoje);
  return ativos.map((x) => {
    acum = r2(acum + x.valor);
    const guardado = r2(Math.max(0, Math.min(x.valor, restante)));
    restante = r2(restante - guardado);
    const m = mesesAte(d, hoje, acum);
    return { desejo: x, guardado, falta: r2(x.valor - guardado), pronto: m === 0, quando: m == null ? null : m === 0 ? M0 : addMeses(M0, m) };
  });
}
export function ritmoDesejos(d: Dados, hoje: ISODate) {
  const proj = projecao(d, hoje, 60);
  const prox = proj.find((p) => p.desejos > 0);
  return { atual: proj[0]?.desejos ?? 0, depois: prox?.desejos ?? 0, comecaEm: prox?.M };
}

/* ---------------- consórcio e dívidas ---------------- */

export function infoParcelada(d: Dados, r: Recorrencia, hoje: ISODate) {
  const M = mesAtual(hoje);
  const total = r.parcelas?.total ?? 0;
  const pagosApp = d.lancamentos.filter((l) => l.recorrenciaId === r.id && l.status === 'pago');
  const antesN = r.pagoAntes?.parcelas ?? Math.max(0, (r.parcelas?.primeiraN ?? 1) - 1);
  const antesV = r.pagoAntes?.valor ?? r2(antesN * r.valor);
  const pagas = antesN + pagosApp.length;
  const valorPago = r2(antesV + soma(pagosApp.map((l) => l.valor)));
  const faltam = Math.max(0, total - pagas);
  return { total, pagas, valorPago, faltam, faltaValor: r2(faltam * r.valor), percentual: total ? pagas / total : 0, atual: numeroParcela(r, M), ultimo: ultimoMes(r) };
}

/* ---------------- extrato e insights ---------------- */

/** O que ainda vai cair no mês do calendário: contas, salário, assinaturas, agendados e o pagamento das faturas. */
export function previstosDoMes(d: Dados, hoje: ISODate, M: YM): Item[] {
  const contas = linhaDoTempo(d, hoje, addMeses(M, 1)).filter((l) => l.status === 'previsto' && ymDe(l.data) === M);
  const faturas = d.cartoes.flatMap((c) => faturasEmAberto(d, c, hoje).filter((f) => ymDe(f.vencimento) === M).map((f): Item => ({
    id: `f:${c.id}@${f.F}`, virtual: true, data: f.vencimento, descricao: `Fatura ${c.nome}`, valor: f.valor, tipo: 'transferencia', categoria: 'contas',
    contaId: c.bancoId, paraId: c.id, faturaPaga: f.F, status: 'previsto', origem: 'recorrencia',
  })));
  return [...contas, ...faturas].sort((a, b) => a.data.localeCompare(b.data));
}

/** Mês a que o gasto pertence: conta de todo mês conta no mês dela, mesmo paga antes ou depois. */
export const mesDoGasto = (l: Lancamento): YM => (l.recorrenciaId && l.competencia) || ymDe(l.data);
/** Gastos de verdade do mês (sem transferências, ajustes, vales e pagamentos de fatura), contando compras no cartão pela data. Conta paga em outro mês aparece no dia do vencimento. */
export function gastosDoMes(d: Dados, M: YM): Item[] {
  return d.lancamentos.filter((l) => l.tipo === 'saida' && l.status === 'pago' && l.categoria !== 'ajuste' && (tipoConta(d, l.contaId) === 'banco' || tipoConta(d, l.contaId) === 'cartao') && mesDoGasto(l) === M)
    .map((l) => {
      if (ymDe(l.data) === M) return l;
      const r = d.recorrencias.find((x) => x.id === l.recorrenciaId);
      const venc = r ? dataDaRecorrencia(d, r, M) : '';
      return { ...l, data: ymDe(venc) === M ? venc : `${M}-01` };
    });
}
export function entradasDoMes(d: Dados, M: YM): Item[] {
  return d.lancamentos.filter((l) => l.tipo === 'entrada' && l.status === 'pago' && l.categoria !== 'ajuste' && tipoConta(d, l.contaId) === 'banco' && ymDe(l.data) === M);
}
export const limparDescricao = (s: string) => s.replace(/\s*\((parcela|com|repetido)[^)]*\)/gi, '').replace(/\s*\d+\/\d+\s*$/, '').trim();
export function ondeMaisGastei(itens: Item[], n = 5) {
  const g = new Map<string, { nome: string; vezes: number; total: number }>();
  for (const m of itens) {
    const nome = limparDescricao(m.descricao); const k = nome.toLowerCase();
    const x = g.get(k) ?? { nome, vezes: 0, total: 0 }; x.vezes++; x.total = r2(x.total + m.valor); g.set(k, x);
  }
  return [...g.values()].sort((a, b) => b.total - a.total).slice(0, n);
}
export function porCategoria(itens: Item[]) {
  const g = new Map<string, number>();
  for (const m of itens) g.set(m.categoria, r2((g.get(m.categoria) ?? 0) + m.valor));
  const total = soma([...g.values()]);
  return { total, itens: [...g.entries()].map(([categoria, valor]) => ({ categoria, valor, pct: total ? valor / total : 0 })).sort((a, b) => b.valor - a.valor) };
}
export function porDia(itens: Item[]) {
  const g = new Map<ISODate, number>();
  for (const m of itens) g.set(m.data, r2((g.get(m.data) ?? 0) + m.valor));
  return g;
}

/* ---------------- avisos ---------------- */

export type Alerta = { nivel: 'nao' | 'atencao'; texto: string; acao?: 'backup' | 'lancamentos' | 'ajustar' };
export function alertas(d: Dados, hoje: ISODate, ultimoBackupEm?: string): Alerta[] {
  const out: (Alerta & { peso: number })[] = [];
  const M = mesAtual(hoje);
  for (const M2 of [addMeses(M, -1), M]) for (const c of contasDoMes(d, M2, hoje)) {
    if (c.status !== 'previsto' || c.tipo !== 'saida' || c.valor <= 0) continue;
    const dd = diffDias(hoje, c.vencimento);
    if (dd < 0) out.push({ nivel: 'nao', texto: `${c.nome} venceu ${c.vencimento.slice(8, 10)}/${c.vencimento.slice(5, 7)} e não está paga.`, acao: 'lancamentos', peso: 1 });
    else if (dd <= 2 && M2 === M) out.push({ nivel: 'atencao', texto: `${c.nome} vence ${dd === 0 ? 'hoje' : dd === 1 ? 'amanhã' : 'em 2 dias'}.`, acao: 'lancamentos', peso: 3 });
  }
  const fura = diaQueFura(d, hoje);
  if (fura) out.push({ nivel: 'nao', texto: `Pelas contas previstas, o saldo dos bancos fica negativo em ${fura.data.slice(8, 10)}/${fura.data.slice(5, 7)}.`, peso: 2 });
  const p = plano(d, M, hoje);
  if (!p.ajustado && (p.reserva < p.alvo.reserva || p.desejos < p.alvo.desejos) && p.renda > 0) out.push({ nivel: 'atencao', texto: 'Este mês não dá para guardar tudo o que o método pede.', acao: 'ajustar', peso: 4 });
  const t = tetoDoCartao(d, hoje);
  if (t?.espaco != null && t.espaco < 0) out.push({ nivel: 'atencao', texto: 'O cartão passou do teto do método neste ciclo.', peso: 5 });
  if (d.bancos.length && (!ultimoBackupEm || diffDias(ultimoBackupEm.slice(0, 10), hoje) > 7)) out.push({ nivel: 'atencao', texto: 'Faz mais de 7 dias sem backup.', acao: 'backup', peso: 6 });
  return out.sort((a, b) => a.peso - b.peso).slice(0, 2).map(({ peso, ...a }) => a);
}
