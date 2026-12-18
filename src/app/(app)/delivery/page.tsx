import Link from "next/link";
import { exigirPerfil } from "@/lib/auth";
import { consultar, uma } from "@/lib/db";
import { Aviso } from "@/components/Aviso";
import { brl, dataHoraBR, hojeISO } from "@/lib/format";
import { ROTULO_STATUS, STATUS_FLUXO, coletaAtrasada, entregaAtrasada, finalizada, type StatusEntrega } from "@/lib/delivery";

type Linha = {
  id: string; status: string; servico: string; coleta_prevista: string; entrega_prevista: string | null;
  valor: number; taxa_entrega: number; pago_em: string | null;
  delivery_clientes: { nome: string; bairro: string | null } | null;
};

export default async function Delivery({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string; todas?: string }> }) {
  const sp = await searchParams;
  const { perfil } = await exigirPerfil();
  const podeEscrever = perfil.papel !== "socio";
  const agora = new Date();
  const hoje = hojeISO(agora);

  const [entregas, resumo] = await Promise.all([
    consultar<Linha>(
      `select e.id, e.status, e.servico, e.coleta_prevista, e.entrega_prevista, e.valor, e.taxa_entrega, e.pago_em,
              jsonb_build_object('nome', c.nome, 'bairro', c.bairro) as delivery_clientes
         from public.entregas e
         join public.delivery_clientes c on c.id = e.cliente_id
        where ($1::boolean or e.status not in ('entregue','cancelada'))
        order by e.coleta_prevista
        limit 300`,
      [!!sp.todas],
    ),
    // para o resumo "a receber", olhar também as entregues ainda não pagas
    uma<{ total: number }>(
      "select coalesce(sum(valor + taxa_entrega), 0) as total from public.entregas where status <> 'cancelada' and pago_em is null",
    ),
  ]);
  const aReceber = Number(resumo?.total ?? 0);

  const ativas = entregas.filter((e) => !finalizada(e.status));
  const coletasHoje = ativas.filter((e) => e.status === "agendada" && hojeISO(new Date(e.coleta_prevista)) === hoje).length;
  const entregasHoje = ativas.filter((e) => e.entrega_prevista && hojeISO(new Date(e.entrega_prevista)) === hoje).length;
  const atrasadas = ativas.filter((e) => coletaAtrasada(e, agora) || entregaAtrasada(e, agora)).length;

  const grupos = [...STATUS_FLUXO, "cancelada" as const].filter((s) => sp.todas || !finalizada(s));

  return (
    <>
      <h1>Delivery</h1>
      <p className="sub">Coleta da roupa na casa do cliente, lavagem e entrega.</p>
      <Aviso ok={sp.ok} erro={sp.erro} />

      <div className="grade" style={{ marginBottom: "1rem" }}>
        <div className="kpi"><div className="rotulo">Coletas previstas hoje</div><div className="valor">{coletasHoje}</div></div>
        <div className="kpi"><div className="rotulo">Entregas previstas hoje</div><div className="valor">{entregasHoje}</div></div>
        <div className={`kpi ${atrasadas ? "perigo" : ""}`}><div className="rotulo">Atrasadas</div><div className="valor">{atrasadas}</div></div>
        <div className={`kpi ${aReceber ? "alerta" : ""}`}><div className="rotulo">A receber</div><div className="valor">{brl(aReceber)}</div></div>
      </div>

      <p>
        {podeEscrever && <Link className="botao" href="/delivery/novo">Novo pedido</Link>}{" "}
        <Link href="/delivery/clientes">Clientes</Link> ·{" "}
        <Link href={sp.todas ? "/delivery" : "/delivery?todas=1"}>{sp.todas ? "só em andamento" : "ver também entregues e canceladas"}</Link>
      </p>

      {grupos.map((s) => {
        const itens = entregas.filter((e) => e.status === s);
        if (itens.length === 0 && finalizada(s)) return null;
        return (
          <div className="card" key={s}>
            <h2>{ROTULO_STATUS[s as StatusEntrega]} ({itens.length})</h2>
            {itens.length === 0 && <p className="vazio">Nada aqui.</p>}
            {itens.map((e) => {
              const atraso = coletaAtrasada(e, agora) ? "coleta atrasada" : entregaAtrasada(e, agora) ? "entrega atrasada" : null;
              return (
                <div key={e.id} style={{ borderTop: "1px solid var(--borda)", padding: ".6rem 0" }}>
                  <Link href={`/delivery/${e.id}`}><strong>{e.delivery_clientes?.nome}</strong></Link>
                  {e.delivery_clientes?.bairro ? <span className="pequeno"> · {e.delivery_clientes.bairro}</span> : null}{" "}
                  {atraso && <span className="badge erro">{atraso}</span>}{" "}
                  {!finalizada(e.status) || e.status === "entregue" ? (
                    <span className={`badge ${e.pago_em ? "ok" : "aviso"}`}>{e.pago_em ? "pago" : "a receber"}</span>
                  ) : null}
                  <div className="pequeno">
                    {e.servico} · coleta {dataHoraBR(e.coleta_prevista)}
                    {e.entrega_prevista ? ` · entrega ${dataHoraBR(e.entrega_prevista)}` : ""}
                    {Number(e.valor) > 0 ? ` · ${brl(Number(e.valor) + Number(e.taxa_entrega))}` : ""}
                  </div>
                </div>
              );
            })}
          </div>
        );
      })}
    </>
  );
}
