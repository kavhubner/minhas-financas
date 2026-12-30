# Minhas Finanças

App pessoal de finanças, em português, que roda 100% no navegador. Sem servidor, sem login: os dados ficam só no aparelho (localStorage) e passam de um aparelho para outro por um arquivo de backup.

- Código: `src/` (Preact + TypeScript). Regras do método em `src/lib/` com testes (`npm test`).
- Site publicado: pasta `docs/`, servida pelo GitHub Pages (Settings → Pages → branch `main`, pasta `/docs`).
- Leitura de extratos e faturas (PDF do Itaú e do Bradesco, OFX): `src/lib/leitor.ts` e `src/lib/pdf.ts`, tudo no aparelho.
- Para atualizar o site: `npm install`, `npm run build`, commit da pasta `docs/`.

Nenhum dado pessoal fica neste repositório.
