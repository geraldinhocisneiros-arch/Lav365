import { exigirPerfil } from "@/lib/auth";
import { linhaCsv } from "@/lib/csv";

export async function GET() {
  const { supabase } = await exigirPerfil(["admin", "socio"]);
  const { data } = await supabase
    .from("contatos")
    .select("nome,whatsapp,origem,criado_em,unidades(nome)")
    .is("descadastrado_em", null)
    .order("criado_em");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const linhas = ((data ?? []) as any[]).map((c) =>
    linhaCsv([c.nome, c.whatsapp, c.unidades?.nome ?? "", c.origem, String(c.criado_em).slice(0, 10)]),
  );
  const corpo = "﻿" + [linhaCsv(["nome", "whatsapp", "unidade", "origem", "cadastro"]), ...linhas].join("\r\n");
  return new Response(corpo, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="contatos-lav365.csv"',
      "Cache-Control": "no-store",
    },
  });
}
