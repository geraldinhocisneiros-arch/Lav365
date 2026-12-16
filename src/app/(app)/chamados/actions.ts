"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPerfil } from "@/lib/auth";
import { voltar } from "@/lib/msg";
import { numero } from "@/lib/format";

const novo = z.object({
  local: z.string().regex(/^[um]:[0-9a-f-]{36}$/),
  titulo: z.string().trim().min(3).max(120),
  descricao: z.string().trim().max(2000),
  prioridade: z.enum(["baixa", "media", "alta"]),
});

export async function abrirChamado(formData: FormData) {
  const { supabase } = await exigirPerfil(["admin", "operador"]);
  const dados = novo.safeParse({
    local: formData.get("local"),
    titulo: formData.get("titulo"),
    descricao: formData.get("descricao") ?? "",
    prioridade: formData.get("prioridade"),
  });
  if (!dados.success) voltar("/chamados", "erro", "Preencha o local e um título (mín. 3 caracteres).");
  const [tipo, id] = dados.data.local.split(":");

  let unidade_id = id;
  let maquina_id: string | null = null;
  if (tipo === "m") {
    const { data: m } = await supabase.from("maquinas").select("unidade_id").eq("id", id).maybeSingle();
    if (!m) voltar("/chamados", "erro", "Máquina não encontrada.");
    unidade_id = m.unidade_id;
    maquina_id = id;
  }
  const { error } = await supabase.from("chamados").insert({
    unidade_id,
    maquina_id,
    titulo: dados.data.titulo,
    descricao: dados.data.descricao || null,
    prioridade: dados.data.prioridade,
  });
  if (error) voltar("/chamados", "erro", "Não foi possível abrir o chamado.");
  revalidatePath("/chamados");
  voltar("/chamados", "ok", "Chamado aberto.");
}

export async function atualizarChamado(formData: FormData) {
  const { supabase } = await exigirPerfil(["admin"]);
  const dados = z
    .object({ id: z.uuid(), status: z.enum(["aberto", "em_andamento", "resolvido"]) })
    .safeParse({ id: formData.get("id"), status: formData.get("status") });
  if (!dados.success) voltar("/chamados", "erro", "Dados inválidos.");
  const custoTexto = String(formData.get("custo") ?? "").trim();
  const custo = custoTexto === "" ? null : numero(custoTexto);
  if (custo !== null && custo < 0) voltar("/chamados", "erro", "Custo inválido.");
  const { error } = await supabase
    .from("chamados")
    .update({
      status: dados.data.status,
      custo,
      resolvido_em: dados.data.status === "resolvido" ? new Date().toISOString() : null,
    })
    .eq("id", dados.data.id);
  if (error) voltar("/chamados", "erro", "Não foi possível atualizar o chamado.");
  revalidatePath("/chamados");
  voltar("/chamados", "ok", "Chamado atualizado.");
}
