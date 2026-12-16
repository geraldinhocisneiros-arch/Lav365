"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPerfil } from "@/lib/auth";
import { voltar } from "@/lib/msg";
import { numero } from "@/lib/format";
import { normalizarTelefone } from "@/lib/delivery";

const dataISO = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const opcional = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim();
  return s === "" ? null : s;
};
const dinheiro = (v: FormDataEntryValue | null) => {
  const s = opcional(v);
  return s === null ? null : numero(s);
};

export async function atualizarEstrategia(formData: FormData) {
  const { supabase } = await exigirPerfil(["admin"]);
  const dados = z
    .object({ id: z.uuid(), status: z.enum(["ideia", "testando", "adotada", "descartada"]) })
    .safeParse({ id: formData.get("id"), status: formData.get("status") });
  if (!dados.success) voltar("/fidelizacao", "erro", "Dados inválidos.");
  const { error } = await supabase.from("estrategias").update({ status: dados.data.status }).eq("id", dados.data.id);
  if (error) voltar("/fidelizacao", "erro", "Não foi possível atualizar a estratégia.");
  revalidatePath("/fidelizacao");
  voltar("/fidelizacao", "ok", "Estratégia atualizada.");
}

export async function criarCampanha(formData: FormData) {
  const { supabase } = await exigirPerfil(["admin"]);
  const dados = z
    .object({
      estrategia_id: z.uuid().nullable(),
      unidade_id: z.uuid().nullable(),
      nome: z.string().trim().min(3).max(120),
      regra: z.string().trim().min(3).max(300),
      inicio: dataISO,
      fim: dataISO.nullable(),
    })
    .safeParse({
      estrategia_id: opcional(formData.get("estrategia_id")),
      unidade_id: opcional(formData.get("unidade_id")),
      nome: formData.get("nome"),
      regra: formData.get("regra"),
      inicio: formData.get("inicio"),
      fim: opcional(formData.get("fim")),
    });
  const custo = dinheiro(formData.get("custo"));
  if (!dados.success || (custo !== null && custo < 0)) voltar("/fidelizacao", "erro", "Preencha nome, regra e início (o custo, se houver, não pode ser negativo).");
  if (dados.data.fim && dados.data.fim < dados.data.inicio) voltar("/fidelizacao", "erro", "A data final não pode ser anterior ao início.");
  const { error } = await supabase.from("campanhas").insert({ ...dados.data, custo });
  if (error) voltar("/fidelizacao", "erro", "Não foi possível criar a campanha.");
  revalidatePath("/fidelizacao");
  voltar("/fidelizacao", "ok", "Campanha criada.");
}

export async function atualizarCampanha(formData: FormData) {
  const { supabase } = await exigirPerfil(["admin"]);
  const dados = z
    .object({ id: z.uuid(), status: z.enum(["planejada", "ativa", "encerrada"]), resultado: z.string().trim().max(1000) })
    .safeParse({ id: formData.get("id"), status: formData.get("status"), resultado: formData.get("resultado") ?? "" });
  const base = dinheiro(formData.get("faturamento_base"));
  const camp = dinheiro(formData.get("faturamento_campanha"));
  if (!dados.success || (base !== null && base < 0) || (camp !== null && camp < 0)) voltar("/fidelizacao", "erro", "Dados da campanha inválidos.");
  const { error } = await supabase
    .from("campanhas")
    .update({ status: dados.data.status, resultado: dados.data.resultado || null, faturamento_base: base, faturamento_campanha: camp })
    .eq("id", dados.data.id);
  if (error) voltar("/fidelizacao", "erro", "Não foi possível atualizar a campanha.");
  revalidatePath("/fidelizacao");
  voltar("/fidelizacao", "ok", "Campanha atualizada.");
}

export async function excluirCampanha(formData: FormData) {
  const { supabase } = await exigirPerfil(["admin"]);
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) voltar("/fidelizacao", "erro", "Campanha inválida.");
  const { error } = await supabase.from("campanhas").delete().eq("id", id.data);
  if (error) voltar("/fidelizacao", "erro", "Não foi possível excluir.");
  revalidatePath("/fidelizacao");
  voltar("/fidelizacao", "ok", "Campanha excluída.");
}

export async function adicionarContato(formData: FormData) {
  const { supabase } = await exigirPerfil(["admin"]);
  const dados = z
    .object({ nome: z.string().trim().min(2).max(80), unidade_id: z.uuid().nullable(), consentimento: z.literal("on") })
    .safeParse({ nome: formData.get("nome"), unidade_id: opcional(formData.get("unidade_id")), consentimento: formData.get("consentimento") });
  const whatsapp = normalizarTelefone(formData.get("whatsapp"));
  if (!dados.success || !whatsapp) voltar("/fidelizacao/contatos", "erro", "Informe nome, WhatsApp com DDD e confirme que o cliente autorizou.");
  const { error } = await supabase
    .from("contatos")
    .insert({ nome: dados.data.nome, whatsapp, unidade_id: dados.data.unidade_id, origem: "manual" });
  if (error) voltar("/fidelizacao/contatos", "erro", error.code === "23505" ? "Esse WhatsApp já está na lista." : "Não foi possível adicionar o contato.");
  revalidatePath("/fidelizacao/contatos");
  voltar("/fidelizacao/contatos", "ok", "Contato adicionado.");
}

export async function descadastrarContato(formData: FormData) {
  const { supabase } = await exigirPerfil(["admin"]);
  const dados = z
    .object({ id: z.uuid(), voltar: z.enum(["0", "1"]) })
    .safeParse({ id: formData.get("id"), voltar: formData.get("reativar") ? "1" : "0" });
  if (!dados.success) voltar("/fidelizacao/contatos", "erro", "Contato inválido.");
  const { error } = await supabase
    .from("contatos")
    .update({ descadastrado_em: dados.data.voltar === "1" ? null : new Date().toISOString() })
    .eq("id", dados.data.id);
  if (error) voltar("/fidelizacao/contatos", "erro", "Não foi possível atualizar o contato.");
  revalidatePath("/fidelizacao/contatos");
  voltar("/fidelizacao/contatos", "ok", dados.data.voltar === "1" ? "Contato reativado." : "Contato removido das campanhas.");
}

export async function excluirContato(formData: FormData) {
  const { supabase } = await exigirPerfil(["admin"]);
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) voltar("/fidelizacao/contatos", "erro", "Contato inválido.");
  const { error } = await supabase.from("contatos").delete().eq("id", id.data);
  if (error) voltar("/fidelizacao/contatos", "erro", "Não foi possível excluir.");
  revalidatePath("/fidelizacao/contatos");
  voltar("/fidelizacao/contatos", "ok", "Contato excluído definitivamente.");
}
