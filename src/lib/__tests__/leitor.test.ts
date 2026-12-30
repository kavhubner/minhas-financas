import { describe, it, expect } from 'vitest';
import { conferir, juntar, lerOfx, lerPdf, type Pedaco } from '../leitor';
import { dadosVazios, type Dados, type Lancamento } from '../tipos';
import { contasPendentes, possoGastar, saldoBanco } from '../motor';

// Só dados inventados aqui: o repositório é público.
const lanc = (x: Partial<Lancamento>): Lancamento => ({ id: 'l' + Math.random(), data: '2030-01-05', descricao: 'x', valor: 10, tipo: 'saida', categoria: 'outros', contaId: 'a', status: 'pago', origem: 'manual', ...x });
const base = (): Dados => ({ ...dadosVazios(),
  metodo: { ...dadosVazios().metodo, pct: { minhas: 0, reserva: 0, desejos: 0 }, pctComDivida: { minhas: 0, reserva: 0, desejos: 0 }, extras: { reserva: 0, desejos: 0, livre: 100 } },
  bancos: [
    { id: 'a', nome: 'Itaú', cor: '#000', saldoInicial: 1000, inicioEm: '2030-01-01' }, { id: 'p', nome: 'Poupança', cor: '#000', tipo: 'poupanca', saldoInicial: 500, inicioEm: '2030-01-01' },
    { id: 'v', nome: 'Vale', cor: '#000', tipo: 'vale', saldoInicial: 300, inicioEm: '2030-01-01' }],
  recorrencias: [{ id: 'luz', nome: 'Luz', especie: 'conta', tipo: 'saida', valor: 200, variavel: false, categoria: 'contas', contaId: 'a', dia: { tipo: 'fixo', n: 20 }, inicio: '2030-01', ativa: true }],
});
const ofx = (l: [string, string, string][], saldo: string) => `OFXHEADER:100\n<OFX><BANKTRANLIST>${l.map(([d, v, m]) => `<STMTTRN><DTPOSTED>${d}120000<TRNAMT>${v}<MEMO>${m}</STMTTRN>`).join('\n')}</BANKTRANLIST><LEDGERBAL><BALAMT>${saldo}<DTASOF>20300110</LEDGERBAL></OFX>`;

describe('quanto posso gastar', () => {
  it('é o dinheiro das contas correntes menos as contas do mês, sem vale nem poupança', () => {
    const g = possoGastar(base(), '2030-01-10');
    expect([g.tenho, g.aPagar, g.debito]).toEqual([1000, 200, 800]);
    expect(contasPendentes(base(), '2030-01-25').map((c) => c.nome)).toEqual(['Luz']);
  });
});

describe('leitura de extrato', () => {
  it('OFX: reconhece o que já existe, mesmo arredondado, e marca a conta do mês', () => {
    const d = base(); d.lancamentos.push(lanc({ id: 'u', data: '2030-01-04', valor: 41, descricao: 'Uber' }));
    const l = lerOfx(ofx([['20300105', '-40.99', 'UBER TRIP'], ['20300109', '-200.00', 'LUZ DA CIDADE'], ['20300110', '50.00', 'PIX FULANO']], '809.01'))!;
    const k = conferir(d, l, 'a');
    expect([k.iguais, k.novos]).toEqual([1, 2]);
    expect(k.linhas[1].novos[0]).toMatchObject({ recorrenciaId: 'luz', competencia: '2030-01' });
    d.lancamentos.push(...k.linhas.flatMap((x) => x.novos));
    expect(conferir(d, l, 'a').novos).toBe(0);
    expect(saldoBanco(d, d.bancos[0])).toBe(809);
  });
  it('duas compras iguais no mesmo dia não viram uma só', () => {
    const d = base(); d.lancamentos.push(lanc({ valor: 6 }));
    expect(conferir(d, lerOfx(ofx([['20300105', '-6.00', 'ONIBUS'], ['20300105', '-6.00', 'ONIBUS']], '0'))!, 'a')).toMatchObject({ iguais: 1, novos: 1 });
  });
  it('PDF do Itaú: ignora lançamentos futuros e junta descrição em duas linhas', () => {
    const p = (x: number, y: number, s: string): Pedaco => ({ p: 1, x, y, s });
    const l = lerPdf([p(453, 800, 'FULANA DE TAL'), p(40, 780, 'Extrato conta corrente'), p(40, 770, 'Período de visualização: 01/01/2030 até 10/01/2030'), p(400, 770, 'Emitido em: 10/01/2030 10:00:00'), p(40, 20, 'www.itau.com.br'),
      p(40, 700, '15/01/2030'), p(256, 700, 'FATURA'), p(423, 700, '-900,00'), p(40, 650, '09/01/2030'), p(509, 650, '1.234,56'),
      p(40, 620, '09/01/2030'), p(100, 619, 'PAGAMENTO DE PIX QR'), p(256, 619, 'LOJA DA'), p(256, 603, 'ESQUINA'), p(435, 620, '-1.050,10')])!;
    expect(l.saldo).toBe(1234.56);
    expect(l.txs).toHaveLength(1);
    expect(l.txs[0]).toMatchObject({ data: '2030-01-09', valor: -1050.1, bruto: 'LOJA DA ESQUINA' });
  });
});

describe('juntar arquivo novo com o aparelho', () => {
  it('mantém o que é dela, sem repetir, e avisa o que sai', () => {
    const ap = base(), arq = base();
    arq.conferido = { a: '2030-01-10' };
    arq.lancamentos = [lanc({ id: 'n1', data: '2030-01-05', valor: 40.99, descricao: 'LOJA 1' })];
    ap.lancamentos = [lanc({ id: 'm1', data: '2030-01-05', valor: 41, descricao: 'Tênis' }), lanc({ id: 'm2', data: '2030-01-11' }), lanc({ id: 'm3', data: '2030-01-08', valor: 77 }), lanc({ id: 'm4', data: '2030-01-08', tipo: 'transferencia', paraId: 'reserva' })];
    ap.desejos = [{ id: 'w', nome: 'Viagem', valor: 1, ordem: 1, criadoEm: '2030-01-01' }];
    const j = juntar(ap, arq);
    expect(j.dados.lancamentos.map((l) => l.id).sort()).toEqual(['m2', 'm4', 'n1']);
    expect(j.dados.lancamentos.find((l) => l.id === 'n1')!.descricao).toBe('Tênis');
    expect(j.deFora.map((l) => l.id)).toEqual(['m3']);
    expect(j.dados.desejos).toHaveLength(1);
  });
});
