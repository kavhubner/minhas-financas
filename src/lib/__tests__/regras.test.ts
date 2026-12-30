import { describe, it, expect } from 'vitest';
import { diaDoSalario, mesAtual, faturaDaCompra, nesimoDiaUtil, ehDiaUtil, vencimentoFatura } from '../calendario';
import { parseValorBR, brl } from '../formato';
import { lerBackup } from '../backup';
import { dadosVazios } from '../tipos';
import { possoGastar, gastosDoMes, ritmoDesejos, limiteDoCartao, partesDaFatura, previstosDoMes } from '../motor';

// Os testes com dados reais ficam em regras-reais.test.ts, fora do repositório (que é público).

describe('calendário', () => {
  it('salário e mês do dinheiro', () => {
    expect(diaDoSalario('2026-12')).toBe('2026-11-27');
    expect(mesAtual('2026-12-01')).toBe('2026-12');
    expect(mesAtual('2026-11-26')).toBe('2026-11');
  });
  it('dias úteis e feriados', () => {
    expect(ehDiaUtil('2026-12-25')).toBe(false);
    expect(nesimoDiaUtil('2026-12', 5)).toBe('2026-12-07');
  });
  it('fatura da compra', () => {
    expect(faturaDaCompra('2026-11-20', 25)).toBe('2026-12');
    expect(faturaDaCompra('2026-11-26', 25)).toBe('2027-01');
    expect(vencimentoFatura('2027-01', 1)).toBe('2027-01-04');
  });
  it('valores em pt-BR', () => {
    expect(parseValorBR('1.234,56')).toBe(1234.56);
    expect(parseValorBR('R$ 50')).toBe(50);
    expect(brl(1234.5)).toBe('R$ 1.234,50');
  });
});


describe('backup', () => {
  it('lê o formato novo e converte o antigo', () => {
    const antigo = { app: 'minhas-financas', schema: 1, dados: { bancos: [{ id: 'b', nome: 'B', cor: '#000', saldoInformado: 10, saldoEm: '2026-11-30T10:00:00Z' }], movimentos: [], contasFixas: [{ id: 'luz', nome: 'Luz', valor: 100, diaUtil: 5, forma: 'Pix', variavel: true }] } };
    const r1 = lerBackup(antigo);
    expect(r1.ok && r1.dados.recorrencias.length).toBe(1);
  });
});

describe('quanto quero guardar', () => {
  const base = () => {
    const d = dadosVazios();
    d.metodo.pct = { minhas: 0, reserva: 0, desejos: 0 }; d.metodo.pctComDivida = { minhas: 0, reserva: 0, desejos: 0 };
    d.bancos = [{ id: 'a', nome: 'A', cor: '#000', saldoInicial: 1000, inicioEm: '2026-12-01' }, { id: 'p', nome: 'P', cor: '#000', tipo: 'poupanca', saldoInicial: 50, inicioEm: '2026-12-01' }];
    return d;
  };
  it('desconta a meta do livre e abate o que já foi para a poupança', () => {
    const d = base();
    expect(possoGastar(d, '2026-12-10').debito).toBe(1000);
    d.metodo.guardarMes = 300;
    expect(possoGastar(d, '2026-12-10').debito).toBe(700);
    d.lancamentos.push({ id: 't', data: '2026-12-10', descricao: 'Guardar', valor: 100, tipo: 'transferencia', categoria: 'outros', contaId: 'a', paraId: 'p', status: 'pago', origem: 'manual' } as any);
    const g = possoGastar(d, '2026-12-10');
    expect([g.guardado, g.guardar, g.debito]).toEqual([100, 200, 700]);
  });
});

