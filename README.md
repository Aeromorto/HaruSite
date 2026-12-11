# HARU

Higiene feita de matéria, não de plástico — bambu e crina de cavalo.

Este branch (`migracao-nextjs-admin`) usa o aplicativo **Next.js** do Pedro como estrutura: App Router, **Tailwind CSS 4**, **daisyUI**, **Lenis** e **GSAP**. O conteúdo à venda segue a cópia local V6.2: escova de bambu (R$ 48), kit de duas (R$ 86) e kit da casa (R$ 168). O suporte de pedra saiu de venda; `/products/suporte` volta para a coleção.

O site deixa de ser um export estático. O painel, os pedidos e o Mercado Pago precisam de um processo Node.

## Requisitos

- Node.js 20.9 ou superior. Nesta máquina: Node 26 LTS.
- npm.

## Instalar e rodar

```bash
npm install
copy .env.example .env
npm run dev
```

Abra `http://localhost:3000`.

`npm run dev` cria o banco SQLite (`prisma db push`) e sobe o Next. O arquivo `prisma/dev.db` não entra no Git.

## Admin

`http://localhost:3000/admin`

A senha é `ADMIN_PASSWORD` no `.env`. Sem `ADMIN_PASSWORD` e `ADMIN_SESSION_SECRET`, o login responde 503.

O painel mostra:

- pedidos, com e-mail, WhatsApp, endereço, itens, status de pagamento e de envio
- totais por status, com filtro (pendente, em análise, aprovado, recusado, cancelado, estornado)
- sessões que abriram o site, cestas com produto e sem compra, e quem viu produto sem comprar

## Variáveis de ambiente

| Variável | Para quê |
| --- | --- |
| `DATABASE_URL` | Banco. Local: `file:./dev.db` (SQLite). |
| `ADMIN_PASSWORD` | Senha do `/admin`. |
| `ADMIN_SESSION_SECRET` | Assina o cookie da sessão. |
| `MP_PUBLIC_KEY` | Chave pública do Mercado Pago. |
| `MP_ACCESS_TOKEN` | Token do servidor. Nunca no navegador nem no Git. |
| `MP_MODE` | `test` ou `live`. |
| `MP_PUBLIC_BASE` | URL `https` pública, só para o webhook. |

Chave que começa com `TEST-` fica em teste mesmo com `MP_MODE=live`. Cobrança real só acontece com chave de produção e `MP_MODE=live`. Sem chave, a loja e o admin abrem; o pagamento responde que a credencial falta. O cupom `HARU10` (10%) só vale em teste.

O preço cobrado é o do catálogo no servidor (`p1` 4800, `p2` 8600, `p4` 16800 centavos). O valor que o navegador manda é ignorado.

## Banco

SQLite via Prisma, no arquivo local. É o caminho mais simples para desenvolver nesta máquina, sem instalar PostgreSQL. O schema está em `prisma/schema.prisma`. Para um servidor sempre ligado, troque o `provider` para `postgresql` e aponte `DATABASE_URL` para esse banco. As tabelas são `Order` e `Visit`.

## O que este branch guarda do repositório do Arthur

As pastas antigas continuam no branch, para um merge não apagá-las:

- `v2`, `v3`, `v4`, `v5`, `v5.5`, `v5.8`, `v6.0` — versões estáticas
- `v6.2` — foto do site estático que estava na raiz do Git
- `apps/` e `packages/` — a migração NestJS/PostgreSQL anterior, não usada por este app

A loja que roda é a da raiz (`app/`), não o `apps/`.

## Build

```bash
npm run build
npm run start
```

O GitHub Pages não executa este processo. O fluxo em `.github/workflows/nextjs.yml` só confere o build.

## O que ainda falta

- Hospedagem Node com HTTPS (o domínio `harunaturais.com.br` ainda não aponta para um servidor).
- Chaves de produção do Mercado Pago e `MP_PUBLIC_BASE`.
- Número de WhatsApp no bloco de contato da home (o checkout já pede o WhatsApp de quem compra).
- Nota fiscal.
