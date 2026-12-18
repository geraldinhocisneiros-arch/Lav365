import { exigirPerfil } from "@/lib/auth";
import { consultar } from "@/lib/db";
import { Aviso } from "@/components/Aviso";
import { brl, dataBR, hojeISO, intervaloDoMes, mesAtual } from "@/lib/format";
import { resumir, type Lancamento } from "@/lib/financeiro";
import { alternarPagamento, criarLancamento, excluirLancamento } from "./actions";

const CATEGORIAS = ["Aluguel", "Energia", "Água", "Internet", "Insumos", "Manutenção", "Taxas da maquineta", "Pessoal", "Impostos", "Outros"];

export default async function Financeiro({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string; mes?: string }> }) {
  const sp = await searchParams;
  const { perfil } = await exigirPerfil(["admin", "socio"]);
  const admin = perfil.papel === "admin";
  const mes = /^\d{4}-\d{2}$/.test(sp.mes ?? "") ? sp.mes! : mesAtual();
  const { inicio, fim } = intervaloDoMes(mes);
  const hoje = hojeISO();

  const [lancamentos, unidades] = await Promise.all([
    consultar(
      `select id, unidade_id, tipo, categoria, descricao, valor, vencimento, pago_em, origem
         from public.lancamentos
        where vencimento >= $1 and vencimento <= $2
        order by vencimento`,
      [inicio, fim],
    ),
    consultar("select id, nome from public.unidades order by nome"),
  ]);
  const lista = (lancamentos ?? []) as (Lancamento & { id: string; categoria: string; descricao: string; origem: string })[];
  const total = resumir(lista, hoje);
  const nomeUnidade = (id: string | null) => (id ? unidades?.find((u) => u.id === id)?.nome ?? "—" : "Geral");

  const [ano, m] = mes.split("-").map(Number);
  const anterior = new Date(Date.UTC(ano, m - 2, 1)).toISOString().slice(0, 7);
  const proximo = new Date(Date.UTC(ano, m, 1)).toISOString().slice(0, 7);

  return (
    <>
      <h1>Financeiro</h1>
      <p className="sub">
        <a href={`/financeiro?mes=${anterior}`}>← {anterior}</a> &nbsp;<strong>{mes}</strong>&nbsp; <a href={`/financeiro?mes=${proximo}`}>{proximo} →</a>
      </p>
      <Aviso ok={sp.ok} erro={sp.erro} />

      <div className="grade" style={{ marginBottom: "1rem" }}>
        <div className="kpi"><div className="rotulo">A receber (previsto)</div><div className="valor">{brl(total.receber)}</div><div className="pequeno">recebido: {brl(total.recebido)}</div></div>
        <div className="kpi"><div className="rotulo">A pagar (previsto)</div><div className="valor">{brl(total.pagar)}</div><div className="pequeno">pago: {brl(total.pago)}</div></div>
        <div className={`kpi ${total.saldoPrevisto < 0 ? "perigo" : ""}`}><div className="rotulo">Saldo previsto</div><div className="valor">{brl(total.saldoPrevisto)}</div><div className="pequeno">realizado: {brl(total.saldoRealizado)}</div></div>
        <div className={`kpi ${total.vencidoPagar ? "perigo" : ""}`}><div className="rotulo">Vencido a pagar</div><div className="valor">{brl(total.vencidoPagar)}</div></div>
      </div>

      <div className="card">
        <h2>Por unidade</h2>
        <div className="tabela-rolagem"><table>
          <thead><tr><th>Unidade</th><th className="num">Receitas</th><th className="num">Despesas</th><th className="num">Resultado</th></tr></thead>
          <tbody>
            {[{ id: null, nome: "Geral" }, ...(unidades ?? [])].map((u) => {
              const r = resumir(lista.filter((l) => l.unidade_id === u.id), hoje);
              if (!r.receber && !r.pagar) return null;
              return <tr key={u.id ?? "geral"}><td>{u.nome}</td><td className="num">{brl(r.receber)}</td><td className="num">{brl(r.pagar)}</td><td className="num">{brl(r.saldoPrevisto)}</td></tr>;
            })}
          </tbody>
        </table></div>
      </div>

      {admin && (
        <div className="card">
          <h2>Novo lançamento</h2>
          <form action={criarLancamento} className="linha">
            <input type="hidden" name="mes" value={mes} />
            <label>Tipo<select name="tipo"><option value="pagar">a pagar</option><option value="receber">a receber</option></select></label>
            <label>Unidade<select name="unidade_id" defaultValue=""><option value="">Geral (todas)</option>{(unidades ?? []).map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}</select></label>
            <label>Categoria<input name="categoria" list="categorias" required style={{ width: 150 }} /><datalist id="categorias">{CATEGORIAS.map((c) => <option key={c} value={c} />)}</datalist></label>
            <label>Descrição<input name="descricao" required style={{ width: 220 }} /></label>
            <label>Valor (R$)<input name="valor" inputMode="decimal" required style={{ width: 110 }} /></label>
            <label>Vencimento<input name="vencimento" type="date" defaultValue={hoje} required /></label>
            <label style={{ flexDirection: "row", alignItems: "center", gap: ".4rem", color: "var(--texto)" }}><input type="checkbox" name="ja_pago" style={{ minHeight: 0 }} /> já pago/recebido</label>
            <button type="submit">Salvar</button>
          </form>
        </div>
      )}

      <div className="card">
        <h2>Lançamentos de {mes}</h2>
        <div className="tabela-rolagem"><table>
          <thead><tr><th>Venc.</th><th>Unidade</th><th>Categoria</th><th>Descrição</th><th className="num">Valor</th><th>Situação</th>{admin && <th></th>}</tr></thead>
          <tbody>
            {lista.map((l) => {
              const pago = !!l.pago_em;
              const atrasado = !pago && l.vencimento < hoje;
              return (
                <tr key={l.id}>
                  <td>{dataBR(l.vencimento)}</td><td>{nomeUnidade(l.unidade_id)}</td><td>{l.categoria}</td><td>{l.descricao}</td>
                  <td className="num" style={{ color: l.tipo === "receber" ? "var(--ok)" : "var(--erro)" }}>{l.tipo === "receber" ? "+" : "−"}{brl(l.valor)}</td>
                  <td><span className={`badge ${pago ? "ok" : atrasado ? "erro" : "aviso"}`}>{pago ? (l.tipo === "receber" ? "recebido" : "pago") : atrasado ? "atrasado" : "pendente"}</span></td>
                  {admin && (
                    <td style={{ whiteSpace: "nowrap" }}>
                      <form action={alternarPagamento} style={{ display: "inline" }}>
                        <input type="hidden" name="id" value={l.id} /><input type="hidden" name="mes" value={mes} /><input type="hidden" name="pago" value={pago ? "0" : "1"} />
                        <button className="sec" type="submit">{pago ? "Desfazer" : l.tipo === "receber" ? "Recebi" : "Paguei"}</button>
                      </form>{" "}
                      <form action={excluirLancamento} style={{ display: "inline" }}>
                        <input type="hidden" name="id" value={l.id} /><input type="hidden" name="mes" value={mes} />
                        <button className="sec" type="submit">Excluir</button>
                      </form>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table></div>
        {lista.length === 0 && <p className="vazio">Nenhum lançamento neste mês.</p>}
      </div>
    </>
  );
}
