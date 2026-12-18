"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { iniciarSessao } from "@/lib/auth";
import { voltar } from "@/lib/msg";

const esquema = z.object({ email: z.email(), senha: z.string().min(1).max(200) });

export async function entrar(formData: FormData) {
  const dados = esquema.safeParse({ email: formData.get("email"), senha: formData.get("senha") });
  if (!dados.success) voltar("/login", "erro", "Informe e-mail e senha válidos.");
  let resultado;
  try {
    resultado = await iniciarSessao(dados.data.email, dados.data.senha);
  } catch {
    voltar("/login", "erro", "Não foi possível conectar ao servidor. Tente novamente em instantes.");
  }
  if (!resultado.ok) {
    voltar(
      "/login",
      "erro",
      resultado.motivo === "bloqueado"
        ? "Muitas tentativas. Aguarde 15 minutos e tente de novo."
        : resultado.motivo === "inativo"
          ? "Sua conta está desativada. Fale com o administrador."
          : "E-mail ou senha incorretos.",
    );
  }
  redirect("/");
}
