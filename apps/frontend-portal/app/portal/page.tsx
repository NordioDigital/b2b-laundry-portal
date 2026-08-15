"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/lib/i18n";
import { C, primaryBtn, secondaryBtn, eyebrow } from "@/lib/tokens";
import {
  loadSession,
  clearSession,
  isExpired,
  type Session,
} from "@/lib/auth";
import LangSwitch from "../login/LangSwitch";

/**
 * Minimal authenticated landing. The full dashboard/shell from the handoff is
 * future work — it depends on gateway routes that don't exist yet. This screen
 * exists to prove the login round-trip: a valid session is required to view it,
 * and it surfaces the signed-in identity plus sign-out.
 */
export default function PortalPage() {
  const { t } = useI18n();
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    const s = loadSession();
    if (!s || isExpired(s)) {
      clearSession();
      router.replace("/login");
      return;
    }
    setSession(s);
  }, [router]);

  if (!session) return null;

  function signOut() {
    clearSession();
    router.replace("/login");
  }

  const email = session.user?.email ?? "—";

  return (
    <div style={{ minHeight: "100vh", background: C.soft }}>
      <header
        style={{
          display: "flex",
          alignItems: "center",
          gap: 20,
          padding: "14px 32px",
          background: "#fff",
          borderBottom: "1px solid " + C.line,
        }}
      >
        <div style={{ fontSize: 14, fontWeight: 800, color: C.ink }}>
          TvättService {t("portal")}
        </div>
        <div style={{ flex: 1 }} />
        <LangSwitch />
        <button type="button" onClick={signOut} style={secondaryBtn}>
          {t("sign_out")}
        </button>
      </header>

      <main
        className="fade-in"
        style={{ padding: "48px 32px", maxWidth: 720, margin: "0 auto" }}
      >
        <div style={eyebrow}>{t("signed_in_as")}</div>
        <h1
          style={{
            fontWeight: 800,
            fontSize: 32,
            letterSpacing: "-.03em",
            margin: "8px 0 24px",
            color: C.ink,
          }}
        >
          {email}
        </h1>
        <div
          style={{
            background: "#fff",
            border: "1px solid " + C.line,
            borderRadius: 14,
            padding: 22,
          }}
        >
          <p style={{ color: C.ink2, fontSize: 14, lineHeight: 1.6, margin: 0 }}>
            You are authenticated through the Kong API Gateway. The dashboard,
            deliveries, contracts and inventory screens from the design handoff
            are the next units of work — each unblocks as its gateway route
            comes online.
          </p>
          <div style={{ marginTop: 18 }}>
            <button
              type="button"
              onClick={signOut}
              style={primaryBtn}
            >
              {t("sign_out")}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
