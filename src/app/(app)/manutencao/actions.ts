"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPerfil } from "@/lib/auth";
import { consultar, uma } from "@/lib/db";
import { voltar } from "@/lib/msg";
import { hojeISO } from "@/lib/format";

export async function concluirManutencao(formData: FormData) {
  await exigirPerfil(["admin", "operador"]);
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) voltar("/manutencao", "erro", "Plano inválido.");
  try {
    await consultar("select public.concluir_manutencao($1)", [id.data]);
  } catch {
    voltar("/manutencao", "erro", "Não foi possível registrar a manutenção.");
  }
  revalidatePath("/manutencao");
  voltar("/manutencao", "ok", "Manutenção registrada.");
}

const inteiroOpcional = z
  .string()
  .trim()
  .transform((s) => (s === "" ? null : Number(s)))
  .pipe(z.number().int().positive().max(100000).nullable());

export async function criarPlano(formData: FormData) {
  await exigirPerfil(["admin"]);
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
  const m = await uma<{ ciclos_atuais: number }>("select ciclos_atuais from public.maquinas where id = $1", [dados.data.maquina_id]);
  if (!m) voltar("/manutencao", "erro", "Máquina não encontrada.");
  try {
    await consultar(
      `insert into public.manutencao_planos (maquina_id, descricao, a_cada_dias, a_cada_ciclos, ultima_em, ultima_ciclos)
       values ($1, $2, $3, $4, $5, $6)`,
      [dados.data.maquina_id, dados.data.descricao, dados.data.a_cada_dias, dados.data.a_cada_ciclos, hojeISO(), m.ciclos_atuais],
    );
  } catch {
    voltar("/manutencao", "erro", "Não foi possível criar o plano.");
  }
  revalidatePath("/manutencao");
  voltar("/manutencao", "ok", "Plano criado. A contagem começa hoje.");
}

export async function excluirPlano(formData: FormData) {
  await exigirPerfil(["admin"]);
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) voltar("/manutencao", "erro", "Plano inválido.");
  try {
    await consultar("delete from public.manutencao_planos where id = $1", [id.data]);
  } catch {
    voltar("/manutencao", "erro", "Não foi possível excluir.");
  }
  revalidatePath("/manutencao");
  voltar("/manutencao", "ok", "Plano excluído.");
}
