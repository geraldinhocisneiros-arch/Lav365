"use client";
import { useEffect, useState } from "react";
import { equilibrioBrinde, equilibrioDesconto } from "@/lib/campanhas";
import { numero } from "@/lib/format";

const CHAVE = "lav365-calculadora-oferta";
type Campos = { preco: string; custo: string; desconto: string; brinde: string };
const VAZIO: Campos = { preco: "", custo: "", desconto: "10", brinde: "" };
const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pct = (n: number) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

export function CalculadoraOferta() {
  const [c, setC] = useState<Campos>(VAZIO);
  useEffect(() => {
    try {
      const salvo = localStorage.getItem(CHAVE);
      if (salvo) setC({ ...VAZIO, ...JSON.parse(salvo) });
    } catch {}
  }, []);
  function mudar(campo: keyof Campos, valor: string) {
    const novo = { ...c, [campo]: valor };
    setC(novo);
    try { localStorage.setItem(CHAVE, JSON.stringify(novo)); } catch {}
  }

  const preco = numero(c.preco), custo = numero(c.custo), desc = numero(c.desconto), brinde = numero(c.brinde);
  const d = preco != null && custo != null && desc != null ? equilibrioDesconto(preco, custo, desc) : null;
  const b = preco != null && custo != null && brinde != null ? equilibrioBrinde(preco, custo, brinde) : null;

  return (
    <div className="card">
      <h2>Calculadora de oferta</h2>
      <p className="pequeno">
        Digite os números de <strong>um ciclo</strong> (uma lavagem ou uma secagem). Fica salvo neste aparelho.
        Brinde custa só o custo variável dele; desconto tira dinheiro do preço. É por isso que a conta é diferente.
      </p>
      <div className="linha" style={{ display: "flex", flexWrap: "wrap", gap: ".6rem" }}>
        <label>Preço do ciclo (R$)<input inputMode="decimal" value={c.preco} onChange={(e) => mudar("preco", e.target.value)} placeholder="a preencher" style={{ width: 130 }} /></label>
        <label>Custo variável do ciclo (R$)<input inputMode="decimal" value={c.custo} onChange={(e) => mudar("custo", e.target.value)} placeholder="gás/energia + água + sabão" style={{ width: 190 }} /></label>
        <label>Desconto (%)<input inputMode="decimal" value={c.desconto} onChange={(e) => mudar("desconto", e.target.value)} style={{ width: 90 }} /></label>
        <label>Custo do brinde (R$)<input inputMode="decimal" value={c.brinde} onChange={(e) => mudar("brinde", e.target.value)} placeholder="ex.: custo de uma secagem" style={{ width: 190 }} /></label>
      </div>

      {preco == null || custo == null ? (
        <p className="vazio">Preencha preço e custo do ciclo para ver as contas.</p>
      ) : preco <= custo ? (
        <p className="vazio">O custo está igual ou acima do preço: antes de qualquer oferta, esse ciclo já não dá lucro.</p>
      ) : (
        <>
          <p>Lucro por ciclo hoje: <strong>{brl(preco - custo)}</strong> ({pct(((preco - custo) / preco) * 100)} do preço)</p>
          {d && (
            <p>
              <strong>Desconto de {pct(desc!)}:</strong> o lucro por ciclo cai para {brl(d.margemComDesconto)}.{" "}
              {d.aumentoVolumePct == null
                ? "Esse desconto zera a margem: não há volume que compense."
                : <>Para não perder dinheiro, o desconto precisa trazer <strong>+{pct(d.aumentoVolumePct)} de ciclos</strong> que não aconteceriam sem ele. Se o cliente já viria, é prejuízo.</>}
            </p>
          )}
          {b != null && (
            <p>
              <strong>Brinde de {brl(brinde!)}:</strong> cada uso custa isso. Só se paga se pelo menos <strong>{pct(b)}</strong> dos usos
              forem de clientes que não voltariam sem a oferta.{b > 100 ? " Acima de 100%: o brinde custa mais do que o lucro do ciclo." : ""}
            </p>
          )}
        </>
      )}
    </div>
  );
}
