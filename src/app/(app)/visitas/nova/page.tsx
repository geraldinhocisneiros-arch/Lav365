import { exigirPerfil } from "@/lib/auth";
import { ITENS_CHECKLIST } from "@/lib/checklist";
import { FormVisita } from "./FormVisita";

export default async function NovaVisita() {
  const { supabase } = await exigirPerfil(["admin", "operador"]);
  const [{ data: unidades }, { data: maquinas }] = await Promise.all([
    supabase.from("unidades").select("id,nome").eq("ativa", true).order("nome"),
    supabase.from("maquinas").select("id,unidade_id,codigo,ciclos_atuais").eq("ativa", true).order("codigo"),
  ]);
  return (
    <>
      <h1>Registrar visita</h1>
      <p className="sub">Preencha no local. Leva cerca de um minuto.</p>
      <FormVisita unidades={unidades ?? []} maquinas={maquinas ?? []} itens={[...ITENS_CHECKLIST]} />
    </>
  );
}
