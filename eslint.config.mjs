import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
// Comes with eslint-config-next, which already registers it; here its full recommended set is switched on.
import jsxA11y from "eslint-plugin-jsx-a11y";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Client pages load their data in effects (fetch → setState). The React Compiler rule
      // flags every such call; moving the pages to server components / a query cache is tracked
      // in docs/plan-status.md. Kept visible as a warning, not hidden.
      "react-hooks/set-state-in-effect": "warn",
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", destructuredArrayIgnorePattern: "^_", ignoreRestSiblings: true }],
    },
  },
  // T-108: accessibility. Next turns on only a few jsx-a11y rules; this adds the whole recommended set
  // (labels tied to their fields, keyboard access for clickable elements, valid ARIA). Breaking one is an
  // error. scripts/a11y-scan.ts adds the checks this plugin can't make (icon-only buttons, unlabelled fields).
  {
    files: ["src/**/*.tsx"],
    rules: jsxA11y.flatConfigs.recommended.rules,
  },
  // T-006: module boundaries for the modular monolith (see docs/architecture.md, "Module boundaries").
  // Each block says which layer may not reach into which. Breaking one is a lint error, so CI stops it.
  {
    files: ["src/lib/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [
        { group: ["@/server", "@/server/**", "@/app/**", "@/components/**"], message: "src/lib is shared code: it may not depend on the server, routes or UI." },
      ] }],
    },
  },
  {
    files: ["src/components/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [
        { group: ["@/server", "@/server/**", "@/app/**"], message: "UI components talk to the server through the API (src/lib/api), never by importing server code." },
        { group: ["@/generated/prisma", "@/generated/prisma/**"], allowTypeImports: true, message: "UI components may not use the database client." },
      ] }],
    },
  },
  {
    files: ["src/app/**/*.tsx"],
    ignores: ["src/app/rx/**"], // server-rendered public verification page
    rules: {
      "no-restricted-imports": ["error", { patterns: [
        { group: ["@/server", "@/server/**"], message: "Pages call the API. A page that must render on the server goes in this rule's ignore list." },
        { group: ["@/generated/prisma", "@/generated/prisma/**"], allowTypeImports: true, message: "Pages may not use the database client." },
      ] }],
    },
  },
  {
    files: ["src/server/**/*.ts"],
    ignores: ["src/server/ai/**", "src/server/clinical/**"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [
        { group: ["@/app/**", "@/components/**"], message: "Server modules may not depend on routes or UI." },
        { group: ["@/server/ai/mock", "@/server/ai/requests", "@/server/ai/context", "./ai/*", "../ai/*"], message: "Use the AI module through @/server/ai/services (or provider/prompts for status)." },
      ] }],
    },
  },
  {
    files: ["src/server/clinical/**/*.ts"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [
        { group: ["@/server", "@/server/**", "../*", "@/app/**", "@/components/**", "@/generated/**"], message: "Clinical rules are pure functions: no database, HTTP or other server modules." },
      ] }],
    },
  },
  {
    files: ["src/app/api/**/*.ts"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [
        { group: ["@/components/**"], message: "API routes may not import UI." },
        { group: ["@/server/ai/mock", "@/server/ai/requests", "@/server/ai/context"], message: "Use the AI module through @/server/ai/services (or provider/prompts for status)." },
      ] }],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "src/generated/**",
    "coverage/**",
  ]),
]);

export default eslintConfig;
