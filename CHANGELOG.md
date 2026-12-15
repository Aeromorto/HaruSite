# Changelog

## 6.8.0 — 2026-12-14

- O banco volta ao app Next: Cloudflare D1 pela API HTTP, com SQLite local em
  desenvolvimento.
- Pedidos, visitas, painel e acompanhamento de pagamento voltam a persistir.
- Frete do Melhor Envio integrado ao checkout; o valor entra na cobrança do
  Mercado Pago.
- Sem credenciais do Melhor Envio, a cotação continua pela estimativa por zona.
- A migração NestJS (`apps/api`) e `packages/contracts` saem do repositório; o
  SQL foi movido para `db/migrations`.

## 6.7.1 — 2026-12-11

- A foto escolhida na galeria fica por cima ao voltar.
- `/products/suporte` abre a loja (`/#loja`).
- A estimativa de frete da Casa volta ao fator da V6.2. O frete continua fora da cobrança.
- Cupom com centavos no formato `R$ 194,40`. Preços cheios seguem `R$ 48`.
- O resumo do admin usa a grade própria. Visita ao painel não conta como sessão da loja.
- Cesta com pagamento só pendente continua na lista de abandono.
- Pedido pago é gravado de novo se o banco falhar, e o webhook pode criar a linha que faltou.
- WhatsApp com pelo menos 10 dígitos também é exigido no servidor.

## 6.7.0 — 2026-12-11

- Versão candidata a final. O visual volta ao da V6.2 estática: sem Tailwind e sem daisyUI.
- Cabeçalho some na floresta e volta na coleção. A loja abre com a floresta já fora da tela.
- Nomes Par e Casa. Slogan da floresta: "Higiene feita de matéria."
- As pastas `v2`–`v6.2`, `apps/` e `packages/` continuam no repositório.

## 6.1.0 — 2026-10-13

- O site passa a ser um único aplicativo Next.js (App Router), com daisyUI,
  Tailwind CSS 4, Lenis e GSAP.
- Conteúdo e comportamento alinhados à V6.0 estática: coleção, cesta que
  persiste entre páginas, tema claro/kraft, idioma pt/en, seção Cartas, canais
  de contato e frete estimado por CEP.
- Removidas as páginas estáticas da raiz (`index.html`, `escova.html`,
  `kit.html`, `suporte.html`, `microplasticos.html`, `uso.html`,
  `privacidade.html`, `termos.html`) e as pastas `css/`, `js/`, `fonts/` e
  `images/`.
- Removidas as versões anteriores (`v2/`, `v3/`, `v4/`, `v5/`, `v5.5/`,
  `v5.8/`) e a migração paralela (`apps/`, `packages/`, `scripts/`, `tests/`,
  `docs/`).

## 6.2.0 — 2026-11-10

- The shop sells brushes only. The stone stand leaves the collection, and Kit da casa takes its place: four brushes, R$ 168.
- Matéria photos crossfade every 2.5 seconds. On “O corpo”, the first frame is the laboratory dish. Hovering the frame pauses it, and the arrows, the sides, and the dots step through the set.
- The contact Instagram button opens @harunaturais.
- The hero mark above the word HARU is 10% larger.
- Archive the previous root as `v6.0/` without removing v2, v3, v4, v5, v5.5, v5.8, or the Next.js app.

## 6.0.0 — 2026-09-29

- Última versão estática. A cesta passou a persistir entre todas as páginas
  até que a pessoa remova um item.
