import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirPerfil } from "@/lib/auth";
import { consultar, uma } from "@/lib/db";
import { urlFoto } from "@/lib/fotos";
import { Aviso } from "@/components/Aviso";
import { brl, dataHoraBR } from "@/lib/format";
import {
  ROTULO_STATUS, coletaAtrasada, entregaAtrasada, finalizada, isoParaLocal, linkMapa, linkWhatsapp, proximoStatus, rotuloAcao,
  type StatusEntrega,
} from "@/lib/delivery";
import { FotosEntrega } from "./FotosEntrega";
import { apagarFotoEntrega, atualizarCliente, atualizarEntrega, excluirEntrega, mudarStatus } from "../actions";

export default async function DetalheEntrega({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { perfil } = await exigirPerfil();
  const podeEscrever = perfil.papel !== "socio";
  const admin = perfil.papel === "admin";

  const [e, eventos, fotos] = await Promise.all([
    uma(
      `select e.*,
              case when u.id is null then null else jsonb_build_object('nome', u.nome) end as unidades,
              to_jsonb(c) as delivery_clientes
         from public.entregas e
         join public.delivery_clientes c on c.id = e.cliente_id
         left join public.unidades u on u.id = e.unidade_id
        where e.id = $1`,
      [id],
    ),
    consultar(
      `select ev.id, ev.status, ev.observacao, ev.criado_em, jsonb_build_object('nome', p.nome, 'email', p.email) as perfis
         from public.entrega_eventos ev
         join public.perfis p on p.id = ev.usuario_id
        where ev.entrega_id = $1
        order by ev.criado_em`,
      [id],
    ),
    consultar("select id, caminho, momento from public.entrega_fotos where entrega_id = $1 order by criado_em", [id]),
  ]);
  if (!e) notFound();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const x = e as any;
  const c = x.delivery_clientes;
  // as fotos ficam no R2 e são servidas pela rota /api/fotos, que exige login
  const urlDe = new Map(fotos.map((f) => [f.caminho, urlFoto("entregas", f.caminho)]));
  const proximo = proximoStatus(x.status);
  const aberta = !finalizada(x.status);
  const agora = new Date();
  const atraso = coletaAtrasada(x, agora) ? "coleta atrasada" : entregaAtrasada(x, agora) ? "entrega atrasada" : null;
  const total = Number(x.valor) + Number(x.taxa_entrega);

  return (
    <>
      <p><Link href="/delivery">← Delivery</Link></p>
      <h1>{c.nome}</h1>
      <p className="sub">
        <span className={`badge ${x.status === "entregue" ? "ok" : x.status === "cancelada" ? "erro" : "aviso"}`}>{ROTULO_STATUS[x.status as StatusEntrega]}</span>{" "}
        {atraso && <span className="badge erro">{atraso}</span>}{" "}
        {x.servico}{x.unidades?.nome ? ` · lavando em ${x.unidades.nome}` : ""}
      </p>
      <Aviso ok={sp.ok} erro={sp.erro} />

      <div className="card">
        <h2>Contato e endereço</h2>
        <p style={{ margin: ".2rem 0" }}>
          <a href={linkWhatsapp(c.telefone)} target="_blank" rel="noreferrer">WhatsApp {c.telefone}</a>
        </p>
        <p style={{ margin: ".2rem 0" }}>
          <a href={linkMapa(c.endereco, c.bairro)} target="_blank" rel="noreferrer">{c.endereco}{c.bairro ? ` · ${c.bairro}` : ""}</a>
          {c.complemento ? ` · ${c.complemento}` : ""}
        </p>
        {c.referencia && <p className="pequeno" style={{ margin: ".2rem 0" }}>Referência: {c.referencia}</p>}
        <p className="pequeno" style={{ margin: ".2rem 0" }}>
          Coleta prevista: {dataHoraBR(x.coleta_prevista)}
          {x.entrega_prevista ? ` · entrega prevista: ${dataHoraBR(x.entrega_prevista)}` : ""}
          {x.coletado_em ? ` · coletada em ${dataHoraBR(x.coletado_em)}` : ""}
          {x.entregue_em ? ` · entregue em ${dataHoraBR(x.entregue_em)}` : ""}
        </p>
        {x.observacoes && <p style={{ margin: ".4rem 0" }}>Obs.: {x.observacoes}</p>}
      </div>

      {podeEscrever && aberta && (
        <div className="card">
          <h2>Próximo passo</h2>
          <form action={mudarStatus} className="linha">
            <input type="hidden" name="id" value={x.id} />
            <input type="hidden" name="status" value={proximo ?? ""} />
            <label>Observação (opcional)<input name="obs" maxLength={300} style={{ width: 260 }} /></label>
            {proximo && <button type="submit">{rotuloAcao(proximo)}</button>}
          </form>
          <form action={mudarStatus} className="linha" style={{ marginTop: ".6rem" }}>
            <input type="hidden" name="id" value={x.id} />
            <input type="hidden" name="status" value="cancelada" />
            <label>Motivo do cancelamento<input name="obs" maxLength={300} style={{ width: 260 }} /></label>
            <button className="sec" type="submit">Cancelar pedido</button>
          </form>
        </div>
      )}

      <div className="card">
        <h2>Valores e pagamento</h2>
        <p style={{ margin: ".2rem 0" }}>
          Total: <strong>{brl(total)}</strong>{" "}
          <span className={`badge ${x.pago_em ? "ok" : "aviso"}`}>{x.pago_em ? `pago (${x.forma_pagamento ?? "—"})` : "a receber"}</span>
        </p>
        {podeEscrever ? (
          <form action={atualizarEntrega} className="linha" style={{ marginTop: ".5rem" }}>
            <input type="hidden" name="id" value={x.id} />
            <label>Serviço<input name="servico" defaultValue={x.servico} required minLength={3} /></label>
            <label>Peso (kg)<input name="peso_kg" inputMode="decimal" defaultValue={x.peso_kg ?? ""} style={{ width: 90 }} /></label>
            <label>Peças<input name="pecas" inputMode="numeric" defaultValue={x.pecas ?? ""} style={{ width: 80 }} /></label>
            <label>Valor (R$)<input name="valor" inputMode="decimal" defaultValue={String(x.valor).replace(".", ",")} style={{ width: 110 }} /></label>
            <label>Taxa de entrega (R$)<input name="taxa_entrega" inputMode="decimal" defaultValue={String(x.taxa_entrega).replace(".", ",")} style={{ width: 130 }} /></label>
            <label>Forma de pagamento
              <select name="forma_pagamento" defaultValue={x.forma_pagamento ?? ""}><option value="">—</option><option value="pix">Pix</option><option value="dinheiro">dinheiro</option><option value="cartao">cartão</option></select>
            </label>
            <label>Pago em<input name="pago_em" type="date" defaultValue={x.pago_em ?? ""} /></label>
            <label>Entrega prevista<input name="entrega_prevista" type="datetime-local" defaultValue={isoParaLocal(x.entrega_prevista)} /></label>
            <label style={{ flex: "1 1 100%" }}>Observações<textarea name="observacoes" defaultValue={x.observacoes ?? ""} /></label>
            <button type="submit">Salvar</button>
          </form>
        ) : (
          <p className="pequeno">{x.peso_kg ? `${x.peso_kg} kg` : ""} {x.pecas ? `· ${x.pecas} peças` : ""}</p>
        )}
      </div>

      <div className="card">
        <h2>Fotos</h2>
        {(fotos ?? []).length === 0 && <p className="vazio">Sem fotos. Fotografe a roupa na coleta e na entrega: protege você numa reclamação.</p>}
        <div className="fotos">
          {(fotos ?? []).map((f) => (
            <div key={f.id}>
              {urlDe.get(f.caminho) && (
                <a href={urlDe.get(f.caminho)!} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={urlDe.get(f.caminho)!} alt={`Foto (${f.momento})`} />
                </a>
              )}
              <div className="pequeno">{f.momento}</div>
              {admin && (
                <form action={apagarFotoEntrega}>
                  <input type="hidden" name="id" value={f.id} /><input type="hidden" name="entrega" value={x.id} />
                  <button className="sec" type="submit">Apagar</button>
                </form>
              )}
            </div>
          ))}
        </div>
        {podeEscrever && <FotosEntrega entregaId={x.id} />}
      </div>

      <div className="card">
        <h2>Histórico</h2>
        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
        {((eventos ?? []) as any[]).map((ev) => (
          <div key={ev.id} className="pequeno" style={{ padding: ".25rem 0" }}>
            {dataHoraBR(ev.criado_em)} · <strong>{ROTULO_STATUS[ev.status as StatusEntrega] ?? ev.status}</strong>
            {ev.observacao ? ` — ${ev.observacao}` : ""} · {ev.perfis?.nome || ev.perfis?.email || "—"}
          </div>
        ))}
      </div>

      {podeEscrever && (
        <div className="card">
          <h2>Dados do cliente</h2>
          <form action={atualizarCliente} className="linha">
            <input type="hidden" name="id" value={c.id} /><input type="hidden" name="volta" value={`/delivery/${x.id}`} />
            <label>Nome<input name="nome" defaultValue={c.nome} required minLength={2} /></label>
            <label style={{ flex: "1 1 280px" }}>Endereço<input name="endereco" defaultValue={c.endereco} required minLength={5} /></label>
            <label>Bairro<input name="bairro" defaultValue={c.bairro ?? ""} /></label>
            <label>Complemento<input name="complemento" defaultValue={c.complemento ?? ""} /></label>
            <label>Referência<input name="referencia" defaultValue={c.referencia ?? ""} /></label>
            <button className="sec" type="submit">Salvar cliente</button>
          </form>
        </div>
      )}

      {admin && (
        <form action={excluirEntrega}>
          <input type="hidden" name="id" value={x.id} />
          <button className="sec" type="submit">Excluir este pedido (apaga fotos e histórico)</button>
        </form>
      )}
    </>
  );
}
