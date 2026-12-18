import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_SESSAO } from "@/lib/cookie";
import { consultar, uma } from "@/lib/db";
import { hashSenha, normalizarEmail, novoToken, sha256Hex, verificarSenha } from "@/lib/senha";

export type Papel = "admin" | "operador" | "socio";
export type Perfil = { id: string; nome: string; email: string | null; papel: Papel; ativo: boolean };

const DURACAO_DIAS = 14;

// freio contra adivinhação de senha
const JANELA_MIN = 15;
const MAX_FALHAS_POR_EMAIL = 8;
const MAX_FALHAS_POR_IP = 40;

const emProducao = process.env.NODE_ENV === "production";

/** Perfil dono do cookie de sessão atual (válido e não expirado), ou null. */
const carregar = cache(async () => {
  const token = (await cookies()).get(COOKIE_SESSAO)?.value;
  if (!token) return { perfil: null as Perfil | null };
  const perfil = await uma<Perfil>(
    `select p.id, p.nome, p.email, p.papel, p.ativo
       from public.sessoes s
       join public.perfis p on p.id = s.usuario_id
      where s.token_hash = $1 and s.expira_em > now()`,
    [await sha256Hex(token)],
  );
  return { perfil };
});

/** Exige login e perfil ativo; opcionalmente restringe por papel. É a barreira de autorização do sistema. */
export async function exigirPerfil(papeis?: Papel[]) {
  const { perfil } = await carregar();
  if (!perfil) redirect("/login");
  if (!perfil.ativo) redirect("/aguardando");
  if (papeis && !papeis.includes(perfil.papel)) redirect("/?erro=Sem+permiss%C3%A3o+para+essa+%C3%A1rea");
  return { perfil };
}

export async function perfilSemExigirAtivo() {
  return carregar();
}

/** Sessão para a API de fotos: devolve o perfil ou null, sem redirecionar. */
export async function perfilDaSessao(papeis?: Papel[]): Promise<Perfil | null> {
  const { perfil } = await carregar();
  if (!perfil || !perfil.ativo) return null;
  if (papeis && !papeis.includes(perfil.papel)) return null;
  return perfil;
}

export type ResultadoLogin = { ok: true } | { ok: false; motivo: "credenciais" | "bloqueado" | "inativo" };

async function ipDaRequisicao(): Promise<string> {
  const h = await headers();
  return h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "desconhecido";
}

/** Confere e-mail e senha; se estiverem certos, cria a sessão (linha no banco + cookie HttpOnly). */
export async function iniciarSessao(emailBruto: string, senha: string): Promise<ResultadoLogin> {
  const email = normalizarEmail(emailBruto);
  const ip = await ipDaRequisicao();
  const chaveEmail = `email:${email}`;
  const chaveIp = `ip:${ip}`;

  const [falhas] = await consultar<{ email: number; ip: number }>(
    `select count(*) filter (where chave = $1) as email, count(*) filter (where chave = $2) as ip
       from public.tentativas_login
      where chave in ($1, $2) and criado_em > now() - make_interval(mins => $3)`,
    [chaveEmail, chaveIp, JANELA_MIN],
  );
  if (falhas.email >= MAX_FALHAS_POR_EMAIL || falhas.ip >= MAX_FALHAS_POR_IP) return { ok: false, motivo: "bloqueado" };

  const usuario = await uma<{ id: string; senha_hash: string | null; ativo: boolean }>(
    "select id, senha_hash, ativo from public.perfis where lower(email) = $1",
    [email],
  );
  const confere = await verificarSenha(senha, usuario?.senha_hash);
  if (!usuario || !confere) {
    await consultar("insert into public.tentativas_login (chave) values ($1), ($2)", [chaveEmail, chaveIp]);
    return { ok: false, motivo: "credenciais" };
  }
  if (!usuario.ativo) return { ok: false, motivo: "inativo" };

  const token = novoToken();
  const ua = ((await headers()).get("user-agent") ?? "").slice(0, 300);
  // uma única ida ao banco: cria a sessão, limpa o que expirou e zera as falhas deste e-mail
  await consultar(
    `with limpar_sessoes as (delete from public.sessoes where expira_em < now()),
          limpar_falhas as (delete from public.tentativas_login where chave = $4 or criado_em < now() - interval '1 day')
     insert into public.sessoes (usuario_id, token_hash, expira_em, user_agent)
     values ($1, $2, now() + make_interval(days => $3), $5)`,
    [usuario.id, await sha256Hex(token), DURACAO_DIAS, chaveEmail, ua || null],
  );
  (await cookies()).set(COOKIE_SESSAO, token, {
    httpOnly: true,
    secure: emProducao,
    sameSite: "lax",
    path: "/",
    maxAge: DURACAO_DIAS * 24 * 3600,
  });
  return { ok: true };
}

/** Encerra a sessão atual: apaga a linha no banco e o cookie. */
export async function encerrarSessao() {
  const store = await cookies();
  const token = store.get(COOKIE_SESSAO)?.value;
  if (token) await consultar("delete from public.sessoes where token_hash = $1", [await sha256Hex(token)]);
  store.delete(COOKIE_SESSAO);
}

/** Troca a senha de um usuário e derruba as sessões dele, menos a indicada (a de quem acabou de trocar). */
export async function definirSenha(usuarioId: string, novaSenha: string, manterToken?: string) {
  const hash = await hashSenha(novaSenha);
  const manter = manterToken ? await sha256Hex(manterToken) : "";
  await consultar(
    `with trocar as (update public.perfis set senha_hash = $2, senha_alterada_em = now() where id = $1)
     delete from public.sessoes where usuario_id = $1 and token_hash <> $3`,
    [usuarioId, hash, manter],
  );
}

export async function tokenAtual(): Promise<string | undefined> {
  return (await cookies()).get(COOKIE_SESSAO)?.value;
}
