// F31 (13.10.2026) — pseudo Instagram : lettres, chiffres, point, tiret bas ;
// stocké avec « @ » devant. Une valeur qui ne ressemble pas à un pseudo est refusée.
// (Sorti d'index.ts le 01.12.2026 pour customer-edit.ts ; un lien collé
// sans « https:// » est aussi compris.)
const INSTAGRAM_RE = /^[A-Za-z0-9._]{1,30}$/;
export function normaliseInstagram(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const h = v.trim().replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, "").replace(/[/?#].*$/, "").replace(/^@+/, "");
  if (!h) return null;
  return INSTAGRAM_RE.test(h) ? `@${h}` : `invalid:${h}`;
}
