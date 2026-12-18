"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPerfil } from "@/lib/auth";
import { consultar } from "@/lib/db";
import { voltar } from "@/lib/msg";
import { hojeISO, numero } from "@/lib/format";

const dataISO = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export async function criarLancamento(formData: FormData) {
  await exigirPerfil(["admin"]);
  const mes = String(formData.get("mes") ?? "");
  const volta = /^\d{4}-\d{2}$/.test(mes) ? `/financeiro?mes=${mes}` : "/financeiro";
  const dados = z
    .object({
      tipo: z.enum(["pagar", "receber"]),
      unidade_id: z.uuid().nullable(),
      categoria: z.string().trim().min(2).max(60),
      descricao: z.string().trim().min(2).max(200),
      vencimento: dataISO,
    })
    .safeParse({
      tipo: formData.get("tipo"),
      unidade_id: formData.get("unidade_id") ? formData.get("unidade_id") : null,
      categoria: formData.get("categoria"),
      descricao: formData.get("descricao"),
      vencimento: formData.get("vencimento"),
    });
  const valor = numero(formData.get("valor"));
  if (!dados.success || valor === null || valor <= 0) voltar(volta, "erro", "Preencha tipo, categoria, descrição, vencimento e um valor maior que zero.");
  try {
    await consultar(
      `insert into public.lancamentos (tipo, unidade_id, categoria, descricao, vencimento, valor, pago_em)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [
        dados.data.tipo,
        dados.data.unidade_id,
        dados.data.categoria,
        dados.data.descricao,
        dados.data.vencimento,
        valor,
        formData.get("ja_pago") ? hojeISO() : null,
      ],
    );
  } catch {
    voltar(volta, "erro", "Não foi possível salvar o lançamento.");
  }
  revalidatePath("/financeiro");
  voltar(volta, "ok", "Lançamento salvo.");
}

export async function alternarPagamento(formData: FormData) {
  await exigirPerfil(["admin"]);
  const dados = z
    .object({ id: z.uuid(), pago: z.enum(["0", "1"]), mes: z.string().regex(/^\d{4}-\d{2}$/) })
    .safeParse({ id: formData.get("id"), pago: formData.get("pago"), mes: formData.get("mes") });
  if (!dados.success) voltar("/financeiro", "erro", "Dados inválidos.");
  const volta = `/financeiro?mes=${dados.data.mes}`;
  try {
    await consultar("update public.lancamentos set pago_em = $2 where id = $1", [dados.data.id, dados.data.pago === "1" ? hojeISO() : null]);
  } catch {
    voltar(volta, "erro", "Não foi possível atualizar.");
  }
  revalidatePath("/financeiro");
  voltar(volta, "ok", dados.data.pago === "1" ? "Marcado como pago." : "Pagamento desfeito.");
}

export async function excluirLancamento(formData: FormData) {
  await exigirPerfil(["admin"]);
  const dados = z
    .object({ id: z.uuid(), mes: z.string().regex(/^\d{4}-\d{2}$/) })
    .safeParse({ id: formData.get("id"), mes: formData.get("mes") });
  if (!dados.success) voltar("/financeiro", "erro", "Dados inválidos.");
  const volta = `/financeiro?mes=${dados.data.mes}`;
  try {
    await consultar("delete from public.lancamentos where id = $1", [dados.data.id]);
  } catch {
    voltar(volta, "erro", "Não foi possível excluir.");
  }
  revalidatePath("/financeiro");
  voltar(volta, "ok", "Lançamento excluído.");
}
