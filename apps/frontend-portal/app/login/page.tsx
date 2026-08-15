"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useI18n } from "@/lib/i18n";
import {
  C,
  primaryBtn,
  inputStyle,
  labelStyle,
} from "@/lib/tokens";
import { login, saveSession, loadSession, isExpired } from "@/lib/auth";
import LangSwitch from "./LangSwitch";
import logo from "@/public/tvattservice-logo.webp";

// Demo shortcuts from the handoff. The prototype used them for role entry
// without a backend; against real NordioApex auth they prefill the email and
// focus the password so a reviewer can sign in as that account. (Flagged to
// the PM: swap these for real seeded demo accounts when they exist.)
const DEMO_ROLES = [
  {
    key: "customer",
    labelKey: "role_customer",
    subKey: "role_customer_sub",
    color: C.blue,
    bg: C.blueSoft,
    email: "customer@demo.tvattservice.se",
  },
  {
    key: "staff",
    labelKey: "role_staff",
    subKey: "role_staff_sub",
    color: C.purple,
    bg: C.purpleSoft,
    email: "staff@demo.tvattservice.se",
  },
  {
    key: "admin",
    labelKey: "role_admin",
    subKey: "role_admin_sub",
    color: C.coral,
    bg: C.coralSoft,
    email: "admin@demo.tvattservice.se",
  },
] as const;

