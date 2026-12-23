// Node 24. Run from the repository root after installing both clients.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
const require = createRequire(import.meta.url);
for (const project of ["frontend","mobile"]) {
  // Compile the client helper with the project's TS config-independent transpiler.
  const ts = require("../"+project+"/node_modules/typescript");
  const path = new URL("../"+project+"/src/lib/renewals.ts",import.meta.url);
  const js = ts.transpileModule(readFileSync(path,"utf8"),{compilerOptions:{
    target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true
  }}).outputText;
  const exports = {};
  runInNewContext(js,{exports,require:createRequire(path),Date});
  for (const tz of ["Asia/Kathmandu","Pacific/Auckland","America/Los_Angeles"]) {
    process.env.TZ=tz;
    assert.match(exports.dualDate("2026-04-14T00:00:00.000Z"),/^14 Apr 2026 · ०१ .+ २०८३$/);
    assert.match(exports.dualDate("2026-12-23"),/^23 Dec 2026 · ०८ .+ २०८३$/);
  }
}
console.log("PASS BS / AD date display across three device time zones");
