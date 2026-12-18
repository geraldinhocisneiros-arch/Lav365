import { exigirPerfil } from "@/lib/auth";
import { consultar } from "@/lib/db";
import { Aviso } from "@/components/Aviso";
import { brl, dataHoraBR } from "@/lib/format";
import { abrirChamado, atualizarChamado } from "./actions";

export default async function Chamados({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string; todos?: string }> }) {
  const sp = await searchParams;
  const { perfil } = await exigirPerfil();
  const admin = perfil.papel === "admin";
  const podeAbrir = perfil.papel !== "socio";

  const [chamados, unidades, maquinas] = await Promise.all([
    consultar(
      `select c.id, c.titulo, c.descricao, c.prioridade, c.status, c.custo, c.aberto_em, c.resolvido_em,
              jsonb_build_object('nome', u.nome) as unidades,
              case when m.id is null then null else jsonb_build_object('codigo', m.codigo) end as maquinas
         from public.chamados c
         join public.unidades u on u.id = c.unidade_id
         left join public.maquinas m on m.id = c.maquina_id
        where ($1::boolean or c.status <> 'resolvido')
        order by c.aberto_em desc
        limit 100`,
      [!!sp.todos],
    ),
    consultar("select id, nome from public.unidades where ativa order by nome"),
    consultar(
      `select m.id, m.codigo, jsonb_build_object('nome', u.nome) as unidades
         from public.maquinas m join public.unidades u on u.id = m.unidade_id
        where m.ativa order by m.codigo`,
    ),
  ]);

  return (
    <>
      <h1>Chamados</h1>
      <p className="sub">Problemas encontrados nas unidades e nas máquinas.</p>
      <Aviso ok={sp.ok} erro={sp.erro} />

      {podeAbrir && (
        <div className="card">
          <h2>Abrir chamado</h2>
          <form action={abrirChamado} className="linha">
            <label>Onde
              <select name="local" required defaultValue="">
                <option value="" disabled>Selecione…</option>
                <optgroup label="Unidade (geral)">
                  {(unidades ?? []).map((u) => <option key={u.id} value={`u:${u.id}`}>{u.nome}</option>)}
                </optgroup>
                <optgroup label="Máquina">
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {((maquinas ?? []) as any[]).map((m) => <option key={m.id} value={`m:${m.id}`}>{m.unidades?.nome} · {m.codigo}</option>)}
                </optgroup>
              </select>
            </label>
            <label>Título<input name="titulo" required minLength={3} maxLength={120} style={{ width: 260 }} /></label>
            <label>Prioridade
              <select name="prioridade" defaultValue="media"><option value="baixa">baixa</option><option value="media">média</option><option value="alta">alta</option></select>
            </label>
            <label style={{ flex: "1 1 100%" }}>Detalhes<textarea name="descricao" /></label>
            <button type="submit">Abrir chamado</button>
          </form>
        </div>
      )}

      <div className="card">
        <h2>{sp.todos ? "Todos os chamados" : "Chamados em aberto"}{" "}
          <a className="pequeno" href={sp.todos ? "/chamados" : "/chamados?todos=1"}>({sp.todos ? "só abertos" : "ver todos"})</a>
        </h2>
        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
        {((chamados ?? []) as any[]).map((c) => (
          <div key={c.id} style={{ borderBottom: "1px solid var(--borda)", padding: ".7rem 0" }}>
            <strong>{c.titulo}</strong>{" "}
            <span className={`badge ${c.prioridade === "alta" ? "erro" : c.prioridade === "media" ? "aviso" : ""}`}>{c.prioridade}</span>{" "}
            <span className={`badge ${c.status === "resolvido" ? "ok" : ""}`}>{c.status.replace("_", " ")}</span>
            <div className="pequeno">
              {c.unidades?.nome}{c.maquinas ? ` · ${c.maquinas.codigo}` : ""} · aberto em {dataHoraBR(c.aberto_em)}
              {c.resolvido_em ? ` · resolvido em ${dataHoraBR(c.resolvido_em)}` : ""}
              {c.custo != null ? ` · custo ${brl(c.custo)}` : ""}
            </div>
            {c.descricao && <p style={{ margin: ".3rem 0" }}>{c.descricao}</p>}
            {admin && (
              <form action={atualizarChamado} className="linha" style={{ marginTop: ".4rem" }}>
                <input type="hidden" name="id" value={c.id} />
                <label>Status
                  <select name="status" defaultValue={c.status}><option value="aberto">aberto</option><option value="em_andamento">em andamento</option><option value="resolvido">resolvido</option></select>
                </label>
                <label>Custo (R$)<input name="custo" inputMode="decimal" defaultValue={c.custo ?? ""} style={{ width: 110 }} /></label>
                <button type="submit" className="sec">Atualizar</button>
              </form>
            )}
          </div>
        ))}
        {(chamados ?? []).length === 0 && <p className="vazio">Nenhum chamado.</p>}
      </div>
    </>
  );
}
