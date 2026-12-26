# HARU — V6.8

Higiene feita de matéria.

Aplicativo **Next.js** (App Router, **Lenis** e **GSAP**) com o visual e o
comportamento da V6.2. Tailwind e daisyUI entram só como base de estilo. À
venda: escova de bambu (R$ 42), Par (R$ 75) e Casa (R$ 145). O suporte de
pedra saiu de venda; `/products/suporte` volta para a coleção.

O site não é um export estático: o painel, os pedidos, o frete e o Mercado Pago
precisam de um processo Node. O banco é o **Cloudflare D1**: no Worker de
produção usa o binding `DB` (uma chamada ao D1 por lote/transação); fora dele,
usa a API HTTP do Cloudflare. Em desenvolvimento, o mesmo SQL roda em SQLite
local.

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
`.data/haru.db`; para usar o D1 fora do Worker, preencha as três variáveis no
`.env`. No Worker publicado, o binding `DB` do `wrangler.jsonc` é usado
automaticamente.

## Banco

As migrações ficam em `db/migrations/` e são o schema oficial. O `wrangler.jsonc`
da raiz só serve para aplicar migrações e ajustar medidas; ele não publica um
Worker. O runner local controla o histórico em `schema_migrations`; o D1 remoto
usa a tabela própria do Wrangler (`d1_migrations`), então cada ambiente aplica
as mesmas migrações uma única vez.

O catálogo (nome, preço e disponibilidade) vive em `app/_data/products.ts`; o
banco guarda apenas as medidas de embalagem por slug em `product_packages`.
Datas de negócio usam texto ISO-8601 UTC de largura fixa; OAuth e limitadores
de taxa usam epoch em milissegundos. Informe as medidas de cada produto antes
de cotar frete real (o painel do Melhor Envio exige embalagem verificada em
produção).

```bash
# SQLite local (.data/haru.db)
npm run db:migrate

# D1 remoto
npm run db:migrate:remote

# Peso (g) e medidas (cm) da embalagem usada na cotação
npm run db:package:set -- escova 120 5 4 25 --remote
```

Variáveis do D1 (usadas fora do Worker ou se o binding não existir; o Worker
de produção prefere o binding `DB`):

| Variável | Para quê |
| --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | Conta Cloudflare. |
| `CLOUDFLARE_D1_DATABASE_ID` | ID do banco `haru`. |
| `CLOUDFLARE_API_TOKEN` | Token com `D1 Read` e `D1 Write`. |
| `DATABASE_FILE` | Opcional: força SQLite local (ex.: `.data/haru.db`). |

## Admin

Produção: `https://admin.harunaturais.com.br`  
Local: `http://admin.localhost:3000` (acessar `localhost:3000/admin` redireciona para lá).

O domínio público redireciona `/admin` e `/admin/*` para o subdomínio
administrativo; no subdomínio, as URLs ficam sem o prefixo (`/`, `/orders`,
`/login`). O `proxy.ts` reescreve essas rotas para `app/admin/` internamente.
Em produção, o alias `www` de `SITE_URL` redireciona 308 para o domínio
canônico.

A senha é `ADMIN_PASSWORD` no `.env`. Sem `ADMIN_PASSWORD` e
`ADMIN_SESSION_SECRET`, o login responde 503.

Requisições mutáveis exigem a mesma origem (ou `ALLOWED_ORIGINS`, lista separada
por vírgula, além do apex/`www` de `SITE_URL` e de `ADMIN_URL`). O limite de
taxa só confia em `cf-connecting-ip` dentro do Worker da Cloudflare (ou com
`TRUST_CF_CONNECTING_IP=1` atrás de uma borda Cloudflare que sobrescreva o
cabeçalho); fora da Cloudflare, defina `TRUST_PROXY=1` apenas se um proxy
confiável sobrescrever `x-real-ip`/`x-forwarded-for`. Em falha do banco, o
limitador aplica uma janela local por isolate em vez de liberar tudo.

As páginas administrativas verificam a sessão individualmente, além do layout.
Rotacionar `ADMIN_PASSWORD` ou `ADMIN_SESSION_SECRET` revoga as sessões admin
existentes. O cookie de analítica é emitido e assinado pelo servidor; eventos
de carrinho/produto são validados contra o catálogo, e contato só é gravado a
partir de cliente autenticado.

O painel mostra:

- resumo com pedidos aprovados no mês, aguardando pagamento, pagos para
  enviar, ticket médio e últimos pedidos
- pedidos com busca, filtros por pagamento/envio/período, paginação, exportação
  CSV e detalhe com dados do cliente, itens, etiqueta/rastreio e status de envio
- clientes com total de pedidos, total gasto, busca, exportação CSV e histórico
- newsletter com confirmados/pendentes/descadastrados, busca e exportação CSV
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
| `MP_PUBLIC_BASE` | URL `https` pública usada no `notification_url` do webhook, em teste e em produção. Sem ela o checkout não registra webhook e só o polling atualiza o pedido. |
| `MP_WEBHOOK_SECRET` | Obrigatório em produção: confere o HMAC e a janela de tempo (5 min) do webhook. A URL cadastrada no Mercado Pago é `https://<MP_PUBLIC_BASE>/api/pay/webhook`; sem o segredo, o webhook é recusado em produção. |

Chave que começa com `TEST-` fica em teste mesmo com `MP_MODE=live`. Cobrança
real só acontece com chave de produção e `MP_MODE=live`. Sem chave, a loja e o
admin abrem; o pagamento responde que a credencial falta. O cupom `HARU10`
(10%) só vale em teste e incide sobre os produtos, não sobre o frete.

