export type ID = string;
export type ISODate = string; // AAAA-MM-DD
export type YM = string; // AAAA-MM

export type Categoria =
  | 'restaurante' | 'mercado' | 'transporte' | 'lazer' | 'beleza' | 'compras'
  | 'assinaturas' | 'viagem' | 'saude' | 'contas' | 'pix' | 'outros' | 'renda' | 'ajuste';

/** Caixinhas são contas virtuais: o que está guardado sai do disponível do banco. */
export const CAIXINHAS = ['reserva', 'desejos'] as const;
export type CaixinhaId = typeof CAIXINHAS[number];

/** corrente: dinheiro do dia a dia; poupanca: guardado; vale: só para comida, fora do saldo. */
export type TipoBanco = 'corrente' | 'poupanca' | 'vale';
export interface Banco { id: ID; nome: string; cor: string; tipo?: TipoBanco; saldoInicial: number; inicioEm: ISODate /* saldo no fim deste dia */ }
export interface Cartao { id: ID; nome: string; bancoId: ID; limite: number; diaFechamento: number; diaVencimento: number; debitoAutomatico?: boolean }

export type Status = 'pago' | 'previsto' | 'pulado';
export interface Lancamento {
  id: ID; data: ISODate; descricao: string; valor: number;
  tipo: 'entrada' | 'saida' | 'transferencia';
  categoria: Categoria;
  /** banco, cartão ou caixinha */
  contaId: ID;
  paraId?: ID;
  status: Status;
  /** ocorrência de uma conta que se repete: id da recorrência + mês do dinheiro */
  recorrenciaId?: ID; competencia?: YM;
  /** compra no cartão: fatura em que cai (calculada pela data se faltar) */
  fatura?: YM;
  /** pagamento de fatura: transferência banco → cartão com a fatura paga */
  faturaPaga?: YM;
  parcela?: { n: number; total: number; grupo: ID };
  local?: string; observacao?: string;
  /** texto original do extrato do banco, para reconhecer o mesmo lugar na próxima leitura */
  bruto?: string;
  origem: 'manual' | 'importado' | 'recorrencia';
  criadoEm?: string;
}

export type RegraDia = { tipo: 'util'; n: number } | { tipo: 'fixo'; n: number } | { tipo: 'salario' };
export type Especie = 'renda' | 'conta' | 'assinatura' | 'consorcio' | 'divida' | 'parcela';
export interface Recorrencia {
  id: ID; nome: string; especie: Especie;
  tipo: 'entrada' | 'saida';
  valor: number; variavel: boolean;
  categoria: Categoria;
  contaId: ID; // banco (ou cartão, para assinaturas)
  dia: RegraDia;
  inicio: YM; // primeiro mês do dinheiro
  /** com número de parcelas: a parcela de `inicio` é `primeiraN` */
  parcelas?: { total: number; primeiraN: number };
  pagoAntes?: { parcelas: number; valor: number }; // consórcio
  forma?: string;
  ativa: boolean;
}

export interface Desejo { id: ID; nome: string; valor: number; emoji?: string; link?: string; ordem: number; criadoEm: ISODate; realizadoEm?: ISODate }

export interface Mes {
  /** ajuste só deste mês: quanto vai para cada caixinha */
  ajustes?: { minhas?: number; reserva?: number; desejos?: number };
  /** valor real da fatura informado à mão, por cartão */
  faturaReal?: Record<ID, number>;
}

export interface Metodo {
  vr: number;
  pct: { minhas: number; reserva: number; desejos: number };
  pctComDivida: { minhas: number; reserva: number; desejos: number };
  extras: { reserva: number; desejos: number; livre: number };
  tetoCartao: number; cartaoDoMetodoId: ID;
  reserva: { saldoInicial: number; marco: number; meta: number };
  desejosSaldoInicial: number;
  /** valor fixo que ela quer guardar por mês; quando existe, vale no lugar das porcentagens */
  guardarMes?: number;
  /** ou a parte do salário que ela quer guardar, em % */
  guardarPct?: number;
}
export interface Dados {
  perfil: { nome: string; pinHash?: string };
  metodo: Metodo;
  bancos: Banco[]; cartoes: Cartao[];
  lancamentos: Lancamento[];
  recorrencias: Recorrencia[];
  desejos: Desejo[];
  meses: Record<YM, Mes>;
  /** até que dia cada conta já foi conferida com o extrato do banco */
  conferido?: Record<ID, ISODate>;
}
export interface Backup { app: 'minhas-financas'; schema: 2; exportadoEm: string; dados: Dados }

export const metodoPadrao = (): Metodo => ({
  vr: 0,
  pct: { minhas: 30, reserva: 20, desejos: 10 },
  pctComDivida: { minhas: 25, reserva: 5, desejos: 0 },
  extras: { reserva: 60, desejos: 30, livre: 10 },
  tetoCartao: 0, cartaoDoMetodoId: '',
  reserva: { saldoInicial: 0, marco: 5000, meta: 15000 },
  desejosSaldoInicial: 0,
});
export const dadosVazios = (): Dados => ({
  perfil: { nome: '' }, metodo: metodoPadrao(),
  bancos: [], cartoes: [], lancamentos: [], recorrencias: [], desejos: [], meses: {},
});
