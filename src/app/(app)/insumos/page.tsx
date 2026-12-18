import { exigirPerfil } from "@/lib/auth";
import { consultar } from "@/lib/db";
import { Aviso } from "@/components/Aviso";
import { brl, dataHoraBR } from "@/lib/format";
import { criarInsumo, definirMinimo, registrarMovimento } from "./actions";

export default async function Insumos({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const sp = await searchParams;
  const { perfil } = await exigirPerfil();
  const admin = perfil.papel === "admin";
  const podeMovimentar = perfil.papel !== "socio";

  const [insumos, unidades, estoque, movimentos] = await Promise.all([
    consultar("select id, nome, medida from public.insumos where ativo order by nome"),
    consultar("select id, nome from public.unidades where ativa order by nome"),
    consultar("select insumo_id, unidade_id, saldo, minimo from public.insumo_estoque"),
    consultar(
      `select m.id, m.tipo, m.quantidade, m.custo_total, m.observacao, m.criado_em,
              jsonb_build_object('nome', i.nome, 'medida', i.medida) as insumos,
              jsonb_build_object('nome', u.nome) as unidades,
              jsonb_build_object('nome', p.nome) as perfis
         from public.insumo_movimentos m
         join public.insumos i on i.id = m.insumo_id
         join public.unidades u on u.id = m.unidade_id
         join public.perfis p on p.id = m.usuario_id
        order by m.criado_em desc
        limit 25`,
    ),
  ]);

  const saldo = (i: string, u: string) => (estoque ?? []).find((e) => e.insumo_id === i && e.unidade_id === u);

  return (
    <>
      <h1>Insumos</h1>
      <p className="sub">Estoque por unidade. O saldo muda sozinho a cada entrada, saída ou perda registrada.</p>
      <Aviso ok={sp.ok} erro={sp.erro} />

      <div className="card">
        <h2>Estoque atual</h2>
        <div className="tabela-rolagem"><table>
          <thead><tr><th>Insumo</th>{(unidades ?? []).map((u) => <th key={u.id} className="num">{u.nome}</th>)}</tr></thead>
          <tbody>
            {(insumos ?? []).map((i) => (
              <tr key={i.id}>
                <td>{i.nome} <span className="pequeno">({i.medida})</span></td>
                {(unidades ?? []).map((u) => {
                  const e = saldo(i.id, u.id);
                  const baixo = e ? Number(e.saldo) <= Number(e.minimo) : false;
                  return (
                    <td key={u.id} className="num">
                      <span className={`badge ${baixo ? "erro" : "ok"}`}>{e ? Number(e.saldo) : 0}</span>
                      <div className="pequeno">mín. {e ? Number(e.minimo) : 0}</div>
                      {admin && e && (
                        <form action={definirMinimo} style={{ marginTop: ".25rem" }}>
                          <input type="hidden" name="insumo_id" value={i.id} />
                          <input type="hidden" name="unidade_id" value={u.id} />
                          <input name="minimo" defaultValue={Number(e.minimo)} inputMode="decimal" style={{ width: 64, minHeight: 30, padding: ".2rem .4rem" }} aria-label={`Mínimo de ${i.nome} em ${u.nome}`} />
                        </form>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table></div>
        {(insumos ?? []).length === 0 && <p className="vazio">Nenhum insumo cadastrado.</p>}
        {admin && <p className="pequeno">Para alterar um mínimo, edite o número e pressione Enter.</p>}
      </div>

      {podeMovimentar && (insumos ?? []).length > 0 && (
        <div className="card">
          <h2>Registrar movimento</h2>
          <form action={registrarMovimento} className="linha">
            <label>Insumo<select name="insumo_id" required>{(insumos ?? []).map((i) => <option key={i.id} value={i.id}>{i.nome}</option>)}</select></label>
            <label>Unidade<select name="unidade_id" required>{(unidades ?? []).map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}</select></label>
            <label>Tipo<select name="tipo"><option value="entrada">entrada (compra/reposição)</option><option value="saida">saída (uso)</option><option value="perda">perda</option></select></label>
            <label>Quantidade<input name="quantidade" inputMode="decimal" required style={{ width: 100 }} /></label>
            <label>Custo total (R$, só entrada)<input name="custo_total" inputMode="decimal" style={{ width: 130 }} /></label>
            <label>Observação<input name="observacao" style={{ width: 200 }} /></label>
            <button type="submit">Registrar</button>
          </form>
        </div>
      )}

      {admin && (
        <div className="card">
          <h2>Novo insumo</h2>
          <form action={criarInsumo} className="linha">
            <label>Nome<input name="nome" required placeholder="ex.: Sabão líquido" /></label>
            <label>Medida<input name="medida" defaultValue="L" required style={{ width: 70 }} /></label>
            <label>Mínimo por unidade<input name="minimo" inputMode="decimal" defaultValue="0" style={{ width: 110 }} /></label>
            <button type="submit">Criar</button>
          </form>
        </div>
      )}

      <div className="card">
        <h2>Últimos movimentos</h2>
        <div className="tabela-rolagem"><table>
          <thead><tr><th>Quando</th><th>Insumo</th><th>Unidade</th><th>Tipo</th><th className="num">Qtd</th><th className="num">Custo</th><th>Quem</th></tr></thead>
          <tbody>
            {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
            {((movimentos ?? []) as any[]).map((m) => (
              <tr key={m.id}>
                <td>{dataHoraBR(m.criado_em)}</td><td>{m.insumos?.nome}</td><td>{m.unidades?.nome}</td>
                <td><span className={`badge ${m.tipo === "entrada" ? "ok" : m.tipo === "perda" ? "erro" : ""}`}>{m.tipo}</span></td>
                <td className="num">{Number(m.quantidade)} {m.insumos?.medida}</td>
                <td className="num">{m.custo_total != null ? brl(m.custo_total) : "—"}</td>
                <td>{m.perfis?.nome || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>
    </>
  );
}
