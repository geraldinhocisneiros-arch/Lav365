export type Variacao = { absoluta: number; percentual: number | null };

/** Compara o faturamento do período da campanha com o período-base. Percentual é null se a base for zero. */
export function variacao(base: number | string | null, campanha: number | string | null): Variacao | null {
  if (base == null || campanha == null) return null;
  const b = Math.round(Number(base) * 100);
  const c = Math.round(Number(campanha) * 100);
  return { absoluta: (c - b) / 100, percentual: b === 0 ? null : ((c - b) / b) * 100 };
}

/** Ganho líquido: aumento de faturamento menos o custo da campanha (desconto, brindes, material). */
export function ganhoLiquido(
  base: number | string | null,
  campanha: number | string | null,
  custo: number | string | null,
): number | null {
  const v = variacao(base, campanha);
  if (!v) return null;
  return Math.round((v.absoluta - Number(custo ?? 0)) * 100) / 100;
}
