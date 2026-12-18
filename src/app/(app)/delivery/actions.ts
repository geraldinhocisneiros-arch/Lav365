"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPerfil } from "@/lib/auth";
import { consultar, mensagemErro, uma } from "@/lib/db";
import { apagarFotos } from "@/lib/fotos";
import { voltar } from "@/lib/msg";
import { numero } from "@/lib/format";
import { localParaISO, normalizarTelefone } from "@/lib/delivery";

const opcional = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim();
  return s === "" ? null : s;
};
const dataISO = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const campoCliente = {
  nome: z.string().trim().min(2).max(80),
  endereco: z.string().trim().min(5).max(200),
  bairro: z.string().trim().max(80).nullable(),
  complemento: z.string().trim().max(120).nullable(),
  referencia: z.string().trim().max(160).nullable(),
};

function lerCliente(formData: FormData) {
  return {
    nome: formData.get("nome"),
    endereco: formData.get("endereco"),
    bairro: opcional(formData.get("bairro")),
    complemento: opcional(formData.get("complemento")),
    referencia: opcional(formData.get("referencia")),
  };
}

export async function criarEntrega(formData: FormData) {
  const { perfil } = await exigirPerfil(["admin", "operador"]);
  const telefone = normalizarTelefone(formData.get("telefone"));
  if (!telefone) voltar("/delivery/novo", "erro", "Telefone inválido. Use DDD + número, ex.: (81) 99999-8888.");

  const cliente = z.object(campoCliente).safeParse(lerCliente(formData));
  const pedido = z
    .object({
      unidade_id: z.uuid().nullable(),
      servico: z.string().trim().min(3).max(80),
      coleta_prevista: z.string(),
      entrega_prevista: z.string().nullable(),
      observacoes: z.string().trim().max(500).nullable(),
    })
    .safeParse({
      unidade_id: opcional(formData.get("unidade_id")),
      servico: formData.get("servico") || "lavar e secar",
      coleta_prevista: localParaISO(formData.get("coleta_prevista")) ?? "",
      entrega_prevista: localParaISO(formData.get("entrega_prevista")),
      observacoes: opcional(formData.get("observacoes")),
    });
  if (!cliente.success) voltar("/delivery/novo", "erro", "Confira nome e endereço do cliente.");
  if (!pedido.success || !pedido.data.coleta_prevista) voltar("/delivery/novo", "erro", "Informe a data e hora previstas da coleta.");
  const p = pedido.data;
  if (p.entrega_prevista && Date.parse(p.entrega_prevista) < Date.parse(p.coleta_prevista))
    voltar("/delivery/novo", "erro", "A entrega não pode ser antes da coleta.");

  // cliente (reaproveitado pelo telefone, com o endereço mais recente) + pedido + histórico: tudo ou nada
  let ent: { id: string } | null = null;
  try {
    ent = await uma<{ id: string }>(
      `with c as (
         insert into public.delivery_clientes (nome, telefone, endereco, bairro, complemento, referencia)
         values ($1, $2, $3, $4, $5, $6)
         on conflict (telefone) do update
           set nome = excluded.nome, endereco = excluded.endereco, bairro = excluded.bairro,
               complemento = excluded.complemento, referencia = excluded.referencia
         returning id
       ),
       e as (
         insert into public.entregas (cliente_id, unidade_id, servico, coleta_prevista, entrega_prevista, observacoes, criado_por)
         select c.id, $7::uuid, $8::text, $9::timestamptz, $10::timestamptz, $11::text, $12::uuid from c
         returning id
       ),
       ev as (
         insert into public.entrega_eventos (entrega_id, status, observacao, usuario_id)
         select e.id, 'agendada', 'Pedido criado', $12::uuid from e
       )
       select id from e`,
      [
        cliente.data.nome, telefone, cliente.data.endereco, cliente.data.bairro, cliente.data.complemento, cliente.data.referencia,
        p.unidade_id, p.servico, p.coleta_prevista, p.entrega_prevista, p.observacoes, perfil.id,
      ],
    );
  } catch {
    voltar("/delivery/novo", "erro", "Não foi possível criar a entrega.");
  }
  if (!ent) voltar("/delivery/novo", "erro", "Não foi possível criar a entrega.");
  revalidatePath("/delivery");
  voltar(`/delivery/${ent.id}`, "ok", "Entrega agendada.");
}

export async function mudarStatus(formData: FormData) {
  const { perfil } = await exigirPerfil(["admin", "operador"]);
  const dados = z
    .object({
      id: z.uuid(),
      status: z.enum(["coletada", "lavando", "pronta", "em_entrega", "entregue", "cancelada"]),
      obs: z.string().trim().max(300).nullable(),
    })
    .safeParse({ id: formData.get("id"), status: formData.get("status"), obs: opcional(formData.get("obs")) });
  if (!dados.success) voltar("/delivery", "erro", "Dados inválidos.");
  const { id, status, obs } = dados.data;
  try {
    await consultar("select public.mudar_status_entrega($1, $2, $3, $4)", [id, status, obs, perfil.id]);
  } catch (e) {
    voltar(`/delivery/${id}`, "erro", "Não foi possível mudar o status: " + mensagemErro(e));
  }
  revalidatePath("/delivery");
  revalidatePath(`/delivery/${id}`);
  voltar(`/delivery/${id}`, "ok", "Status atualizado.");
}

