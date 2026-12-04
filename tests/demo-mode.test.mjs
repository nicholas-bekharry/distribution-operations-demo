import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";
const url = (source) =>
  `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
const compile = async (path) =>
  ts.transpileModule(await readFile(new URL(path, import.meta.url), "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2023,
    },
  }).outputText;
const mode = await compile("../src/demo/mode.ts"),
  backend = await compile("../src/lib/supabase.ts");
const stub = url(
  "export const calls=[];export function createClient(...args){calls.push(args);return {simulatedClient:true};}",
);
const { calls } = await import(stub);
const load = async (env, index) => {
  const modeUrl = url(
    mode.replaceAll("import.meta.env", JSON.stringify(env)) +
      `\n// mode ${index}`,
  );
  return import(
    url(
      backend
        .replace(/(["'])\.\.\/demo\/mode\1/g, JSON.stringify(modeUrl))
        .replace(/(["'])@supabase\/supabase-js\1/g, JSON.stringify(stub))
        .replaceAll("import.meta.env", JSON.stringify(env)) +
        `\n// backend ${index}`,
    )
  );
};
test("default demo cannot construct a backend client even with credentials present", async () => {
  for (const [index, mode] of [undefined, "demo", "unexpected"].entries()) {
    const result = await load(
      {
        VITE_APP_MODE: mode,
        VITE_SUPABASE_URL: "https://placeholder.example.invalid",
        VITE_SUPABASE_PUBLISHABLE_KEY: "placeholder-public-key",
      },
      index,
    );
    assert.equal(result.supabase, null);
    assert.equal(result.isSupabaseConfigured, false);
  }
  assert.equal(calls.length, 0);
});
test("explicit backend mode requires configuration and remains separate", async () => {
  assert.equal((await load({ VITE_APP_MODE: "supabase" }, 3)).supabase, null);
  const result = await load(
    {
      VITE_APP_MODE: "supabase",
      VITE_SUPABASE_URL: "https://placeholder.example.invalid",
      VITE_SUPABASE_PUBLISHABLE_KEY: "placeholder-public-key",
    },
    4,
  );
  assert.equal(result.isSupabaseConfigured, true);
  assert.equal(result.supabase.simulatedClient, true);
  assert.equal(calls.length, 1);
});
