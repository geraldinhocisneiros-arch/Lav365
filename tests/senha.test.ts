import { test } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { hashSenha, normalizarEmail, novoToken, problemaNaSenha, sha256Hex, verificarSenha } from "../src/lib/senha.ts";

test("senha: o hash confere com a senha certa e recusa a errada", async () => {
  const hash = await hashSenha("uma-senha-boa-123");
  assert.match(hash, /^\$2[aby]\$10\$/);
  assert.ok(!hash.includes("uma-senha-boa"));
  assert.equal(await verificarSenha("uma-senha-boa-123", hash), true);
  assert.equal(await verificarSenha("uma-senha-boa-124", hash), false);
});

test("senha: hash vindo do Supabase ($2a$, custo 10) continua valendo", async () => {
  const doSupabase = bcrypt.hashSync("senha-antiga", 10).replace("$2b$", "$2a$");
  assert.equal(await verificarSenha("senha-antiga", doSupabase), true);
  assert.equal(await verificarSenha("outra", doSupabase), false);
});

test("senha: sem hash (usuário inexistente ou sem senha) nunca confere, nem com senha vazia", async () => {
  assert.equal(await verificarSenha("qualquer", null), false);
  assert.equal(await verificarSenha("", undefined), false);
  assert.equal(await verificarSenha("qualquer", "isto-nao-e-um-hash"), false);
});

test("senha: regras da senha nova (8 caracteres, máximo de 72 bytes do bcrypt)", () => {
  assert.match(problemaNaSenha("curta") ?? "", /pelo menos 8/);
  assert.equal(problemaNaSenha("oito-chars"), null);
  assert.equal(problemaNaSenha("a".repeat(72)), null);
  assert.match(problemaNaSenha("a".repeat(73)) ?? "", /longa demais/);
  // 40 letras acentuadas = 80 bytes: passam de 72 bytes mesmo com menos de 72 caracteres
  assert.match(problemaNaSenha("é".repeat(40)) ?? "", /longa demais/);
});

test("sessão: token tem 256 bits, é único e seguro para cookie; o banco guarda só o SHA-256", async () => {
  const a = novoToken();
  const b = novoToken();
  assert.notEqual(a, b);
  assert.match(a, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(await sha256Hex("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});

test("e-mail: normaliza caixa e espaços", () => {
  assert.equal(normalizarEmail("  Fulano@Exemplo.COM "), "fulano@exemplo.com");
});
