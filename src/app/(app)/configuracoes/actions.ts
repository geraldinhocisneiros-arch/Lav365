"use server";
import { revalidatePath } from "next/cache";
import { exigirPerfil } from "@/lib/auth";
import { voltar } from "@/lib/msg";
import { numero } from "@/lib/format";
import { CHAVES } from "@/lib/parametros";

export async function salvarParametros(formData: FormData) {
  const { supabase } = await exigirPerfil(["admin"]);
  const linhas: { chave: string; valor: number | null }[] = [];
  for (const chave of CHAVES) {
    const bruto = String(formData.get(chave) ?? "").trim();
    const valor = bruto === "" ? null : numero(bruto);
    if (bruto !== "" && (valor == null || valor < 0 || valor > 9999)) voltar("/configuracoes", "erro", "Confira os valores: use números positivos, ex.: 12,50.");
    linhas.push({ chave, valor });
  }
  for (const l of linhas) {
    const { error } = await supabase.from("parametros").update({ valor: l.valor, atualizado_em: new Date().toISOString() }).eq("chave", l.chave);
    if (error) voltar("/configuracoes", "erro", "Não foi possível salvar.");
  }
  revalidatePath("/configuracoes");
  revalidatePath("/fidelizacao");
  voltar("/configuracoes", "ok", "Configurações salvas.");
}
