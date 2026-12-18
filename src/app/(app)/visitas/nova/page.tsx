import { exigirPerfil } from "@/lib/auth";
import { consultar } from "@/lib/db";
import { ITENS_CHECKLIST } from "@/lib/checklist";
import { FormVisita } from "./FormVisita";

export default async function NovaVisita() {
  await exigirPerfil(["admin", "operador"]);
  const [unidades, maquinas] = await Promise.all([
    consultar("select id, nome from public.unidades where ativa order by nome"),
    consultar("select id, unidade_id, codigo, ciclos_atuais from public.maquinas where ativa order by codigo"),
  ]);
  return (
    <>
      <h1>Registrar visita</h1>
      <p className="sub">Preencha no local. Leva cerca de um minuto.</p>
      <FormVisita unidades={unidades} maquinas={maquinas} itens={[...ITENS_CHECKLIST]} />
    </>
  );
}
