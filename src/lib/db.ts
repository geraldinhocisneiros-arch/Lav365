import { neon, types as tiposPg, type NeonQueryFunction } from "@neondatabase/serverless";

/**
 * Acesso ao Postgres do Neon pelo driver serverless (HTTP, uma consulta por requisição).
 *
 * A connection string vem SEMPRE da variável DATABASE_URL: secret do Worker na Cloudflare
 * (o OpenNext copia as variáveis do Worker para process.env a cada requisição) ou .env.local
 * no computador. Ela nunca é escrita no código e só é lida aqui, no servidor.
 */

// Datas e números chegam do jeito que as telas já esperavam (texto ISO e number),
// em vez de objetos Date e strings do driver.
const tipos = {
  getTypeParser(oid: number, formato?: unknown) {
    const base = tiposPg.getTypeParser(oid, formato as "text") as (v: string) => unknown;
    switch (oid) {
      case 1082: // date: "2026-12-18", sem fuso
        return (v: string) => v;
      case 1114: // timestamp
      case 1184: // timestamptz: ISO 8601 em UTC
        return (v: string) => {
          const d = base(v);
          return d instanceof Date && !Number.isNaN(d.getTime()) ? d.toISOString() : v;
        };
      case 20: // int8 (count(*))
      case 700: // float4
      case 701: // float8
      case 1700: // numeric
        return (v: string) => Number(v);
      default:
        return base;
    }
  },
};

let cliente: NeonQueryFunction<false, false> | null = null;
let urlEmUso: string | null = null;

function sql(): NeonQueryFunction<false, false> {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL não configurada. Na Cloudflare: Workers → lav365 → Settings → Variables and Secrets (tipo Secret). Local: .env.local.",
    );
  }
  if (!cliente || urlEmUso !== url) {
    cliente = neon(url);
    urlEmUso = url;
  }
  return cliente;
}

/** Linha sem tipo declarado: as telas tipam o que usam, como já faziam com o cliente anterior. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Linha = any;

/** Executa uma consulta com parâmetros ($1, $2…) e devolve as linhas. Erros do banco são lançados. */
export async function consultar<T = Linha>(texto: string, params: unknown[] = []): Promise<T[]> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (await sql().query(texto, params, { types: tipos as any })) as T[];
}

/** Primeira linha da consulta, ou null. */
export async function uma<T = Linha>(texto: string, params: unknown[] = []): Promise<T | null> {
  const linhas = await consultar<T>(texto, params);
  return linhas[0] ?? null;
}

/** Código SQLSTATE do erro (ex.: "23505" = violação de unicidade), se houver. */
export function codigoErro(e: unknown): string | undefined {
  return typeof e === "object" && e !== null && "code" in e ? String((e as { code: unknown }).code) : undefined;
}

export function mensagemErro(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