export async function atualizarEntrega(formData: FormData) {
  await exigirPerfil(["admin", "operador"]);
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) voltar("/delivery", "erro", "Dados inválidos.");
  const dest = `/delivery/${id.data}`;
  const peso = opcional(formData.get("peso_kg"));
  const pecas = opcional(formData.get("pecas"));
  const valor = numero(formData.get("valor")) ?? 0;
  const taxa = numero(formData.get("taxa_entrega")) ?? 0;
  const dados = z
    .object({
      servico: z.string().trim().min(3).max(80),
      peso_kg: z.number().positive().max(999).nullable(),
      pecas: z.number().int().min(0).max(9999).nullable(),
      valor: z.number().min(0).max(100000),
      taxa_entrega: z.number().min(0).max(100000),
      forma_pagamento: z.enum(["pix", "dinheiro", "cartao"]).nullable(),
      pago_em: dataISO.nullable(),
      observacoes: z.string().trim().max(500).nullable(),
      entrega_prevista: z.string().nullable(),
    })
    .safeParse({
      servico: formData.get("servico"),
      peso_kg: peso === null ? null : numero(peso),
      pecas: pecas === null ? null : Number(pecas),
      valor,
      taxa_entrega: taxa,
      forma_pagamento: opcional(formData.get("forma_pagamento")),
      pago_em: opcional(formData.get("pago_em")),
      observacoes: opcional(formData.get("observacoes")),
      entrega_prevista: localParaISO(formData.get("entrega_prevista")),
    });
  if (!dados.success) voltar(dest, "erro", "Confira os valores informados.");
  const d = dados.data;
  try {
    await consultar(
      `update public.entregas
          set servico = $2, peso_kg = $3, pecas = $4, valor = $5, taxa_entrega = $6, forma_pagamento = $7,
              pago_em = $8, observacoes = $9, entrega_prevista = $10
        where id = $1`,
      [id.data, d.servico, d.peso_kg, d.pecas, d.valor, d.taxa_entrega, d.forma_pagamento, d.pago_em, d.observacoes, d.entrega_prevista],
    );
  } catch {
    voltar(dest, "erro", "Não foi possível salvar (a entrega não pode ser antes da coleta).");
  }
  revalidatePath("/delivery");
  revalidatePath(dest);
  voltar(dest, "ok", "Dados salvos.");
}

export async function atualizarCliente(formData: FormData) {
  await exigirPerfil(["admin", "operador"]);
  const id = z.uuid().safeParse(formData.get("id"));
  const volta = String(formData.get("volta") ?? "/delivery/clientes");
  const destino = volta.startsWith("/delivery") ? volta : "/delivery/clientes";
  if (!id.success) voltar(destino, "erro", "Dados inválidos.");
  const cliente = z.object(campoCliente).safeParse(lerCliente(formData));
  if (!cliente.success) voltar(destino, "erro", "Confira nome e endereço.");
  try {
    await consultar(
      "update public.delivery_clientes set nome = $2, endereco = $3, bairro = $4, complemento = $5, referencia = $6 where id = $1",
      [id.data, cliente.data.nome, cliente.data.endereco, cliente.data.bairro, cliente.data.complemento, cliente.data.referencia],
    );
  } catch {
    voltar(destino, "erro", "Não foi possível salvar o cliente.");
  }
  revalidatePath("/delivery", "layout");
  voltar(destino, "ok", "Cliente atualizado.");
}

export async function excluirEntrega(formData: FormData) {
  await exigirPerfil(["admin"]);
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) voltar("/delivery", "erro", "Dados inválidos.");
  let fotos: { caminho: string }[] = [];
  try {
    fotos = await consultar<{ caminho: string }>("select caminho from public.entrega_fotos where entrega_id = $1", [id.data]);
    await consultar("delete from public.entregas where id = $1", [id.data]); // fotos e histórico saem junto (cascade)
  } catch {
    voltar(`/delivery/${id.data}`, "erro", "Não foi possível excluir.");
  }
  // só depois de apagar no banco; se o bucket falhar, sobra um arquivo solto, mas nenhum registro quebrado
  await apagarFotos("entregas", fotos.map((f) => f.caminho)).catch(() => {});
  revalidatePath("/delivery");
  voltar("/delivery", "ok", "Entrega excluída.");
}

export async function apagarFotoEntrega(formData: FormData) {
  await exigirPerfil(["admin"]);
  const dados = z.object({ id: z.uuid(), entrega: z.uuid() }).safeParse({ id: formData.get("id"), entrega: formData.get("entrega") });
  if (!dados.success) voltar("/delivery", "erro", "Dados inválidos.");
  const dest = `/delivery/${dados.data.entrega}`;
  const f = await uma<{ caminho: string }>("delete from public.entrega_fotos where id = $1 returning caminho", [dados.data.id]);
  if (f) await apagarFotos("entregas", [f.caminho]).catch(() => {});
  revalidatePath(dest);
  voltar(dest, "ok", "Foto removida.");
}
