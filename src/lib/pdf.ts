import type { Pedaco } from './leitor';

/** Abre o PDF no próprio aparelho e devolve os textos com a posição na página. Carregado só quando ela escolhe um PDF. */
export async function abrirPdf(bytes: ArrayBuffer): Promise<Pedaco[]> {
  const [pdfjs, { default: Trabalhador }] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker'),
  ]);
  pdfjs.GlobalWorkerOptions.workerPort ??= new Trabalhador();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise;
  const out: Pedaco[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const t = await (await doc.getPage(p)).getTextContent();
    for (const i of t.items) if ('str' in i && i.str.trim()) out.push({ p, x: i.transform[4], y: i.transform[5], s: i.str });
  }
  return out;
}
