import type { SupabaseClient } from "@supabase/supabase-js";

export const CHAVES = ["preco_lavagem", "preco_secagem", "custo_lavagem", "custo_secagem"] as const;
export type Chave = (typeof CHAVES)[number];
export type Parametros = Record<Chave, number | null>;

export async function carregarParametros(supabase: SupabaseClient): Promise<Parametros> {
  const { data } = await supabase.from("parametros").select("chave,valor");
  const p: Parametros = { preco_lavagem: null, preco_secagem: null, custo_lavagem: null, custo_secagem: null };
  for (const l of data ?? []) if ((CHAVES as readonly string[]).includes(l.chave)) p[l.chave as Chave] = l.valor == null ? null : Number(l.valor);
  return p;
}
