import { exigirPerfil } from "@/lib/auth";
import { consultar } from "@/lib/db";
import { Aviso } from "@/components/Aviso";
import { dataBR, hojeISO } from "@/lib/format";
import { situacaoPlano } from "@/lib/manutencao";
import { concluirManutencao, criarPlano, excluirPlano } from "./actions";

const ordem = { vencida: 0, proxima: 1, em_dia: 2 } as const;

export default async function Manutencao({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const sp = await searchParams;
  const { perfil } = await exigirPerfil();
  const admin = perfil.papel === "admin";
  const podeConcluir = perfil.papel !== "socio";
  const hoje = hojeISO();

  const [planos, maquinas] = await Promise.all([
    consultar(
      `select p.id, p.descricao, p.a_cada_dias, p.a_cada_ciclos, p.ultima_em, p.ultima_ciclos,
              jsonb_build_object('codigo', m.codigo, 'ciclos_atuais', m.ciclos_atuais, 'ativa', m.ativa,
                                 'unidades', jsonb_build_object('nome', u.nome)) as maquinas
         from public.manutencao_planos p
         join public.maquinas m on m.id = p.maquina_id
         join public.unidades u on u.id = m.unidade_id`,
    ),
    consultar(
      `select m.id, m.codigo, jsonb_build_object('nome', u.nome) as unidades
         from public.maquinas m join public.unidades u on u.id = m.unidade_id
        where m.ativa order by m.codigo`,
    ),
  ]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const linhas = ((planos ?? []) as any[])
    .filter((p) => p.maquinas?.ativa)
    .map((p) => ({ p, s: situacaoPlano(p, p.maquinas.ciclos_atuais, hoje) }))
    .sort((a, b) => ordem[a.s.estado] - ordem[b.s.estado]);

  return (
    <>
      <h1>Manutenção preventiva</h1>
      <p className="sub">Cada plano vence por tempo, por ciclos lidos nas visitas, ou pelo que ocorrer primeiro.</p>
      <Aviso ok={sp.ok} erro={sp.erro} />

      <div className="card">
        <div className="tabela-rolagem"><table>
          <thead><tr><th>Máquina</th><th>Serviço</th><th>Última</th><th>Falta</th><th>Situação</th><th></th></tr></thead>
          <tbody>
            {linhas.map(({ p, s }) => (
              <tr key={p.id}>
                <td>{p.maquinas.unidades?.nome} · {p.maquinas.codigo}</td>
                <td>{p.descricao}</td>
                <td>{dataBR(p.ultima_em)}</td>
                <td>
                  {s.diasRestantes != null && <div>{s.diasRestantes} dia(s)</div>}
                  {s.ciclosRestantes != null && <div>{s.ciclosRestantes} ciclo(s)</div>}
                </td>
                <td><span className={`badge ${s.estado === "vencida" ? "erro" : s.estado === "proxima" ? "aviso" : "ok"}`}>{s.estado === "em_dia" ? "em dia" : s.estado === "proxima" ? "próxima" : "vencida"}</span></td>
                <td style={{ whiteSpace: "nowrap" }}>
                  {podeConcluir && <form action={concluirManutencao} style={{ display: "inline" }}><input type="hidden" name="id" value={p.id} /><button className="sec" type="submit">Feita hoje</button></form>}{" "}
                  {admin && <form action={excluirPlano} style={{ display: "inline" }}><input type="hidden" name="id" value={p.id} /><button className="sec" type="submit">Excluir</button></form>}
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
        {linhas.length === 0 && <p className="vazio">Nenhum plano cadastrado.</p>}
      </div>

      {admin && (
        <div className="card">
          <h2>Novo plano</h2>
          <form action={criarPlano} className="linha">
            <label>Máquina
              <select name="maquina_id" required defaultValue="">
                <option value="" disabled>Selecione…</option>
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {((maquinas ?? []) as any[]).map((m) => <option key={m.id} value={m.id}>{m.unidades?.nome} · {m.codigo}</option>)}
              </select>
            </label>
            <label>Serviço<input name="descricao" required placeholder="ex.: Limpar filtros" style={{ width: 240 }} /></label>
            <label>A cada (dias)<input name="a_cada_dias" inputMode="numeric" style={{ width: 100 }} /></label>
            <label>A cada (ciclos)<input name="a_cada_ciclos" inputMode="numeric" style={{ width: 100 }} /></label>
            <button type="submit">Criar plano</button>
          </form>
        </div>
      )}
    </>
  );
}
