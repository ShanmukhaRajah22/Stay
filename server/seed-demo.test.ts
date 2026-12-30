import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { test } from "node:test";
import { promisify } from "node:util";

test("the demo seed rejects a query parameter that changes the database host", async () => {
  const run = promisify(execFile);
  await assert.rejects(run(process.execPath, ["server/seed-demo.ts"], {
    env: { ...process.env, NODE_ENV: "development", DATABASE_URL: "postgresql://localhost/stay?host=remote.example.invalid" },
  }), /Demo listings can only be added to the local stay development database/);
});
