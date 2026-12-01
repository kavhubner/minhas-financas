import { render } from 'preact';
import { App } from './app';
import './estilo.css';

window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); (window as any).__eventoInstalar = e; });

render(<App />, document.getElementById('app')!);

const dentroDeIframe = window.self !== window.top;
if ('serviceWorker' in navigator && import.meta.env.PROD && !dentroDeIframe) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
