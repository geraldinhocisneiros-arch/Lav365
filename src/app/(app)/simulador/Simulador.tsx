"use client";
import { useState } from "react";
import { brl } from "@/lib/format";

// Valores de EXEMPLO para a tela não começar vazia. Substitua pelos números reais da LAV365.
const inicial = {
  lavadoras: 3, secadoras: 3,
  precoLavadora: 15, precoSecadora: 12,
  ciclosDiaLavadora: 4, ciclosDiaSecadora: 4,
  custoLavadora: 18000, custoSecadora: 16000, obra: 40000,
  aluguel: 3500, energiaFixa: 600, outrosFixos: 800,
  custoVarCiclo: 2.5, taxaMaquineta: 2,
};
type Campos = typeof inicial;

const num = (v: string) => { const n = Number(v.replace(",", ".")); return Number.isFinite(n) && n >= 0 ? n : 0; };

export function Simulador() {
  const [c, setC] = useState<Campos>(inicial);
  const set = (k: keyof Campos) => (e: React.ChangeEvent<HTMLInputElement>) => setC({ ...c, [k]: num(e.target.value) });

  const ciclosMesL = c.lavadoras * c.ciclosDiaLavadora * 30;
  const ciclosMesS = c.secadoras * c.ciclosDiaSecadora * 30;
  const bruto = ciclosMesL * c.precoLavadora + ciclosMesS * c.precoSecadora;
  const taxa = bruto * (c.taxaMaquineta / 100);
  const variavel = (ciclosMesL + ciclosMesS) * c.custoVarCiclo;
  const fixos = c.aluguel + c.energiaFixa + c.outrosFixos;
  const resultado = bruto - taxa - variavel - fixos;
  const investimento = c.lavadoras * c.custoLavadora + c.secadoras * c.custoSecadora + c.obra;
  const payback = resultado > 0 ? investimento / resultado : null;

  const ciclos = ciclosMesL + ciclosMesS;
  const ticket = ciclos ? bruto / ciclos : 0;
  const margemCiclo = ticket * (1 - c.taxaMaquineta / 100) - c.custoVarCiclo;
  const equilibrio = margemCiclo > 0 ? Math.ceil(fixos / margemCiclo) : null;
  const ocupacao = ciclos && equilibrio ? equilibrio / ciclos : null;

  const campo = (k: keyof Campos, rotulo: string) => (
    <label key={k}>{rotulo}<input inputMode="decimal" defaultValue={inicial[k]} onChange={set(k)} /></label>
  );

  return (
    <>
      <div className="aviso-msg erro" style={{ background: "var(--aviso-bg)", color: "var(--aviso)", borderColor: "#f0c36d" }}>
        Os valores iniciais são apenas exemplos. Troque por preços, aluguel e custos reais antes de decidir qualquer coisa.
      </div>
      <div className="card"><h2>Equipamentos e uso</h2><div className="grade">
        {campo("lavadoras", "Nº de lavadoras")}{campo("secadoras", "Nº de secadoras")}
        {campo("precoLavadora", "Preço do ciclo — lavadora (R$)")}{campo("precoSecadora", "Preço do ciclo — secadora (R$)")}
        {campo("ciclosDiaLavadora", "Ciclos/dia por lavadora")}{campo("ciclosDiaSecadora", "Ciclos/dia por secadora")}
      </div></div>
      <div className="card"><h2>Investimento</h2><div className="grade">
        {campo("custoLavadora", "Custo por lavadora (R$)")}{campo("custoSecadora", "Custo por secadora (R$)")}{campo("obra", "Obra, instalação, totem, mobiliário (R$)")}
      </div></div>
      <div className="card"><h2>Custos mensais</h2><div className="grade">
        {campo("aluguel", "Aluguel (R$)")}{campo("energiaFixa", "Energia/água fixas (R$)")}{campo("outrosFixos", "Internet, limpeza, outros (R$)")}
        {campo("custoVarCiclo", "Custo variável por ciclo: insumo+energia+água (R$)")}{campo("taxaMaquineta", "Taxa da maquineta (%)")}
      </div></div>

      <div className="grade">
        <div className="kpi"><div className="rotulo">Investimento total</div><div className="valor">{brl(investimento)}</div></div>
        <div className="kpi"><div className="rotulo">Faturamento mensal</div><div className="valor">{brl(bruto)}</div></div>
        <div className={`kpi ${resultado < 0 ? "perigo" : ""}`}><div className="rotulo">Resultado mensal</div><div className="valor">{brl(resultado)}</div></div>
        <div className="kpi"><div className="rotulo">Retorno do investimento</div><div className="valor">{payback ? `${payback.toFixed(1)} meses` : "não se paga"}</div></div>
        <div className="kpi"><div className="rotulo">Ponto de equilíbrio</div><div className="valor">{equilibrio ? `${equilibrio} ciclos/mês` : "—"}</div><div className="pequeno">{ocupacao != null ? `${(ocupacao * 100).toFixed(0)}% do uso previsto` : ""}</div></div>
      </div>
    </>
  );
}
