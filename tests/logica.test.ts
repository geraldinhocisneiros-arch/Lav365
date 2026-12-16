import { test } from "node:test";
import assert from "node:assert/strict";
import { situacaoPlano } from "../src/lib/manutencao.ts";
import { resumir } from "../src/lib/financeiro.ts";
import { numero, intervaloDoMes, diasEntre } from "../src/lib/format.ts";

test("manutenção: vence por dias", () => {
  const s = situacaoPlano({ a_cada_dias: 30, a_cada_ciclos: null, ultima_em: "2026-11-01", ultima_ciclos: 0 }, 0, "2026-12-16");
  assert.equal(s.estado, "vencida");
  assert.equal(s.diasRestantes, -15);
});

test("manutenção: vence por ciclos mesmo com data em dia", () => {
  const s = situacaoPlano({ a_cada_dias: 90, a_cada_ciclos: 500, ultima_em: "2026-12-01", ultima_ciclos: 100 }, 610, "2026-12-16");
  assert.equal(s.estado, "vencida");
  assert.equal(s.ciclosRestantes, -10);
});

test("manutenção: próxima e em dia", () => {
  const base = { a_cada_dias: 30, a_cada_ciclos: null, ultima_ciclos: 0 };
  assert.equal(situacaoPlano({ ...base, ultima_em: "2026-11-20" }, 0, "2026-12-16").estado, "proxima");
  assert.equal(situacaoPlano({ ...base, ultima_em: "2026-12-10" }, 0, "2026-12-16").estado, "em_dia");
});

test("financeiro: soma em centavos sem erro de ponto flutuante", () => {
  const r = resumir(
    [
      { tipo: "receber", valor: "0.10", pago_em: "2026-12-01", vencimento: "2026-12-01", unidade_id: null },
      { tipo: "receber", valor: "0.20", pago_em: null, vencimento: "2026-12-20", unidade_id: null },
      { tipo: "pagar", valor: 50, pago_em: null, vencimento: "2026-12-10", unidade_id: null },
      { tipo: "pagar", valor: 10, pago_em: "2026-12-05", vencimento: "2026-12-05", unidade_id: null },
    ],
    "2026-12-16",
  );
  assert.equal(r.receber, 0.3);
  assert.equal(r.recebido, 0.1);
  assert.equal(r.pagar, 60);
  assert.equal(r.vencidoPagar, 50);
  assert.equal(r.saldoPrevisto, -59.7);
  assert.equal(r.saldoRealizado, -9.9);
});

test("numero: formatos brasileiros", () => {
  assert.equal(numero("1.234,56"), 1234.56);
  assert.equal(numero("R$ 89,90"), 89.9);
  assert.equal(numero("12.5"), 12.5);
  assert.equal(numero(""), null);
  assert.equal(numero("abc"), null);
});

test("datas", () => {
  assert.deepEqual(intervaloDoMes("2026-02"), { inicio: "2026-02-01", fim: "2026-02-28" });
  assert.equal(diasEntre("2026-12-01", "2026-12-16"), 15);
});
