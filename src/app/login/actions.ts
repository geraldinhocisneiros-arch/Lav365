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
  if (error) voltar("/login", "erro", "E-mail ou senha incorretos.");
  redirect("/");
}
