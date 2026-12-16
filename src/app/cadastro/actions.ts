"use server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { voltar } from "@/lib/msg";
import { normalizarTelefone } from "@/lib/delivery";

const esquema = z.object({
  nome: z.string().trim().min(2, "Informe seu nome.").max(80, "Nome longo demais."),
  consentimento: z.literal("on", { message: "Marque a autorização para receber mensagens." }),
});

export async function cadastrar(formData: FormData) {
  const u = z.uuid().safeParse(String(formData.get("u") ?? ""));
  const base = u.success ? `/cadastro?u=${u.data}` : "/cadastro";

  // campo-isca invisível: só robôs preenchem. Finge sucesso e não grava nada.
  if (String(formData.get("site") ?? "") !== "") voltar(base, "ok", "Cadastro realizado!");

  const dados = esquema.safeParse({ nome: formData.get("nome"), consentimento: formData.get("consentimento") });
  if (!dados.success) voltar(base, "erro", dados.error.issues[0].message);
  const whatsapp = normalizarTelefone(formData.get("whatsapp"));
  if (!whatsapp) voltar(base, "erro", "Informe o WhatsApp com DDD, por exemplo (81) 99999-8888.");

  // cliente anônimo de propósito: o cadastro público nunca usa a sessão de quem estiver logado
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await supabase
    .from("contatos")
    .insert({ nome: dados.data.nome, whatsapp, unidade_id: u.success ? u.data : null, origem: "qr" });

  // número já cadastrado também responde "sucesso", para ninguém descobrir quem está na lista
  if (error && error.code !== "23505") {
    voltar(
      base,
      "erro",
      error.message.includes("muitos cadastros")
        ? "Muita gente se cadastrando agora. Tente de novo em um minuto."
        : "Não foi possível concluir o cadastro. Tente novamente.",
    );
  }
  voltar(base, "ok", "Cadastro realizado! Você vai receber nossas novidades e promoções por WhatsApp.");
}
