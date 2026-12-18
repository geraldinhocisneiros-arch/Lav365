"use server";
import { z } from "zod";
import { definirSenha, exigirPerfil, tokenAtual } from "@/lib/auth";
import { uma } from "@/lib/db";
import { problemaNaSenha, verificarSenha } from "@/lib/senha";
import { voltar } from "@/lib/msg";

const esquema = z
  .object({ atual: z.string().min(1, "Informe a senha atual."), senha: z.string(), confirmar: z.string() })
  .refine((d) => d.senha === d.confirmar, { message: "As duas senhas não são iguais.", path: ["confirmar"] });

export async function alterarSenha(formData: FormData) {
  const { perfil } = await exigirPerfil();
  const dados = esquema.safeParse({
    atual: formData.get("atual"),
    senha: formData.get("senha"),
    confirmar: formData.get("confirmar"),
  });
  if (!dados.success) voltar("/conta", "erro", dados.error.issues[0].message);
  const problema = problemaNaSenha(dados.data.senha);
  if (problema) voltar("/conta", "erro", problema);

  const u = await uma<{ senha_hash: string | null }>("select senha_hash from public.perfis where id = $1", [perfil.id]);
  if (!(await verificarSenha(dados.data.atual, u?.senha_hash))) voltar("/conta", "erro", "A senha atual está incorreta.");
  if (dados.data.atual === dados.data.senha) voltar("/conta", "erro", "A nova senha precisa ser diferente da atual.");

  try {
    // troca a senha e encerra as sessões dos outros aparelhos; esta continua
    await definirSenha(perfil.id, dados.data.senha, await tokenAtual());
  } catch {
    voltar("/conta", "erro", "Não foi possível alterar a senha. Tente novamente.");
  }
  voltar("/conta", "ok", "Senha alterada com sucesso. Os outros aparelhos foram desconectados.");
}