describe('gastos do mês', () => {
  it('conta de todo mês paga adiantada fica no mês dela', () => {
    const d = dadosVazios();
    d.bancos = [{ id: 'a', nome: 'A', cor: '#000', saldoInicial: 1000, inicioEm: '2026-11-01' }];
    d.recorrencias = [{ id: 'luz', nome: 'Luz', especie: 'conta', tipo: 'saida', valor: 100, variavel: false, categoria: 'contas', contaId: 'a', dia: { tipo: 'fixo', n: 5 }, inicio: '2026-12', ativa: true } as any];
    const l = (id: string, data: string, valor: number, x = {}) => ({ id, data, descricao: id, valor, tipo: 'saida', categoria: 'contas', contaId: 'a', status: 'pago', origem: 'manual', ...x }) as any;
    d.lancamentos = [l('dez', '2026-11-30', 100, { recorrenciaId: 'luz', competencia: '2026-12' }), l('jan', '2026-12-30', 120, { recorrenciaId: 'luz', competencia: '2027-01' }), l('pao', '2026-12-10', 7)];
    expect(gastosDoMes(d, '2026-12').map((x) => [x.id, x.valor, x.data.slice(0, 7)])).toEqual([['dez', 100, '2026-12'], ['pao', 7, '2026-12']]);
    expect(gastosDoMes(d, '2027-01').map((x) => x.id)).toEqual(['jan']);
    expect(gastosDoMes(d, '2026-11')).toEqual([]);
  });
});

it('guardar em % usa o salário do mês e vale para a previsão dos desejos', () => {
  const d = dadosVazios();
  d.metodo.pct = { minhas: 0, reserva: 0, desejos: 0 }; d.metodo.pctComDivida = { minhas: 0, reserva: 0, desejos: 0 };
  d.bancos = [{ id: 'a', nome: 'A', cor: '#000', saldoInicial: 0, inicioEm: '2026-11-01' }];
  d.recorrencias = [{ id: 's', nome: 'Salário', especie: 'renda', tipo: 'entrada', valor: 5000, variavel: false, categoria: 'renda', contaId: 'a', dia: { tipo: 'salario' }, inicio: '2026-12', ativa: true } as any];
  d.metodo.guardarPct = 10;
  expect(possoGastar(d, '2026-12-10').guardar).toBe(500);
  expect(ritmoDesejos(d, '2026-12-10').atual).toBe(500);
});

describe('cartão e próximos meses', () => {
  const base = () => {
    const d = dadosVazios();
    d.bancos = [{ id: 'a', nome: 'A', cor: '#000', saldoInicial: 5000, inicioEm: '2026-11-01' }];
    d.cartoes = [{ id: 'c', nome: 'C', bancoId: 'a', limite: 1000, diaFechamento: 25, diaVencimento: 1 } as any];
    d.recorrencias = [{ id: 'spo', nome: 'Spotify', especie: 'assinatura', tipo: 'saida', valor: 40, variavel: false, categoria: 'assinaturas', contaId: 'c', dia: { tipo: 'fixo', n: 9 }, inicio: '2027-01', ativa: true } as any];
    const p = (n: number, data: string, fatura: string) => ({ id: 'p' + n, data, fatura, descricao: `Tênis (parcela ${n} de 3)`, valor: 100, tipo: 'saida', categoria: 'compras', contaId: 'c', status: 'pago', origem: 'manual', parcela: { n, total: 3, grupo: 'g' } }) as any;
    d.lancamentos = [p(1, '2026-12-26', '2027-02'), p(2, '2027-02-01', '2027-03'), p(3, '2027-03-01', '2027-04')];
    return d;
  };
  it('o limite conta parcelas futuras, mas não assinaturas que ainda não caíram', () => {
    const d = base();
    expect(limiteDoCartao(d, d.cartoes[0], '2026-12-30')).toEqual({ usado: 300, livre: 700 });
    const f = partesDaFatura(d, d.cartoes[0], '2027-02', '2026-12-30');
    expect([f.valor, f.comprado, f.aCair]).toEqual([140, 100, 40]);
  });
  it('o extrato de fevereiro traz a assinatura e o pagamento da fatura', () => {
    expect(previstosDoMes(base(), '2026-12-30', '2027-02').map((l) => [l.descricao, l.valor, l.tipo])).toEqual([['Fatura C', 140, 'transferencia'], ['Spotify', 40, 'saida']]);
  });
});
