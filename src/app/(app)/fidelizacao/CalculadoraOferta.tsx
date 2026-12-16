"use client";
import Link from "next/link";
import { useState } from "react";
import { equilibrioBrinde, equilibrioDesconto } from "@/lib/campanhas";
import { numero } from "@/lib/format";
import type { Parametros } from "@/lib/parametros";

const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pct = (n: number) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
const txt = (n: number | null) => (n == null ? "" : String(n).replace(".", ","));

export function CalculadoraOferta({ parametros, admin }: { parametros: Parametros; admin: boolean }) {
  const [servico, setServico] = useState<"lavagem" | "secagem">("lavagem");
  const [desconto, setDesconto] = useState("10");
  const [brindeTxt, setBrindeTxt] = useState<string | null>(null); // null = usar o custo da secagem das configurações

  const preco = parametros[`preco_${servico}`];
  const custo = parametros[`custo_${servico}`];
  const brindeBase = brindeTxt ?? txt(parametros.custo_secagem);
  const desc = numero(desconto);
  const brinde = numero(brindeBase);
  const completo = preco != null && custo != null;
  const d = completo && desc != null ? equilibrioDesconto(preco, custo, desc) : null;
  const b = completo && brinde != null ? equilibrioBrinde(preco, custo, brinde) : null;

  return (
    <div className="card">
      <h2>Calculadora de oferta</h2>
      <p className="pequeno">
        Usa os preços e custos da tela Configurações. Brinde custa só o custo variável dele; desconto tira dinheiro do preço. Por isso a conta é diferente.
      </p>
      <div className="linha" style={{ display: "flex", flexWrap: "wrap", gap: ".6rem" }}>
        <label>Serviço
          <select value={servico} onChange={(e) => setServico(e.target.value as "lavagem" | "secagem")}><option value="lavagem">lavagem</option><option value="secagem">secagem</option></select>
        </label>
        <label>Desconto (%)<input inputMode="decimal" value={desconto} onChange={(e) => setDesconto(e.target.value)} style={{ width: 90 }} /></label>
        <label>Custo do brinde (R$)<input inputMode="decimal" value={brindeBase} onChange={(e) => setBrindeTxt(e.target.value)} placeholder="ex.: custo de uma secagem" style={{ width: 190 }} /></label>
      </div>

      {!completo ? (
        <p className="vazio">
          Falta o preço e o custo de {servico} para fazer a conta.{" "}
          {admin ? <Link href="/configuracoes">Preencher em Configurações →</Link> : "Peça a um administrador para preencher em Configurações."}
        </p>
      ) : preco <= custo ? (
        <p className="vazio">O custo está igual ou acima do preço: antes de qualquer oferta, esse ciclo já não dá lucro.</p>
      ) : (
        <>
          <p>Lucro por ciclo de {servico} hoje: <strong>{brl(preco - custo)}</strong> ({pct(((preco - custo) / preco) * 100)} do preço)</p>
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
