"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPerfil } from "@/lib/auth";
import { voltar } from "@/lib/msg";
import { numero } from "@/lib/format";

export async function criarInsumo(formData: FormData) {
  const { supabase } = await exigirPerfil(["admin"]);
  const dados = z
    .object({ nome: z.string().trim().min(2).max(80), medida: z.string().trim().min(1).max(10) })
    .safeParse({ nome: formData.get("nome"), medida: formData.get("medida") });
  const minimo = numero(formData.get("minimo")) ?? 0;
  if (!dados.success || minimo < 0) voltar("/insumos", "erro", "Informe nome, medida e um mínimo válido.");
  const { data, error } = await supabase.from("insumos").insert(dados.data).select("id").single();
  if (error || !data) voltar("/insumos", "erro", error?.code === "23505" ? "Esse insumo já existe." : "Não foi possível criar o insumo.");
  const { data: unidades } = await supabase.from("unidades").select("id");
  if (unidades?.length) {
    const { error: e2 } = await supabase
      .from("insumo_estoque")
      .insert(unidades.map((u) => ({ insumo_id: data.id, unidade_id: u.id, minimo })));
    if (e2) voltar("/insumos", "erro", "Insumo criado, mas falhou ao preparar o estoque das unidades.");
  }
  revalidatePath("/insumos");
  voltar("/insumos", "ok", "Insumo criado em todas as unidades.");
}

export async function definirMinimo(formData: FormData) {
  const { supabase } = await exigirPerfil(["admin"]);
  const ids = z.object({ insumo_id: z.uuid(), unidade_id: z.uuid() }).safeParse({
    insumo_id: formData.get("insumo_id"),
    unidade_id: formData.get("unidade_id"),
  });
  const minimo = numero(formData.get("minimo"));
  if (!ids.success || minimo === null || minimo < 0) voltar("/insumos", "erro", "Mínimo inválido.");
  const { error } = await supabase
    .from("insumo_estoque")
    .update({ minimo })
    .eq("insumo_id", ids.data.insumo_id)
    .eq("unidade_id", ids.data.unidade_id);
  if (error) voltar("/insumos", "erro", "Não foi possível salvar o mínimo.");
  revalidatePath("/insumos");
  voltar("/insumos", "ok", "Mínimo atualizado.");
}

export async function registrarMovimento(formData: FormData) {
  const { supabase } = await exigirPerfil(["admin", "operador"]);
  const dados = z
    .object({
      insumo_id: z.uuid(),
      unidade_id: z.uuid(),
      tipo: z.enum(["entrada", "saida", "perda"]),
      observacao: z.string().trim().max(300),
    })
    .safeParse({
      insumo_id: formData.get("insumo_id"),
      unidade_id: formData.get("unidade_id"),
      tipo: formData.get("tipo"),
      observacao: formData.get("observacao") ?? "",
    });
  const quantidade = numero(formData.get("quantidade"));
  const custoTexto = String(formData.get("custo_total") ?? "").trim();
  const custo = custoTexto === "" ? null : numero(custoTexto);
  if (!dados.success || quantidade === null || quantidade <= 0 || (custo !== null && custo < 0))
    voltar("/insumos", "erro", "Informe insumo, unidade e uma quantidade maior que zero.");
  const { error } = await supabase.from("insumo_movimentos").insert({
    ...dados.data,
    observacao: dados.data.observacao || null,
    quantidade,
    custo_total: dados.data.tipo === "entrada" ? custo : null,
  });
  if (error)
    voltar("/insumos", "erro", error.message.includes("insumo_estoque_saldo_check") ? "Saldo insuficiente para essa saída." : "Não foi possível registrar o movimento.");
  revalidatePath("/insumos");
  voltar("/insumos", "ok", "Movimento registrado.");
}