No painel do Mercado Pago, o webhook é do tipo pagamento e aponta para
`https://<MP_PUBLIC_BASE>/api/pay/webhook`. O mesmo `MP_PUBLIC_BASE` é usado
com credenciais de teste e de produção. O checkout envia uma chave de
idempotência estável por tentativa; repetir a mesma tentativa devolve o mesmo
pagamento e pedido, sem cobrar duas vezes.

O preço cobrado é o do catálogo no servidor (`p1` 4200, `p2` 7500, `p4` 14500
centavos). O valor que o navegador manda é ignorado.

## Nota fiscal (NFelo)

NF-e modelo 55 pelo [NFelo](https://nfelo.com.br/docs). A nota é emitida no
admin, na página do pedido (bloco "Nota fiscal"): emitir, sincronizar e cancelar.

| Variável | Uso |
| --- | --- |
| `NFELO_API_KEY` | `sk_test_…` emite em homologação (sem valor fiscal); `sk_live_…` em produção. |
| `NFELO_WEBHOOK_SECRET` | Segredo do webhook, em Integrações → Webhook no NFelo. |
| `NFELO_PRODUCT_CODES` | Opcional. JSON com o código do produto no NFelo, ex.: `{"p1":"COD","p2":"COD","p4":"COD"}`; sem ele, vai o id do catálogo (`p1`, `p2`, `p4`). |

Webhook: `https://harunaturais.com.br/api/nfelo/webhook` (eventos
`invoice.authorized`, `invoice.rejected`, `invoice.cancelled`).

- NCM, CFOP e tributos vêm do cadastro do produto no NFelo, não do código.
- O CPF/CNPJ vem do pagamento no Mercado Pago ou é digitado no admin.
- Em produção, só sai nota de pedido em produção com pagamento aprovado ou autorizado.
- O cupom entra rateado no preço unitário. A API do NFelo não tem campo de
  frete: a nota sai só com os produtos.
- Nota rejeitada é reprocessada com a mesma série e número. DANFE e XML ficam
  no painel do NFelo; a API não os entrega.

## E-mail (Resend)

Pedidos disparam e-mails por templates publicados no Resend: `pedido-recebido`
(no checkout, aguardando pagamento), `pagamento-aprovado` (webhook/consulta do
Mercado Pago) e `pedido-enviado` (quando o admin marca o envio). O envio é
best-effort: falha de e-mail não derruba checkout, webhook nem painel, e fica
no log do servidor com o ID do Resend.

As Cartas usam dupla confirmação: o formulário grava em `newsletter_signups`
(migrações `006_newsletter.sql` a `012_model_cleanup.sql`), envia
`cartas-confirmacao` e só confirma no clique do link. O descadastro usa o mesmo
token em `/api/newsletter/unsubscribe` (GET só mostra a confirmação; o POST
altera o status).

## Conta sem senha

O cliente entra informando e-mail e WhatsApp no checkout; o servidor envia um
link de uso único (template `acesso-link`) e só o `POST` do botão na página de
confirmação cria a sessão (cookie `haru_sessao`, HttpOnly, 30 dias). Perfil
(nome, WhatsApp, endereço) e carrinho ficam no D1 (`007_customers.sql`). Se o
carrinho local tiver itens, ele prevalece e substitui o do servidor; se estiver
vazio, o carrinho salvo é carregado. O pagamento (`/api/pay/process`) exige
sessão e usa o e-mail da conta; o checkbox "Salvar meus dados" no pagamento
grava o perfil. Tokens de login e de sessão ficam apenas em hash no banco.

| Variável | Para quê |
| --- | --- |
| `RESEND_API_KEY` | Chave só de envio restrita a `mail.harunaturais.com.br`. |
| `RESEND_FROM_MAIL` | Remetente dos pedidos (`HARU <pedidos@mail...>`). |
| `RESEND_FROM_ACESSO` | Remetente do link de acesso (`HARU <acesso@mail...>`); opcional. |
| `RESEND_TEMPLATE_ACESSO` | Template do link de acesso à conta (`acesso-link`). |
| `RESEND_TEMPLATE_*` | IDs dos templates publicados no Resend. |
| `RESEND_CARTAS_API_KEY` | Chave só de envio restrita a `news.harunaturais.com.br`. |
| `RESEND_FROM_CARTAS` | Remetente das Cartas (`HARU <cartas@news...>`). |
| `SITE_URL` | URL pública da loja nos links dos e-mails. |

A chave de acesso total (`RESEND_SETUP_KEY`) só serve para configuração; nunca
deve ir para o Worker. No deploy, os segredos e o `db:migrate:remote` precisam
ser aplicados pelo dono da conta.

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
(`ADMIN_PASSWORD`, `MP_ACCESS_TOKEN`, chaves do Resend etc.) ficam no Worker
(`wrangler secret put` ou painel da Cloudflare), não no repositório. O D1 do
Worker usa o binding `DB`; as variáveis `CLOUDFLARE_*` de API só são
necessárias fora do Worker.

## O que ainda falta

- Apontar o domínio `harunaturais.com.br` para o Worker na Cloudflare.
- Chaves de produção do Mercado Pago e `MP_PUBLIC_BASE`.
- Credenciais de produção do Melhor Envio e medidas conferidas de cada produto.
- Nota fiscal.
