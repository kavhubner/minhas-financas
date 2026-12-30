import type { Categoria } from './tipos';

export const CATEGORIAS: { id: Categoria; nome: string; cor: string }[] = [
  { id: 'restaurante', nome: 'Restaurante', cor: '#EA580C' },
  { id: 'mercado', nome: 'Mercado', cor: '#CA8A04' },
  { id: 'transporte', nome: 'Transporte', cor: '#2563EB' },
  { id: 'lazer', nome: 'Lazer', cor: '#9333EA' },
  { id: 'beleza', nome: 'Beleza', cor: '#DB2777' },
  { id: 'compras', nome: 'Compras', cor: '#0891B2' },
  { id: 'assinaturas', nome: 'Assinaturas', cor: '#7C3AED' },
  { id: 'viagem', nome: 'Viagem', cor: '#0284C7' },
  { id: 'saude', nome: 'Saúde', cor: '#E11D48' },
  { id: 'contas', nome: 'Contas', cor: '#64748B' },
  { id: 'pix', nome: 'Pix', cor: '#475569' },
  { id: 'outros', nome: 'Outros', cor: '#78716C' },
  { id: 'renda', nome: 'Renda', cor: '#2563EB' },
];
export const cat = (id: string) => CATEGORIAS.find((c) => c.id === id) ?? CATEGORIAS[11];

export function sugerirCategoria(desc: string): Categoria | null {
  const t = desc.toLowerCase();
  if (/distribuidora|bebida|tabac/.test(t)) return 'lazer';
  if (/estacion|ped[aá]gio|^pista \d|transp|allpark|estapar/.test(t)) return 'transporte';
  if (/raia|droga|farma|sa[uú]de/.test(t)) return 'saude';
  if (/confeitaria|panific|lanch|massas|fast food|crepe|a[cç]a[ií]|sorvete|gelado/.test(t)) return 'restaurante';
  if (/cosm[eé]t|natura|boticario|unha|c[ií]lios/.test(t)) return 'beleza';
  if (/cal[cç]ados|cartuchos|presentes|capas|malhas|shopee|mercado ?livre/.test(t)) return 'compras';
  if (/uber|\b99\b|posto|combust|gasolina|ônibus|onibus|metr/.test(t)) return 'transporte';
  if (/ifood|pizza|restaurante|\bbar\b|café|cafe|lanche|burger|sushi|padaria/.test(t)) return 'restaurante';
  if (/mercado|supermerc|atacad|hortifr/.test(t)) return 'mercado';
  if (/spotify|netflix|academia|prime|disney|youtube|hbo|max\b|globoplay/.test(t)) return 'assinaturas';
  if (/farm[aá]cia|drogaria|m[eé]dico|consulta|exame/.test(t)) return 'saude';
  if (/sal[aá]rio|pagamento recebido/.test(t)) return 'renda';
  if (/luz|[aá]gua|internet|aluguel|tim\b|vivo|claro|condom/.test(t)) return 'contas';
  if (/cinema|ingresso|show|festa/.test(t)) return 'lazer';
  if (/sal[aã]o|unha|cabelo|cosm[eé]t|natura|botic/.test(t)) return 'beleza';
  return null;
}

export const CORES_BANCO = ['#B4232F', '#E8650A', '#820AD1', '#0B6E4F', '#1D4ED8', '#111827', '#CA8A04', '#DB2777'];
export const CORES_CAIXINHA = { contas: '#64748B', minhas: '#7C3AED', reserva: '#0EA5E9', desejos: '#EC4899', divida: '#F97316' };
export const EMOJIS = ['✨', '💉', '👜', '👗', '👟', '💄', '💍', '⌚', '📱', '💻', '🎧', '📷', '✈️', '🏖️', '🚗', '🏠', '🛋️', '🐶', '🎮', '📚', '🎸', '🧘', '💐', '🎁'];

export function corAssinatura(nome: string) {
  const t = nome.toLowerCase();
  if (t.includes('spotify')) return '#1DB954';
  if (t.includes('netflix')) return '#E50914';
  if (t.includes('ifood')) return '#EA1D2C';
  if (/phd|academia|smart|gym|sport/.test(t)) return '#F97316';
  if (t.includes('prime') || t.includes('amazon')) return '#00A8E1';
  if (t.includes('disney')) return '#113CCF';
  if (t.includes('youtube')) return '#FF0000';
  const pal = ['#7C3AED', '#BE123C', '#2563EB', '#DB2777', '#CA8A04'];
  return pal[[...t].reduce((a, c) => a + c.charCodeAt(0), 0) % pal.length];
}
