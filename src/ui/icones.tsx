import { UtensilsCrossed, ShoppingCart, Car, PartyPopper, Sparkles, ShoppingBag, Repeat, Plane, HeartPulse, Receipt, ArrowLeftRight, Circle, Wallet } from 'lucide-preact';
import { cat } from '../lib/categorias';

const MAPA: Record<string, any> = {
  restaurante: UtensilsCrossed, mercado: ShoppingCart, transporte: Car, lazer: PartyPopper, beleza: Sparkles,
  compras: ShoppingBag, assinaturas: Repeat, viagem: Plane, saude: HeartPulse, contas: Receipt, pix: ArrowLeftRight,
  outros: Circle, renda: Wallet,
};
export function IconeCategoria({ id, transf, tam = 40 }: { id: string; transf?: boolean; tam?: number }) {
  const c = cat(id);
  const I = transf ? ArrowLeftRight : MAPA[id] ?? Circle;
  const cor = transf ? '#64748B' : c.cor;
  return (
    <span class="icone-cat" style={{ width: tam, height: tam, background: cor + '1F', color: cor }} aria-hidden="true">
      <I size={Math.round(tam * 0.48)} />
    </span>
  );
}
