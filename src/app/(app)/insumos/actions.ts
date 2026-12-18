"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPerfil } from "@/lib/auth";
import { codigoErro, consultar, mensagemErro, uma } from "@/lib/db";
import { voltar } from "@/lib/msg";
import { numero } from "@/lib/format";

export async function criarInsumo(formData: FormData) {
  await exigirPerfil(["admin"]);
  const dados = z
    .object({ nome: z.string().trim().min(2).max(80), medida: z.string().trim().min(1).max(10) })
    .safeParse({ nome: formData.get("nome"), medida: formData.get("medida") });
  const minimo = numero(formData.get("minimo")) ?? 0;
  if (!dados.success || minimo < 0) voltar("/insumos", "erro", "Informe nome, medida e um mínimo válido.");
  try {
    // cria o insumo e o estoque em todas as unidades na mesma operação: ou vai tudo, ou nada
    await uma(
      `with novo as (insert into public.insumos (nome, medida) values ($1, $2) returning id),
            estoque as (
              insert into public.insumo_estoque (insumo_id, unidade_id, minimo)
              select novo.id, u.id, $3::numeric from novo cross join public.unidades u
            )
       select id from novo`,
      [dados.data.nome, dados.data.medida, minimo],
    );
  } catch (e) {
    voltar("/insumos", "erro", codigoErro(e) === "23505" ? "Esse insumo já existe." : "Não foi possível criar o insumo.");
  }
  revalidatePath("/insumos");
  voltar("/insumos", "ok", "Insumo criado em todas as unidades.");
}

export async function definirMinimo(formData: FormData) {
  await exigirPerfil(["admin"]);
  const ids = z.object({ insumo_id: z.uuid(), unidade_id: z.uuid() }).safeParse({
    insumo_id: formData.get("insumo_id"),
    unidade_id: formData.get("unidade_id"),
  });
  const minimo = numero(formData.get("minimo"));
  if (!ids.success || minimo === null || minimo < 0) voltar("/insumos", "erro", "Mínimo inválido.");
  try {
    await consultar("update public.insumo_estoque set minimo = $3 where insumo_id = $1 and unidade_id = $2", [
      ids.data.insumo_id,
      ids.data.unidade_id,
      minimo,
    ]);
  } catch {
    voltar("/insumos", "erro", "Não foi possível salvar o mínimo.");
  }
  revalidatePath("/insumos");
  voltar("/insumos", "ok", "Mínimo atualizado.");
}

export async function registrarMovimento(formData: FormData) {
  const { perfil } = await exigirPerfil(["admin", "operador"]);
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
  try {
    await consultar(
      `insert into public.insumo_movimentos (insumo_id, unidade_id, tipo, quantidade, custo_total, usuario_id, observacao)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [
        dados.data.insumo_id,
        dados.data.unidade_id,
        dados.data.tipo,
        quantidade,
        dados.data.tipo === "entrada" ? custo : null,
        perfil.id,
        dados.data.observacao || null,
      ],
    );
  } catch (e) {
    voltar("/insumos", "erro", mensagemErro(e).includes("insumo_estoque_saldo_check") ? "Saldo insuficiente para essa saída." : "Não foi possível registrar o movimento.");
  }
  revalidatePath("/insumos");
  voltar("/insumos", "ok", "Movimento registrado.");
}
