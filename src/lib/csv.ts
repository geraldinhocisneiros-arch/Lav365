/** Escapa uma célula de CSV e neutraliza fórmulas (=, +, -, @) para não executarem no Excel/Sheets. */
export function celulaCsv(valor: unknown): string {
  let s = valor == null ? "" : String(valor);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}

export function linhaCsv(valores: unknown[]): string {
  return valores.map(celulaCsv).join(",");
}
