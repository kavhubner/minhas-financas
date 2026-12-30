/**
 * Lê extratos e faturas (PDF do Itaú e do Bradesco, OFX de qualquer banco) e compara com o que já está no app.
 * Tudo acontece no aparelho: nenhum arquivo sai daqui. Este módulo é puro; quem abre o PDF é pdf.ts.
 */
import type { Categoria, Dados, ISODate, Lancamento, Recorrencia, YM } from './tipos';
import { addDias, addMeses, diffDias, mesAtual, ymDe } from './calendario';
import { novoId, r2 } from './formato';
import { cat, sugerirCategoria } from './categorias';
import { correntes, efeito, faturasEmAberto, ocorrencia, tipoConta } from './motor';

export interface Pedaco { p: number; x: number; y: number; s: string }
/** valor positivo = entrou; negativo = saiu */
export interface Tx { data: ISODate; bruto: string; meio?: string; valor: number; parcela?: { n: number; total: number }; dica?: Categoria }
export interface Leitura {
  origem: 'itau-conta' | 'bradesco-conta' | 'itau-fatura' | 'ofx';
  titular?: string; ini?: ISODate; ate: ISODate; saldo?: number; fatura?: YM; total?: number; txs: Tx[];
}

const NUM = /^-?\s*(R\$\s*)?\d{1,3}(\.\d{3})*,\d{2}$/;
const num = (s: string) => Number(s.replace(/[R$\s.]/g, '').replace(',', '.'));
const iso = (s: string): ISODate => `${s.slice(6, 10)}-${s.slice(3, 5)}-${s.slice(0, 2)}`;
const DATA = /^\d{2}\/\d{2}\/\d{4}$/;
const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const juntaTexto = (ps: Pedaco[]) => [...ps].sort((a, b) => a.p - b.p || (Math.abs(a.y - b.y) > 3 ? b.y - a.y : a.x - b.x)).map((x) => x.s.trim()).join(' ').replace(/\s+/g, ' ').trim();

export function lerPdf(ps: Pedaco[]): Leitura | null {
  const tudo = semAcento(ps.map((x) => x.s).join(' '));
  if (tudo.includes('bradesco') && tudo.includes('historico') && tudo.includes('docto')) return bradescoConta(ps);
  if (tudo.includes('resumo da fatura') && tudo.includes('compras e saques')) return itauFatura(ps);
  if (tudo.includes('extrato conta corrente') && tudo.includes('itau')) return itauConta(ps);
  return null;
}

function itauConta(ps: Pedaco[]): Leitura {
  const per = ps.map((x) => x.s.match(/(\d{2}\/\d{2}\/\d{4}) at[eé] (\d{2}\/\d{2}\/\d{4})/)).find(Boolean);
  const emitido = ps.map((x) => x.s.match(/Emitido em: (\d{2}\/\d{2}\/\d{4})/)).find(Boolean);
  const limite = emitido ? iso(emitido[1]) : per ? iso(per[2]) : '9999-12-31';
  const topo = ps.filter((x) => x.p === 1).sort((a, b) => b.y - a.y);
  const titular = topo[0]?.s.trim();
  const ancoras = ps.filter((x) => x.x < 60 && DATA.test(x.s.trim())).sort((a, b) => a.p - b.p || b.y - a.y);
  const txs: Tx[] = [];
  let saldo: number | undefined;
  ancoras.forEach((a, i) => {
    const data = iso(a.s.trim());
    if (data > limite) return; // lançamentos futuros
    const prox = ancoras[i + 1];
    const piso = prox && prox.p === a.p ? prox.y + 4 : a.y - 22;
    const linha = ps.filter((x) => x.p === a.p && x.y <= a.y + 4 && x.y > piso);
    const v = linha.find((x) => x.x > 400 && x.x < 490 && Math.abs(x.y - a.y) < 4 && NUM.test(x.s.trim()));
    if (!v) {
      const s = linha.find((x) => x.x >= 490 && Math.abs(x.y - a.y) < 4 && NUM.test(x.s.trim()));
      if (s && saldo === undefined) saldo = num(s.s); // o primeiro é o mais recente
      return;
    }
    txs.push({ data, valor: num(v.s), bruto: juntaTexto(linha.filter((x) => x.x > 240 && x.x < 405)), meio: juntaTexto(linha.filter((x) => x.x > 90 && x.x <= 240)) });
  });
  // compra estornada no mesmo valor: as duas linhas se anulam e não viram gasto
  for (const e of txs.filter((t) => t.valor > 0 && /estorno/i.test(t.meio ?? ''))) {
    const c = txs.find((t) => t.valor === -e.valor && Math.abs(diffDias(t.data, e.data)) <= 10 && semAcento(t.bruto).includes(semAcento(e.bruto).replace(/^-/, '').slice(0, 6)));
    if (c) { txs.splice(txs.indexOf(c), 1); txs.splice(txs.indexOf(e), 1); }
  }
  const datas = txs.map((t) => t.data).sort();
  return { origem: 'itau-conta', titular, ini: per ? iso(per[1]) : datas[0], ate: per && iso(per[2]) < limite ? iso(per[2]) : limite < '9999' ? limite : datas.at(-1)!, saldo, txs };
}

