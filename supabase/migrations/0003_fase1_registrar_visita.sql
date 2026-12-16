-- LAV365 · registro atômico de visita (security invoker: respeita RLS do usuário)
create function public.registrar_visita(
  p_visita_id uuid,
  p_unidade uuid,
  p_observacoes text,
  p_fotos text[],
  p_checklist jsonb,
  p_leituras jsonb
) returns void
language plpgsql security invoker set search_path = ''
as $$
declare
  l jsonb;
  atual integer;
begin
  insert into public.visitas (id, unidade_id, observacoes, fotos)
  values (p_visita_id, p_unidade, nullif(trim(p_observacoes), ''), coalesce(p_fotos, '{}'));

  insert into public.visita_checklist (visita_id, item, ok, observacao)
  select p_visita_id, c->>'item', (c->>'ok')::boolean, nullif(trim(c->>'observacao'), '')
  from jsonb_array_elements(coalesce(p_checklist, '[]'::jsonb)) c;

  for l in select * from jsonb_array_elements(coalesce(p_leituras, '[]'::jsonb)) loop
    select ciclos_atuais into atual
      from public.maquinas
     where id = (l->>'maquina_id')::uuid and unidade_id = p_unidade;
    if atual is null then
      raise exception 'máquina não pertence a esta unidade';
    end if;
    if (l->>'ciclos')::integer < atual then
      raise exception 'leitura menor que a anterior (anterior: %)', atual;
    end if;
    insert into public.visita_leituras (visita_id, maquina_id, ciclos)
    values (p_visita_id, (l->>'maquina_id')::uuid, (l->>'ciclos')::integer);
  end loop;
end $$;

revoke all on function public.registrar_visita(uuid, uuid, text, text[], jsonb, jsonb) from public, anon;
grant execute on function public.registrar_visita(uuid, uuid, text, text[], jsonb, jsonb) to authenticated;
