# LAV365

Sistema de gestão das lavanderias autônomas LAV365 (Setúbal, Carneiros, Boa Viagem).

**Fase 1:** unidades e máquinas · visitas com checklist, contador de ciclos e fotos · chamados ·
manutenção preventiva (por dias e/ou ciclos) · insumos por unidade · financeiro (contas a pagar/receber,
fluxo por unidade) · simulador de nova unidade · usuários e perfis (admin, operador, sócio).

## Stack
Next.js (App Router) na Cloudflare (OpenNext) + **Neon Postgres** pelo driver serverless (`@neondatabase/serverless`).
Login próprio (e-mail + senha com bcrypt, sessão em cookie HttpOnly) e fotos no **R2** da Cloudflare.
Não há mais Supabase em runtime.

**Atenção ao modelo de segurança:** as permissões (admin / operador / sócio) são conferidas **no código**
(`exigirPerfil` em `src/lib/auth.ts`), não por RLS. A migração `db/0010_login_proprio.sql` desliga o RLS e remove as
policies. Por isso **não habilite a Data API / PostgREST do Neon** neste banco: sem RLS, ela deixaria tudo aberto.
O app só fala com o banco pelo servidor, usando `DATABASE_URL`.

## Rodar localmente
```bash
npm install
cp .env.example .env.local   # preencha DATABASE_URL (string de conexão do Neon)
npm run dev
npm test                     # lógica de negócio + senha; testes de banco só com LOCAL_PG_URL (veja tests/banco.test.ts)
```

## Publicar na Cloudflare (Workers)
O projeto já tem `wrangler.jsonc` e `open-next.config.ts` (adaptador OpenNext).

No painel da Cloudflare: *Workers & Pages → Create → Import a repository* (GitHub, repositório `Lav365`).

| Campo | Valor |
|---|---|
| Build command | `npx opennextjs-cloudflare build` |
| Deploy command | `npx opennextjs-cloudflare deploy` |
| Root directory | `/` |

Antes do primeiro deploy:

1. **`DATABASE_URL` como secret** (a string de conexão do Neon nunca vai para o código nem para o git):
   *Worker → Settings → Variables and Secrets → Add → tipo Secret*, ou
   ```bash
   npx wrangler secret put DATABASE_URL
   ```
2. **Bucket R2 das fotos** (binding `FOTOS` já declarado no `wrangler.jsonc`):
   ```bash
   npx wrangler r2 bucket create lav365-fotos
   ```
3. **Plano do Workers:** o login usa bcrypt (custo 10), cerca de 80–90 ms de CPU por verificação. O plano gratuito
   (limite ~10 ms de CPU por requisição) não comporta; use o plano pago.

Atenção: o suporte da Cloudflare ao `proxy.ts` do Next 16 é marcado como *experimental* pelo OpenNext.
O `proxy.ts` só confere se existe o cookie de sessão; a validação de verdade (token no banco, usuário ativo, papel)
é feita em cada página/ação por `exigirPerfil`.

## Banco
As migrações originais estão em `supabase/migrations/` (histórico; ordem numérica) e já estão refletidas no Neon.
Falta aplicar **uma** migração nova, que troca o login do Supabase pelo login próprio:

```bash
npm run db:migrate -- db/0010_login_proprio.sql    # usa DATABASE_URL (do ambiente ou de .env.local)
```

Ela é idempotente e roda em transação única. O que faz: tira a ligação de `perfis` com `auth.users`, cria as colunas de
senha, copia as senhas (`encrypted_password`, bcrypt) de `auth.users` **se essa tabela veio no dump**, cria
`sessoes` e `tentativas_login`, desliga o RLS, e reescreve `registrar_visita`, `mudar_status_entrega` e `concluir_manutencao`
para receber o usuário por parâmetro (já que não existe mais `auth.uid()`).

### Ordem de deploy e como voltar atrás
1. Criar o bucket R2 e o secret `DATABASE_URL` (veja acima).
2. Criar no Neon uma branch de backup (ex.: `backup-pre-0010`) e só então aplicar `db/0010_login_proprio.sql`.
3. Fazer o merge/deploy do código novo e conferir o login de um usuário existente.

A migração `0010` **não tem volta automática** (ela solta o vínculo de `perfis` com `auth.users` e remove as policies).
Se algo der errado, restaure os dados a partir da branch de backup do Neon e só depois reverta o deploy.
Mantenha a branch de backup até o login estar validado em produção.

## Primeiro acesso
Se as senhas vieram do Supabase, os logins antigos continuam valendo. Se não vieram (ou para criar/redefinir alguém):

```bash
npm run db:usuario -- seu@email.com "Seu Nome" admin   # pergunta a senha sem mostrar (mín. 8 caracteres)
```

Depois, os demais usuários são criados e têm a senha redefinida na tela **Usuários**. Desativar um usuário derruba as
sessões dele na hora.

Regras do login: sessão de 14 dias; troca de senha exige a senha atual e encerra as sessões dos outros aparelhos;
após 8 erros em 15 minutos o e-mail é bloqueado temporariamente (e 40 por IP).

## Fotos antigas
Fotos de visitas e entregas feitas no Supabase Storage precisam ser copiadas para o R2 mantendo o caminho gravado no banco,
com o prefixo do tipo: `visitas/<caminho>` e `entregas/<caminho>` (chave do objeto = `tipo/caminho`). Fotos novas já vão direto
para o R2 e são servidas por `/api/fotos/...`, só para quem está logado.

## Fase 2
- **Delivery** (`/delivery`): pedido → coletada → lavando → pronta → em entrega → entregue (ou cancelada). O status só avança
  (regra no banco, função `mudar_status_entrega`), com histórico, fotos da coleta/entrega, pagamento e clientes reaproveitados pelo telefone.
  Admin e operador escrevem; sócio só lê.
- **Fidelização** (`/fidelizacao`, admin e sócio): estratégias sugeridas, campanhas com comparação de faturamento (base × campanha, ganho líquido)
  e lista de contatos de WhatsApp. Cada unidade tem um QR que abre `/cadastro?u=<unidade>`, página **pública** com consentimento
  (LGPD), campo-isca anti-robô e limite de 20 cadastros por minuto. "Tirar da lista" mantém o registro; "Excluir" apaga de vez.
  Exportação CSV só dos contatos ativos.
- **Ainda não feito (de propósito):** IA e painel de vendas. Dependem de um arquivo de exemplo exportado do totem.
