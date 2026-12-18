/**
 * Testes do banco (camada de dados + funções SQL). Rodam só quando há um Postgres de teste:
 *
 *   1. banco com o esquema aplicado: supabase/migrations/0001…0009 (com os stubs auth/storage de um restore
 *      do Supabase) e depois db/0010_login_proprio.sql
 *   2. LOCAL_PG_URL=postgres://usuario@/banco?host=/pasta&port=5432 npm test
 *
 * O driver do Neon é o de verdade; tests/helpers/neon-local.cjs só troca o servidor HTTP do Neon pelo Postgres local.
 * Sem LOCAL_PG_URL, estes testes são ignorados.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const ativo = !!process.env.LOCAL_PG_URL;
const opcoes = { skip: ativo ? false : "defina LOCAL_PG_URL para rodar os testes do banco" };
let consultar: typeof import("../src/lib/db.ts").consultar;
let uma: typeof import("../src/lib/db.ts").uma;
let codigoErro: typeof import("../src/lib/db.ts").codigoErro;
let mensagemErro: typeof import("../src/lib/db.ts").mensagemErro;
const ids = { perfil: "", unidade: "", outraUnidade: "", maquina: "", maquinaOutra: "" };

if (ativo) {
  createRequire(import.meta.url)("./helpers/neon-local.cjs");
  process.env.DATABASE_URL = "postgres://teste:teste@neon.teste/teste";
  ({ consultar, uma, codigoErro, mensagemErro } = await import("../src/lib/db.ts"));
  const sufixo = Math.random().toString(36).slice(2, 8);
  ids.perfil = (await uma<{ id: string }>("insert into public.perfis (email, nome, papel, ativo) values ($1, 'Teste', 'operador', true) returning id", [`t-${sufixo}@teste.com`]))!.id;
  ids.unidade = (await uma<{ id: string }>("insert into public.unidades (nome) values ($1) returning id", [`U-${sufixo}`]))!.id;
  ids.outraUnidade = (await uma<{ id: string }>("insert into public.unidades (nome) values ($1) returning id", [`V-${sufixo}`]))!.id;
  ids.maquina = (await uma<{ id: string }>("insert into public.maquinas (unidade_id, codigo, ciclos_atuais) values ($1, 'T-01', 100) returning id", [ids.unidade]))!.id;
  ids.maquinaOutra = (await uma<{ id: string }>("insert into public.maquinas (unidade_id, codigo) values ($1, 'T-02') returning id", [ids.outraUnidade]))!.id;
}

after(async () => {
  if (!ativo) return;
  await consultar("delete from public.visitas where usuario_id = $1", [ids.perfil]);
  await consultar("delete from public.entregas where criado_por = $1", [ids.perfil]);
  await consultar("delete from public.delivery_clientes where telefone = '5500000000000'");
  await consultar("delete from public.maquinas where unidade_id = any($1::uuid[])", [[ids.unidade, ids.outraUnidade]]);
  await consultar("delete from public.unidades where id = any($1::uuid[])", [[ids.unidade, ids.outraUnidade]]);
  await consultar("delete from public.perfis where id = $1", [ids.perfil]);
});

test("db: tipos chegam como as telas esperam (datas em texto ISO, números como number)", opcoes, async () => {
  const [l] = await consultar(
    `select current_date as dia, now() as agora, 12.50::numeric as n, count(*) as c, array['a','b']::text[] as arr, '{"x":1}'::jsonb as j from public.unidades`,
  );
  assert.match(l.dia, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(l.agora, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  assert.strictEqual(l.n, 12.5);
  assert.strictEqual(typeof l.c, "number");
  assert.deepEqual(l.arr, ["a", "b"]);
  assert.deepEqual(l.j, { x: 1 });
});

test("db: erro de unicidade chega com o código 23505", opcoes, async () => {
  await assert.rejects(
    () => consultar("insert into public.unidades (nome) select nome from public.unidades where id = $1", [ids.unidade]),
    (e) => codigoErro(e) === "23505",
  );
});

test("registrar_visita: grava visita, checklist e leitura; o gatilho atualiza o contador da máquina", opcoes, async () => {
  const visita = crypto.randomUUID();
  await consultar("select public.registrar_visita($1, $2, $3, $4, $5::text[], $6::jsonb, $7::jsonb)", [
    ids.perfil, visita, ids.unidade, "  tudo certo  ", [`${visita}/1.jpg`],
    JSON.stringify([{ item: "Chão limpo", ok: true, observacao: "" }, { item: "Porta", ok: false, observacao: "emperrada" }]),
    JSON.stringify([{ maquina_id: ids.maquina, ciclos: 130 }]),
  ]);
  const v = await uma("select usuario_id, observacoes, fotos from public.visitas where id = $1", [visita]);
  assert.equal(v.usuario_id, ids.perfil);
  assert.equal(v.observacoes, "tudo certo");
  assert.deepEqual(v.fotos, [`${visita}/1.jpg`]);
  const c = await consultar("select item, ok, observacao from public.visita_checklist where visita_id = $1 order by item", [visita]);
  assert.deepEqual(c.map((x) => [x.item, x.ok, x.observacao]), [["Chão limpo", true, null], ["Porta", false, "emperrada"]]);
  assert.equal((await uma("select ciclos_atuais from public.maquinas where id = $1", [ids.maquina])).ciclos_atuais, 130);
});

test("registrar_visita: recusa leitura menor que a anterior e máquina de outra unidade, sem gravar nada", opcoes, async () => {
  const antes = (await uma("select count(*) as n from public.visitas where usuario_id = $1", [ids.perfil])).n;
  for (const [maquina, ciclos, esperado] of [[ids.maquina, 5, /menor que a anterior/], [ids.maquinaOutra, 5, /não pertence a esta unidade/]] as const) {
    const visita = crypto.randomUUID();
    await assert.rejects(
      () => consultar("select public.registrar_visita($1, $2, $3, '', '{}'::text[], '[]'::jsonb, $4::jsonb)", [ids.perfil, visita, ids.unidade, JSON.stringify([{ maquina_id: maquina, ciclos }])]),
      (e) => codigoErro(e) === "P0001" && esperado.test(mensagemErro(e)),
    );
  }
  assert.equal((await uma("select count(*) as n from public.visitas where usuario_id = $1", [ids.perfil])).n, antes, "a visita não pode ficar pela metade");
});

test("mudar_status_entrega: só avança, registra quem mudou e trava as finalizadas", opcoes, async () => {
  const c = await uma("insert into public.delivery_clientes (nome, telefone, endereco) values ('Cliente T', '5500000000000', 'Rua Teste, 1') returning id");
  const e = await uma(
    "insert into public.entregas (cliente_id, servico, coleta_prevista, criado_por) values ($1, 'lavar e secar', now(), $2) returning id",
    [c.id, ids.perfil],
  );
  const mudar = (status: string) => consultar("select public.mudar_status_entrega($1, $2, $3, $4)", [e.id, status, "obs", ids.perfil]);
  await mudar("coletada");
  const r = await uma("select status, coletado_em is not null as coletado from public.entregas where id = $1", [e.id]);
  assert.deepEqual([r.status, r.coletado], ["coletada", true]);
  await assert.rejects(() => mudar("agendada"), (x) => /não é possível voltar/.test(mensagemErro(x)));
  await assert.rejects(() => mudar("inexistente"), (x) => /status inválido/.test(mensagemErro(x)));
  await mudar("entregue");
  assert.ok((await uma("select entregue_em from public.entregas where id = $1", [e.id])).entregue_em);
  await assert.rejects(() => mudar("cancelada"), (x) => /já finalizada/.test(mensagemErro(x)));
  const ev = await consultar("select status, usuario_id from public.entrega_eventos where entrega_id = $1 order by criado_em", [e.id]);
  assert.deepEqual(ev.map((x) => x.status), ["coletada", "entregue"]);
  assert.ok(ev.every((x) => x.usuario_id === ids.perfil));
});

test("sessoes: apagar o usuário apaga as sessões dele (cascade)", opcoes, async () => {
  const u = await uma("insert into public.perfis (email, nome, ativo, senha_hash) values ($1, 'Efêmero', true, 'x') returning id", [`e-${Date.now()}@teste.com`]);
  await consultar("insert into public.sessoes (usuario_id, token_hash, expira_em) values ($1, $2, now() + interval '1 day')", [u.id, `h-${u.id}`]);
  await consultar("delete from public.perfis where id = $1", [u.id]);
  assert.equal((await uma("select count(*) as n from public.sessoes where usuario_id = $1", [u.id])).n, 0);
});
