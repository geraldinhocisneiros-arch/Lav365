/**
 * Só para testes e desenvolvimento local. Faz o driver @neondatabase/serverless funcionar contra um
 * Postgres comum: intercepta o fetch que ele usaria para falar com o Neon (POST .../sql com o cabeçalho
 * Neon-Connection-String) e executa a consulta no banco indicado em LOCAL_PG_URL, devolvendo a resposta
 * no mesmo formato do Neon. O código do sistema não sabe da diferença. Nunca é usado em produção.
 *
 *   LOCAL_PG_URL=postgres://... node --require ./tests/helpers/neon-local.cjs ...
 */
const { Pool } = require("pg");

const pool = new Pool({ connectionString: process.env.LOCAL_PG_URL, max: 5 });
pool.on("error", () => {}); // conexão ociosa derrubada (ex.: banco recriado entre testes): o pool abre outra
const textoPuro = { getTypeParser: () => (v) => v };

function cabecalho(init, nome) {
  const h = init && init.headers;
  if (!h) return undefined;
  if (typeof h.get === "function") return h.get(nome) ?? undefined;
  const chave = Object.keys(h).find((k) => k.toLowerCase() === nome.toLowerCase());
  return chave ? h[chave] : undefined;
}

async function executar(cliente, { query, params }) {
  const r = await cliente.query({ text: query, values: params, rowMode: "array", types: textoPuro });
  return {
    command: r.command,
    rowCount: r.rowCount,
    rows: r.rows,
    fields: r.fields.map((f) => ({ name: f.name, dataTypeID: f.dataTypeID, tableID: 0, columnID: 0, dataTypeSize: -1, dataTypeModifier: -1, format: "text" })),
    rowAsArray: true,
  };
}

const json = (status, corpo) => new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json" } });

const fetchOriginal = globalThis.fetch;
globalThis.fetch = async function (input, init) {
  if (!cabecalho(init, "Neon-Connection-String")) return fetchOriginal(input, init);
  const corpo = JSON.parse(init.body);
  const cliente = await pool.connect();
  try {
    if (Array.isArray(corpo.queries)) {
      await cliente.query("begin");
      try {
        const results = [];
        for (const q of corpo.queries) results.push(await executar(cliente, q));
        await cliente.query("commit");
        return json(200, { results });
      } catch (e) {
        await cliente.query("rollback");
        throw e;
      }
    }
    return json(200, await executar(cliente, corpo));
  } catch (e) {
    const { message, severity, code, detail, hint, position, schema, table, column, dataType, constraint, where } = e;
    return json(400, { message, severity, code, detail, hint, position, schema, table, column, dataType, constraint, where });
  } finally {
    cliente.release();
  }
};