export default function LoginPage() {
  const { t } = useI18n();
  const router = useRouter();
  const passwordRef = useRef<HTMLInputElement>(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [keep, setKeep] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);

  // Already have a valid session? Skip straight to the portal.
  useEffect(() => {
    const s = loadSession();
    if (s && !isExpired(s)) router.replace("/portal");
  }, [router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setHint(null);
    if (!email.trim() || !password) {
      setError(t("err_fields"));
      return;
    }
    setLoading(true);
    const result = await login(email.trim(), password);
    setLoading(false);
    if (result.ok) {
      saveSession(result.session);
      router.replace("/portal");
    } else {
      // result.message is an i18n key for typed failures.
      setError(t(result.message));
    }
  }

  function pickDemo(demoEmail: string) {
    setEmail(demoEmail);
    setError(null);
    setHint(t("demo_hint"));
    passwordRef.current?.focus();
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        background: "#fff",
      }}
    >
      {/* ---------- Left brand / marketing panel ---------- */}
      <div
        style={{
          padding: "48px 56px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: `linear-gradient(160deg, ${C.blueSoft} 0%, #fff 55%, ${C.coralSoft} 100%)`,
          position: "relative",
          overflow: "hidden",
        }}
      >
        <div
          aria-hidden
          style={{
            position: "absolute",
            top: -80,
            right: -60,
            width: 260,
            height: 260,
            borderRadius: "50%",
            background: C.coral,
            opacity: 0.08,
            filter: "blur(20px)",
          }}
        />
        <div
          aria-hidden
          style={{
            position: "absolute",
            bottom: -80,
            left: -60,
            width: 220,
            height: 220,
            borderRadius: "50%",
            background: C.blue,
            opacity: 0.1,
            filter: "blur(24px)",
          }}
        />

        <div style={{ position: "relative", zIndex: 1 }}>
          <Image
            src={logo}
            alt="TvättService"
            style={{ height: 44, width: "auto", marginBottom: 44 }}
            priority
          />
          <h1
            style={{
              fontWeight: 800,
              fontSize: 52,
              lineHeight: 1.02,
              letterSpacing: "-.035em",
              margin: "0 0 20px",
              color: C.ink,
            }}
          >
            {t("tagline_a")}
            <br />
            <span style={{ color: C.coral }}>{t("tagline_b")}</span>
          </h1>
          <p
            style={{
              color: C.ink2,
              fontSize: 15,
              maxWidth: 440,
              lineHeight: 1.55,
              margin: "0 0 32px",
              fontWeight: 500,
            }}
          >
            {t("tagline_body")}
          </p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <span style={badge(C.teal, C.tealSoft)}>
              <span style={dot(C.teal)} />
              {t("svanen")}
            </span>
            <span style={badge(C.coral, C.coralSoft)}>
              <span style={dot(C.coral)} />
              {t("rfid_tag")}
            </span>
          </div>
        </div>

        <div
          style={{
            fontSize: 11,
            color: C.mute,
            position: "relative",
            zIndex: 1,
            fontWeight: 600,
          }}
        >
          {t("footer_loc")}
        </div>
      </div>

      {/* ---------- Right sign-in panel ---------- */}
      <div
        style={{
          padding: "48px 56px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          maxWidth: 560,
          width: "100%",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 24,
          }}
        >
          <div
            style={{
              fontSize: 11,
              color: C.mute,
              letterSpacing: ".1em",
              textTransform: "uppercase",
              fontWeight: 800,
            }}
          >
            {t("sign_in")}
          </div>
          <LangSwitch />
        </div>

        <h2
          style={{
            fontWeight: 800,
            fontSize: 34,
            letterSpacing: "-.03em",
            margin: "0 0 28px",
            color: C.ink,
          }}
        >
          {t("welcome_back")}
        </h2>

        <form onSubmit={handleSubmit} noValidate>
          <label htmlFor="email" style={labelStyle}>
            {t("email")}
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="name@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            style={inputStyle}
          />

          <label htmlFor="password" style={{ ...labelStyle, marginTop: 16 }}>
            {t("password")}
          </label>
          <input
            id="password"
            name="password"
            type="password"
            ref={passwordRef}
            autoComplete="current-password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={inputStyle}
          />

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              margin: "18px 0 24px",
            }}
          >
            <label
              style={{
                fontSize: 12,
                color: C.mute,
                display: "flex",
                alignItems: "center",
                gap: 6,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={keep}
                onChange={(e) => setKeep(e.target.checked)}
              />{" "}
              {t("keep_logged")}
            </label>
            <a
              href="#"
              style={{
                fontSize: 12,
                color: C.coral,
                textDecoration: "none",
                fontWeight: 800,
              }}
            >
              {t("forgot")}
            </a>
          </div>

          {error && (
            <div role="alert" style={alertStyle}>
              {error}
            </div>
          )}
          {hint && !error && (
            <div style={hintStyle}>{hint}</div>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              ...primaryBtn,
              width: "100%",
              opacity: loading ? 0.7 : 1,
              cursor: loading ? "default" : "pointer",
            }}
          >
            {loading ? t("signing_in") : t("sign_in")}
          </button>
        </form>

        <div
          style={{
            margin: "36px 0 12px",
            display: "flex",
            alignItems: "center",
            gap: 12,
            color: C.mute,
            fontSize: 11,
            letterSpacing: ".1em",
            textTransform: "uppercase",
            fontWeight: 800,
          }}
        >
          <span style={{ flex: 1, height: 1, background: C.line }} />
          {t("demo_shortcuts")}
          <span style={{ flex: 1, height: 1, background: C.line }} />
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr 1fr",
            gap: 8,
          }}
        >
          {DEMO_ROLES.map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() => pickDemo(r.email)}
              style={demoBtnStyle}
              onMouseOver={(e) => {
                e.currentTarget.style.borderColor = r.color;
                e.currentTarget.style.background = r.bg;
              }}
              onMouseOut={(e) => {
                e.currentTarget.style.borderColor = C.line;
                e.currentTarget.style.background = "#fff";
              }}
            >
              <div
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  background: r.color,
                  marginBottom: 8,
                }}
              />
              <div style={{ fontSize: 12, fontWeight: 800, color: C.ink }}>
                {t(r.labelKey)}
              </div>
              <div
                style={{
                  fontSize: 10,
                  color: C.mute,
                  marginTop: 2,
                  fontWeight: 600,
                }}
              >
                {t(r.subKey)}
              </div>
            </button>
          ))}
        </div>

        <div
          style={{ marginTop: 32, fontSize: 12, color: C.mute, fontWeight: 600 }}
        >
          {t("contact_help")}{" "}
          <a href="#" style={{ color: C.coral, fontWeight: 800 }}>
            {t("contact_link")}
          </a>
        </div>
      </div>
    </div>
  );
}

// ---- local style helpers ----
function badge(color: string, bg: string): CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    fontSize: 11,
    color,
    padding: "4px 10px",
    borderRadius: 20,
    background: bg,
    fontWeight: 700,
  };
}
function dot(color: string): CSSProperties {
  return { width: 6, height: 6, borderRadius: "50%", background: color };
}
const demoBtnStyle: CSSProperties = {
  padding: "12px 12px",
  border: "1.5px solid " + C.line,
  background: "#fff",
  borderRadius: 12,
  textAlign: "left",
  cursor: "pointer",
  fontFamily: "inherit",
  transition: "all .12s",
};
const alertStyle: CSSProperties = {
  background: C.redSoft,
  color: C.red,
  border: "1px solid " + C.red,
  borderRadius: 10,
  padding: "10px 14px",
  fontSize: 13,
  fontWeight: 700,
  marginBottom: 14,
};
const hintStyle: CSSProperties = {
  background: C.blueSoft,
  color: C.ink2,
  border: "1px solid " + C.blue,
  borderRadius: 10,
  padding: "10px 14px",
  fontSize: 12,
  fontWeight: 600,
  marginBottom: 14,
};
