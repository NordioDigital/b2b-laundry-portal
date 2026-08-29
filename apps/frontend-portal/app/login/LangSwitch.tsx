"use client";

import { LANGS, useI18n } from "@/lib/i18n";
import { C } from "@/lib/tokens";

/** SV / DA / EN pill switcher — used on login and (later) the header. */
export default function LangSwitch() {
  const { lang, setLang } = useI18n();
  return (
    <div
      style={{
        display: "flex",
        background: C.soft,
        borderRadius: 10,
        padding: 3,
        border: "1px solid " + C.line,
      }}
    >
      {LANGS.map((l) => {
        const on = lang === l;
        return (
          <button
            key={l}
            type="button"
            onClick={() => setLang(l)}
            aria-pressed={on}
            style={{
              border: 0,
              padding: "6px 12px",
              borderRadius: 7,
              fontSize: 11,
              fontWeight: 800,
              cursor: "pointer",
              background: on ? "#fff" : "transparent",
              color: on ? C.ink : C.mute,
              boxShadow: on ? "0 1px 2px rgba(0,0,0,.05)" : "none",
              letterSpacing: ".02em",
            }}
          >
            {l}
          </button>
        );
      })}
    </div>
  );
}
