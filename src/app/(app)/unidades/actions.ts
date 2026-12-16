"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPerfil } from "@/lib/auth";
import { voltar } from "@/lib/msg";
import { numero } from "@/lib/format";

const vazioNull = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim();
  return s === "" ? null : s;
};

const maquinaEsquema = z.object({
  id: z.uuid(),
  tipo: z.enum(["lavadora", "secadora", "a_definir"]),
  status: z.enum(["operando", "em_manutencao", "parada"]),
  marca: z.string().max(60).nullable(),
  modelo: z.string().max(60).nullable(),
  capacidade_kg: z.number().positive().max(999).nullable(),
  instalada_em: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  ciclos_atuais: z.number().int().min(0),
});

export async function salvarMaquina(formData: FormData) {
  const { supabase } = await exigirPerfil(["admin"]);
  const capacidade = vazioNull(formData.get("capacidade_kg"));
  const dados = maquinaEsquema.safeParse({
    id: formData.get("id"),
    tipo: formData.get("tipo"),
    status: formData.get("status"),
    marca: vazioNull(formData.get("marca")),
    modelo: vazioNull(formData.get("modelo")),
    capacidade_kg: capacidade === null ? null : numero(capacidade),
    instalada_em: vazioNull(formData.get("instalada_em")),
    ciclos_atuais: numero(formData.get("ciclos_atuais")) ?? NaN,
  });
  if (!dados.success) voltar("/unidades", "erro", "Dados da máquina inválidos.");
  const { id, ...resto } = dados.data;
  const { error } = await supabase.from("maquinas").update(resto).eq("id", id);
  if (error) voltar("/unidades", "erro", "Não foi possível salvar a máquina.");
  revalidatePath("/unidades");
  voltar("/unidades", "ok", "Máquina atualizada.");
}

export async function adicionarMaquina(formData: FormData) {
  const { supabase } = await exigirPerfil(["admin"]);
  const dados = z
    .object({ unidade_id: z.uuid(), codigo: z.string().trim().min(2).max(20) })
    .safeParse({ unidade_id: formData.get("unidade_id"), codigo: formData.get("codigo") });
  if (!dados.success) voltar("/unidades", "erro", "Informe um código com pelo menos 2 caracteres.");
  const { error } = await supabase.from("maquinas").insert(dados.data);
  if (error) voltar("/unidades", "erro", error.code === "23505" ? "Já existe uma máquina com esse código nessa unidade." : "Não foi possível adicionar a máquina.");
  revalidatePath("/unidades");
  voltar("/unidades", "ok", "Máquina adicionada.");
}

export async function adicionarUnidade(formData: FormData) {
  const { supabase } = await exigirPerfil(["admin"]);
  const dados = z
    .object({ nome: z.string().trim().min(2).max(60), endereco: z.string().trim().max(200).nullable() })
    .safeParse({ nome: formData.get("nome"), endereco: vazioNull(formData.get("endereco")) });
  if (!dados.success) voltar("/unidades", "erro", "Informe o nome da unidade.");
  const { data, error } = await supabase.from("unidades").insert(dados.data).select("id").single();
  if (error || !data) voltar("/unidades", "erro", error?.code === "23505" ? "Já existe uma unidade com esse nome." : "Não foi possível criar a unidade.");
  // cria linhas de estoque (saldo 0) para os insumos ativos já cadastrados
  const { data: insumos } = await supabase.from("insumos").select("id").eq("ativo", true);
  if (insumos?.length) {
    await supabase.from("insumo_estoque").insert(insumos.map((i) => ({ insumo_id: i.id, unidade_id: data.id })));
  }
  revalidatePath("/unidades");
  voltar("/unidades", "ok", "Unidade criada.");
}
