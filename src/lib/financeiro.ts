export type Lancamento = {
  tipo: "pagar" | "receber";
  valor: number | string;
  pago_em: string | null;
  vencimento: string;
  unidade_id: string | null;
};

export type Resumo = {
  receber: number;
  recebido: number;
  pagar: number;
  pago: number;
  saldoPrevisto: number;
  saldoRealizado: number;
  vencidoPagar: number;
};

const centavos = (v: number | string) => Math.round(Number(v) * 100);

export function resumir(lista: Lancamento[], hoje: string): Resumo {
  let receber = 0, recebido = 0, pagar = 0, pago = 0, vencidoPagar = 0;
  for (const l of lista) {
    const c = centavos(l.valor);
    if (l.tipo === "receber") {
      receber += c;
      if (l.pago_em) recebido += c;
    } else {
      pagar += c;
      if (l.pago_em) pago += c;
      else if (l.vencimento < hoje) vencidoPagar += c;
    }
  }
  return {
    receber: receber / 100,
    recebido: recebido / 100,
    pagar: pagar / 100,
    pago: pago / 100,
    saldoPrevisto: (receber - pagar) / 100,
    saldoRealizado: (recebido - pago) / 100,
    vencidoPagar: vencidoPagar / 100,
  };
}
