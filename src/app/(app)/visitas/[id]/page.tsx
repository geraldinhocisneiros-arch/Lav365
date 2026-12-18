import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirPerfil } from "@/lib/auth";
import { uma } from "@/lib/db";
import { urlFoto } from "@/lib/fotos";
import { dataHoraBR } from "@/lib/format";

export default async function Visita({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await exigirPerfil();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const v = await uma(
    `select v.id, v.realizada_em, v.observacoes, v.fotos,
            jsonb_build_object('nome', u.nome) as unidades,
            jsonb_build_object('nome', p.nome, 'email', p.email) as perfis,
            coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'item', c.item, 'ok', c.ok, 'observacao', c.observacao))
                        from public.visita_checklist c where c.visita_id = v.id), '[]'::jsonb) as visita_checklist,
            coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'ciclos', l.ciclos, 'maquinas', jsonb_build_object('codigo', m.codigo)))
                        from public.visita_leituras l join public.maquinas m on m.id = l.maquina_id
                       where l.visita_id = v.id), '[]'::jsonb) as visita_leituras
       from public.visitas v
       join public.unidades u on u.id = v.unidade_id
       join public.perfis p on p.id = v.usuario_id
      where v.id = $1`,
    [id],
  );
  if (!v) notFound();

  // as fotos ficam no R2 e são servidas pela rota /api/fotos, que exige login
  const fotos: { path: string; signedUrl: string }[] = ((v.fotos ?? []) as string[]).map((f) => ({ path: f, signedUrl: urlFoto("visitas", f) }));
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
