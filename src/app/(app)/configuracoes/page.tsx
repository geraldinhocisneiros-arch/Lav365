import { exigirPerfil } from "@/lib/auth";
import { Aviso } from "@/components/Aviso";
import { carregarParametros } from "@/lib/parametros";
import { salvarParametros } from "./actions";

const v = (n: number | null) => (n == null ? "" : String(n).replace(".", ","));

export default async function Configuracoes({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await exigirPerfil(["admin"]);
  const p = await carregarParametros(supabase);
  return (
    <>
      <h1>Configurações</h1>
      <p className="sub">Preços e custos por ciclo. Servem de base para a calculadora de ofertas em Fidelização. Pode deixar em branco até ter os números.</p>
      <Aviso ok={sp.ok} erro={sp.erro} />
      <form action={salvarParametros}>
        <div className="card">
          <h2>Preço cobrado no totem (R$ por ciclo)</h2>
          <div className="linha" style={{ display: "flex", flexWrap: "wrap", gap: ".6rem" }}>
            <label>Lavagem<input name="preco_lavagem" inputMode="decimal" defaultValue={v(p.preco_lavagem)} placeholder="a preencher" style={{ width: 130 }} /></label>
            <label>Secagem<input name="preco_secagem" inputMode="decimal" defaultValue={v(p.preco_secagem)} placeholder="a preencher" style={{ width: 130 }} /></label>
          </div>
        </div>
        <div className="card">
          <h2>Custo variável por ciclo (R$)</h2>
          <p className="pequeno">Só o que você gasta a mais cada vez que a máquina roda: água, energia ou gás, sabão e amaciante. Não entram aluguel, funcionários nem a máquina em si.</p>
          <div className="linha" style={{ display: "flex", flexWrap: "wrap", gap: ".6rem" }}>
            <label>Lavagem<input name="custo_lavagem" inputMode="decimal" defaultValue={v(p.custo_lavagem)} placeholder="a preencher" style={{ width: 130 }} /></label>
            <label>Secagem<input name="custo_secagem" inputMode="decimal" defaultValue={v(p.custo_secagem)} placeholder="a preencher" style={{ width: 130 }} /></label>
          </div>
        </div>
        <button type="submit">Salvar</button>
      </form>
    </>
  );
}
