import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirPerfil } from "@/lib/auth";
import { dataHoraBR } from "@/lib/format";

export default async function Visita({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await exigirPerfil();
  const { data: v } = await supabase
    .from("visitas")
    .select("id,realizada_em,observacoes,fotos,unidades(nome),perfis(nome,email),visita_checklist(id,item,ok,observacao),visita_leituras(id,ciclos,maquinas(codigo))")
    .eq("id", id)
    .maybeSingle();
  if (!v) notFound();

  const fotos = v.fotos?.length
    ? (await supabase.storage.from("visitas").createSignedUrls(v.fotos, 3600)).data ?? []
    : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const x = v as any;

  return (
    <>
      <p><Link href="/visitas">← Visitas</Link></p>
      <h1>{x.unidades?.nome} · {dataHoraBR(x.realizada_em)}</h1>
      <p className="sub">Responsável: {x.perfis?.nome || x.perfis?.email || "—"}</p>

      <div className="card">
        <h2>Checklist</h2>
        <table><tbody>
          {x.visita_checklist.map((c: { id: string; item: string; ok: boolean; observacao: string | null }) => (
            <tr key={c.id}>
              <td>{c.item}{c.observacao ? <div className="pequeno">{c.observacao}</div> : null}</td>
              <td style={{ width: 110 }}><span className={`badge ${c.ok ? "ok" : "erro"}`}>{c.ok ? "ok" : "problema"}</span></td>
            </tr>
          ))}
        </tbody></table>
      </div>

      {x.visita_leituras.length > 0 && (
        <div className="card">
          <h2>Leituras do contador</h2>
          <table><tbody>
            {x.visita_leituras.map((l: { id: string; ciclos: number; maquinas: { codigo: string } | null }) => (
              <tr key={l.id}><td>{l.maquinas?.codigo}</td><td className="num">{l.ciclos} ciclos</td></tr>
            ))}
          </tbody></table>
        </div>
      )}

      {x.observacoes && <div className="card"><h2>Observações</h2><p>{x.observacoes}</p></div>}

      {fotos.length > 0 && (
        <div className="card">
          <h2>Fotos</h2>
          <div className="fotos">
            {fotos.map((f) => f.signedUrl && (
              <a key={f.path} href={f.signedUrl} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.signedUrl} alt="Foto da visita" />
              </a>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
