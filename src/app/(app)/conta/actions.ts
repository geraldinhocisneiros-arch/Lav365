"use server";
import { z } from "zod";
import { exigirPerfil } from "@/lib/auth";
import { voltar } from "@/lib/msg";

const esquema = z
  .object({
    senha: z.string().min(8, "A senha precisa ter pelo menos 8 caracteres.").max(72, "Senha longa demais (máximo 72)."),
    confirmar: z.string(),
  })
  .refine((d) => d.senha === d.confirmar, { message: "As duas senhas não são iguais.", path: ["confirmar"] });

export async function alterarSenha(formData: FormData) {
  const { supabase } = await exigirPerfil();
  const dados = esquema.safeParse({ senha: formData.get("senha"), confirmar: formData.get("confirmar") });
  if (!dados.success) voltar("/conta", "erro", dados.error.issues[0].message);
  const { error } = await supabase.auth.updateUser({ password: dados.data.senha });
  if (error) {
    const igual = error.code === "same_password";
    const fraca = error.code === "weak_password";
    voltar(
      "/conta",
      "erro",
      igual ? "A nova senha precisa ser diferente da atual." : fraca ? "Senha fraca demais. Use letras e números." : "Não foi possível alterar a senha. Tente novamente.",
    );
  }
  voltar("/conta", "ok", "Senha alterada com sucesso.");
}
