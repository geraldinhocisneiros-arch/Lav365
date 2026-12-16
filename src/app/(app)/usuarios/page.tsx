import { exigirPerfil } from "@/lib/auth";
import { Aviso } from "@/components/Aviso";
import { dataHoraBR } from "@/lib/format";
import { salvarUsuario } from "./actions";

export default async function Usuarios({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await exigirPerfil(["admin"]);
  const { data } = await supabase.from("perfis").select("id,nome,email,papel,ativo,criado_em").order("criado_em");
  return (
    <>
      <h1>Usuários</h1>
      <p className="sub">
        Crie o login em <em>Supabase → Authentication → Users</em>; depois libere o acesso e defina o perfil aqui.
        Admin: tudo. Operador: visitas, chamados, insumos, manutenção. Sócio: só consulta.
      </p>
      <Aviso ok={sp.ok} erro={sp.erro} />
      <div className="card">
        {(data ?? []).map((u) => (
          <form action={salvarUsuario} className="linha" key={u.id} style={{ borderBottom: "1px solid var(--borda)", padding: ".6rem 0" }}>
            <input type="hidden" name="id" value={u.id} />
            <label>E-mail<input value={u.email ?? ""} disabled style={{ width: 240 }} /></label>
            <label>Nome<input name="nome" defaultValue={u.nome} style={{ width: 180 }} /></label>
            <label>Perfil<select name="papel" defaultValue={u.papel}><option value="admin">admin</option><option value="operador">operador</option><option value="socio">sócio</option></select></label>
            <label style={{ flexDirection: "row", alignItems: "center", gap: ".4rem", color: "var(--texto)" }}><input type="checkbox" name="ativo" defaultChecked={u.ativo} style={{ minHeight: 0 }} /> ativo</label>
            <button className="sec" type="submit">Salvar</button>
            <span className="pequeno">criado em {dataHoraBR(u.criado_em)}</span>
          </form>
        ))}
      </div>
    </>
  );
}
