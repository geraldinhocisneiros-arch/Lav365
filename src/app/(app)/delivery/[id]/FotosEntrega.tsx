"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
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
      for (const arq of arquivos) {
        const blob = await reduzirImagem(arq);
        // a rota guarda o arquivo no R2 e registra a foto na entrega (e desfaz tudo se algo falhar)
        const envio = new FormData();
        envio.set("tipo", "entregas");
        envio.set("entrega", entregaId);
        envio.set("momento", momento);
        envio.set("arquivo", blob, "foto.jpg");
        const resp = await fetch("/api/fotos", { method: "POST", body: envio });
        if (!resp.ok) throw new Error((await resp.json().catch(() => null))?.erro ?? "Não foi possível enviar a foto.");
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
