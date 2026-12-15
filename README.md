# HARU — V6.8

Higiene feita de matéria.

Aplicativo **Next.js** (App Router, **Lenis** e **GSAP**) com o visual e o
comportamento da V6.2. Tailwind e daisyUI entram só como base de estilo. À
venda: escova de bambu (R$ 48), Par (R$ 86) e Casa (R$ 168). O suporte de
pedra saiu de venda; `/products/suporte` volta para a coleção.

O site não é um export estático: o painel, os pedidos, o frete e o Mercado Pago
precisam de um processo Node. O banco é o **Cloudflare D1**, acessado pela API
HTTP do Cloudflare. Em desenvolvimento, o mesmo SQL roda em SQLite local.

## Requisitos

- Node.js 22.5 ou superior (`node:sqlite`).
- npm.

## Instalar e rodar

```bash
npm install
copy .env.example .env
npm run db:migrate
npm run dev
```

Abra `http://localhost:3000`. Sem as variáveis `CLOUDFLARE_*`, o app usa
`.data/haru.db`; para usar o D1, preencha as três variáveis no `.env`.

## Banco

As migrações ficam em `db/migrations/` e são o schema oficial. O `wrangler.jsonc`
da raiz só serve para aplicar migrações e ajustar medidas; ele não publica um
Worker.

```bash
# SQLite local (.data/haru.db)
npm run db:migrate

# D1 remoto
npm run db:migrate:remote

# Peso (g) e medidas (cm) da embalagem usada na cotação
npm run db:package:set -- escova 120 5 4 25 --remote
```

Variáveis do D1:

| Variável | Para quê |
| --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | Conta Cloudflare. |
| `CLOUDFLARE_D1_DATABASE_ID` | ID do banco `haru`. |
| `CLOUDFLARE_API_TOKEN` | Token com `D1 Read` e `D1 Write`. |
| `DATABASE_FILE` | Opcional: força SQLite local (ex.: `.data/haru.db`). |

## Admin

`http://localhost:3000/admin`

A senha é `ADMIN_PASSWORD` no `.env`. Sem `ADMIN_PASSWORD` e
`ADMIN_SESSION_SECRET`, o login responde 503.

O painel mostra:

- pedidos, com e-mail, WhatsApp, endereço, itens, frete, status de pagamento e
  de envio
- totais por status, com filtro
- sessões que abriram o site, cestas com produto e sem compra, e quem viu
  produto sem comprar

## Frete

A cotação usa o **Melhor Envio**. Sem credenciais ou remetente configurados, a
loja usa a estimativa por zona por CEP, e o checkout deixa claro que o valor é
estimado.

Quando o Melhor Envio está configurado:

1. `POST /api/shipping/quote` cota os itens da cesta.
2. O checkout mostra as opções e exige uma escolha.
3. `/api/pay/quote` e `/api/pay/process` recotam o frete no servidor.
4. O valor do Mercado Pago inclui o frete; o pedido guarda serviço e preço.

Rotas administrativas de etiqueta (`/api/shipments/...`) usam o cookie do
admin. O OAuth do Melhor Envio começa em `POST /api/melhor-envio/connect` e
volta em `/api/melhor-envio/callback`.

## Mercado Pago

| Variável | Para quê |
| --- | --- |
| `MP_PUBLIC_KEY` | Chave pública. |
| `MP_ACCESS_TOKEN` | Token do servidor. Nunca no navegador nem no Git. |
| `MP_MODE` | `test` ou `live`. |
| `MP_PUBLIC_BASE` | URL `https` pública, só para o webhook. |
| `MP_WEBHOOK_SECRET` | Opcional: confere o HMAC do webhook. |

Chave que começa com `TEST-` fica em teste mesmo com `MP_MODE=live`. Cobrança
real só acontece com chave de produção e `MP_MODE=live`. Sem chave, a loja e o
admin abrem; o pagamento responde que a credencial falta. O cupom `HARU10`
(10%) só vale em teste e incide sobre os produtos, não sobre o frete.

O preço cobrado é o do catálogo no servidor (`p1` 4800, `p2` 8600, `p4` 16800
centavos). O valor que o navegador manda é ignorado.

## Build

```bash
npm run build
npm run start
```

## Cloudflare

O deploy usa o **OpenNext** para Cloudflare Workers.

```bash
npm run preview   # build + wrangler dev
npm run deploy    # build + publica o Worker
```

O `preview` sobe o `workerd`, que só existe para glibc: em hosts musl (Alpine)
ele falha com `spawn .../workerd ENOENT`. Nesse caso, rode o preview pelo
Docker (Debian/glibc):

```bash
docker compose up --build   # http://localhost:8787
docker compose down -v      # limpa node_modules/.next/.open-next do container
```

No preview, os segredos vêm do `.dev.vars` (veja `.env.example`).

O fluxo em `.github/workflows/nextjs.yml` publica em `main` usando os secrets
`CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID`. Segredos de runtime
(`ADMIN_PASSWORD`, `MP_ACCESS_TOKEN`, credenciais do D1 etc.) ficam no Worker
(`wrangler secret put` ou painel da Cloudflare), não no repositório.

## O que ainda falta

- Apontar o domínio `harunaturais.com.br` para o Worker na Cloudflare.
- Chaves de produção do Mercado Pago e `MP_PUBLIC_BASE`.
- Credenciais de produção do Melhor Envio e medidas conferidas de cada produto.
- Nota fiscal.
