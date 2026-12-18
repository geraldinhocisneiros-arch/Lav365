import { getCloudflareContext } from "@opennextjs/cloudflare";

/**
 * Fotos das visitas e das entregas, guardadas no R2 da Cloudflare (binding FOTOS no wrangler.jsonc).
 * No R2 as chaves são "<tipo>/<caminho>", e <caminho> é exatamente o texto gravado no banco
 * (visitas.fotos[] e entrega_fotos.caminho), igual ao que era nos buckets do Supabase.
 */

export type TipoFoto = "visitas" | "entregas";
export const TIPOS_FOTO: readonly TipoFoto[] = ["visitas", "entregas"];
export const MAX_BYTES_FOTO = 5 * 1024 * 1024;

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const PADRAO: Record<TipoFoto, RegExp> = {
  visitas: new RegExp(`^${UUID}/[1-9]\\.jpg$`),
  entregas: new RegExp(`^${UUID}/${UUID}\\.jpg$`),
};

export const ehTipoFoto = (v: unknown): v is TipoFoto => typeof v === "string" && (TIPOS_FOTO as readonly string[]).includes(v);

/** Só caminhos no formato que o sistema gera; barra qualquer tentativa de "../" ou de ler outra coisa do bucket. */
export const caminhoValido = (tipo: TipoFoto, caminho: string) => PADRAO[tipo].test(caminho);

/** Endereço (dentro do próprio sistema, com login) para mostrar uma foto. */
export const urlFoto = (tipo: TipoFoto, caminho: string) => `/api/fotos/${tipo}/${caminho}`;

/** JPEG de verdade começa com FF D8 FF. A tela sempre converte para JPEG antes de enviar. */
export const pareceJpeg = (b: Uint8Array) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

// Parte mínima da API do R2 que usamos (evita depender dos tipos do workers-types).
type ObjetoR2 = { body: ReadableStream; size: number };
export type BucketR2 = {
  put(chave: string, valor: ArrayBuffer | Uint8Array, opcoes?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  get(chave: string): Promise<ObjetoR2 | null>;
  delete(chaves: string | string[]): Promise<void>;
};

export function bucketFotos(): BucketR2 {
  const { env } = getCloudflareContext() as unknown as { env: { FOTOS?: BucketR2 } };
  if (!env.FOTOS) throw new Error('Binding "FOTOS" (R2) não configurado no wrangler.jsonc.');
  return env.FOTOS;
}

export async function apagarFotos(tipo: TipoFoto, caminhos: string[]) {
  const validos = caminhos.filter((c) => caminhoValido(tipo, c));
  if (validos.length) await bucketFotos().delete(validos.map((c) => `${tipo}/${c}`));
}
