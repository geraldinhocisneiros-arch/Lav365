import { perfilDaSessao } from "@/lib/auth";
import { bucketFotos, caminhoValido, ehTipoFoto } from "@/lib/fotos";

/** Entrega a foto a quem está logado (qualquer perfil ativo, como era no Storage do Supabase). */
export async function GET(_req: Request, { params }: { params: Promise<{ tipo: string; caminho: string[] }> }) {
  if (!(await perfilDaSessao())) return Response.json({ erro: "Não autenticado." }, { status: 401 });
  const { tipo, caminho: partes } = await params;
  const caminho = partes.join("/");
  if (!ehTipoFoto(tipo) || !caminhoValido(tipo, caminho)) return new Response("Não encontrada.", { status: 404 });

  const objeto = await bucketFotos().get(`${tipo}/${caminho}`);
  if (!objeto) return new Response("Não encontrada.", { status: 404 });
  return new Response(objeto.body, {
    headers: {
      "Content-Type": "image/jpeg",
      "Content-Length": String(objeto.size),
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
