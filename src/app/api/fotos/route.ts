import { perfilDaSessao } from "@/lib/auth";
import { codigoErro, consultar, uma } from "@/lib/db";
import { MAX_BYTES_FOTO, apagarFotos, bucketFotos, ehTipoFoto, pareceJpeg } from "@/lib/fotos";
import { z } from "zod";

const erro = (mensagem: string, status: number) => Response.json({ erro: mensagem }, { status });

/** Recebe UMA foto (já reduzida para JPEG pela tela). Só admin e operador. */
export async function POST(req: Request) {
  const perfil = await perfilDaSessao(["admin", "operador"]);
  if (!perfil) return erro("Sem permissão.", 403);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return erro("Envio inválido.", 400);
  }
  const arquivo = form.get("arquivo");
  const tipo = form.get("tipo");
  if (!(arquivo instanceof File) || !ehTipoFoto(tipo)) return erro("Envio inválido.", 400);
  if (arquivo.size === 0 || arquivo.size > MAX_BYTES_FOTO) return erro("A foto precisa ter até 5 MB.", 413);
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  if (!pareceJpeg(bytes)) return erro("Formato de imagem não aceito.", 415);

  const bucket = bucketFotos();

  if (tipo === "visitas") {
    const dados = z
      .object({ visita: z.uuid(), n: z.coerce.number().int().min(1).max(9) })
      .safeParse({ visita: form.get("visita"), n: form.get("n") });
    if (!dados.success) return erro("Envio inválido.", 400);
    // o id da visita é gerado pela tela antes de a visita existir; se já existe, a foto não pode sobrescrever as dela
    if (await uma("select 1 from public.visitas where id = $1", [dados.data.visita])) return erro("Esta visita já foi registrada.", 409);
    const caminho = `${dados.data.visita}/${dados.data.n}.jpg`;
    await bucket.put(`visitas/${caminho}`, bytes, { httpMetadata: { contentType: "image/jpeg" } });
    return Response.json({ caminho });
  }

  const dados = z
    .object({ entrega: z.uuid(), momento: z.enum(["coleta", "entrega", "dano", "outro"]) })
    .safeParse({ entrega: form.get("entrega"), momento: form.get("momento") });
  if (!dados.success) return erro("Envio inválido.", 400);
  const caminho = `${dados.data.entrega}/${crypto.randomUUID()}.jpg`;
  await bucket.put(`entregas/${caminho}`, bytes, { httpMetadata: { contentType: "image/jpeg" } });
  try {
    await consultar("insert into public.entrega_fotos (entrega_id, caminho, momento, criado_por) values ($1, $2, $3, $4)", [
      dados.data.entrega,
      caminho,
      dados.data.momento,
      perfil.id,
    ]);
  } catch (e) {
    await apagarFotos("entregas", [caminho]); // não deixa foto órfã no bucket
    return codigoErro(e) === "23503" ? erro("Entrega não encontrada.", 404) : erro("Não foi possível registrar a foto.", 500);
  }
  return Response.json({ caminho });
}
