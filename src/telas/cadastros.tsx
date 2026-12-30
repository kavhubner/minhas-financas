import { useState } from 'preact/hooks';
import { FormSheet, type CampoDef } from '../ui/form';
import { emit, useOn, toast } from '../ui/base';
import { useDados, mudar, hoje } from '../store';
import type { Dados, Especie } from '../lib/tipos';
import { novoId } from '../lib/formato';
import { mesAtual } from '../lib/calendario';
import { CATEGORIAS, CORES_BANCO } from '../lib/categorias';

export type TipoCadastro = 'bancos' | 'cartoes' | 'recorrencias';
export const editar = (tipo: TipoCadastro, item?: any, padrao?: any) => emit('editar', { tipo, item, padrao });

export const ESPECIES: { id: Especie; nome: string }[] = [
  { id: 'conta', nome: 'Conta fixa (luz, celular, aluguel)' },
  { id: 'assinatura', nome: 'Assinatura' },
  { id: 'consorcio', nome: 'Consórcio' },
  { id: 'divida', nome: 'Dívida (paga por mês até acabar)' },
  { id: 'parcela', nome: 'Compra parcelada fora do cartão' },
  { id: 'renda', nome: 'Renda (salário)' },
];

function definicao(tipo: TipoCadastro, d: Dados, v: any): { campos: CampoDef[]; novo: () => any; validar?: (v: any) => string | null } {
  const bancos = d.bancos.map((b) => ({ id: b.id, nome: b.nome }));
  const contas = [...bancos, ...d.cartoes.map((c) => ({ id: c.id, nome: c.nome }))];
  const nomeObrig = (x: any) => (!String(x.nome ?? '').trim() ? 'Dê um nome.' : null);
  switch (tipo) {
    case 'bancos': return {
      campos: [
        { k: 'nome', rotulo: 'Nome do banco', tipo: 'texto', placeholder: 'Ex.: Nubank' },
        { k: 'tipo', rotulo: 'O que é', tipo: 'select', opcoes: [{ id: 'corrente', nome: 'Conta corrente' }, { id: 'poupanca', nome: 'Poupança (dinheiro guardado)' }, { id: 'vale', nome: 'Vale refeição ou alimentação' }], dica: 'Poupança e vales não entram no "livre para gastar".' }, { k: 'cor', rotulo: 'Cor', tipo: 'cor' },
        { k: 'saldoInicial', rotulo: 'Saldo no dia de início', tipo: 'dinheiro', dica: 'O saldo do banco no fim do dia abaixo. Daí em diante o app calcula sozinho.' },
        { k: 'inicioEm', rotulo: 'Dia de início', tipo: 'data' },
      ],
      novo: () => ({ id: novoId('b'), nome: '', tipo: 'corrente', cor: CORES_BANCO[d.bancos.length % CORES_BANCO.length], saldoInicial: 0, inicioEm: hoje() }), validar: nomeObrig,
    };
    case 'cartoes': return {
      campos: [
        { k: 'nome', rotulo: 'Nome do cartão', tipo: 'texto', placeholder: 'Ex.: Cartão Itaú' }, { k: 'bancoId', rotulo: 'A fatura é paga pelo banco', tipo: 'select', opcoes: bancos },
        { k: 'limite', rotulo: 'Limite total', tipo: 'dinheiro' }, { k: 'diaFechamento', rotulo: 'Dia em que a fatura fecha', tipo: 'numero', min: 1, max: 31 },
        { k: 'diaVencimento', rotulo: 'Dia do vencimento', tipo: 'numero', min: 1, max: 31 },
        { k: 'debitoAutomatico', rotulo: 'Débito automático', tipo: 'bool', dica: 'O banco paga a fatura sozinho no vencimento.' },
      ],
      novo: () => ({ id: novoId('c'), nome: '', bancoId: d.bancos[0]?.id ?? '', limite: 0, diaFechamento: 25, diaVencimento: 1 }),
      validar: (x) => nomeObrig(x) ?? (!x.bancoId ? 'Cadastre um banco antes.' : null),
    };
    case 'recorrencias': {
      const campos: CampoDef[] = [
        { k: 'nome', rotulo: 'Nome', tipo: 'texto', placeholder: 'Ex.: Luz' },
        { k: 'especie', rotulo: 'O que é', tipo: 'select', opcoes: ESPECIES },
        { k: 'valor', rotulo: v?.variavel ? 'Valor previsto (média)' : 'Valor por mês', tipo: 'dinheiro' },
        { k: 'variavel', rotulo: 'O valor muda todo mês', tipo: 'bool', dica: 'Você confirma o valor certo quando marcar pago.' },
        { k: 'contaId', rotulo: v?.especie === 'renda' ? 'Entra em' : 'Pago com', tipo: 'select', opcoes: contas },
        { k: 'dia.tipo', rotulo: 'Quando vence', tipo: 'select', opcoes: [{ id: 'fixo', nome: 'Num dia do mês' }, { id: 'util', nome: 'Num dia útil (5º dia útil...)' }, { id: 'salario', nome: 'No dia do salário' }] },
        ...(v?.dia?.tipo !== 'salario' ? [{ k: 'dia.n', rotulo: v?.dia?.tipo === 'util' ? 'Qual dia útil' : 'Dia do mês', tipo: 'numero', min: 1, max: 31 } as CampoDef] : []),
        { k: 'categoria', rotulo: 'Categoria', tipo: 'select', opcoes: CATEGORIAS.filter((c) => c.id !== 'ajuste') },
        { k: 'inicio', rotulo: 'A partir do mês', tipo: 'mes', dica: 'Mês do salário em que ela começa (ou o mês da parcela abaixo).' },
        ...(['consorcio', 'divida', 'parcela'].includes(v?.especie) ? [
          { k: 'parcelas.total', rotulo: 'Total de parcelas', tipo: 'numero', min: 1 } as CampoDef,
          { k: 'parcelas.primeiraN', rotulo: 'Número da parcela nesse mês', tipo: 'numero', min: 1, dica: 'Ex.: se a deste mês é a 5ª, digite 5.' } as CampoDef,
        ] : []),
        ...(v?.especie === 'consorcio' ? [{ k: 'pagoAntes.valor', rotulo: 'Quanto já pagou antes do app', tipo: 'dinheiro' } as CampoDef] : []),
        { k: 'forma', rotulo: 'Como paga (opcional)', tipo: 'texto', placeholder: 'Pix, boleto, débito automático' },
        { k: 'ativa', rotulo: 'Ativa', tipo: 'bool', dica: 'Desligue para parar de prever sem apagar.' },
      ];
      return {
        campos,
        novo: () => ({ id: novoId('r'), nome: '', especie: 'conta', tipo: 'saida', valor: 0, variavel: false, categoria: 'contas', contaId: d.bancos[0]?.id ?? '', dia: { tipo: 'fixo', n: 10 }, inicio: mesAtual(hoje()), ativa: true }),
        validar: (x) => nomeObrig(x) ?? (!x.contaId ? 'Escolha a conta.' : x.parcelas && x.parcelas.total && x.parcelas.primeiraN > x.parcelas.total ? 'A parcela do mês passa do total.' : null),
      };
    }
  }
}

