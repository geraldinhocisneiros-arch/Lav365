export function Aviso({ ok, erro }: { ok?: string; erro?: string }) {
  if (erro) return <div className="aviso-msg erro" role="alert">{erro}</div>;
  if (ok) return <div className="aviso-msg ok" role="status">{ok}</div>;
  return null;
}
