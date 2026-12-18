import Link from "next/link";
import { headers } from "next/headers";
import qrcode from "qrcode-generator";
import { exigirPerfil } from "@/lib/auth";
import { consultar } from "@/lib/db";
import { Aviso } from "@/components/Aviso";
import { dataBR } from "@/lib/format";
import { linkWhatsapp } from "@/lib/delivery";
import { adicionarContato, descadastrarContato, excluirContato } from "../actions";

function qrSvg(url: string): string {
  const qr = qrcode(0, "M");
  qr.addData(url);
  qr.make();
  return qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
}

export default async function Contatos({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const sp = await searchParams;
  const { perfil } = await exigirPerfil(["admin", "socio"]);
  const admin = perfil.papel === "admin";
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const origem = `${proto}://${host}`;

  const [unidades, contatos] = await Promise.all([
    consultar("select id, nome from public.unidades where ativa order by nome"),
    consultar(
      `select c.id, c.nome, c.whatsapp, c.origem, c.criado_em, c.descadastrado_em,
              case when u.id is null then null else jsonb_build_object('nome', u.nome) end as unidades
         from public.contatos c
         left join public.unidades u on u.id = c.unidade_id
        order by c.criado_em desc
        limit 500`,
    ),
  ]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const lista = (contatos ?? []) as any[];
  const ativos = lista.filter((c) => !c.descadastrado_em).length;

  return (
    <>
      <p><Link href="/fidelizacao">← Fidelização</Link></p>
      <h1>Contatos e QR</h1>
      <p className="sub">Lista de WhatsApp de quem autorizou receber promoções. Imprima o QR da unidade e cole na parede.</p>
      <Aviso ok={sp.ok} erro={sp.erro} />

      <div className="card">
        <h2>QR de cadastro por unidade</h2>
        <p className="pequeno">Cada unidade tem o seu QR, assim você sabe de onde vêm os contatos.</p>
        <div className="grade">
          {(unidades ?? []).map((u) => {
            const url = `${origem}/cadastro?u=${u.id}`;
            return (
              <div key={u.id} style={{ textAlign: "center" }}>
                <strong>{u.nome}</strong>
                <div style={{ width: 180, margin: ".4rem auto" }} dangerouslySetInnerHTML={{ __html: qrSvg(url) }} />
                <a className="pequeno" href={url} target="_blank" rel="noreferrer">abrir página</a>
              </div>
            );
          })}
        </div>
      </div>

      <div className="card">
        <h2>Contatos ({ativos} ativos de {lista.length})</h2>
        <p><a className="botao" href="/fidelizacao/contatos/exportar">Baixar lista (CSV)</a></p>
        <div className="tabela-rolagem"><table>
          <thead><tr><th>Nome</th><th>WhatsApp</th><th>Unidade</th><th>Origem</th><th>Cadastro</th><th>Situação</th>{admin && <th></th>}</tr></thead>
          <tbody>
            {lista.map((c) => (
              <tr key={c.id}>
                <td>{c.nome}</td>
                <td><a href={linkWhatsapp(c.whatsapp)} target="_blank" rel="noreferrer">{c.whatsapp}</a></td>
                <td>{c.unidades?.nome ?? "—"}</td>
                <td>{c.origem}</td>
                <td>{dataBR(c.criado_em)}</td>
                <td><span className={`badge ${c.descadastrado_em ? "erro" : "ok"}`}>{c.descadastrado_em ? "saiu da lista" : "ativo"}</span></td>
                {admin && (
                  <td style={{ whiteSpace: "nowrap" }}>
                    <form action={descadastrarContato} style={{ display: "inline" }}>
                      <input type="hidden" name="id" value={c.id} />
                      {c.descadastrado_em && <input type="hidden" name="reativar" value="1" />}
                      <button className="sec" type="submit">{c.descadastrado_em ? "Reativar" : "Tirar da lista"}</button>
                    </form>{" "}
                    <form action={excluirContato} style={{ display: "inline" }}>
                      <input type="hidden" name="id" value={c.id} /><button className="sec" type="submit">Excluir</button>
                    </form>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table></div>
        {lista.length === 0 && <p className="vazio">Ninguém na lista ainda.</p>}
        <p className="pequeno">&quot;Tirar da lista&quot; mantém o registro (para você não mandar mensagem de novo). &quot;Excluir&quot; apaga de vez, como pede a LGPD quando o cliente solicita.</p>
      </div>

      {admin && (
        <div className="card">
          <h2>Adicionar contato manualmente</h2>
          <form action={adicionarContato} className="linha">
            <label>Nome<input name="nome" required minLength={2} /></label>
            <label>WhatsApp com DDD<input name="whatsapp" type="tel" required placeholder="(81) 99999-8888" /></label>
            <label>Unidade<select name="unidade_id" defaultValue=""><option value="">—</option>{(unidades ?? []).map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}</select></label>
            <label style={{ flexDirection: "row", alignItems: "center", gap: ".4rem", color: "var(--texto)" }}>
              <input type="checkbox" name="consentimento" required style={{ minHeight: 0 }} /> o cliente autorizou receber mensagens
            </label>
            <button type="submit">Adicionar</button>
          </form>
        </div>
      )}
    </>
  );
}
