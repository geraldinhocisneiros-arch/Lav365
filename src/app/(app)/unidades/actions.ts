"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPerfil } from "@/lib/auth";
import { codigoErro, consultar, uma } from "@/lib/db";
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
  await exigirPerfil(["admin"]);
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
  const d = dados.data;
  try {
    await consultar(
      `update public.maquinas
          set tipo = $2, status = $3, marca = $4, modelo = $5, capacidade_kg = $6, instalada_em = $7, ciclos_atuais = $8
        where id = $1`,
      [d.id, d.tipo, d.status, d.marca, d.modelo, d.capacidade_kg, d.instalada_em, d.ciclos_atuais],
    );
  } catch {
    voltar("/unidades", "erro", "Não foi possível salvar a máquina.");
  }
  revalidatePath("/unidades");
  voltar("/unidades", "ok", "Máquina atualizada.");
}

export async function adicionarMaquina(formData: FormData) {
  await exigirPerfil(["admin"]);
  const dados = z
    .object({ unidade_id: z.uuid(), codigo: z.string().trim().min(2).max(20) })
    .safeParse({ unidade_id: formData.get("unidade_id"), codigo: formData.get("codigo") });
  if (!dados.success) voltar("/unidades", "erro", "Informe um código com pelo menos 2 caracteres.");
  try {
    await consultar("insert into public.maquinas (unidade_id, codigo) values ($1, $2)", [dados.data.unidade_id, dados.data.codigo]);
  } catch (e) {
    voltar("/unidades", "erro", codigoErro(e) === "23505" ? "Já existe uma máquina com esse código nessa unidade." : "Não foi possível adicionar a máquina.");
  }
  revalidatePath("/unidades");
  voltar("/unidades", "ok", "Máquina adicionada.");
}

export async function adicionarUnidade(formData: FormData) {
  await exigirPerfil(["admin"]);
  const dados = z
    .object({ nome: z.string().trim().min(2).max(60), endereco: z.string().trim().max(200).nullable() })
    .safeParse({ nome: formData.get("nome"), endereco: vazioNull(formData.get("endereco")) });
  if (!dados.success) voltar("/unidades", "erro", "Informe o nome da unidade.");
  try {
    // cria a unidade e, na mesma operação, as linhas de estoque (saldo 0) dos insumos ativos já cadastrados
    await uma(
      `with nova as (insert into public.unidades (nome, endereco) values ($1, $2) returning id),
            estoque as (
              insert into public.insumo_estoque (insumo_id, unidade_id)
              select i.id, nova.id from public.insumos i cross join nova where i.ativo
            )
       select id from nova`,
      [dados.data.nome, dados.data.endereco],
    );
  } catch (e) {
    voltar("/unidades", "erro", codigoErro(e) === "23505" ? "Já existe uma unidade com esse nome." : "Não foi possível criar a unidade.");
  }
  revalidatePath("/unidades");
  voltar("/unidades", "ok", "Unidade criada.");
}
