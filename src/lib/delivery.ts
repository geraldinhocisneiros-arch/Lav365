export const STATUS_FLUXO = ["agendada", "coletada", "lavando", "pronta", "em_entrega", "entregue"] as const;
export type StatusEntrega = (typeof STATUS_FLUXO)[number] | "cancelada";

export const ROTULO_STATUS: Record<StatusEntrega, string> = {
  agendada: "Agendada",
  coletada: "Coletada",
  lavando: "Lavando",
  pronta: "Pronta para entrega",
  em_entrega: "Em entrega",
  entregue: "Entregue",
  cancelada: "Cancelada",
};

const ROTULO_ACAO: Partial<Record<StatusEntrega, string>> = {
  coletada: "Marcar como coletada",
  lavando: "Iniciar lavagem",
  pronta: "Marcar como pronta",
  em_entrega: "Saiu para entrega",
  entregue: "Confirmar entrega",
};

export function finalizada(status: string): boolean {
  return status === "entregue" || status === "cancelada";
}

export function proximoStatus(status: string): StatusEntrega | null {
  const i = (STATUS_FLUXO as readonly string[]).indexOf(status);
  return i >= 0 && i < STATUS_FLUXO.length - 1 ? STATUS_FLUXO[i + 1] : null;
}

export function rotuloAcao(destino: StatusEntrega): string {
  return ROTULO_ACAO[destino] ?? ROTULO_STATUS[destino];
}

/** Telefone brasileiro → "55" + DDD + número (12 ou 13 dígitos); null se não der para entender. */
export function normalizarTelefone(valor: FormDataEntryValue | null | undefined): string | null {
  if (valor == null) return null;
  let d = String(valor).replace(/\D/g, "").replace(/^0+/, "");
  if (d.length === 10 || d.length === 11) d = "55" + d;
  return /^55\d{10,11}$/.test(d) ? d : null;
}

/** "2026-12-17T14:30" (hora de Recife, UTC-3, sem horário de verão) → ISO com fuso. */
export function localParaISO(valor: FormDataEntryValue | null | undefined): string | null {
  const s = String(valor ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)) return null;
  const iso = `${s}:00-03:00`;
  return Number.isNaN(Date.parse(iso)) ? null : iso;
}

/** ISO (UTC) → "YYYY-MM-DDTHH:mm" no horário de Recife, para preencher campos datetime-local. */
export function isoParaLocal(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(Date.parse(iso) - 3 * 3600_000);
  return d.toISOString().slice(0, 16);
}

type Prazos = { status: string; coleta_prevista: string; entrega_prevista: string | null };

export function coletaAtrasada(e: Prazos, agora: Date): boolean {
  return e.status === "agendada" && Date.parse(e.coleta_prevista) < agora.getTime();
}

export function entregaAtrasada(e: Prazos, agora: Date): boolean {
  return (
    ["coletada", "lavando", "pronta", "em_entrega"].includes(e.status) &&
    e.entrega_prevista != null &&
    Date.parse(e.entrega_prevista) < agora.getTime()
  );
}

export function linkWhatsapp(telefone: string): string {
  return `https://wa.me/${telefone}`;
}

export function linkMapa(endereco: string, bairro?: string | null): string {
  const consulta = [endereco, bairro].filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(consulta)}`;
}
