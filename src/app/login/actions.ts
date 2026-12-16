"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { criarClienteServidor } from "@/lib/supabase/server";
import { voltar } from "@/lib/msg";

const esquema = z.object({ email: z.email(), senha: z.string().min(1) });

export async function entrar(formData: FormData) {
  const dados = esquema.safeParse({ email: formData.get("email"), senha: formData.get("senha") });
  if (!dados.success) voltar("/login", "erro", "Informe e-mail e senha válidos.");
  const supabase = await criarClienteServidor();
  const { error } = await supabase.auth.signInWithPassword({ email: dados.data.email, password: dados.data.senha });
  if (error) {
    const credenciaisInvalidas = error.code === "invalid_credentials" || error.status === 400;
    voltar(
      "/login",
      "erro",
      credenciaisInvalidas ? "E-mail ou senha incorretos." : "Não foi possível conectar ao servidor. Tente novamente em instantes.",
    );
  }
  redirect("/");
}
