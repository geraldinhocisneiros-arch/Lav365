import { redirect } from "next/navigation";
import { perfilSemExigirAtivo } from "@/lib/auth";
import { sair } from "../(app)/actions";

export default async function Aguardando() {
  const { perfil } = await perfilSemExigirAtivo();
  if (!perfil) redirect("/login");
  if (perfil.ativo) redirect("/");
  return (
    <div className="login">
      <div className="card">
        <h1>Acesso desativado</h1>
        <p className="sub">
          Sua conta ({perfil.email}) está desativada. Peça ao administrador para liberar seu acesso.
        </p>
        <form action={sair}><button type="submit">Sair</button></form>
      </div>
    </div>
  );
}
