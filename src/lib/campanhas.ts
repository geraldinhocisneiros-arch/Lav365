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

export type EquilibrioDesconto = {
  margem: number;
  margemPct: number;
  margemComDesconto: number;
  /** Quanto o volume precisa subir (em %) só por causa do desconto para o lucro não cair; null se o desconto zera a margem. */
  aumentoVolumePct: number | null;
};

/** Desconto sobre o preço: o lucro por ciclo cai, então o volume tem que compensar. */
export function equilibrioDesconto(preco: number, custo: number, descontoPct: number): EquilibrioDesconto | null {
  if (!(preco > 0) || custo < 0 || descontoPct < 0 || descontoPct >= 100) return null;
  const margem = preco - custo;
  const margemComDesconto = preco * (1 - descontoPct / 100) - custo;
  return {
    margem,
    margemPct: (margem / preco) * 100,
    margemComDesconto,
    aumentoVolumePct: margem > 0 && margemComDesconto > 0 ? (margem / margemComDesconto - 1) * 100 : null,
  };
}

/** Brinde (ex.: secagem grátis) custa o custo variável dele, não o preço. Retorna a % mínima de usos que precisam ser visitas novas. */
export function equilibrioBrinde(preco: number, custo: number, custoBrinde: number): number | null {
  const margem = preco - custo;
  if (!(preco > 0) || !(margem > 0) || custoBrinde < 0) return null;
  return (custoBrinde / margem) * 100;
}
