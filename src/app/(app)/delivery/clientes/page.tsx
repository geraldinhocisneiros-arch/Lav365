import Link from "next/link";
import { exigirPerfil } from "@/lib/auth";
import { consultar } from "@/lib/db";
import { Aviso } from "@/components/Aviso";
import { brl } from "@/lib/format";
import { linkWhatsapp } from "@/lib/delivery";

export default async function ClientesDelivery({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const sp = await searchParams;
  const { perfil } = await exigirPerfil();
  const podeEscrever = perfil.papel !== "socio";
  const [clientes, entregas] = await Promise.all([
    consultar("select id, nome, telefone, endereco, bairro from public.delivery_clientes order by nome limit 500"),
    consultar("select cliente_id, valor, taxa_entrega, status from public.entregas where status <> 'cancelada' limit 5000"),
  ]);
  const resumo = new Map<string, { pedidos: number; total: number }>();
  for (const e of entregas ?? []) {
    const r = resumo.get(e.cliente_id) ?? { pedidos: 0, total: 0 };
    r.pedidos += 1;
    r.total += Number(e.valor) + Number(e.taxa_entrega);
    resumo.set(e.cliente_id, r);
  }
  const lista = (clientes ?? []).map((c) => ({ ...c, ...(resumo.get(c.id) ?? { pedidos: 0, total: 0 }) })).sort((a, b) => b.pedidos - a.pedidos || a.nome.localeCompare(b.nome));

  return (
    <>
      <p><Link href="/delivery">← Delivery</Link></p>
      <h1>Clientes do delivery</h1>
      <p className="sub">Quem mais pede aparece primeiro.</p>
      <Aviso ok={sp.ok} erro={sp.erro} />
      <div className="card">
        <div className="tabela-rolagem"><table>
          <thead><tr><th>Cliente</th><th>WhatsApp</th><th>Endereço</th><th className="num">Pedidos</th><th className="num">Total</th><th></th></tr></thead>
          <tbody>
            {lista.map((c) => (
              <tr key={c.id}>
                <td>{c.nome}</td>
                <td><a href={linkWhatsapp(c.telefone)} target="_blank" rel="noreferrer">{c.telefone}</a></td>
                <td>{c.endereco}{c.bairro ? ` · ${c.bairro}` : ""}</td>
                <td className="num">{c.pedidos}</td>
                <td className="num">{brl(c.total)}</td>
                <td>{podeEscrever && <Link href={`/delivery/novo?cliente=${c.id}`}>novo pedido</Link>}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
        {lista.length === 0 && <p className="vazio">Nenhum cliente ainda.</p>}
      </div>
    </>
  );
}
