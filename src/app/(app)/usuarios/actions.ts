"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { definirSenha, exigirPerfil } from "@/lib/auth";
import { codigoErro, consultar } from "@/lib/db";
import { hashSenha, normalizarEmail, problemaNaSenha } from "@/lib/senha";
import { voltar } from "@/lib/msg";

export async function criarUsuario(formData: FormData) {
  await exigirPerfil(["admin"]);
  const dados = z
    .object({
      email: z.email("E-mail inválido."),
      nome: z.string().trim().min(2, "Informe o nome.").max(80),
      papel: z.enum(["admin", "operador", "socio"]),
      senha: z.string(),
    })
    .safeParse({
      email: formData.get("email"),
      nome: formData.get("nome"),
      papel: formData.get("papel"),
      senha: formData.get("senha"),
    });
  if (!dados.success) voltar("/usuarios", "erro", dados.error.issues[0].message);
  const problema = problemaNaSenha(dados.data.senha);
  if (problema) voltar("/usuarios", "erro", problema);
  try {
    await consultar(
      "insert into public.perfis (email, nome, papel, ativo, senha_hash, senha_alterada_em) values ($1, $2, $3, true, $4, now())",
      [normalizarEmail(dados.data.email), dados.data.nome, dados.data.papel, await hashSenha(dados.data.senha)],
    );
  } catch (e) {
    voltar("/usuarios", "erro", codigoErro(e) === "23505" ? "Já existe um usuário com esse e-mail." : "Não foi possível criar o usuário.");
  }
  revalidatePath("/usuarios");
  voltar("/usuarios", "ok", "Usuário criado. Passe a senha a ele por um canal seguro; ele pode trocá-la em Minha conta.");
}

export async function salvarUsuario(formData: FormData) {
  const { perfil } = await exigirPerfil(["admin"]);
  const dados = z
    .object({ id: z.uuid(), nome: z.string().trim().max(80), papel: z.enum(["admin", "operador", "socio"]) })
    .safeParse({ id: formData.get("id"), nome: formData.get("nome") ?? "", papel: formData.get("papel") });
  if (!dados.success) voltar("/usuarios", "erro", "Dados inválidos.");
  const ativo = formData.get("ativo") === "on";
  // evita que o admin se tranque para fora do sistema
  if (dados.data.id === perfil.id && (!ativo || dados.data.papel !== "admin"))
    voltar("/usuarios", "erro", "Você não pode remover seu próprio acesso de administrador.");
  try {
    // desativar um usuário também derruba as sessões dele
    await consultar(
      `with salvo as (update public.perfis set nome = $2, papel = $3, ativo = $4 where id = $1 returning id)
       delete from public.sessoes where usuario_id = $1 and not $4`,
      [dados.data.id, dados.data.nome, dados.data.papel, ativo],
    );
  } catch {
    voltar("/usuarios", "erro", "Não foi possível salvar o usuário.");
  }
  revalidatePath("/usuarios");
  voltar("/usuarios", "ok", "Usuário atualizado.");
}

export async function redefinirSenha(formData: FormData) {
  await exigirPerfil(["admin"]);
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) voltar("/usuarios", "erro", "Dados inválidos.");
  const senha = String(formData.get("senha") ?? "");
  const problema = problemaNaSenha(senha);
  if (problema) voltar("/usuarios", "erro", problema);
  try {
    await definirSenha(id.data, senha); // derruba todas as sessões desse usuário
  } catch {
    voltar("/usuarios", "erro", "Não foi possível redefinir a senha.");
  }
  voltar("/usuarios", "ok", "Senha redefinida. O usuário foi desconectado de todos os aparelhos.");
}