function bradescoConta(ps: Pedaco[]): Leitura {
  const titular = ps.map((x) => x.s.match(/Nome:\s*(.+)/)).find(Boolean)?.[1].trim();
  const em = ps.map((x) => x.s.match(/Data:\s*(\d{2}\/\d{2}\/\d{4})/)).find(Boolean);
  const txs: Tx[] = [];
  let data = '', saldo: number | undefined;
  const linhas = ps.filter((x) => x.x > 375 && x.x < 512 && NUM.test(x.s.trim())).sort((a, b) => a.p - b.p || b.y - a.y);
  for (const v of linhas) {
    const perto = ps.filter((x) => x.p === v.p && Math.abs(x.y - v.y) <= 7);
    const dt = perto.find((x) => x.x < 100 && DATA.test(x.s.trim()));
    if (dt) data = iso(dt.s.trim());
    if (!data || perto.some((x) => x.x < 100 && /^total/i.test(x.s.trim()))) continue;
    const entrou = v.x + v.s.length * 4.4 < 448; // coluna Crédito termina antes da coluna Débito
    const texto = perto.filter((x) => x.x > 100 && x.x < 300).sort((a, b) => b.y - a.y).map((x) => x.s.trim());
    const quem = texto.find((t) => /^(DES|REM):/i.test(t))?.replace(/^(DES|REM):\s*/i, '').replace(/\s*\d{2}\/\d{2}$/, '');
    txs.push({ data, valor: entrou ? num(v.s) : -num(v.s), bruto: quem ?? texto.join(' '), meio: texto[0] });
    const s = perto.find((x) => x.x > 512 && NUM.test(x.s.trim()));
    if (s) saldo = num(s.s);
  }
  return { origem: 'bradesco-conta', titular, ini: txs[0]?.data, ate: em ? iso(em[1]) : txs.at(-1)?.data ?? '', saldo, txs };
}

