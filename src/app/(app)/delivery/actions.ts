"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPerfil } from "@/lib/auth";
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
  const { supabase } = await exigirPerfil(["admin", "operador"]);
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

  // cliente: reaproveita pelo telefone, atualizando o endereço mais recente
  const { data: c, error: e1 } = await supabase
    .from("delivery_clientes")
    .upsert({ telefone, ...cliente.data }, { onConflict: "telefone" })
    .select("id")
    .single();
  if (e1 || !c) voltar("/delivery/novo", "erro", "Não foi possível salvar o cliente.");

  const { data: ent, error: e2 } = await supabase
    .from("entregas")
    .insert({ cliente_id: c.id, ...p })
    .select("id")
    .single();
  if (e2 || !ent) voltar("/delivery/novo", "erro", "Não foi possível criar a entrega.");

  await supabase.from("entrega_eventos").insert({ entrega_id: ent.id, status: "agendada", observacao: "Pedido criado" });
  revalidatePath("/delivery");
  voltar(`/delivery/${ent.id}`, "ok", "Entrega agendada.");
}

export async function mudarStatus(formData: FormData) {
  const { supabase } = await exigirPerfil(["admin", "operador"]);
  const dados = z
    .object({
      id: z.uuid(),
      status: z.enum(["coletada", "lavando", "pronta", "em_entrega", "entregue", "cancelada"]),
      obs: z.string().trim().max(300).nullable(),
    })
    .safeParse({ id: formData.get("id"), status: formData.get("status"), obs: opcional(formData.get("obs")) });
  if (!dados.success) voltar("/delivery", "erro", "Dados inválidos.");
  const { id, status, obs } = dados.data;
  const { error } = await supabase.rpc("mudar_status_entrega", { p_entrega: id, p_status: status, p_obs: obs });
  if (error) voltar(`/delivery/${id}`, "erro", "Não foi possível mudar o status: " + error.message);
  revalidatePath("/delivery");
  revalidatePath(`/delivery/${id}`);
  voltar(`/delivery/${id}`, "ok", "Status atualizado.");
}

export async function atualizarEntrega(formData: FormData) {
  const { supabase } = await exigirPerfil(["admin", "operador"]);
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
  const { error } = await supabase.from("entregas").update(dados.data).eq("id", id.data);
  if (error) voltar(dest, "erro", "Não foi possível salvar (a entrega não pode ser antes da coleta).");
  revalidatePath("/delivery");
  revalidatePath(dest);
  voltar(dest, "ok", "Dados salvos.");
}

export async function atualizarCliente(formData: FormData) {
  const { supabase } = await exigirPerfil(["admin", "operador"]);
  const id = z.uuid().safeParse(formData.get("id"));
  const volta = String(formData.get("volta") ?? "/delivery/clientes");
  const destino = volta.startsWith("/delivery") ? volta : "/delivery/clientes";
  if (!id.success) voltar(destino, "erro", "Dados inválidos.");
  const cliente = z.object(campoCliente).safeParse(lerCliente(formData));
  if (!cliente.success) voltar(destino, "erro", "Confira nome e endereço.");
  const { error } = await supabase.from("delivery_clientes").update(cliente.data).eq("id", id.data);
  if (error) voltar(destino, "erro", "Não foi possível salvar o cliente.");
  revalidatePath("/delivery", "layout");
  voltar(destino, "ok", "Cliente atualizado.");
}

export async function excluirEntrega(formData: FormData) {
  const { supabase } = await exigirPerfil(["admin"]);
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) voltar("/delivery", "erro", "Dados inválidos.");
  const { data: fotos } = await supabase.from("entrega_fotos").select("caminho").eq("entrega_id", id.data);
  if (fotos?.length) await supabase.storage.from("entregas").remove(fotos.map((f) => f.caminho));
  const { error } = await supabase.from("entregas").delete().eq("id", id.data);
  if (error) voltar(`/delivery/${id.data}`, "erro", "Não foi possível excluir.");
  revalidatePath("/delivery");
  voltar("/delivery", "ok", "Entrega excluída.");
}

export async function apagarFotoEntrega(formData: FormData) {
  const { supabase } = await exigirPerfil(["admin"]);
  const dados = z.object({ id: z.uuid(), entrega: z.uuid() }).safeParse({ id: formData.get("id"), entrega: formData.get("entrega") });
  if (!dados.success) voltar("/delivery", "erro", "Dados inválidos.");
  const dest = `/delivery/${dados.data.entrega}`;
  const { data: f } = await supabase.from("entrega_fotos").select("caminho").eq("id", dados.data.id).maybeSingle();
  if (f) await supabase.storage.from("entregas").remove([f.caminho]);
  await supabase.from("entrega_fotos").delete().eq("id", dados.data.id);
  revalidatePath(dest);
  voltar(dest, "ok", "Foto removida.");
}
