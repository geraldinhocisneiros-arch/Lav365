"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { reduzirImagem } from "@/lib/imagem";
import { registrarVisita } from "./actions";

type Unidade = { id: string; nome: string };
type Maquina = { id: string; unidade_id: string; codigo: string; ciclos_atuais: number };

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
      const visitaId = crypto.randomUUID();
      const fotos: string[] = [];
      const arquivos = (form.getAll("fotos") as File[]).filter((f) => f.size > 0).slice(0, 8);
      for (let i = 0; i < arquivos.length; i++) {
        const blob = await reduzirImagem(arquivos[i]);
        const envio = new FormData();
        envio.set("tipo", "visitas");
        envio.set("visita", visitaId);
        envio.set("n", String(i + 1));
        envio.set("arquivo", blob, `${i + 1}.jpg`);
        const resp = await fetch("/api/fotos", { method: "POST", body: envio });
        if (!resp.ok) throw new Error("Não foi possível enviar uma das fotos.");
        fotos.push((await resp.json()).caminho);
      }
      const resultado = await registrarVisita({
        visitaId,
        unidadeId,
        observacoes: String(form.get("observacoes") ?? ""),
        fotos,
        checklist,
        leituras: leituras.map((l) => ({ maquina_id: l.maquina_id, ciclos: Number(l.texto) })),
      });
      if (resultado.erro) throw new Error(resultado.erro);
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
