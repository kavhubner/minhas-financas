import type { Backup, Dados, Lancamento, Recorrencia, YM } from './tipos';
import { dadosVazios, metodoPadrao } from './tipos';
import { addMeses, faturaDaCompra, mesAtual, hojeISO } from './calendario';

const ehObj = (x: any) => x && typeof x === 'object' && !Array.isArray(x);
const ehNum = (x: any) => typeof x === 'number' && isFinite(x);
const ehStr = (x: any) => typeof x === 'string';

function validarLanc(m: any, i: number): string | null {
  if (!ehObj(m)) return `O lançamento ${i + 1} está vazio.`;
  if (!ehStr(m.id) || !ehStr(m.data) || !/^\d{4}-\d{2}-\d{2}$/.test(m.data)) return `O lançamento ${i + 1} está sem id ou com data inválida.`;
  if (!ehNum(m.valor) || m.valor < 0) return `O lançamento "${m.descricao ?? i + 1}" tem um valor inválido.`;
  if (!['entrada', 'saida', 'transferencia'].includes(m.tipo)) return `O lançamento "${m.descricao ?? i + 1}" tem um tipo desconhecido.`;
  if (!ehStr(m.contaId)) return `O lançamento "${m.descricao ?? i + 1}" não diz de qual conta é.`;
  return null;
}

/** Converte um backup da primeira versão do app (schema 1) para o formato novo. */
export function migrarV1(v1: any): Dados {
  const d = dadosVazios();
  const hoje = hojeISO();
  const M0 = mesAtual(hoje);
  d.perfil = { ...d.perfil, ...(v1.perfil ?? {}) };
  const m1 = v1.metodo ?? {};
  d.metodo = { ...metodoPadrao(), ...Object.fromEntries(Object.entries(m1).filter(([k]) => k in metodoPadrao())) } as any;
  d.bancos = (v1.bancos ?? []).map((b: any) => ({ id: b.id, nome: b.nome, cor: b.cor, saldoInicial: b.saldoInformado ?? 0, inicioEm: String(b.saldoEm ?? hoje).slice(0, 10) }));
  d.cartoes = v1.cartoes ?? [];
  const ehCartao = (id: string) => d.cartoes.some((c) => c.id === id);
  d.lancamentos = (v1.movimentos ?? []).map((m: any): Lancamento => {
    const l: Lancamento = { id: m.id, data: m.data, descricao: m.descricao, valor: m.valor, tipo: m.tipo, categoria: m.categoria ?? 'outros', contaId: m.contaId, status: 'pago', origem: m.origem === 'importado' ? 'importado' : 'manual', criadoEm: m.criadoEm };
    if (m.paraId) l.paraId = m.paraId;
    if (m.fatura) l.fatura = m.fatura;
    if (m.local) l.local = m.local;
    if (m.tipo === 'transferencia' && ehCartao(m.paraId)) {
      const c = d.cartoes.find((x) => x.id === m.paraId)!;
      l.faturaPaga = addMeses(faturaDaCompra(m.data, c.diaFechamento), -1);
    }
    if (m.parcela) l.parcela = { n: m.parcela.n, total: m.parcela.total, grupo: m.descricao };
    return l;
  });
  const recs: Recorrencia[] = [];
  for (const cf of v1.contasFixas ?? []) {
    const cs = cf.consorcioId ? (v1.consorcios ?? []).find((x: any) => x.id === cf.consorcioId) : null;
    recs.push({
      id: cf.id, nome: cs?.nome ?? cf.nome, especie: cs ? 'consorcio' : 'conta', tipo: 'saida', valor: cs?.valorParcela ?? cf.valor, variavel: !!cf.variavel,
      categoria: 'contas', contaId: d.bancos[0]?.id ?? '', dia: { tipo: 'util', n: cf.diaUtil ?? 5 }, inicio: M0, forma: cf.forma, ativa: true,
      ...(cs ? { parcelas: { total: cs.totalParcelas, primeiraN: (cs.pagoAntes?.parcelas ?? 0) + (cs.historico?.filter((h: any) => h.pago && h.mes < M0).length ?? 0) + 1 }, pagoAntes: { parcelas: (cs.pagoAntes?.parcelas ?? 0) + (cs.historico?.filter((h: any) => h.pago && h.mes < M0).length ?? 0), valor: cs.pagoAntes?.valor ?? 0 } } : {}),
    });
  }
  for (const a of v1.assinaturas ?? []) recs.push({ id: a.id, nome: a.nome, especie: 'assinatura', tipo: 'saida', valor: a.valor, variavel: false, categoria: 'assinaturas', contaId: a.cartaoId, dia: { tipo: 'fixo', n: 10 }, inicio: M0, ativa: a.ativa !== false });
  d.recorrencias = recs;
  // parcelas futuras no cartão viram lançamentos em cada fatura
  for (const p of v1.parcelamentos ?? []) {
    const restantes = (Number(p.ultimaFatura.slice(0, 4)) * 12 + Number(p.ultimaFatura.slice(5, 7))) - (Number(p.primeiraFatura.slice(0, 4)) * 12 + Number(p.primeiraFatura.slice(5, 7))) + 1;
    for (let i = 0; i < restantes; i++) {
      const n = p.totalParcelas - restantes + 1 + i;
      const F: YM = addMeses(p.primeiraFatura, i);
      d.lancamentos.push({ id: `${p.id}-${n}`, data: `${addMeses(F, -1)}-01`, descricao: `${p.descricao} (parcela ${n} de ${p.totalParcelas})`, valor: p.valorParcela, tipo: 'saida', categoria: 'compras', contaId: p.cartaoId, status: 'pago', fatura: F, parcela: { n, total: p.totalParcelas, grupo: p.id }, origem: 'manual' });
    }
  }
  d.desejos = v1.desejos ?? [];
  for (const [M, mes] of Object.entries<any>(v1.meses ?? {})) {
    if (mes.faturaReal != null && d.metodo.cartaoDoMetodoId) d.meses[M] = { faturaReal: { [d.metodo.cartaoDoMetodoId]: mes.faturaReal } };
  }
  return d;
}

