import { cache } from "react";
import { redirect } from "next/navigation";
import { criarClienteServidor } from "@/lib/supabase/server";

export type Papel = "admin" | "operador" | "socio";
export type Perfil = { id: string; nome: string; email: string | null; papel: Papel; ativo: boolean };

const carregar = cache(async () => {
  const supabase = await criarClienteServidor();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, perfil: null as Perfil | null };
  const { data } = await supabase
    .from("perfis")
    .select("id,nome,email,papel,ativo")
    .eq("id", user.id)
    .maybeSingle();
  return { supabase, perfil: (data as Perfil | null) ?? null };
});

/** Exige login e perfil ativo; opcionalmente restringe por papel. */
export async function exigirPerfil(papeis?: Papel[]) {
  const { supabase, perfil } = await carregar();
  if (!perfil) redirect("/login");
  if (!perfil.ativo) redirect("/aguardando");
  if (papeis && !papeis.includes(perfil.papel)) redirect("/?erro=Sem+permiss%C3%A3o+para+essa+%C3%A1rea");
  return { supabase, perfil };
}

export async function perfilSemExigirAtivo() {
  return carregar();
}