function itauFatura(ps: Pedaco[]): Leitura | null {
  const todas = ps.map((x) => x.s).join('\n');
  const venc = todas.match(/Vencimento:\s*(\d{2}\/\d{2}\/\d{4})/);
  const emi = todas.match(/Emiss[aã]o:\s*(\d{2}\/\d{2}\/\d{4})/);
  if (!venc) return null;
  const vence = iso(venc[1]), fatura = ymDe(vence);
  const ano = (ddmm: string): ISODate => {
    const d = `${vence.slice(0, 4)}-${ddmm.slice(3, 5)}-${ddmm.slice(0, 2)}`;
    return d > vence ? `${Number(vence.slice(0, 4)) - 1}${d.slice(4)}` : d;
  };
  const txs: Tx[] = [];
  let total: number | undefined, iof = 0;
  const paginas = [...new Set(ps.map((x) => x.p))].sort((a, b) => a - b);
  for (const p of paginas) for (const [x0, x1] of [[125, 346], [346, 600]]) {
    const col = ps.filter((x) => x.p === p && x.x >= x0 && x.x < x1).sort((a, b) => b.y - a.y || a.x - b.x);
    const fimY = col.find((x) => /pr[oó]ximas faturas/i.test(x.s))?.y ?? -1;
    for (const a of col.filter((x) => /^\d{2}\/\d{2}$/.test(x.s.trim()) && x.y > fimY)) {
      const linha = col.filter((x) => Math.abs(x.y - a.y) <= 3 && x !== a);
      const v = linha.filter((x) => NUM.test(x.s.trim())).sort((m, n) => n.x - m.x)[0];
      if (!v) continue;
      const bruto = juntaTexto(linha.filter((x) => !NUM.test(x.s.trim())));
      if (/pagamento/i.test(bruto)) continue;
      const pm = bruto.match(/(\d{2})\/(\d{2})\s*$/);
      const abaixo = col.find((x) => x.y < a.y - 4 && x.y > a.y - 13 && /^[a-zà-ú]/.test(x.s.trim()))?.s ?? '';
      txs.push({
        data: ano(a.s.trim()), valor: -num(v.s), bruto: bruto.replace(/\s*\d{2}\/\d{2}\s*$/, ''), dica: ramoItau(abaixo),
        ...(pm ? { parcela: { n: Number(pm[1]), total: Number(pm[2]) } } : {}),
      });
    }
    const r = col.find((x) => /repasse de iof/i.test(x.s));
    if (r) iof += num(col.find((x) => Math.abs(x.y - r.y) <= 3 && NUM.test(x.s.trim()))?.s ?? '0,00');
    const t = col.find((x) => /total desta fatura|total dos lan[cç]amentos atuais/i.test(x.s));
    if (t && total === undefined) { const v = ps.find((x) => x.p === p && x.x > t.x && Math.abs(x.y - t.y) <= 3 && NUM.test(x.s.trim())); if (v) total = num(v.s); }
  }
  // o IOF das compras em dólar entra junto da compra internacional (a maior, se houver mais de uma)
  if (iof) {
    const falta = total === undefined ? iof : r2(total + txs.reduce((s, t) => s + t.valor, 0));
    const alvo = txs.filter((t) => !t.dica).sort((a, b) => a.valor - b.valor)[0];
    if (alvo && Math.abs(falta - iof) < 0.02) alvo.valor = r2(alvo.valor - iof);
  }
  return { origem: 'itau-fatura', fatura, total, ate: emi ? iso(emi[1]) : addDias(vence, -7), txs };
}
function ramoItau(s: string): Categoria | undefined {
  const t = semAcento(s);
  if (!t) return undefined;
  if (t.startsWith('transporte')) return 'transporte';
  if (t.startsWith('supermercado')) return 'mercado';
  if (t.startsWith('vestuario')) return 'compras';
  if (t.startsWith('lazer')) return 'lazer';
  if (t.startsWith('restaurante')) return 'restaurante';
  if (t.startsWith('saude')) return 'saude';
  return 'outros';
}

export function lerOfx(txt: string): Leitura | null {
  if (!/<OFX>/i.test(txt)) return null;
  const tag = (b: string, t: string) => b.match(new RegExp(`<${t}>([^<\\r\\n]*)`, 'i'))?.[1].trim();
  const dt = (s?: string) => (s && /^\d{8}/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : '');
  const valor = (s?: string) => Number((s ?? '').includes(',') ? s!.replace(/\./g, '').replace(',', '.') : s);
  const txs = txt.split(/<STMTTRN>/i).slice(1).map((b): Tx => ({ data: dt(tag(b, 'DTPOSTED')), valor: r2(valor(tag(b, 'TRNAMT'))), bruto: tag(b, 'MEMO') || tag(b, 'NAME') || 'Lançamento' }))
    .filter((t) => t.data && isFinite(t.valor) && t.valor !== 0);
  const bal = txt.split(/<LEDGERBAL>/i)[1];
  const datas = txs.map((t) => t.data).sort();
  const s = bal ? valor(tag(bal, 'BALAMT')) : NaN;
  return { origem: 'ofx', ini: dt(tag(txt, 'DTSTART')) || datas[0], ate: datas.at(-1) ?? '', saldo: isFinite(s) ? r2(s) : undefined, txs };
}

/* ---------------- comparar com o app ---------------- */

/** Ela arredonda ao digitar (41 em vez de 40,99): aceita até 3%, no máximo R$ 1. */
export const mesmoValor = (a: number, b: number) => Math.abs(a - b) <= Math.max(0.05, Math.min(1, 0.03 * Math.max(a, b))) + 1e-9;

export interface Linha { tx: Tx; existente?: Lancamento; novos: Lancamento[] }
export interface Conferencia { linhas: Linha[]; novos: number; iguais: number }

