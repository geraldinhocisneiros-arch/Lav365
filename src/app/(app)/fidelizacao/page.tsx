import Link from "next/link";
import { exigirPerfil } from "@/lib/auth";
import { consultar, uma } from "@/lib/db";
import { Aviso } from "@/components/Aviso";
import { brl, dataBR, hojeISO } from "@/lib/format";
import { ganhoLiquido, variacao } from "@/lib/campanhas";
import { CalculadoraOferta } from "./CalculadoraOferta";
import { carregarParametros } from "@/lib/parametros";
import { atualizarCampanha, atualizarEstrategia, criarCampanha, excluirCampanha } from "./actions";

const ROTULO_STATUS: Record<string, string> = { ideia: "ideia", testando: "testando", adotada: "adotada", descartada: "descartada" };
const COR_STATUS: Record<string, string> = { ideia: "", testando: "aviso", adotada: "ok", descartada: "erro" };

export default async function Fidelizacao({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const sp = await searchParams;
  const { perfil } = await exigirPerfil(["admin", "socio"]);
  const admin = perfil.papel === "admin";

  const [parametros, estrategias, campanhas, unidades, totalContatos] = await Promise.all([
    carregarParametros(),
    consultar("select * from public.estrategias order by prioridade, titulo"),
    consultar(
      `select c.*,
              case when u.id is null then null else jsonb_build_object('nome', u.nome) end as unidades,
              case when s.id is null then null else jsonb_build_object('titulo', s.titulo) end as estrategias
         from public.campanhas c
         left join public.unidades u on u.id = c.unidade_id
         left join public.estrategias s on s.id = c.estrategia_id
        order by c.inicio desc`,
    ),
    consultar("select id, nome from public.unidades where ativa order by nome"),
    uma<{ n: number }>("select count(*) as n from public.contatos where descadastrado_em is null"),
  ]);
  const contatos = totalContatos?.n ?? 0;

  return (
    <>
      <h1>Fidelização</h1>
      <p className="sub">
        Ideias para trazer o cliente de volta, e o registro do que foi testado e do que deu resultado.
        {" "}<Link href="/fidelizacao/contatos">Lista de contatos e QR →</Link>
      </p>
      <Aviso ok={sp.ok} erro={sp.erro} />

      <div className="grade" style={{ marginBottom: "1rem" }}>
        <div className="kpi"><div className="rotulo">Contatos na lista (WhatsApp)</div><div className="valor">{contatos ?? 0}</div></div>
        <div className="kpi"><div className="rotulo">Campanhas ativas</div><div className="valor">{(campanhas ?? []).filter((c) => c.status === "ativa").length}</div></div>
        <div className="kpi"><div className="rotulo">Estratégias em teste</div><div className="valor">{(estrategias ?? []).filter((e) => e.status === "testando").length}</div></div>
      </div>

      <CalculadoraOferta parametros={parametros} admin={admin} />

      <div className="card">
        <h2>Campanhas</h2>
        <p className="pequeno">
          Cada campanha é um experimento: defina a regra, o período e compare o faturamento com um período-base parecido.
          Por enquanto os valores são digitados; quando a exportação do totem for importada, entram sozinhos.
        </p>
        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
        {((campanhas ?? []) as any[]).map((c) => {
          const v = variacao(c.faturamento_base, c.faturamento_campanha);
          const ganho = ganhoLiquido(c.faturamento_base, c.faturamento_campanha, c.custo);
          return (
            <div key={c.id} style={{ borderTop: "1px solid var(--borda)", padding: ".8rem 0" }}>
              <strong>{c.nome}</strong>{" "}
              <span className={`badge ${c.status === "ativa" ? "ok" : c.status === "encerrada" ? "" : "aviso"}`}>{c.status}</span>
              <div className="pequeno">
                {c.unidades?.nome ?? "Todas as unidades"} · {dataBR(c.inicio)}{c.fim ? ` a ${dataBR(c.fim)}` : " (sem data final)"}
                {c.estrategias?.titulo ? ` · estratégia: ${c.estrategias.titulo}` : ""}
                {c.custo != null ? ` · custo ${brl(c.custo)}` : ""}
              </div>
              <p style={{ margin: ".3rem 0" }}>Regra: {c.regra}</p>
              {v && (
                <p style={{ margin: ".3rem 0" }}>
                  Faturamento: {brl(c.faturamento_base)} → {brl(c.faturamento_campanha)}{" "}
                  <span className={`badge ${v.absoluta >= 0 ? "ok" : "erro"}`}>
                    {v.absoluta >= 0 ? "+" : "−"}{brl(Math.abs(v.absoluta))}{v.percentual != null ? ` (${v.percentual.toFixed(0)}%)` : ""}
                  </span>{" "}
                  {ganho != null && <span className="pequeno">ganho líquido após o custo: <strong>{brl(ganho)}</strong></span>}
                </p>
              )}
              {c.resultado && <p className="pequeno" style={{ margin: ".3rem 0" }}>Aprendizado: {c.resultado}</p>}
              {admin && (
                <form action={atualizarCampanha} className="linha" style={{ marginTop: ".4rem" }}>
                  <input type="hidden" name="id" value={c.id} />
                  <label>Situação
                    <select name="status" defaultValue={c.status}><option value="planejada">planejada</option><option value="ativa">ativa</option><option value="encerrada">encerrada</option></select>
                  </label>
                  <label>Faturamento base (R$)<input name="faturamento_base" inputMode="decimal" defaultValue={c.faturamento_base ?? ""} style={{ width: 120 }} /></label>
                  <label>Faturamento na campanha (R$)<input name="faturamento_campanha" inputMode="decimal" defaultValue={c.faturamento_campanha ?? ""} style={{ width: 150 }} /></label>
                  <label>O que aprendemos<input name="resultado" defaultValue={c.resultado ?? ""} style={{ width: 240 }} /></label>
                  <button className="sec" type="submit">Salvar</button>
                </form>
              )}
              {admin && (
                <form action={excluirCampanha} style={{ marginTop: ".3rem" }}>
                  <input type="hidden" name="id" value={c.id} /><button className="sec" type="submit">Excluir campanha</button>
                </form>
              )}
            </div>
          );
        })}
        {(campanhas ?? []).length === 0 && <p className="vazio">Nenhuma campanha ainda. Escolha uma estratégia abaixo e crie a primeira.</p>}
      </div>

      {admin && (
        <div className="card">
          <h2>Nova campanha</h2>
          <form action={criarCampanha} className="linha">
            <label>Estratégia
              <select name="estrategia_id" defaultValue=""><option value="">(nenhuma)</option>{(estrategias ?? []).map((e) => <option key={e.id} value={e.id}>{e.titulo}</option>)}</select>
            </label>
            <label>Unidade
              <select name="unidade_id" defaultValue=""><option value="">Todas</option>{(unidades ?? []).map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}</select>
            </label>
            <label>Nome<input name="nome" required minLength={3} style={{ width: 220 }} placeholder="ex.: Terça mais barata" /></label>
            <label>Regra<input name="regra" required style={{ width: 260 }} placeholder="ex.: 15% de desconto, 14h às 17h" /></label>
            <label>Início<input name="inicio" type="date" defaultValue={hojeISO()} required /></label>
            <label>Fim<input name="fim" type="date" /></label>
            <label>Custo estimado (R$)<input name="custo" inputMode="decimal" style={{ width: 120 }} /></label>
            <button type="submit">Criar campanha</button>
          </form>
        </div>
      )}

      <div className="card">
        <h2>Estratégias para aplicar</h2>
        <p className="pequeno">Ordenadas por prioridade. A coluna &quot;Depende de&quot; mostra o que precisa existir para funcionar.</p>
        {(estrategias ?? []).map((e) => (
          <div key={e.id} style={{ borderTop: "1px solid var(--borda)", padding: ".8rem 0" }}>
            <strong>{e.titulo}</strong>{" "}
            <span className={`badge ${COR_STATUS[e.status]}`}>{ROTULO_STATUS[e.status]}</span>{" "}
            <span className="pequeno">prioridade {e.prioridade}</span>
            <p style={{ margin: ".3rem 0" }}>{e.descricao}</p>
            <p className="pequeno" style={{ margin: ".2rem 0" }}><strong>Como aplicar:</strong> {e.como_aplicar}</p>
            <p className="pequeno" style={{ margin: ".2rem 0" }}><strong>Como medir:</strong> {e.como_medir}</p>
            {e.depende_de && <p className="pequeno" style={{ margin: ".2rem 0" }}><strong>Depende de:</strong> {e.depende_de}</p>}
            {admin && (
              <form action={atualizarEstrategia} className="linha" style={{ marginTop: ".4rem" }}>
                <input type="hidden" name="id" value={e.id} />
                <label>Situação
                  <select name="status" defaultValue={e.status}><option value="ideia">ideia</option><option value="testando">testando</option><option value="adotada">adotada</option><option value="descartada">descartada</option></select>
                </label>
                <button className="sec" type="submit">Atualizar</button>
              </form>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
