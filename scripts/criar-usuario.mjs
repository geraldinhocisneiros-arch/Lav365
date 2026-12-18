// Cria um usuário (ou redefine a senha se o e-mail já existir). Serve para o primeiro admin
// e para quem esquecer a senha. A senha NÃO vai na linha de comando (ficaria no histórico do terminal):
// é pedida aqui, ou lida da variável SENHA.
//
//   npm run db:usuario -- gerente@exemplo.com "Nome Sobrenome" admin
import { createInterface } from "node:readline";
import bcrypt from "bcryptjs";
import pg from "pg";

const [email, nome, papel = "operador"] = process.argv.slice(2);
if (!email || !nome || !["admin", "operador", "socio"].includes(papel)) {
  console.error('Uso: node scripts/criar-usuario.mjs <email> "<nome>" [admin|operador|socio]');
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("Defina DATABASE_URL (connection string do Neon) no ambiente ou em .env.local.");
  process.exit(1);
}

function pedirSenha() {
  if (process.env.SENHA) return Promise.resolve(process.env.SENHA);
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const escrever = rl._writeToOutput;
    rl.question("Senha (mín. 8 caracteres, não aparece na tela): ", (s) => {
      rl._writeToOutput = escrever;
      rl.close();
      process.stdout.write("\n");
      resolve(s);
    });
    rl._writeToOutput = (t) => {
      if (t.startsWith("Senha")) escrever.call(rl, t); // mostra só a pergunta, esconde o que é digitado
    };
  });
}

const senha = await pedirSenha();
if (senha.length < 8 || Buffer.byteLength(senha) > 72) {
  console.error("A senha precisa ter de 8 a 72 caracteres.");
  process.exit(1);
}
const hash = await bcrypt.hash(senha, 10);

const cliente = new pg.Client({ connectionString: process.env.DATABASE_URL });
await cliente.connect();
try {
  const r = await cliente.query(
    `insert into public.perfis (email, nome, papel, ativo, senha_hash, senha_alterada_em)
     values (lower($1), $2, $3, true, $4, now())
     on conflict (lower(email)) do update
       set senha_hash = excluded.senha_hash, senha_alterada_em = now(), ativo = true
     returning id, (xmax = 0) as criado`,
    [email.trim(), nome, papel, hash],
  );
  await cliente.query("delete from public.sessoes where usuario_id = $1", [r.rows[0].id]); // derruba logins antigos
  console.log(r.rows[0].criado ? `Usuário criado: ${email} (${papel}).` : `Senha redefinida e acesso reativado: ${email} (papel mantido).`);
} catch (e) {
  console.error("FALHOU:", e.message);
  process.exitCode = 1;
} finally {
  await cliente.end();
}