export function lerBackup(json: any): { ok: true; dados: Dados; convertido: boolean } | { ok: false; erro: string } {
  if (!ehObj(json) || json.app !== 'minhas-financas') return { ok: false, erro: 'Este arquivo não é um backup do Minhas Finanças.' };
  if (json.tipo === 'lancamentos') return { ok: false, erro: 'Este arquivo é de lançamentos. Use "Importar lançamentos".' };
  if (!ehObj(json.dados)) return { ok: false, erro: 'O backup está sem dados.' };
  if (json.schema === 1) {
    try { return { ok: true, dados: migrarV1(json.dados), convertido: true }; } catch { return { ok: false, erro: 'Não consegui converter este backup antigo.' }; }
  }
  if (json.schema !== 2) return { ok: false, erro: 'Este backup é de uma versão diferente do app.' };
  const d = json.dados;
  const listas = ['bancos', 'cartoes', 'lancamentos', 'recorrencias', 'desejos'] as const;
  for (const l of listas) if (d[l] != null && !Array.isArray(d[l])) return { ok: false, erro: `A lista "${l}" do backup está com problema.` };
  for (const [i, m] of (d.lancamentos ?? []).entries()) { const e = validarLanc(m, i); if (e) return { ok: false, erro: e }; }
  for (const b of d.bancos ?? []) if (!ehStr(b.id) || !ehStr(b.nome) || !ehNum(b.saldoInicial)) return { ok: false, erro: 'Um dos bancos do backup está incompleto.' };
  const base = dadosVazios();
  const dados: Dados = { ...base, ...d, perfil: { ...base.perfil, ...(d.perfil ?? {}) }, metodo: { ...metodoPadrao(), ...(d.metodo ?? {}) }, meses: ehObj(d.meses) ? d.meses : {} };
  for (const l of listas) (dados as any)[l] = d[l] ?? [];
  return { ok: true, dados, convertido: false };
}

/** Arquivo de fatura preparado pelo Claude: lança as compras no cartão sem apagar nada. */
export function lerLancamentos(json: any): { ok: true; lancamentos: Lancamento[]; fatura?: { mes: YM; total: number; cartaoId?: string } } | { ok: false; erro: string } {
  if (!ehObj(json) || json.app !== 'minhas-financas') return { ok: false, erro: 'Este arquivo não é do Minhas Finanças.' };
  if (json.tipo !== 'lancamentos') return { ok: false, erro: 'Este arquivo é um backup completo. Use "Importar backup".' };
  const lista = json.lancamentos ?? json.movimentos;
  if (!Array.isArray(lista)) return { ok: false, erro: 'O arquivo não tem a lista de lançamentos.' };
  for (const [i, m] of lista.entries()) { const e = validarLanc(m, i); if (e) return { ok: false, erro: e }; }
  const f = json.fatura;
  if (f != null && (!ehStr(f.mes) || !ehNum(f.total))) return { ok: false, erro: 'Os dados da fatura estão incompletos.' };
  return { ok: true, lancamentos: lista.map((m: any) => ({ origem: 'importado', categoria: 'outros', status: 'pago', ...m, parcela: m.parcela ? { grupo: m.descricao, ...m.parcela } : undefined })), fatura: f ?? undefined };
}

export const montarBackup = (dados: Dados): Backup => ({ app: 'minhas-financas', schema: 2, exportadoEm: new Date().toISOString(), dados });
