import { entrar } from "./actions";
import { Aviso } from "@/components/Aviso";

export default async function Login({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { erro } = await searchParams;
  return (
    <div className="login">
      <div className="card">
        <h1>LAV365</h1>
        <p className="sub">Entre com seu e-mail e senha.</p>
        <Aviso erro={erro} />
        <form action={entrar}>
          <label>E-mail
            <input name="email" type="email" autoComplete="email" required />
          </label>
          <label>Senha
            <input name="senha" type="password" autoComplete="current-password" required />
          </label>
          <button type="submit">Entrar</button>
        </form>
      </div>
    </div>
  );
}
