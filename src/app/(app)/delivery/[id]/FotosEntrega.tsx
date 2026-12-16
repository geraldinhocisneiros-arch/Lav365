"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { reduzirImagem } from "@/lib/imagem";

export function FotosEntrega({ entregaId }: { entregaId: string }) {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErro("");
    const form = e.currentTarget;
    const dados = new FormData(form);
    const arquivos = (dados.getAll("fotos") as File[]).filter((f) => f.size > 0).slice(0, 6);
    if (arquivos.length === 0) return setErro("Escolha ao menos uma foto.");
    const momento = String(dados.get("momento") ?? "outro");
    setEnviando(true);
    try {
      const supabase = criarClienteNavegador();
      for (const arq of arquivos) {
        const blob = await reduzirImagem(arq);
        const caminho = `${entregaId}/${crypto.randomUUID()}.jpg`;
        const { error: e1 } = await supabase.storage.from("entregas").upload(caminho, blob, { contentType: "image/jpeg" });
        if (e1) throw new Error("Não foi possível enviar a foto.");
        const { error: e2 } = await supabase.from("entrega_fotos").insert({ entrega_id: entregaId, caminho, momento });
        if (e2) {
          await supabase.storage.from("entregas").remove([caminho]);
          throw new Error("Não foi possível registrar a foto.");
        }
      }
      form.reset();
      router.refresh();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao enviar a foto.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="linha" style={{ marginTop: ".6rem" }}>
      {erro && <div className="aviso-msg erro" role="alert" style={{ flex: "1 1 100%" }}>{erro}</div>}
      <label>Momento
        <select name="momento" defaultValue="coleta">
          <option value="coleta">coleta</option><option value="entrega">entrega</option>
          <option value="dano">dano / mancha</option><option value="outro">outro</option>
        </select>
      </label>
      <label>Fotos<input type="file" name="fotos" accept="image/*" capture="environment" multiple /></label>
      <button type="submit" disabled={enviando}>{enviando ? "Enviando…" : "Enviar fotos"}</button>
    </form>
  );
}