export function EditorGlobal() {
  const d = useDados();
  const [estado, setEstado] = useState<{ tipo: TipoCadastro; item: any; novo: boolean } | null>(null);
  const [vivo, setVivo] = useState<any>(null);
  useOn('editar', ({ tipo, item, padrao }) => {
    const base = item ? structuredClone(item) : { ...definicao(tipo, d, null).novo(), ...(padrao ?? {}) };
    setEstado({ tipo, item: base, novo: !item }); setVivo(base);
  });
  if (!estado) return null;
  const def = definicao(estado.tipo, d, vivo);
  const nomes = { bancos: 'banco', cartoes: 'cartão', recorrencias: 'conta fixa' };
  const fechar = () => { setEstado(null); setVivo(null); };
  return (
    <FormSheet aberto titulo={(estado.novo ? 'Novo: ' : 'Editar ') + (estado.tipo === 'bancos' && vivo?.tipo === 'vale' ? 'vale' : nomes[estado.tipo])} inicial={estado.item} campos={def.campos} validar={def.validar} onFechar={fechar} onMudar={setVivo}
      onSalvar={(v: any) => {
        if (estado.tipo === 'recorrencias') {
          v.tipo = v.especie === 'renda' ? 'entrada' : 'saida';
          if (v.especie === 'renda' && v.categoria === 'contas') v.categoria = 'renda';
          if (v.especie === 'assinatura' && v.categoria === 'contas') v.categoria = 'assinaturas';
          if (!['consorcio', 'divida', 'parcela'].includes(v.especie) || !v.parcelas?.total) delete v.parcelas;
          else v.parcelas = { total: Number(v.parcelas.total), primeiraN: Number(v.parcelas.primeiraN || 1) };
          if (v.especie === 'consorcio' && v.parcelas) v.pagoAntes = { parcelas: v.parcelas.primeiraN - 1, valor: v.pagoAntes?.valor ?? 0 }; else delete v.pagoAntes;
          if (v.dia.tipo !== 'salario') v.dia = { tipo: v.dia.tipo, n: Number(v.dia.n || 1) }; else v.dia = { tipo: 'salario' };
        }
        mudar((dd) => {
          const lista = dd[estado.tipo] as any[];
          const i = lista.findIndex((x) => x.id === v.id);
          if (i >= 0) lista[i] = v; else lista.push(v);
          if (estado.tipo === 'cartoes' && !dd.metodo.cartaoDoMetodoId) dd.metodo.cartaoDoMetodoId = v.id;
        });
        toast('Salvo'); fechar();
      }}
      onApagar={estado.novo ? undefined : () => {
        mudar((dd) => {
          (dd as any)[estado.tipo] = (dd[estado.tipo] as any[]).filter((x) => x.id !== estado.item.id);
          if (estado.tipo === 'recorrencias') dd.lancamentos = dd.lancamentos.filter((l) => !(l.recorrenciaId === estado.item.id && l.status !== 'pago'));
        });
        toast('Apagado'); fechar();
      }}
    />
  );
}