const titulo = (s: string) => s.toLowerCase().replace(/(^|[\s/&(.-])([a-zà-ú])/g, (_, a, b) => a + b.toUpperCase()).replace(/\b(De|Da|Do|Dos|Das|E)\b/g, (x) => x.toLowerCase());
export function nomeBonito(tx: Tx): string {
  const t = semAcento(tx.bruto);
  if (/uber/.test(t)) return 'Uber';
  if (/^99\b/.test(t)) return '99';
  if (/spotify/.test(t)) return 'Spotify';
  if (/^pista \d/.test(t)) return `Pedágio (${titulo(tx.bruto)})`;
  if (/^transp colet/.test(t)) return 'Passagem';
  let s = tx.bruto.replace(/^(MP|ZP|DL|IFD|STB|PAG|PG)\s*\*\s*/i, '').replace(/^\d[\d.]{5,}\s+/, '').replace(/\s*(SAO PAULO|CURITIBA)?(BR)?\s*$/i, '').replace(/CURITIBA(BR)?$/i, '').trim() || tx.bruto;
  s = titulo(s);
  if (/pix/i.test(tx.meio ?? '') && !/qr/i.test(tx.meio ?? '')) return tx.valor > 0 ? `Pix recebido de ${s.split(' ')[0]}` : `Pix para ${s.split(' ')[0]}`;
  return s.slice(0, 40).trim();
}

function casarRecorrencia(d: Dados, contaId: string, tx: Tx, usadas: Set<string>): { r: Recorrencia; M: YM; nome: string } | null {
  const v = Math.abs(tx.valor), palavras = semAcento(tx.bruto).split(/[^a-z0-9]+/);
  const noCartao = tipoConta(d, contaId) === 'cartao';
  let melhor: { r: Recorrencia; M: YM; nome: string; nota: number } | null = null;
  for (const r of d.recorrencias) {
    if (!r.ativa || (r.tipo === 'entrada') !== (tx.valor > 0) || noCartao !== (r.contaId === contaId && noCartao)) continue;
    if (!noCartao && tipoConta(d, r.contaId) !== 'banco') continue;
    const nome1 = semAcento(r.nome).split(/[^a-z0-9]+/).filter((x) => x.length > 2 && x !== 'viagem');
    const porNome = nome1.length > 0 && palavras.includes(nome1[0]) && (r.variavel || Math.abs(v - r.valor) <= 0.3 * r.valor);
    const porValor = r.tipo === 'entrada' ? Math.abs(v - r.valor) <= 0.3 * r.valor && r.contaId === contaId : r.contaId === contaId && Math.abs(v - r.valor) < 0.02;
    if (!porNome && !porValor) continue;
    const base = noCartao ? ymDe(tx.data) : mesAtual(tx.data);
    for (const M of [base, addMeses(base, 1), addMeses(base, -1)]) {
      const o = ocorrencia(d, r, M);
      if (!o || (!o.virtual && o.status !== 'previsto') || usadas.has(`${r.id}@${M}`)) continue;
      const dist = Math.abs(diffDias(o.data, tx.data));
      if (dist > 16) continue;
      const nota = dist + (porNome ? 0 : 5);
      if (!melhor || nota < melhor.nota) melhor = { r, M, nome: o.descricao, nota };
    }
  }
  return melhor;
}

export function conferir(d: Dados, l: Leitura, contaId: string): Conferencia {
  const ehCartao = tipoConta(d, contaId) === 'cartao';
  const usados = new Set<string>(), usadas = new Set<string>();
  const linhas: Linha[] = l.txs.map((tx) => ({ tx, novos: [] }));
  const doConta = d.lancamentos.filter((x) => x.status === 'pago' && (x.contaId === contaId || x.paraId === contaId));
  const banco = d.bancos.find((b) => b.id === contaId);

  // duas passadas: primeiro valor e dia exatos, depois aproximados
  for (const folga of [0, 1, 4]) for (const ln of linhas) {
    if (ln.existente) continue;
    const { tx } = ln;
    const e = doConta.filter((x) => !usados.has(x.id)).filter((x) => {
      const ef = ehCartao ? (x.tipo === 'entrada' ? x.valor : -x.valor) : efeito(x, contaId);
      if (Math.sign(ef) !== Math.sign(tx.valor)) return false;
      const v = Math.abs(ef), w = Math.abs(tx.valor);
      if (folga === 0 ? Math.abs(v - w) > 0.005 : !mesmoValor(v, w)) return false;
      if (ehCartao && l.fatura && x.fatura && x.fatura !== l.fatura) return false;
      if (tx.parcela && x.parcela) return tx.parcela.n === x.parcela.n && tx.parcela.total === x.parcela.total;
      if (!!tx.parcela !== !!x.parcela) return false;
      return Math.abs(diffDias(x.data, tx.data)) <= folga;
    }).sort((a, b) => Math.abs(diffDias(a.data, tx.data)) - Math.abs(diffDias(b.data, tx.data)))[0];
    if (e) { ln.existente = e; usados.add(e.id); }
  }

  const eu = l.titular ? semAcento(l.titular).slice(0, 18) : '';
  for (const ln of linhas) {
    if (ln.existente) continue;
    const { tx } = ln, v = r2(Math.abs(tx.valor));
    if (banco && tx.data <= banco.inicioEm) continue; // antes do começo da conta no app: já está no saldo inicial
    const base: Lancamento = { id: novoId('x'), data: tx.data, descricao: nomeBonito(tx), valor: v, tipo: tx.valor > 0 ? 'entrada' : 'saida', categoria: 'outros', contaId, status: 'pago', origem: 'importado', bruto: tx.bruto, criadoEm: new Date().toISOString() };
    if (ehCartao) {
      base.fatura = l.fatura;
      const rec = tx.parcela ? null : casarRecorrencia(d, contaId, tx, usadas);
      if (rec) { usadas.add(`${rec.r.id}@${rec.M}`); Object.assign(base, { descricao: rec.nome, categoria: rec.r.categoria, recorrenciaId: rec.r.id, competencia: rec.M, origem: 'recorrencia' }); }
      else Object.assign(base, memoria(d, tx) ?? { categoria: sugerirCategoria(tx.bruto) ?? tx.dica ?? 'outros' });
      if (tx.parcela && l.fatura) {
        const { n, total } = tx.parcela, nome = base.descricao.replace(/\s*\(parcela.*\)$/, ''), grupo = novoId('g');
        for (let i = n; i <= total; i++) {
          const F = addMeses(l.fatura, i - n);
          ln.novos.push({ ...base, id: i === n ? base.id : novoId('x'), data: i === n && n === 1 ? tx.data : `${addMeses(F, -1)}-01`, descricao: `${nome} (parcela ${i} de ${total})`, fatura: F, parcela: { n: i, total, grupo } });
        }
      } else ln.novos.push(base);
      continue;
    }
    const cartao = d.cartoes.find((c) => c.bancoId === contaId);
    const outra = correntes(d).find((b) => b.id !== contaId);
    if (tx.valor < 0 && cartao && /fatura/i.test(tx.bruto + ' ' + (tx.meio ?? ''))) {
      const f = faturasEmAberto(d, cartao, tx.data).find((x) => x.F <= addMeses(ymDe(tx.data), 1));
      Object.assign(base, { tipo: 'transferencia', categoria: 'contas', paraId: cartao.id, faturaPaga: f?.F ?? ymDe(tx.data), descricao: `Pagamento da fatura ${cartao.nome}` });
    } else if (eu && outra && semAcento(tx.bruto).slice(0, 18) === eu) {
      Object.assign(base, { tipo: 'transferencia', categoria: 'pix', descricao: 'Transferência entre minhas contas', contaId: tx.valor < 0 ? contaId : outra.id, paraId: tx.valor < 0 ? outra.id : contaId });
    } else {
      const rec = casarRecorrencia(d, contaId, tx, usadas);
      if (rec) { usadas.add(`${rec.r.id}@${rec.M}`); Object.assign(base, { descricao: rec.nome, categoria: rec.r.categoria, recorrenciaId: rec.r.id, competencia: rec.M, origem: 'recorrencia' }); }
      else Object.assign(base, memoria(d, tx) ?? { categoria: tx.valor > 0 ? 'renda' : sugerirCategoria(tx.bruto) ?? sugerirCategoria(base.descricao) ?? (/pix enviado/i.test(tx.meio ?? '') ? 'pix' : 'outros') });
    }
    ln.novos.push(base);
  }
  return { linhas, novos: linhas.filter((x) => x.novos.length).length, iguais: linhas.filter((x) => x.existente).length };
}

/** O mesmo lugar já apareceu num extrato anterior: repete o nome e a categoria que ela usou. */
function memoria(d: Dados, tx: Tx): { descricao: string; categoria: Categoria } | null {
  const k = semAcento(tx.bruto);
  const x = [...d.lancamentos].reverse().find((l) => l.bruto && semAcento(l.bruto) === k && !l.recorrenciaId && l.tipo === (tx.valor > 0 ? 'entrada' : 'saida'));
  return x ? { descricao: x.descricao.replace(/\s*\(parcela.*\)$/, ''), categoria: x.categoria } : null;
}

/** Conta sugerida para o arquivo, pelo banco que o emitiu. */
export function contaSugerida(d: Dados, l: Leitura): string {
  const acha = (nome: string) => correntes(d).find((b) => semAcento(b.nome).includes(nome));
  if (l.origem === 'itau-conta') return acha('itau')?.id ?? '';
  if (l.origem === 'bradesco-conta') return acha('bradesco')?.id ?? '';
  if (l.origem === 'itau-fatura') return d.cartoes.find((c) => semAcento(c.nome).includes('itau'))?.id ?? d.cartoes[0]?.id ?? '';
  return '';
}
export const nomeCategoria = (c: string) => cat(c).nome;

/* ---------------- juntar um backup novo com o que está no aparelho ---------------- */

export interface Juncao { dados: Dados; mantidos: Lancamento[]; deFora: Lancamento[] }
/**
 * O arquivo manda no que já foi conferido com o banco; o aparelho manda em tudo o que é dela
 * (nome, método, desejos, contas fixas) e no que ela lançou depois da conferência.
 */
export function juntar(aparelho: Dados, arquivo: Dados): Juncao {
  if (!aparelho.bancos.length) return { dados: arquivo, mantidos: [], deFora: [] };
  const d: Dados = structuredClone(arquivo);
  const porId = new Map(d.lancamentos.map((l) => [l.id, l]));
  const idsAparelho = new Set(aparelho.lancamentos.map((l) => l.id));
  const livres = new Set(d.lancamentos.filter((l) => !idsAparelho.has(l.id)).map((l) => l.id));
  const mantidos: Lancamento[] = [], deFora: Lancamento[] = [];
  const herda = (x: Lancamento, l: Lancamento) => { if (l.origem === 'manual' && l.tipo === x.tipo) { x.descricao = l.descricao; x.categoria = l.categoria; } if (l.local) x.local = l.local; };
  for (const l of aparelho.lancamentos) {
    const igual = porId.get(l.id);
    if (igual) { herda(igual, l); continue; }
    if (l.recorrenciaId && d.lancamentos.some((x) => x.recorrenciaId === l.recorrenciaId && x.competencia === l.competencia)) continue;
    if (l.faturaPaga && d.lancamentos.some((x) => x.faturaPaga === l.faturaPaga && x.paraId === l.paraId)) continue;
    const par = l.status !== 'pago' ? undefined : d.lancamentos.find((x) => livres.has(x.id) && x.contaId === l.contaId && x.tipo === l.tipo && (x.paraId ?? '') === (l.paraId ?? '') && mesmoValor(x.valor, l.valor)
      && (l.parcela || x.parcela ? l.parcela?.n === x.parcela?.n && l.parcela?.total === x.parcela?.total : Math.abs(diffDias(x.data, l.data)) <= 3));
    if (par) { livres.delete(par.id); herda(par, l); continue; }
    const ate = arquivo.conferido?.[l.contaId];
    const caixinha = tipoConta(d, l.contaId) === 'caixinha' || tipoConta(d, l.paraId) === 'caixinha';
    if (l.status !== 'pago' || caixinha || !ate || l.data > ate) { d.lancamentos.push(l); mantidos.push(l); } else deFora.push(l);
  }
  const uniao = <T extends { id: string }>(meu: T[], novo: T[]) => [...meu, ...novo.filter((n) => !meu.some((m) => m.id === n.id))];
  d.perfil = aparelho.perfil;
  d.metodo = aparelho.metodo;
  d.desejos = aparelho.desejos.length ? aparelho.desejos : d.desejos;
  d.recorrencias = uniao(aparelho.recorrencias, d.recorrencias);
  d.bancos = uniao(d.bancos, aparelho.bancos); // o saldo inicial vem do extrato
  d.cartoes = uniao(d.cartoes, aparelho.cartoes);
  d.meses = { ...aparelho.meses, ...d.meses };
  for (const [M, m] of Object.entries(aparelho.meses)) d.meses[M] = { ...m, ...arquivo.meses[M], ...(m.ajustes ? { ajustes: m.ajustes } : {}) };
  return { dados: d, mantidos, deFora };
}
