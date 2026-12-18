"use server";
import { z } from "zod";
import { exigirPerfil } from "@/lib/auth";
import { codigoErro, consultar, mensagemErro } from "@/lib/db";
import { apagarFotos, caminhoValido } from "@/lib/fotos";

const esquema = z.object({
  visitaId: z.uuid(),
  unidadeId: z.uuid(),
  observacoes: z.string().max(2000),
  fotos: z.array(z.string()).max(8),
  checklist: z
    .array(z.object({ item: z.string().min(1).max(200), ok: z.boolean(), observacao: z.string().max(500) }))
    .max(60),
  leituras: z.array(z.object({ maquina_id: z.uuid(), ciclos: z.number().int().min(0).max(100_000_000) })).max(60),
});

/** Registra a visita inteira numa transação (função SQL registrar_visita). As fotos já foram enviadas à parte. */
export async function registrarVisita(entrada: unknown): Promise<{ erro?: string }> {
  const { perfil } = await exigirPerfil(["admin", "operador"]);
  const dados = esquema.safeParse(entrada);
  if (!dados.success) return { erro: "Dados da visita inválidos." };
  const d = dados.data;
  // só aceita fotos que esta visita enviou (caminho = <id da visita>/<n>.jpg)
  if (!d.fotos.every((f) => caminhoValido("visitas", f) && f.startsWith(`${d.visitaId}/`))) return { erro: "Fotos inválidas." };

  try {
    await consultar("select public.registrar_visita($1, $2, $3, $4, $5::text[], $6::jsonb, $7::jsonb)", [
      perfil.id,
      d.visitaId,
      d.unidadeId,
      d.observacoes,
      d.fotos,
      JSON.stringify(d.checklist),
      JSON.stringify(d.leituras),
    ]);
  } catch (e) {
    await apagarFotos("visitas", d.fotos).catch(() => {}); // não deixa foto órfã
    // P0001 = erro de regra levantado pela própria função (ex.: leitura menor que a anterior)
    return { erro: codigoErro(e) === "P0001" ? mensagemErro(e) : "Não foi possível registrar a visita." };
  }
  return {};
}
