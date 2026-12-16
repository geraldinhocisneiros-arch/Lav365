const TZ = "America/Recife";

export function brl(valor: number | string | null | undefined): string {
  return Number(valor ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function dataBR(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = iso.length === 10 ? new Date(iso + "T12:00:00") : new Date(iso);
  return d.toLocaleDateString("pt-BR", { timeZone: iso.length === 10 ? undefined : TZ });
}

export function dataHoraBR(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("pt-BR", { timeZone: TZ, dateStyle: "short", timeStyle: "short" });
}

/** Data de hoje (YYYY-MM-DD) no fuso de Recife. */
export function hojeISO(agora: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(agora);
}

export function diasEntre(deISO: string, ateISO: string): number {
  const a = Date.parse(deISO.slice(0, 10) + "T00:00:00Z");
  const b = Date.parse(ateISO.slice(0, 10) + "T00:00:00Z");
  return Math.round((b - a) / 86_400_000);
}

/** Converte "1.234,56" ou "1234.56" em número; retorna null se inválido. */
export function numero(texto: FormDataEntryValue | null | undefined): number | null {
  if (texto == null) return null;
  let s = String(texto).trim().replace(/\s|R\$/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function mesAtual(): string {
  return hojeISO().slice(0, 7);
}

export function intervaloDoMes(mes: string): { inicio: string; fim: string } {
  const [a, m] = mes.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return { inicio: `${mes}-01`, fim: `${mes}-${String(ultimo).padStart(2, "0")}` };
}

/** Data (YYYY-MM-DD) de um instante qualquer, no fuso de Recife. */
export function dataRecife(iso: string | Date): string {
  return hojeISO(typeof iso === "string" ? new Date(iso) : iso);
}
