import bcrypt from "bcryptjs";

/** Custo do bcrypt. 10 é o mesmo das senhas que vieram do Supabase, então os hashes antigos continuam válidos. */
const CUSTO = 10;

/** Hash de uma senha aleatória descartada: usado para gastar o mesmo tempo quando o e-mail não existe. */
const HASH_ISCA = "$2b$10$A.GMD39KIFqPqLwAx1eViOvGiGbz8h1QC3nz20CJHF3/T00Kbwh/.";

export const SENHA_MIN = 8;
/** O bcrypt só usa os 72 primeiros BYTES da senha; acima disso recusamos em vez de truncar em silêncio. */
export const SENHA_MAX_BYTES = 72;

export function hashSenha(senha: string): Promise<string> {
  return bcrypt.hash(senha, CUSTO);
}

/** Compara a senha com o hash. Com hash ausente, ainda gasta o tempo de uma verificação. */
export async function verificarSenha(senha: string, hash: string | null | undefined): Promise<boolean> {
  if (!hash) {
    await bcrypt.compare(senha, HASH_ISCA);
    return false;
  }
  try {
    return await bcrypt.compare(senha, hash);
  } catch {
    return false; // hash em formato desconhecido
  }
}

/** Mensagem de erro se a senha nova não servir; null se estiver ok. */
export function problemaNaSenha(senha: string): string | null {
  if (senha.length < SENHA_MIN) return `A senha precisa ter pelo menos ${SENHA_MIN} caracteres.`;
  if (new TextEncoder().encode(senha).length > SENHA_MAX_BYTES) return "Senha longa demais (máximo 72 caracteres).";
  return null;
}

/** Token aleatório de sessão (256 bits), seguro para cookie. */
export function novoToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** SHA-256 em hexadecimal. O banco guarda só isto do token: um vazamento do banco não entrega sessões válidas. */
export async function sha256Hex(texto: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function normalizarEmail(email: string): string {
  return email.trim().toLowerCase();
}
