import { exigirPerfil } from "@/lib/auth";
import { consultar } from "@/lib/db";
import { Aviso } from "@/components/Aviso";
import { dataHoraBR } from "@/lib/format";
import { criarUsuario, redefinirSenha, salvarUsuario } from "./actions";

export default async function Usuarios({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const sp = await searchParams;
  await exigirPerfil(["admin"]);
  const data = await consultar("select id, nome, email, papel, ativo, criado_em from public.perfis order by criado_em");
  return (
    <>
      <h1>Usuários</h1>
      <p className="sub">
        Admin: tudo. Operador: visitas, chamados, insumos, manutenção e delivery. Sócio: só consulta.
        Desativar um usuário o desconecta na hora.
      </p>
      <Aviso ok={sp.ok} erro={sp.erro} />

      <div className="card">
        <h2>Novo usuário</h2>
        <form action={criarUsuario} className="linha">
          <label>E-mail<input name="email" type="email" required autoComplete="off" style={{ width: 240 }} /></label>
          <label>Nome<input name="nome" required minLength={2} style={{ width: 180 }} /></label>
          <label>Perfil<select name="papel" defaultValue="operador"><option value="admin">admin</option><option value="operador">operador</option><option value="socio">sócio</option></select></label>
          <label>Senha inicial (mín. 8)<input name="senha" type="text" required minLength={8} autoComplete="off" style={{ width: 200 }} /></label>
          <button type="submit">Criar usuário</button>
        </form>
      </div>

      <div className="card">
        {data.map((u) => (
          <div key={u.id} style={{ borderBottom: "1px solid var(--borda)", padding: ".6rem 0" }}>
            <form action={salvarUsuario} className="linha">
              <input type="hidden" name="id" value={u.id} />
              <label>E-mail<input value={u.email ?? ""} disabled style={{ width: 240 }} /></label>
              <label>Nome<input name="nome" defaultValue={u.nome} style={{ width: 180 }} /></label>
              <label>Perfil<select name="papel" defaultValue={u.papel}><option value="admin">admin</option><option value="operador">operador</option><option value="socio">sócio</option></select></label>
              <label style={{ flexDirection: "row", alignItems: "center", gap: ".4rem", color: "var(--texto)" }}><input type="checkbox" name="ativo" defaultChecked={u.ativo} style={{ minHeight: 0 }} /> ativo</label>
              <button className="sec" type="submit">Salvar</button>
              <span className="pequeno">criado em {dataHoraBR(u.criado_em)}</span>
            </form>
            <form action={redefinirSenha} className="linha" style={{ marginTop: ".4rem" }}>
              <input type="hidden" name="id" value={u.id} />
              <label>Nova senha para este usuário<input name="senha" type="text" minLength={8} autoComplete="off" placeholder="mín. 8 caracteres" style={{ width: 220 }} /></label>
              <button className="sec" type="submit">Redefinir senha</button>
            </form>
          </div>
        ))}
      </div>
    </>
  );
}
