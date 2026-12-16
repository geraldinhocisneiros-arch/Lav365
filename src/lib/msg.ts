import { redirect } from "next/navigation";

/** Volta para uma página com uma mensagem de sucesso ou erro na URL. */
export function voltar(caminho: string, tipo: "ok" | "erro", texto: string): never {
  const sep = caminho.includes("?") ? "&" : "?";
  redirect(`${caminho}${sep}${tipo}=${encodeURIComponent(texto)}`);
}
