"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPerfil } from "@/lib/auth";
import { voltar } from "@/lib/msg";
import { hojeISO } from "@/lib/format";

export async function concluirManutencao(formData: FormData) {
  const { supabase } = await exigirPerfil(["admin", "operador"]);
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) voltar("/manutencao", "erro", "Plano inválido.");
  const { error } = await supabase.rpc("concluir_manutencao", { p_plano: id.data });
  if (error) voltar("/manutencao", "erro", "Não foi possível registrar a manutenção.");
  revalidatePath("/manutencao");
  voltar("/manutencao", "ok", "Manutenção registrada.");
}

const inteiroOpcional = z
  .string()
  .trim()
  .transform((s) => (s === "" ? null : Number(s)))
  .pipe(z.number().int().positive().max(100000).nullable());

export async function criarPlano(formData: FormData) {
  const { supabase } = await exigirPerfil(["admin"]);
  const dados = z
    .object({
      maquina_id: z.uuid(),
      descricao: z.string().trim().min(3).max(150),
      a_cada_dias: inteiroOpcional,
      a_cada_ciclos: inteiroOpcional,
    })
    .safeParse({
      maquina_id: formData.get("maquina_id"),
      descricao: formData.get("descricao"),
      a_cada_dias: String(formData.get("a_cada_dias") ?? ""),
      a_cada_ciclos: String(formData.get("a_cada_ciclos") ?? ""),
    });
  if (!dados.success) voltar("/manutencao", "erro", "Informe a máquina, a descrição e ao menos um intervalo válido.");
  if (dados.data.a_cada_dias === null && dados.data.a_cada_ciclos === null)
    voltar("/manutencao", "erro", "Informe o intervalo em dias, em ciclos, ou os dois.");
  const { data: m } = await supabase.from("maquinas").select("ciclos_atuais").eq("id", dados.data.maquina_id).maybeSingle();
  if (!m) voltar("/manutencao", "erro", "Máquina não encontrada.");
  const { error } = await supabase
    .from("manutencao_planos")
    .insert({ ...dados.data, ultima_em: hojeISO(), ultima_ciclos: m.ciclos_atuais });
  if (error) voltar("/manutencao", "erro", "Não foi possível criar o plano.");
  revalidatePath("/manutencao");
  voltar("/manutencao", "ok", "Plano criado. A contagem começa hoje.");
}

export async function excluirPlano(formData: FormData) {
  const { supabase } = await exigirPerfil(["admin"]);
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) voltar("/manutencao", "erro", "Plano inválido.");
  const { error } = await supabase.from("manutencao_planos").delete().eq("id", id.data);
  if (error) voltar("/manutencao", "erro", "Não foi possível excluir.");
  revalidatePath("/manutencao");
  voltar("/manutencao", "ok", "Plano excluído.");
}
