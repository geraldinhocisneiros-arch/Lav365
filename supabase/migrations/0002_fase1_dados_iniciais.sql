-- LAV365 · unidades e máquinas conhecidas (tipo/marca/modelo a definir no sistema)
insert into public.unidades (nome) values ('Setúbal'), ('Carneiros'), ('Boa Viagem');

insert into public.maquinas (unidade_id, codigo)
select u.id, v.prefixo || '-' || lpad(g::text, 2, '0')
from (values ('Setúbal','SET',2), ('Carneiros','CAR',3), ('Boa Viagem','BVG',4)) as v(nome, prefixo, qtd)
join public.unidades u on u.nome = v.nome
cross join lateral generate_series(1, v.qtd) as g;
