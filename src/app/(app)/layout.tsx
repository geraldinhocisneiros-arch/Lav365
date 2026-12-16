import Link from "next/link";
import { exigirPerfil } from "@/lib/auth";
import { sair } from "./actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { perfil } = await exigirPerfil();
  const gestor = perfil.papel === "admin" || perfil.papel === "socio";
  return (
    <>
      <header className="topo">
        <div className="topo-in">
          <span className="marca">LAV365<small>CONCEITO</small></span>
          <div className="usuario">
            <Link href="/conta" className="nome" style={{ color: "#fff" }}>{perfil.nome || perfil.email} · {perfil.papel}</Link>
            <form action={sair}><button type="submit">Sair</button></form>
          </div>
        </div>
        <nav className="nav">
          <div className="nav-in">
            <Link href="/">Painel</Link>
            <Link href="/visitas">Visitas</Link>
            <Link href="/chamados">Chamados</Link>
            <Link href="/manutencao">Manutenção</Link>
            <Link href="/insumos">Insumos</Link>
            <Link href="/delivery">Delivery</Link>
            {gestor && <Link href="/fidelizacao">Fidelização</Link>}
            {gestor && <Link href="/financeiro">Financeiro</Link>}
            <Link href="/unidades">Unidades</Link>
            {gestor && <Link href="/simulador">Simulador</Link>}
            {perfil.papel === "admin" && <Link href="/configuracoes">Configurações</Link>}
            {perfil.papel === "admin" && <Link href="/usuarios">Usuários</Link>}
            <Link href="/conta">Minha conta</Link>
          </div>
        </nav>
      </header>
      <main>{children}</main>
    </>
  );
}
