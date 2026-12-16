import { diasEntre } from "./format.ts";

export type Plano = {
  a_cada_dias: number | null;
  a_cada_ciclos: number | null;
  ultima_em: string;
  ultima_ciclos: number;
};

export type SituacaoPlano = {
  estado: "vencida" | "proxima" | "em_dia";
  diasRestantes: number | null;
  ciclosRestantes: number | null;
};

const JANELA_DIAS = 7;
const JANELA_CICLOS = 50;

export function situacaoPlano(plano: Plano, ciclosAtuais: number, hoje: string): SituacaoPlano {
  const diasRestantes =
    plano.a_cada_dias != null ? plano.a_cada_dias - diasEntre(plano.ultima_em, hoje) : null;
  const ciclosRestantes =
    plano.a_cada_ciclos != null ? plano.a_cada_ciclos - (ciclosAtuais - plano.ultima_ciclos) : null;

  const vencida =
    (diasRestantes != null && diasRestantes <= 0) || (ciclosRestantes != null && ciclosRestantes <= 0);
  const proxima =
    (diasRestantes != null && diasRestantes <= JANELA_DIAS) ||
    (ciclosRestantes != null && ciclosRestantes <= JANELA_CICLOS);

  return { estado: vencida ? "vencida" : proxima ? "proxima" : "em_dia", diasRestantes, ciclosRestantes };
}
