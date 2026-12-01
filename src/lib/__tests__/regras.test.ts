import { describe, it, expect } from 'vitest';
import { diaDoSalario, mesAtual, faturaDaCompra, nesimoDiaUtil, ehDiaUtil, vencimentoFatura } from '../calendario';
import { parseValorBR, brl } from '../formato';
import { lerBackup } from '../backup';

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
