"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { criarClienteNavegador } from "@/lib/supabase/client";

type Unidade = { id: string; nome: string };
type Maquina = { id: string; unidade_id: string; codigo: string; ciclos_atuais: number };

/** Reduz a foto no aparelho (máx. 1600px, JPEG) para caber no limite e economizar dados móveis. */
async function reduzir(arquivo: File): Promise<Blob> {
  const bmp = await createImageBitmap(arquivo);
  const escala = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * escala);
  canvas.height = Math.round(bmp.height * escala);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return await new Promise<Blob>((res, rej) =>
    canvas.toBlob((b) => (b ? res(b) : rej(new Error("falha ao processar a foto"))), "image/jpeg", 0.8),
  );
}

export function FormVisita({ unidades, maquinas, itens }: { unidades: Unidade[]; maquinas: Maquina[]; itens: string[] }) {
  const router = useRouter();
  const [unidadeId, setUnidadeId] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const delaUnidade = maquinas.filter((m) => m.unidade_id === unidadeId);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErro("");
    const form = new FormData(e.currentTarget);

    const checklist = itens.map((item, i) => ({
      item,
      ok: form.get(`item-${i}`) === "sim",
      observacao: String(form.get(`obs-${i}`) ?? ""),
    }));
    if (itens.some((_, i) => !form.get(`item-${i}`))) return setErro("Responda todos os itens do checklist.");

    const leituras = delaUnidade
      .map((m) => ({ maquina_id: m.id, texto: String(form.get(`ciclos-${m.id}`) ?? "").trim(), atual: m.ciclos_atuais, codigo: m.codigo }))
      .filter((l) => l.texto !== "");
    for (const l of leituras) {
      const n = Number(l.texto);
      if (!Number.isInteger(n) || n < 0) return setErro(`Leitura inválida em ${l.codigo}.`);
      if (n < l.atual) return setErro(`Leitura de ${l.codigo} (${n}) é menor que a anterior (${l.atual}).`);
    }

    setEnviando(true);
    try {
      const supabase = criarClienteNavegador();
      const visitaId = crypto.randomUUID();
      const fotos: string[] = [];
      const arquivos = (form.getAll("fotos") as File[]).filter((f) => f.size > 0).slice(0, 8);
      for (let i = 0; i < arquivos.length; i++) {
        const blob = await reduzir(arquivos[i]);
        const caminho = `${visitaId}/${i + 1}.jpg`;
        const { error } = await supabase.storage.from("visitas").upload(caminho, blob, { contentType: "image/jpeg" });
        if (error) throw new Error("Não foi possível enviar uma das fotos.");
        fotos.push(caminho);
      }
      const { error } = await supabase.rpc("registrar_visita", {
        p_visita_id: visitaId,
        p_unidade: unidadeId,
        p_observacoes: String(form.get("observacoes") ?? ""),
        p_fotos: fotos,
        p_checklist: checklist,
        p_leituras: leituras.map((l) => ({ maquina_id: l.maquina_id, ciclos: Number(l.texto) })),
      });
      if (error) throw new Error(error.message);
      router.push("/visitas?ok=" + encodeURIComponent("Visita registrada."));
      router.refresh();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao registrar a visita.");
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar}>
      {erro && <div className="aviso-msg erro" role="alert">{erro}</div>}
      <div className="card">
        <label>Unidade
          <select value={unidadeId} onChange={(e) => setUnidadeId(e.target.value)} required>
            <option value="">Selecione…</option>
            {unidades.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
          </select>
        </label>
      </div>

      {unidadeId && (
        <>
          <div className="card">
            <h2>Checklist</h2>
            {itens.map((item, i) => (
              <div className="check-item" key={item}>
                <div>
                  {item}
                  <input name={`obs-${i}`} placeholder="Observação (se houver)" style={{ display: "block", marginTop: ".3rem", width: "100%" }} />
                </div>
                <div className="sn">
                  <label><input type="radio" name={`item-${i}`} value="sim" />Ok</label>
                  <label><input type="radio" name={`item-${i}`} value="nao" />Problema</label>
                </div>
              </div>
            ))}
          </div>

          <div className="card">
            <h2>Contador de ciclos</h2>
            <p className="pequeno">Se a máquina mostrar o contador, informe. Deixe em branco o que não conseguir ler.</p>
            <div className="grade">
              {delaUnidade.map((m) => (
                <label key={m.id}>{m.codigo} <span className="pequeno">(anterior: {m.ciclos_atuais})</span>
                  <input name={`ciclos-${m.id}`} inputMode="numeric" />
                </label>
              ))}
            </div>
          </div>

          <div className="card">
            <h2>Fotos e observações</h2>
            <label>Fotos (até 8)
              <input name="fotos" type="file" accept="image/*" multiple capture="environment" />
            </label>
            <label style={{ marginTop: ".75rem" }}>Observações
              <textarea name="observacoes" />
            </label>
          </div>

          <button type="submit" disabled={enviando}>{enviando ? "Enviando…" : "Registrar visita"}</button>
        </>
      )}
    </form>
  );
}
