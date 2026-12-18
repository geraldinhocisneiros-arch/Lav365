"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPerfil } from "@/lib/auth";
import { codigoErro, consultar } from "@/lib/db";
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
  await exigirPerfil(["admin"]);
  const dados = z
    .object({ id: z.uuid(), status: z.enum(["ideia", "testando", "adotada", "descartada"]) })
    .safeParse({ id: formData.get("id"), status: formData.get("status") });
  if (!dados.success) voltar("/fidelizacao", "erro", "Dados inválidos.");
  try {
    await consultar("update public.estrategias set status = $2 where id = $1", [dados.data.id, dados.data.status]);
  } catch {
    voltar("/fidelizacao", "erro", "Não foi possível atualizar a estratégia.");
  }
  revalidatePath("/fidelizacao");
  voltar("/fidelizacao", "ok", "Estratégia atualizada.");
}

export async function criarCampanha(formData: FormData) {
  await exigirPerfil(["admin"]);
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
  const d = dados.data;
  try {
    await consultar(
      "insert into public.campanhas (estrategia_id, unidade_id, nome, regra, inicio, fim, custo) values ($1, $2, $3, $4, $5, $6, $7)",
      [d.estrategia_id, d.unidade_id, d.nome, d.regra, d.inicio, d.fim, custo],
    );
  } catch {
    voltar("/fidelizacao", "erro", "Não foi possível criar a campanha.");
  }
  revalidatePath("/fidelizacao");
  voltar("/fidelizacao", "ok", "Campanha criada.");
}

export async function atualizarCampanha(formData: FormData) {
  await exigirPerfil(["admin"]);
  const dados = z
    .object({ id: z.uuid(), status: z.enum(["planejada", "ativa", "encerrada"]), resultado: z.string().trim().max(1000) })
    .safeParse({ id: formData.get("id"), status: formData.get("status"), resultado: formData.get("resultado") ?? "" });
  const base = dinheiro(formData.get("faturamento_base"));
  const camp = dinheiro(formData.get("faturamento_campanha"));
  if (!dados.success || (base !== null && base < 0) || (camp !== null && camp < 0)) voltar("/fidelizacao", "erro", "Dados da campanha inválidos.");
  try {
    await consultar(
      "update public.campanhas set status = $2, resultado = $3, faturamento_base = $4, faturamento_campanha = $5 where id = $1",
      [dados.data.id, dados.data.status, dados.data.resultado || null, base, camp],
    );
  } catch {
    voltar("/fidelizacao", "erro", "Não foi possível atualizar a campanha.");
  }
  revalidatePath("/fidelizacao");
  voltar("/fidelizacao", "ok", "Campanha atualizada.");
}

export async function excluirCampanha(formData: FormData) {
  await exigirPerfil(["admin"]);
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) voltar("/fidelizacao", "erro", "Campanha inválida.");
  try {
    await consultar("delete from public.campanhas where id = $1", [id.data]);
  } catch {
    voltar("/fidelizacao", "erro", "Não foi possível excluir.");
  }
  revalidatePath("/fidelizacao");
  voltar("/fidelizacao", "ok", "Campanha excluída.");
}

export async function adicionarContato(formData: FormData) {
  await exigirPerfil(["admin"]);
  const dados = z
    .object({ nome: z.string().trim().min(2).max(80), unidade_id: z.uuid().nullable(), consentimento: z.literal("on") })
    .safeParse({ nome: formData.get("nome"), unidade_id: opcional(formData.get("unidade_id")), consentimento: formData.get("consentimento") });
  const whatsapp = normalizarTelefone(formData.get("whatsapp"));
  if (!dados.success || !whatsapp) voltar("/fidelizacao/contatos", "erro", "Informe nome, WhatsApp com DDD e confirme que o cliente autorizou.");
  try {
    await consultar("insert into public.contatos (nome, whatsapp, unidade_id, origem) values ($1, $2, $3, 'manual')", [
      dados.data.nome,
      whatsapp,
      dados.data.unidade_id,
    ]);
  } catch (e) {
    voltar("/fidelizacao/contatos", "erro", codigoErro(e) === "23505" ? "Esse WhatsApp já está na lista." : "Não foi possível adicionar o contato.");
  }
  revalidatePath("/fidelizacao/contatos");
  voltar("/fidelizacao/contatos", "ok", "Contato adicionado.");
}

export async function descadastrarContato(formData: FormData) {
  await exigirPerfil(["admin"]);
  const dados = z
    .object({ id: z.uuid(), voltar: z.enum(["0", "1"]) })
    .safeParse({ id: formData.get("id"), voltar: formData.get("reativar") ? "1" : "0" });
  if (!dados.success) voltar("/fidelizacao/contatos", "erro", "Contato inválido.");
  try {
    await consultar("update public.contatos set descadastrado_em = $2 where id = $1", [
      dados.data.id,
      dados.data.voltar === "1" ? null : new Date().toISOString(),
    ]);
  } catch {
    voltar("/fidelizacao/contatos", "erro", "Não foi possível atualizar o contato.");
  }
  revalidatePath("/fidelizacao/contatos");
  voltar("/fidelizacao/contatos", "ok", dados.data.voltar === "1" ? "Contato reativado." : "Contato removido das campanhas.");
}

export async function excluirContato(formData: FormData) {
  await exigirPerfil(["admin"]);
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) voltar("/fidelizacao/contatos", "erro", "Contato inválido.");
  try {
    await consultar("delete from public.contatos where id = $1", [id.data]);
  } catch {
    voltar("/fidelizacao/contatos", "erro", "Não foi possível excluir.");
  }
  revalidatePath("/fidelizacao/contatos");
  voltar("/fidelizacao/contatos", "ok", "Contato excluído definitivamente.");
}
