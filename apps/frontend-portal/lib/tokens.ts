import type { CSSProperties } from "react";

/**
 * Design tokens — lifted verbatim from the TvättService design handoff
 * (docs/UI-DesignFiles/design_handoff_tvattservice_portal). These are the
 * canonical hex values; do not invent new ones.
 */
export const C = {
  ink: "#131c2e",
  ink2: "#334063",
  mute: "#697496",
  line: "#e5eaf2",
  soft: "#f4f7fb",
  card: "#ffffff",
  coral: "#ff6b35", // primary accent
  coralSoft: "#ffe6dc",
  blue: "#2b7fff",
  blueSoft: "#e0edff",
  teal: "#12b7a0",
  tealSoft: "#d5f5f0",
  green: "#12b76a",
  greenSoft: "#d3f4e1",
  amber: "#f79009",
  amberSoft: "#ffe8c9",
  red: "#e5464a",
  redSoft: "#fce1e2",
  purple: "#7c5cff",
  purpleSoft: "#e9e2ff",
} as const;

/** Canonical reusable style objects from the handoff. */
export const primaryBtn: CSSProperties = {
  background: C.coral,
  color: "#fff",
  border: 0,
  padding: "12px 20px",
  borderRadius: 10,
  fontWeight: 800,
  fontSize: 13,
  cursor: "pointer",
  fontFamily: "inherit",
  letterSpacing: "-.005em",
};

export const secondaryBtn: CSSProperties = {
  background: "#fff",
  color: C.ink,
  border: "1.5px solid " + C.line,
  padding: "10px 18px",
  borderRadius: 10,
  fontWeight: 700,
  fontSize: 13,
  cursor: "pointer",
  fontFamily: "inherit",
};

export const inputStyle: CSSProperties = {
  width: "100%",
  padding: "12px 14px",
  border: "1.5px solid " + C.line,
  borderRadius: 10,
  background: "#fff",
  fontFamily: "inherit",
  fontSize: 14,
  fontWeight: 500,
  color: C.ink,
  outline: "none",
  boxSizing: "border-box",
};

export const labelStyle: CSSProperties = {
  display: "block",
  fontSize: 12,
  fontWeight: 700,
  color: C.ink,
  marginBottom: 6,
  letterSpacing: "-.005em",
};

export const eyebrow: CSSProperties = {
  fontSize: 11,
  letterSpacing: ".1em",
  textTransform: "uppercase",
  color: C.mute,
  fontWeight: 800,
};
