"use server";
import { revalidatePath } from "next/cache";
import { exigirPerfil } from "@/lib/auth";
import { consultar } from "@/lib/db";
import { voltar } from "@/lib/msg";
import { numero } from "@/lib/format";
import { CHAVES } from "@/lib/parametros";

export async function salvarParametros(formData: FormData) {
  await exigirPerfil(["admin"]);
  const linhas: { chave: string; valor: number | null }[] = [];
  for (const chave of CHAVES) {
    const bruto = String(formData.get(chave) ?? "").trim();
    const valor = bruto === "" ? null : numero(bruto);
    if (bruto !== "" && (valor == null || valor < 0 || valor > 9999)) voltar("/configuracoes", "erro", "Confira os valores: use números positivos, ex.: 12,50.");
    linhas.push({ chave, valor });
  }
  try {
    // as 4 chaves de uma vez, numa operação só
    await consultar(
      `update public.parametros p
          set valor = v.valor::numeric, atualizado_em = now()
         from unnest($1::text[], $2::text[]) as v(chave, valor)
        where p.chave = v.chave`,
      [linhas.map((l) => l.chave), linhas.map((l) => (l.valor === null ? null : String(l.valor)))],
    );
  } catch {
    voltar("/configuracoes", "erro", "Não foi possível salvar.");
  }
  revalidatePath("/configuracoes");
  revalidatePath("/fidelizacao");
  voltar("/configuracoes", "ok", "Configurações salvas.");
}
