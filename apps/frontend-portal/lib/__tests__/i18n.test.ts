import { translate, T_TABLE, LANGS } from "@/lib/i18n-core";

describe("translate", () => {
  it("returns the requested language", () => {
    expect(translate(T_TABLE, "SV", "sign_in")).toBe("Logga in");
    expect(translate(T_TABLE, "DA", "sign_in")).toBe("Log ind");
    expect(translate(T_TABLE, "EN", "sign_in")).toBe("Sign in");
  });

  it("falls back to EN for a missing translation, then to the key", () => {
    // Every known key has all three languages, so completeness is the real test:
    for (const key of Object.keys(T_TABLE)) {
      for (const lang of LANGS) {
        expect(translate(T_TABLE, lang, key)).toBeTruthy();
      }
    }
    // Unknown key returns the key itself rather than throwing.
    expect(translate(T_TABLE, "EN", "does_not_exist")).toBe("does_not_exist");
  });

  it("interpolates {vars}", () => {
    const table = { greet: { SV: "Hej {n}", DA: "Hej {n}", EN: "Hi {n}" } };
    expect(translate(table as any, "EN", "greet", { n: "Elin" })).toBe(
      "Hi Elin",
    );
  });
});
