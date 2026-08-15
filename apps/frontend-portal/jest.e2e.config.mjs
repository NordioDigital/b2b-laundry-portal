/**
 * Jest config for LIVE end-to-end tests (tests/e2e).
 *
 * Separate from jest.config.mjs (which is scoped to lib/ pure-logic units and
 * must stay network-free). This suite talks to the real Kong gateway and is
 * gated on credential env vars — it SKIPS when those are absent, so it is safe
 * to include in a default run but only does real work when DevOps injects the
 * seeded credential as an env secret.
 */
export default {
  preset: "ts-jest",
  testEnvironment: "node",
  roots: ["<rootDir>/tests/e2e"],
  testMatch: ["**/*.live.test.ts"],
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/$1",
  },
  // Live network round-trips through Kong -> Supabase can exceed the 5s default.
  testTimeout: 20000,
};
