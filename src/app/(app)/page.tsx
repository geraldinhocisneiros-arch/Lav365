import Link from "next/link";
import { exigirPerfil } from "@/lib/auth";
import { Aviso } from "@/components/Aviso";
import { brl, dataHoraBR, diasEntre, hojeISO } from "@/lib/format";
import { situacaoPlano } from "@/lib/manutencao";
import { coletaAtrasada, entregaAtrasada } from "@/lib/delivery";

const DIAS_SEM_VISITA = 3;

type Sp = Promise<{ ok?: string; erro?: string }>;

export default async function Painel({ searchParams }: { searchParams: Sp }) {
  const sp = await searchParams;
  const { supabase, perfil } = await exigirPerfil();
  const gestor = perfil.papel === "admin" || perfil.papel === "socio";
  const hoje = hojeISO();

  const [unidades, maquinas, visitas, chamados, estoque, planos, vencidos, deliveryAberto] = await Promise.all([
    supabase.from("unidades").select("id,nome").eq("ativa", true).order("nome"),
    supabase.from("maquinas").select("id,status").eq("ativa", true),
    supabase.from("visitas").select("unidade_id,realizada_em").order("realizada_em", { ascending: false }).limit(300),
    supabase.from("chamados").select("id,titulo,prioridade,status,aberto_em,unidades(nome),maquinas(codigo)").neq("status", "resolvido").order("aberto_em"),
    supabase.from("insumo_estoque").select("saldo,minimo,insumos(nome,medida,ativo),unidades(nome)"),
    supabase.from("manutencao_planos").select("id,descricao,a_cada_dias,a_cada_ciclos,ultima_em,ultima_ciclos,maquinas(codigo,ciclos_atuais,ativa,unidades(nome))"),
    gestor
      ? supabase.from("lancamentos").select("tipo,valor").is("pago_em", null).lt("vencimento", hoje)
      : Promise.resolve({ data: [] as { tipo: string; valor: number }[] }),
    supabase.from("entregas").select("status,coleta_prevista,entrega_prevista").not("status", "in", "(entregue,cancelada)"),
  ]);

  const ultimaVisita = new Map<string, string>();
  for (const v of visitas.data ?? []) if (!ultimaVisita.has(v.unidade_id)) ultimaVisita.set(v.unidade_id, v.realizada_em);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const baixos = ((estoque.data ?? []) as any[]).filter((e) => e.insumos?.ativo && Number(e.saldo) <= Number(e.minimo));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const manut = ((planos.data ?? []) as any[])
    .filter((p) => p.maquinas?.ativa)
    .map((p) => ({ p, s: situacaoPlano(p, p.maquinas.ciclos_atuais, hoje) }))
    .filter((x) => x.s.estado !== "em_dia");
  const parada = (maquinas.data ?? []).filter((m) => m.status !== "operando").length;
  const contasVencidas = (vencidos.data ?? []).filter((l) => l.tipo === "pagar");
  const agora = new Date();
  const deliveryAtrasado = (deliveryAberto.data ?? []).filter((e) => coletaAtrasada(e, agora) || entregaAtrasada(e, agora)).length;
  const totalVencido = contasVencidas.reduce((a, l) => a + Number(l.valor), 0);

  return (
    <>
      <h1>Painel</h1>
      <p className="sub">O que precisa de atenção hoje.</p>
      <Aviso ok={sp.ok} erro={sp.erro} />

      <div className="grade" style={{ marginBottom: "1rem" }}>
        <div className={`kpi ${(chamados.data ?? []).length ? "alerta" : ""}`}><div className="rotulo">Chamados abertos</div><div className="valor">{(chamados.data ?? []).length}</div></div>
        <div className={`kpi ${parada ? "perigo" : ""}`}><div className="rotulo">Máquinas fora de operação</div><div className="valor">{parada}</div></div>
        <div className={`kpi ${baixos.length ? "alerta" : ""}`}><div className="rotulo">Insumos no mínimo ou abaixo</div><div className="valor">{baixos.length}</div></div>
        <div className={`kpi ${manut.length ? "alerta" : ""}`}><div className="rotulo">Manutenções vencidas/próximas</div><div className="valor">{manut.length}</div></div>
        <div className={`kpi ${deliveryAtrasado ? "perigo" : ""}`}>
          <div className="rotulo"><Link href="/delivery">Delivery em andamento</Link></div>
          <div className="valor">{(deliveryAberto.data ?? []).length}{deliveryAtrasado ? <small style={{ fontSize: ".8rem", color: "var(--erro)" }}> · {deliveryAtrasado} atrasada(s)</small> : null}</div>
        </div>
        {gestor && (
          <div className={`kpi ${totalVencido ? "perigo" : ""}`}><div className="rotulo">Contas a pagar vencidas</div><div className="valor">{brl(totalVencido)}</div></div>
        )}
      </div>

      <div className="card">
        <h2>Última visita por unidade</h2>
        <div className="tabela-rolagem"><table>
          <thead><tr><th>Unidade</th><th>Última visita</th><th>Situação</th></tr></thead>
          <tbody>
            {(unidades.data ?? []).map((u) => {
              const ultima = ultimaVisita.get(u.id);
              const dias = ultima ? diasEntre(ultima, hoje) : null;
              const atrasada = dias === null || dias > DIAS_SEM_VISITA;
              return (
                <tr key={u.id}>
                  <td>{u.nome}</td>
                  <td>{ultima ? dataHoraBR(ultima) : "nunca"}</td>
                  <td>{atrasada ? <span className="badge erro">{dias === null ? "sem visitas" : `${dias} dias sem visita`}</span> : <span className="badge ok">em dia</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
        <p style={{ marginTop: ".75rem" }}><Link className="botao" href="/visitas/nova">Registrar visita</Link></p>
      </div>

      {(chamados.data ?? []).length > 0 && (
        <div className="card">
          <h2>Chamados abertos</h2>
          <div className="tabela-rolagem"><table>
            <thead><tr><th>Chamado</th><th>Local</th><th>Prioridade</th><th>Aberto em</th></tr></thead>
            <tbody>
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              {((chamados.data ?? []) as any[]).map((c) => (
                <tr key={c.id}>
                  <td><Link href="/chamados">{c.titulo}</Link></td>
                  <td>{c.unidades?.nome}{c.maquinas ? ` · ${c.maquinas.codigo}` : ""}</td>
                  <td><span className={`badge ${c.prioridade === "alta" ? "erro" : c.prioridade === "media" ? "aviso" : ""}`}>{c.prioridade}</span></td>
                  <td>{dataHoraBR(c.aberto_em)}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      )}

      {baixos.length > 0 && (
        <div className="card">
          <h2>Insumos para repor</h2>
          <div className="tabela-rolagem"><table>
            <thead><tr><th>Insumo</th><th>Unidade</th><th className="num">Saldo</th><th className="num">Mínimo</th></tr></thead>
            <tbody>
              {baixos.map((e, i) => (
                <tr key={i}><td>{e.insumos.nome}</td><td>{e.unidades.nome}</td><td className="num">{Number(e.saldo)} {e.insumos.medida}</td><td className="num">{Number(e.minimo)}</td></tr>
              ))}
            </tbody>
          </table></div>
        </div>
      )}

      {manut.length > 0 && (
        <div className="card">
          <h2>Manutenções</h2>
          <div className="tabela-rolagem"><table>
            <thead><tr><th>Máquina</th><th>Serviço</th><th>Situação</th></tr></thead>
            <tbody>
              {manut.map(({ p, s }) => (
                <tr key={p.id}>
                  <td>{p.maquinas.unidades?.nome} · {p.maquinas.codigo}</td>
                  <td>{p.descricao}</td>
                  <td><span className={`badge ${s.estado === "vencida" ? "erro" : "aviso"}`}>{s.estado === "vencida" ? "vencida" : "próxima"}</span></td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <p style={{ marginTop: ".75rem" }}><Link href="/manutencao">Ver todas</Link></p>
        </div>
      )}
    </>
  );
}
