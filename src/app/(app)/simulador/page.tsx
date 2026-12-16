import { exigirPerfil } from "@/lib/auth";
import { Simulador } from "./Simulador";

export default async function Page() {
  await exigirPerfil(["admin", "socio"]);
  return (
    <>
      <h1>Simulador de nova unidade</h1>
      <p className="sub">Quanto custa montar, quanto precisa lavar para fechar a conta e em quanto tempo o investimento volta.</p>
      <Simulador />
    </>
  );
}
