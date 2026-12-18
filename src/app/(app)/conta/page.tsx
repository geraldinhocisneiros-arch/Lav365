import { exigirPerfil } from "@/lib/auth";
import { Aviso } from "@/components/Aviso";
import { alterarSenha } from "./actions";

export default async function Conta({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const sp = await searchParams;
  const { perfil } = await exigirPerfil();
  return (
    <>
      <h1>Minha conta</h1>
      <p className="sub">{perfil.email} · perfil: {perfil.papel}</p>
      <Aviso ok={sp.ok} erro={sp.erro} />
      <div className="card" style={{ maxWidth: 460 }}>
        <h2>Alterar senha</h2>
        <form action={alterarSenha}>
          <label style={{ marginBottom: ".8rem" }}>Senha atual
            <input name="atual" type="password" autoComplete="current-password" required />
          </label>
          <label style={{ marginBottom: ".8rem" }}>Nova senha (mínimo 8 caracteres)
            <input name="senha" type="password" autoComplete="new-password" minLength={8} maxLength={72} required />
          </label>
          <label style={{ marginBottom: ".8rem" }}>Repita a nova senha
            <input name="confirmar" type="password" autoComplete="new-password" minLength={8} maxLength={72} required />
          </label>
          <button type="submit">Salvar nova senha</button>
        </form>
      </div>
    </>
  );
}
