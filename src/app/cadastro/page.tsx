import { Aviso } from "@/components/Aviso";
import { cadastrar } from "./actions";

export const metadata = { title: "LAV365 · Receba nossas promoções" };

export default async function Cadastro({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string; u?: string }> }) {
  const sp = await searchParams;
  const unidade = /^[0-9a-f-]{36}$/i.test(sp.u ?? "") ? sp.u : "";
  return (
    <div className="login">
      <div className="card">
        <h1>LAV365</h1>
        {sp.ok ? (
          <>
            <Aviso ok={sp.ok} />
            <p className="pequeno">Pode fechar esta página. Obrigado!</p>
          </>
        ) : (
          <>
            <p className="sub">Cadastre seu WhatsApp e receba promoções e avisos da LAV365.</p>
            <Aviso erro={sp.erro} />
            <form action={cadastrar}>
              <input type="hidden" name="u" value={unidade} />
              {/* campo-isca: escondido de pessoas, robôs costumam preencher */}
              <div aria-hidden="true" style={{ position: "absolute", left: "-9999px", height: 0, overflow: "hidden" }}>
                <label>Não preencha<input name="site" tabIndex={-1} autoComplete="off" /></label>
              </div>
              <label>Seu nome
                <input name="nome" autoComplete="name" required minLength={2} maxLength={80} />
              </label>
              <label>WhatsApp com DDD
                <input name="whatsapp" type="tel" inputMode="tel" autoComplete="tel" placeholder="(81) 99999-8888" required />
              </label>
              <label style={{ flexDirection: "row", alignItems: "flex-start", gap: ".5rem", color: "var(--texto)" }}>
                <input type="checkbox" name="consentimento" required style={{ minHeight: 0, marginTop: ".25rem" }} />
                <span className="pequeno" style={{ color: "var(--texto)" }}>
                  Autorizo a LAV365 a me enviar promoções e avisos por WhatsApp. Posso pedir para sair da lista a qualquer momento.
                </span>
              </label>
              <button type="submit">Quero receber</button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
