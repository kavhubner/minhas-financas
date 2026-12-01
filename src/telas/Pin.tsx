import { useEffect, useState } from 'preact/hooks';
import { Lock } from 'lucide-preact';

export async function hashPin(pin: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('minhas-financas:' + pin));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function Trava({ hash, onAbrir }: { hash: string; onAbrir: () => void }) {
  const [pin, setPin] = useState('');
  const [erro, setErro] = useState(false);
  useEffect(() => {
    if (pin.length !== 4) return;
    hashPin(pin).then((h) => { if (h === hash) onAbrir(); else { setErro(true); setPin(''); } });
  }, [pin]);
  const tecla = (k: string) => { setErro(false); setPin((p) => (k === '⌫' ? p.slice(0, -1) : (p + k).slice(0, 4))); };
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (/^\d$/.test(e.key)) tecla(e.key); if (e.key === 'Backspace') tecla('⌫'); };
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f);
  }, []);
  return (
    <div class="trava" role="dialog" aria-label="Digite o PIN">
      <Lock size={28} />
      <h2>Digite seu PIN</h2>
      <div class={'pontos' + (erro ? ' erro-anim' : '')} aria-live="polite">{[0, 1, 2, 3].map((i) => <span class={i < pin.length ? 'on' : ''} />)}</div>
      {erro && <p class="nao-txt">PIN errado. Tente de novo.</p>}
      <div class="teclado">{['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((k) => k ? <button aria-label={k === '⌫' ? 'Apagar' : k} onClick={() => tecla(k)}>{k}</button> : <span />)}</div>
    </div>
  );
}
