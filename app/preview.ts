// Browser-only simulation for the sample site. Never used to authorize Firebase access.
const session = "folio-preview-session";
const account = (email: string) =>
  "folio-preview-account-" + email.trim().toLowerCase();
export function localSession() {
  return sessionStorage.getItem(session);
}
export function leave() {
  sessionStorage.removeItem(session);
}
export async function previewLogin(
  email: string,
  password: string,
  owner?: string,
  company?: string,
) {
  const key = account(email),
    saved = JSON.parse(localStorage.getItem(key) || "null");
  if (company && saved)
    throw Error("This preview email already exists. Log in instead.");
  const salt = saved?.salt || crypto.randomUUID(),
    enc = new TextEncoder();
  const material = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const proof = Array.from(
    new Uint8Array(
      await crypto.subtle.deriveBits(
        {
          name: "PBKDF2",
          hash: "SHA-256",
          iterations: 600000,
          salt: enc.encode(salt),
        },
        material,
        256,
      ),
    ),
  ).join(".");
  if (company && owner) {
    const id = crypto.randomUUID(),
      prefix = "folio-preview-" + id + "-";
    localStorage.setItem(
      prefix + "folio-companies",
      JSON.stringify([
        {
          name: company,
          role: "Owner",
          id,
          trial: String(Date.now() + 14 * 86400000),
        },
      ]),
    );
    localStorage.setItem(
      prefix + "folio-personal",
      JSON.stringify({
        Type: "Personal profile",
        Name: owner,
        Email: email,
        id: "personal",
      }),
    );
    localStorage.setItem(
      prefix + "folio-" + id,
      JSON.stringify([
        { Type: "Company profile", Name: company, Email: email, id: "company" },
      ]),
    );
    localStorage.setItem(
      prefix + "folio-" + id + "-members",
      JSON.stringify([{ role: "Owner", email }]),
    );
    localStorage.setItem(key, JSON.stringify({ salt, proof, id }));
    sessionStorage.setItem(session, prefix);
  } else {
    if (!saved || saved.proof !== proof)
      throw Error(
        "Check your email and password. Preview accounts only exist in the browser where you registered.",
      );
    sessionStorage.setItem(session, "folio-preview-" + saved.id + "-");
  }
}
