-- LAV365 · Fase 2 · fidelização: estratégias, campanhas e lista de contatos (cadastro público por QR)

create table public.estrategias (
  id uuid primary key default gen_random_uuid(),
  titulo text not null unique,
  descricao text not null,
  como_aplicar text not null,
  como_medir text not null,
  depende_de text,
  status text not null default 'ideia' check (status in ('ideia','testando','adotada','descartada')),
  prioridade integer not null default 3 check (prioridade between 1 and 5),
  criado_em timestamptz not null default now()
);

create table public.campanhas (
  id uuid primary key default gen_random_uuid(),
  estrategia_id uuid references public.estrategias(id) on delete set null,
  unidade_id uuid references public.unidades(id) on delete restrict,
  nome text not null check (length(trim(nome)) between 3 and 120),
  regra text not null check (length(trim(regra)) >= 3),
  inicio date not null,
  fim date,
  custo numeric(12,2) check (custo is null or custo >= 0),
  faturamento_base numeric(12,2) check (faturamento_base is null or faturamento_base >= 0),
  faturamento_campanha numeric(12,2) check (faturamento_campanha is null or faturamento_campanha >= 0),
  resultado text,
  status text not null default 'planejada' check (status in ('planejada','ativa','encerrada')),
  criado_em timestamptz not null default now(),
  check (fim is null or fim >= inicio)
);
create index on public.campanhas (estrategia_id);
create index on public.campanhas (unidade_id);

create table public.contatos (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 2 and 80),
  whatsapp text not null unique check (whatsapp ~ '^55[0-9]{10,11}$'),
  unidade_id uuid references public.unidades(id) on delete set null,
  origem text not null default 'qr' check (origem in ('qr','manual')),
  consentimento_em timestamptz not null default now(),
  descadastrado_em timestamptz,
  criado_em timestamptz not null default now()
);
create index on public.contatos (unidade_id);

-- freio contra spam no cadastro público: no máximo 20 cadastros por minuto no total
create function private.limitar_cadastro_publico() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.origem = 'qr'
     and (select count(*) from public.contatos where origem = 'qr' and criado_em > now() - interval '1 minute') >= 20 then
    raise exception 'muitos cadastros em sequência, tente novamente em instantes';
  end if;
  return new;
end $$;
revoke all on function private.limitar_cadastro_publico() from public, anon, authenticated;
create trigger antes_de_inserir_contato before insert on public.contatos
for each row execute function private.limitar_cadastro_publico();

-- permissões
revoke all on public.estrategias, public.campanhas, public.contatos from anon;
grant select, insert, update, delete on public.estrategias, public.campanhas, public.contatos to authenticated;
grant insert (nome, whatsapp, unidade_id, origem) on public.contatos to anon;

alter table public.estrategias enable row level security;
alter table public.campanhas enable row level security;
alter table public.contatos enable row level security;

create policy estrategias_ler on public.estrategias for select to authenticated
  using ((select private.papel_atual()) in ('admin','socio'));
create policy estrategias_admin on public.estrategias for all to authenticated
  using ((select private.papel_atual()) = 'admin') with check ((select private.papel_atual()) = 'admin');

create policy campanhas_ler on public.campanhas for select to authenticated
  using ((select private.papel_atual()) in ('admin','socio'));
create policy campanhas_admin on public.campanhas for all to authenticated
  using ((select private.papel_atual()) = 'admin') with check ((select private.papel_atual()) = 'admin');

create policy contatos_ler on public.contatos for select to authenticated
  using ((select private.papel_atual()) in ('admin','socio'));
create policy contatos_admin on public.contatos for all to authenticated
  using ((select private.papel_atual()) = 'admin') with check ((select private.papel_atual()) = 'admin');
create policy contatos_publico_insere on public.contatos for insert to anon
  with check (origem = 'qr' and descadastrado_em is null);

insert into public.estrategias (titulo, descricao, como_aplicar, como_medir, depende_de, prioridade) values
('Lista de WhatsApp com consentimento',
 'Base própria de contatos que aceitaram receber novidades. É o que permite todas as outras campanhas.',
 'QR na parede de cada unidade levando ao cadastro (nome e WhatsApp), com uma vantagem para quem se cadastra.',
 'Contatos novos por unidade por semana.',
 'Cadastro público do sistema (QR na aba Contatos).', 1),
('Google Meu Negócio e avaliações',
 'Quem passa precisa achar uma lavanderia confiável no mapa. Perfil completo e avaliações trazem clientes novos sem custo.',
 'Fotos reais de cada unidade, horário 24h, endereço correto e QR na parede pedindo avaliação.',
 'Nº de avaliações e nota média por unidade; relatório de cliques para rota e ligações do próprio Google.',
 'Nada do sistema. Só execução.', 1),
('Parcerias com condomínios, Airbnbs e pousadas',
 'Acordo com quem tem volume recorrente de roupa de cama e banho: síndicos, anfitriões de temporada e pousadas.',
 'Visitar 10 contatos por unidade com proposta simples: preço combinado por ciclo ou crédito pré-pago, e canal direto no WhatsApp.',
 'Nº de parceiros ativos e faturamento mensal vindo deles, comparado ao mês anterior.',
 'Forma de cobrar o parceiro (pré-pago, fatura ou cupom).', 1),
('Desconto no horário vazio',
 'Preço menor nos dias e horários de menor movimento, para ocupar máquinas paradas.',
 'Identificar os 2 ou 3 horários mais vazios e testar 15% a 20% de desconto por 4 semanas em uma única unidade.',
 'Ciclos por horário antes e durante. O ganho precisa superar o desconto concedido.',
 'Exportação de vendas do totem por dia e horário; totem permitir preço por horário.', 1),
('Parcerias com academias, clubes e escolas',
 'Troca de benefícios: alunos e sócios ganham desconto na lavanderia (uniformes, toalhas) e os clientes da lavanderia ganham uma vantagem no parceiro.',
 'Propor ao gestor do parceiro um cupom ou cartão-benefício e um cartaz com QR nas duas pontas.',
 'Cupons usados e faturamento em dias de campanha versus dias comuns.',
 'Totem ou operação aceitar cupom ou desconto.', 2),
('Pacote pré-pago ou assinatura',
 'Cliente paga adiantado por vários ciclos com desconto, ou assina um valor mensal. Gera receita previsível.',
 'Começar com pacote de 10 ciclos com 10% de desconto vendido pelo WhatsApp, antes de pensar em assinatura.',
 'Pacotes vendidos, ciclos usados e quanto do pré-pago ainda não foi usado.',
 'Totem aceitar crédito ou cupom. Sem isso não dá para controlar o uso.', 2),
('Dia de chuva: secagem com desconto',
 'Em dia de chuva, quem não tem varal procura secadora. É uma hipótese a testar, não uma certeza.',
 'Avisar por WhatsApp e cartaz "choveu, secagem com desconto" em 3 dias de chuva.',
 'Ciclos de secadora em dias de chuva versus dias secos comparáveis.',
 'Lista de WhatsApp e desconto por tipo de máquina no totem.', 3),
('Indicação por WhatsApp',
 'Cliente indica um amigo e os dois ganham um desconto.',
 'Mensagem para a lista de contatos com um código; o amigo informa o código ao se cadastrar.',
 'Contatos novos vindos de indicação e quantos viraram clientes.',
 'Lista de WhatsApp e cupom no totem.', 3);
