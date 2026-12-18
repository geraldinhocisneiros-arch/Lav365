"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPerfil } from "@/lib/auth";
import { consultar, uma } from "@/lib/db";
import { voltar } from "@/lib/msg";
import { numero } from "@/lib/format";

const novo = z.object({
  local: z.string().regex(/^[um]:[0-9a-f-]{36}$/),
  titulo: z.string().trim().min(3).max(120),
  descricao: z.string().trim().max(2000),
  prioridade: z.enum(["baixa", "media", "alta"]),
});

export async function abrirChamado(formData: FormData) {
  const { perfil } = await exigirPerfil(["admin", "operador"]);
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
    const m = await uma<{ unidade_id: string }>("select unidade_id from public.maquinas where id = $1", [id]);
    if (!m) voltar("/chamados", "erro", "Máquina não encontrada.");
    unidade_id = m.unidade_id;
    maquina_id = id;
  }
  try {
    await consultar(
      `insert into public.chamados (unidade_id, maquina_id, aberto_por, titulo, descricao, prioridade)
       values ($1, $2, $3, $4, $5, $6)`,
      [unidade_id, maquina_id, perfil.id, dados.data.titulo, dados.data.descricao || null, dados.data.prioridade],
    );
  } catch {
    voltar("/chamados", "erro", "Não foi possível abrir o chamado.");
  }
  revalidatePath("/chamados");
  voltar("/chamados", "ok", "Chamado aberto.");
}

export async function atualizarChamado(formData: FormData) {
  await exigirPerfil(["admin"]);
  const dados = z
    .object({ id: z.uuid(), status: z.enum(["aberto", "em_andamento", "resolvido"]) })
    .safeParse({ id: formData.get("id"), status: formData.get("status") });
  if (!dados.success) voltar("/chamados", "erro", "Dados inválidos.");
  const custoTexto = String(formData.get("custo") ?? "").trim();
  const custo = custoTexto === "" ? null : numero(custoTexto);
  if (custo !== null && custo < 0) voltar("/chamados", "erro", "Custo inválido.");
  try {
    await consultar(
      "update public.chamados set status = $2, custo = $3, resolvido_em = $4 where id = $1",
      [dados.data.id, dados.data.status, custo, dados.data.status === "resolvido" ? new Date().toISOString() : null],
    );
  } catch {
    voltar("/chamados", "erro", "Não foi possível atualizar o chamado.");
  }
  revalidatePath("/chamados");
  voltar("/chamados", "ok", "Chamado atualizado.");
}
