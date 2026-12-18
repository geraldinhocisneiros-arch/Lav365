import Link from "next/link";
import { exigirPerfil } from "@/lib/auth";
import { consultar, uma } from "@/lib/db";
import { Aviso } from "@/components/Aviso";
import { isoParaLocal } from "@/lib/delivery";
import { criarEntrega } from "../actions";

export default async function NovoPedido({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string; cliente?: string }> }) {
  const sp = await searchParams;
  await exigirPerfil(["admin", "operador"]);
  const [unidades, c] = await Promise.all([
    consultar("select id, nome from public.unidades where ativa order by nome"),
    sp.cliente && /^[0-9a-f-]{36}$/.test(sp.cliente)
      ? uma("select * from public.delivery_clientes where id = $1", [sp.cliente])
      : Promise.resolve(null),
  ]);
  const amanha = isoParaLocal(new Date(Date.now() + 24 * 3600_000).toISOString()).slice(0, 11) + "09:00";

  return (
    <>
      <p><Link href="/delivery">← Delivery</Link></p>
      <h1>Novo pedido</h1>
      <p className="sub">Se o telefone já existir, o cliente é reaproveitado e o endereço é atualizado.</p>
      <Aviso ok={sp.ok} erro={sp.erro} />
      <form action={criarEntrega}>
        <div className="card">
          <h2>Cliente</h2>
          <div className="linha" style={{ display: "flex", flexWrap: "wrap", gap: ".6rem" }}>
            <label>Nome<input name="nome" required minLength={2} defaultValue={c?.nome ?? ""} /></label>
            <label>WhatsApp com DDD<input name="telefone" type="tel" required defaultValue={c?.telefone ?? ""} placeholder="(81) 99999-8888" /></label>
            <label style={{ flex: "1 1 100%" }}>Endereço<input name="endereco" required minLength={5} defaultValue={c?.endereco ?? ""} /></label>
            <label>Bairro<input name="bairro" defaultValue={c?.bairro ?? ""} /></label>
            <label>Complemento<input name="complemento" defaultValue={c?.complemento ?? ""} /></label>
            <label>Ponto de referência<input name="referencia" defaultValue={c?.referencia ?? ""} /></label>
          </div>
        </div>
        <div className="card">
          <h2>Pedido</h2>
          <div className="linha" style={{ display: "flex", flexWrap: "wrap", gap: ".6rem" }}>
            <label>Serviço<input name="servico" defaultValue="lavar e secar" required minLength={3} /></label>
            <label>Unidade que vai lavar
              <select name="unidade_id" defaultValue=""><option value="">(definir depois)</option>{unidades.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}</select>
            </label>
            <label>Coleta prevista<input name="coleta_prevista" type="datetime-local" required defaultValue={amanha} /></label>
            <label>Entrega prevista<input name="entrega_prevista" type="datetime-local" /></label>
            <label style={{ flex: "1 1 100%" }}>Observações<textarea name="observacoes" placeholder="ex.: tem um edredom grande; ligar antes de chegar" /></label>
          </div>
          <p><button type="submit">Agendar</button></p>
        </div>
      </form>
    </>
  );
}
