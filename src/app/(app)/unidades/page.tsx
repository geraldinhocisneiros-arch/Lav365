import { exigirPerfil } from "@/lib/auth";
import { consultar } from "@/lib/db";
import { Aviso } from "@/components/Aviso";
import { dataHoraBR } from "@/lib/format";
import { adicionarMaquina, adicionarUnidade, salvarMaquina } from "./actions";

export default async function Unidades({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const sp = await searchParams;
  const { perfil } = await exigirPerfil();
  const admin = perfil.papel === "admin";
  const [unidades, maquinas] = await Promise.all([
    consultar("select id, nome, endereco from public.unidades order by nome"),
    consultar("select * from public.maquinas order by codigo"),
  ]);

  return (
    <>
      <h1>Unidades e máquinas</h1>
      <p className="sub">Cadastro das lojas e dos equipamentos de cada uma.</p>
      <Aviso ok={sp.ok} erro={sp.erro} />

      {(unidades ?? []).map((u) => {
        const lista = (maquinas ?? []).filter((m) => m.unidade_id === u.id);
        return (
          <div className="card" key={u.id}>
            <h2>{u.nome} <span className="pequeno">· {lista.length} máquina(s)</span></h2>
            {!admin ? (
              <div className="tabela-rolagem"><table>
                <thead><tr><th>Código</th><th>Tipo</th><th>Marca / modelo</th><th>Status</th><th className="num">Ciclos</th><th>Última leitura</th></tr></thead>
                <tbody>
                  {lista.map((m) => (
                    <tr key={m.id}>
                      <td>{m.codigo}</td><td>{m.tipo.replace("_", " ")}</td><td>{[m.marca, m.modelo].filter(Boolean).join(" ") || "—"}</td>
                      <td><span className={`badge ${m.status === "operando" ? "ok" : "erro"}`}>{m.status.replace("_", " ")}</span></td>
                      <td className="num">{m.ciclos_atuais}</td><td>{dataHoraBR(m.ciclos_lido_em)}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            ) : (
              lista.map((m) => (
                <form action={salvarMaquina} className="linha" key={m.id} style={{ borderBottom: "1px solid var(--borda)", padding: ".6rem 0" }}>
                  <input type="hidden" name="id" value={m.id} />
                  <label>Código<input value={m.codigo} disabled style={{ width: 90 }} /></label>
                  <label>Tipo
                    <select name="tipo" defaultValue={m.tipo}>
                      <option value="a_definir">a definir</option><option value="lavadora">lavadora</option><option value="secadora">secadora</option>
                    </select>
                  </label>
                  <label>Marca<input name="marca" defaultValue={m.marca ?? ""} style={{ width: 110 }} /></label>
                  <label>Modelo<input name="modelo" defaultValue={m.modelo ?? ""} style={{ width: 110 }} /></label>
                  <label>Capac. (kg)<input name="capacidade_kg" defaultValue={m.capacidade_kg ?? ""} inputMode="decimal" style={{ width: 80 }} /></label>
                  <label>Instalada em<input name="instalada_em" type="date" defaultValue={m.instalada_em ?? ""} /></label>
                  <label>Ciclos<input name="ciclos_atuais" defaultValue={m.ciclos_atuais} inputMode="numeric" style={{ width: 80 }} /></label>
                  <label>Status
                    <select name="status" defaultValue={m.status}>
                      <option value="operando">operando</option><option value="em_manutencao">em manutenção</option><option value="parada">parada</option>
                    </select>
                  </label>
                  <button type="submit" className="sec">Salvar</button>
                </form>
              ))
            )}
            {admin && (
              <form action={adicionarMaquina} className="linha" style={{ marginTop: ".75rem" }}>
                <input type="hidden" name="unidade_id" value={u.id} />
                <label>Nova máquina (código)<input name="codigo" placeholder="ex.: SET-03" required /></label>
                <button type="submit" className="sec">Adicionar</button>
              </form>
            )}
          </div>
        );
      })}

      {admin && (
        <div className="card">
          <h2>Nova unidade</h2>
          <form action={adicionarUnidade} className="linha">
            <label>Nome<input name="nome" required /></label>
            <label>Endereço<input name="endereco" style={{ width: 280 }} /></label>
            <button type="submit">Criar unidade</button>
          </form>
        </div>
      )}
    </>
  );
}
