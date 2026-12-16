import { test } from "node:test";
import assert from "node:assert/strict";
import {
  proximoStatus, finalizada, normalizarTelefone, localParaISO, isoParaLocal,
  coletaAtrasada, entregaAtrasada, linkMapa, linkWhatsapp,
} from "../src/lib/delivery.ts";
import { variacao, ganhoLiquido } from "../src/lib/campanhas.ts";
import { celulaCsv, linhaCsv } from "../src/lib/csv.ts";

test("delivery: fluxo de status", () => {
  assert.equal(proximoStatus("agendada"), "coletada");
  assert.equal(proximoStatus("em_entrega"), "entregue");
  assert.equal(proximoStatus("entregue"), null);
  assert.equal(proximoStatus("cancelada"), null);
  assert.ok(finalizada("entregue") && finalizada("cancelada") && !finalizada("lavando"));
});

test("telefone: formatos brasileiros", () => {
  assert.equal(normalizarTelefone("(81) 99999-8888"), "5581999998888");
  assert.equal(normalizarTelefone("081 3333-4444"), "558133334444");
  assert.equal(normalizarTelefone("+55 81 99999-8888"), "5581999998888");
  assert.equal(normalizarTelefone("5581999998888"), "5581999998888");
  assert.equal(normalizarTelefone("999-8888"), null);
  assert.equal(normalizarTelefone(""), null);
  assert.equal(normalizarTelefone(null), null);
  assert.equal(normalizarTelefone("abc"), null);
});

test("data local de Recife <-> ISO", () => {
  assert.equal(localParaISO("2026-12-17T14:30"), "2026-12-17T14:30:00-03:00");
  assert.equal(Date.parse(localParaISO("2026-12-17T14:30")!), Date.parse("2026-12-17T17:30:00Z"));
  assert.equal(localParaISO("17/12/2026"), null);
  assert.equal(localParaISO("2026-13-45T99:99"), null);
  assert.equal(isoParaLocal("2026-12-17T17:30:00+00:00"), "2026-12-17T14:30");
  assert.equal(isoParaLocal(null), "");
});

test("delivery: atrasos", () => {
  const agora = new Date("2026-12-17T12:00:00Z");
  assert.equal(coletaAtrasada({ status: "agendada", coleta_prevista: "2026-12-17T10:00:00Z", entrega_prevista: null }, agora), true);
  assert.equal(coletaAtrasada({ status: "coletada", coleta_prevista: "2026-12-17T10:00:00Z", entrega_prevista: null }, agora), false);
  assert.equal(entregaAtrasada({ status: "lavando", coleta_prevista: "2026-12-16T10:00:00Z", entrega_prevista: "2026-12-17T11:00:00Z" }, agora), true);
  assert.equal(entregaAtrasada({ status: "entregue", coleta_prevista: "2026-12-16T10:00:00Z", entrega_prevista: "2026-12-17T11:00:00Z" }, agora), false);
  assert.equal(entregaAtrasada({ status: "lavando", coleta_prevista: "2026-12-16T10:00:00Z", entrega_prevista: null }, agora), false);
});

test("links", () => {
  assert.equal(linkWhatsapp("5581999998888"), "https://wa.me/5581999998888");
  assert.ok(linkMapa("Rua A, 10", "Boa Viagem").includes("Rua%20A%2C%2010%2C%20Boa%20Viagem"));
});

test("campanhas: variação e ganho líquido", () => {
  assert.deepEqual(variacao(1000, 1300), { absoluta: 300, percentual: 30 });
  assert.equal(variacao(null, 1300), null);
  assert.equal(variacao(0, 500)?.percentual, null);
  assert.equal(ganhoLiquido(1000, 1300, 120), 180);
  assert.equal(ganhoLiquido(1000, 1050, 120), -70);
  assert.equal(ganhoLiquido("0.10", "0.30", null), 0.2);
});

test("csv: escapa aspas e neutraliza fórmulas", () => {
  assert.equal(celulaCsv('Ana "A" Silva'), '"Ana ""A"" Silva"');
  assert.equal(celulaCsv("=1+1"), `"'=1+1"`);
  assert.equal(celulaCsv("+55 81"), `"'+55 81"`);
  assert.equal(celulaCsv("@cmd"), `"'@cmd"`);
  assert.equal(celulaCsv(null), '""');
  assert.equal(linhaCsv(["a", "b,c"]), '"a","b,c"');
});

test("oferta: desconto e brinde", async () => {
  const { equilibrioDesconto, equilibrioBrinde } = await import("../src/lib/campanhas.ts");
  // preço 20, custo 8 → margem 12 (60%); 10% de desconto → margem 10; precisa de +20% de volume
  const e = equilibrioDesconto(20, 8, 10)!;
  assert.equal(e.margem, 12);
  assert.equal(Math.round(e.margemPct), 60);
  assert.equal(e.margemComDesconto, 10);
  assert.equal(Math.round(e.aumentoVolumePct! * 10) / 10, 20);
  assert.equal(Math.round(equilibrioDesconto(20, 8, 20)!.aumentoVolumePct!), 50);
  assert.equal(Math.round(equilibrioDesconto(20, 8, 40)!.aumentoVolumePct!), 200);
  assert.equal(equilibrioDesconto(20, 8, 60)!.aumentoVolumePct, null); // zera a margem
  assert.equal(equilibrioDesconto(0, 8, 10), null);
  assert.equal(equilibrioBrinde(20, 8, 3), 25); // brinde de R$ 3 sobre margem de R$ 12
  assert.equal(equilibrioBrinde(8, 8, 3), null);
});
