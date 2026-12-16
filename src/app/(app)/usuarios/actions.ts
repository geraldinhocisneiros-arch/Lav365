"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPerfil } from "@/lib/auth";
import { voltar } from "@/lib/msg";

export async function salvarUsuario(formData: FormData) {
  const { supabase, perfil } = await exigirPerfil(["admin"]);
  const dados = z
    .object({ id: z.uuid(), nome: z.string().trim().max(80), papel: z.enum(["admin", "operador", "socio"]) })
    .safeParse({ id: formData.get("id"), nome: formData.get("nome") ?? "", papel: formData.get("papel") });
  if (!dados.success) voltar("/usuarios", "erro", "Dados inválidos.");
  const ativo = formData.get("ativo") === "on";
  // evita que o admin se tranque para fora do sistema
  if (dados.data.id === perfil.id && (!ativo || dados.data.papel !== "admin"))
    voltar("/usuarios", "erro", "Você não pode remover seu próprio acesso de administrador.");
  const { error } = await supabase.from("perfis").update({ nome: dados.data.nome, papel: dados.data.papel, ativo }).eq("id", dados.data.id);
  if (error) voltar("/usuarios", "erro", "Não foi possível salvar o usuário.");
  revalidatePath("/usuarios");
  voltar("/usuarios", "ok", "Usuário atualizado.");
}
