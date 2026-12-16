# LAV365

Sistema de gestão das lavanderias autônomas LAV365 (Setúbal, Carneiros, Boa Viagem).

**Fase 1:** unidades e máquinas · visitas com checklist, contador de ciclos e fotos · chamados ·
manutenção preventiva (por dias e/ou ciclos) · insumos por unidade · financeiro (contas a pagar/receber,
fluxo por unidade) · simulador de nova unidade · usuários e perfis (admin, operador, sócio).

## Stack
Next.js (App Router) + Supabase (Postgres, Auth, Storage). Segurança por RLS no banco: o que cada perfil
pode ver/alterar é decidido pelo Postgres, não só pela tela.

## Rodar localmente
```bash
npm install
cp .env.example .env.local   # preencha URL e chave publicável do projeto Supabase
npm run dev
npm test                     # lógica de manutenção e financeiro
```

## Publicar na Cloudflare (Workers)
O projeto já tem `wrangler.jsonc` e `open-next.config.ts` (adaptador OpenNext).

No painel da Cloudflare: *Workers & Pages → Create → Import a repository* (GitHub, repositório `Lav365`).

| Campo | Valor |
|---|---|
| Build command | `npx opennextjs-cloudflare build` |
| Deploy command | `npx opennextjs-cloudflare deploy` |
| Root directory | `/` |

A URL e a chave **publicável** do Supabase ficam em `.env.production` (são públicas por definição; quem protege
os dados são as regras RLS do banco). Nenhuma chave secreta é necessária.

Depois do primeiro deploy, no Supabase: *Authentication → URL Configuration* → coloque o endereço do site em
**Site URL** e em **Redirect URLs**. Sem isso, convites e "esqueci a senha" apontam para `localhost`.

Atenção: o suporte da Cloudflare ao `proxy.ts` do Next 16 é marcado como *experimental* pelo OpenNext.
Se o login cair sozinho após cerca de 1 hora de uso, é esse ponto (renovação da sessão) que deve ser investigado.

## Banco
As migrações estão em `supabase/migrations/` (ordem numérica) e já foram aplicadas no projeto "LAV 365".

## Primeiro acesso
1. Supabase → Authentication → Users → *Add user* (e-mail + senha).
2. O usuário nasce **inativo**. Promova o primeiro admin por SQL (uma vez):
   `update public.perfis set papel='admin', ativo=true where email='seu@email';`
3. Os demais usuários são liberados na tela **Usuários**.
4. Desative "Allow new users to sign up" em Authentication → Sign In / Providers.

## Fase 2
- **Delivery** (`/delivery`): pedido → coletada → lavando → pronta → em entrega → entregue (ou cancelada). O status só avança
  (regra no banco, função `mudar_status_entrega`), com histórico, fotos da coleta/entrega, pagamento e clientes reaproveitados pelo telefone.
  Admin e operador escrevem; sócio só lê.
- **Fidelização** (`/fidelizacao`, admin e sócio): estratégias sugeridas, campanhas com comparação de faturamento (base × campanha, ganho líquido)
  e lista de contatos de WhatsApp. Cada unidade tem um QR que abre `/cadastro?u=<unidade>`, página **pública** com consentimento
  (LGPD), campo-isca anti-robô e limite de 20 cadastros por minuto. "Tirar da lista" mantém o registro; "Excluir" apaga de vez.
  Exportação CSV só dos contatos ativos.
- **Ainda não feito (de propósito):** IA e painel de vendas. Dependem de um arquivo de exemplo exportado do totem.
