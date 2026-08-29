/**
 * Pure i18n data + lookup — no React, no JSX. Kept separate from i18n.tsx so
 * it is trivially unit-testable in a node environment.
 */

export type Lang = "SV" | "DA" | "EN";
export const LANGS: Lang[] = ["SV", "DA", "EN"];

export type Entry = Record<Lang, string>;

/**
 * Trilingual copy — Swedish / Danish / English — lifted verbatim from the
 * design handoff `T` table (login-relevant subset). Default is EN for review.
 */
export const T_TABLE: Record<string, Entry> = {
  portal: { SV: "Portal", EN: "Portal", DA: "Portal" },
  tagline_a: { SV: "Ren textil,", EN: "Clean textiles,", DA: "Rent tekstil," },
  tagline_b: {
    SV: "levererad i tid.",
    EN: "delivered on time.",
    DA: "leveret til tiden.",
  },
  tagline_body: {
    SV: "Kund- och driftsportal för TvättService i Helsingborg. Följ leveranser, hantera avtal och beställ extra textil för Öresundsregionen — Sverige och Danmark.",
    EN: "Customer and operations portal for TvättService i Helsingborg. Track deliveries, manage contracts, and order extra linen across the Öresund region — Sweden and Denmark.",
    DA: "Kunde- og driftsportal for TvättService i Helsingborg. Følg leveringer, administrer aftaler og bestil ekstra tekstil i Øresundsregionen — Sverige og Danmark.",
  },
  svanen: {
    SV: "Svanenmärkt 3097 0007",
    EN: "Nordic Swan Ecolabel 3097 0007",
    DA: "Svanemærket 3097 0007",
  },
  rfid_tag: {
    SV: "RFID-spårad textil",
    EN: "RFID-tracked textiles",
    DA: "RFID-sporet tekstil",
  },
  sign_in: { SV: "Logga in", EN: "Sign in", DA: "Log ind" },
  signing_in: { SV: "Loggar in…", EN: "Signing in…", DA: "Logger ind…" },
  welcome_back: {
    SV: "Välkommen tillbaka",
    EN: "Welcome back",
    DA: "Velkommen tilbage",
  },
  email: { SV: "E-post", EN: "Email", DA: "E-mail" },
  password: { SV: "Lösenord", EN: "Password", DA: "Adgangskode" },
  keep_logged: {
    SV: "Håll mig inloggad",
    EN: "Keep me signed in",
    DA: "Hold mig logget ind",
  },
  forgot: {
    SV: "Glömt lösenord?",
    EN: "Forgot password?",
    DA: "Glemt adgangskode?",
  },
  demo_shortcuts: {
    SV: "Demo-genvägar",
    EN: "Demo shortcuts",
    DA: "Demo-genveje",
  },
  role_customer: { SV: "Kund", EN: "Customer", DA: "Kunde" },
  role_staff: { SV: "Personal", EN: "Staff", DA: "Personale" },
  role_admin: {
    SV: "Administration",
    EN: "Administration",
    DA: "Administration",
  },
  role_customer_sub: {
    SV: "Hotel Marina Plaza",
    EN: "Hotel Marina Plaza",
    DA: "Hotel Marina Plaza",
  },
  role_staff_sub: { SV: "Dispatch", EN: "Dispatch", DA: "Dispatch" },
  role_admin_sub: { SV: "Full åtkomst", EN: "Full access", DA: "Fuld adgang" },
  demo_hint: {
    SV: "Demo-genväg: e-post ifylld — ange lösenordet för kontot.",
    EN: "Demo shortcut: email filled in — enter the account password.",
    DA: "Demo-genvej: e-mail udfyldt — indtast kontoens adgangskode.",
  },
  contact_help: {
    SV: "Frågor eller uppläggning av avtal?",
    EN: "Questions or want to set up a contract?",
    DA: "Spørgsmål eller opsætning af aftale?",
  },
  contact_link: {
    SV: "Kontakta oss →",
    EN: "Contact us →",
    DA: "Kontakt os →",
  },
  sign_out: { SV: "Logga ut", EN: "Sign out", DA: "Log ud" },
  footer_loc: {
    SV: "TvättService i Helsingborg AB · Öresundsregionen SE / DK",
    EN: "TvättService i Helsingborg AB · Öresund region SE / DK",
    DA: "TvättService i Helsingborg AB · Øresundsregionen SE / DK",
  },
  // Error / status copy (frontend-authored, kept trilingual for consistency)
  err_invalid: {
    SV: "Fel e-post eller lösenord.",
    EN: "Invalid email or password.",
    DA: "Forkert e-mail eller adgangskode.",
  },
  err_network: {
    SV: "Kan inte nå tjänsten. Försök igen.",
    EN: "Can't reach the service. Please try again.",
    DA: "Kan ikke nå tjenesten. Prøv igen.",
  },
  err_rate: {
    SV: "För många försök. Vänta en stund.",
    EN: "Too many attempts. Please wait a moment.",
    DA: "For mange forsøg. Vent et øjeblik.",
  },
  err_fields: {
    SV: "Ange e-post och lösenord.",
    EN: "Enter your email and password.",
    DA: "Indtast e-mail og adgangskode.",
  },
  signed_in_as: {
    SV: "Inloggad som",
    EN: "Signed in as",
    DA: "Logget ind som",
  },
};

/**
 * Pure translation lookup. `vars` interpolates `{name}` placeholders.
 * Falls back to EN, then to the key itself, so a missing key is visible
 * but never crashes the UI.
 */
export function translate(
  table: Record<string, Entry>,
  lang: Lang,
  key: string,
  vars?: Record<string, string | number>,
): string {
  const entry = table[key];
  let out = entry ? (entry[lang] ?? entry.EN ?? key) : key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      out = out.replace(new RegExp(`\\{${k}\\}`, "g"), String(v));
    }
  }
  return out;
}
