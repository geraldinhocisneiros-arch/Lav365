import Link from "next/link";
import { exigirPerfil } from "@/lib/auth";
import { consultar } from "@/lib/db";
import { Aviso } from "@/components/Aviso";
import { dataHoraBR } from "@/lib/format";

export default async function Visitas({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const sp = await searchParams;
  const { perfil } = await exigirPerfil();
  const podeRegistrar = perfil.papel !== "socio";
  const data = await consultar(
    `select v.id, v.realizada_em, v.observacoes, v.fotos,
            jsonb_build_object('nome', u.nome) as unidades,
            jsonb_build_object('nome', p.nome, 'email', p.email) as perfis,
            coalesce((select jsonb_agg(jsonb_build_object('ok', c.ok)) from public.visita_checklist c where c.visita_id = v.id), '[]'::jsonb) as visita_checklist
       from public.visitas v
       join public.unidades u on u.id = v.unidade_id
       join public.perfis p on p.id = v.usuario_id
      order by v.realizada_em desc
      limit 60`,
  );

  return (
    <>
      <h1>Visitas</h1>
      <p className="sub">Registro de cada passagem pelas unidades: checklist, contador das máquinas e fotos.</p>
      <Aviso ok={sp.ok} erro={sp.erro} />
      {podeRegistrar && <p><Link className="botao" href="/visitas/nova">Registrar visita</Link></p>}
      <div className="card">
        <div className="tabela-rolagem"><table>
          <thead><tr><th>Quando</th><th>Unidade</th><th>Responsável</th><th>Checklist</th><th>Fotos</th><th></th></tr></thead>
          <tbody>
            {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
            {((data ?? []) as any[]).map((v) => {
              const itens = v.visita_checklist ?? [];
              const falhas = itens.filter((i: { ok: boolean }) => !i.ok).length;
              return (
                <tr key={v.id}>
                  <td>{dataHoraBR(v.realizada_em)}</td>
                  <td>{v.unidades?.nome}</td>
                  <td>{v.perfis?.nome || v.perfis?.email || "—"}</td>
                  <td>{falhas ? <span className="badge erro">{falhas} pendência(s)</span> : <span className="badge ok">tudo ok</span>}</td>
                  <td>{v.fotos?.length ?? 0}</td>
                  <td><Link href={`/visitas/${v.id}`}>abrir</Link></td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
        {(data ?? []).length === 0 && <p className="vazio">Nenhuma visita registrada ainda.</p>}
      </div>
    </>
  );
}
