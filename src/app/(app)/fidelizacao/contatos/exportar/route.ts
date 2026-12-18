import { exigirPerfil } from "@/lib/auth";
import { consultar } from "@/lib/db";
import { linhaCsv } from "@/lib/csv";

export async function GET() {
  await exigirPerfil(["admin", "socio"]);
  const data = await consultar(
    `select c.nome, c.whatsapp, c.origem, c.criado_em,
            case when u.id is null then null else jsonb_build_object('nome', u.nome) end as unidades
       from public.contatos c
       left join public.unidades u on u.id = c.unidade_id
      where c.descadastrado_em is null
      order by c.criado_em`,
  );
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
