import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import test from "node:test";
import ts from "typescript";
import { allowMediaSearch } from "../lib/api/mediaSearchLimit.ts";
import * as klipyMedia from "../lib/uploads/klipyMedia.ts";

// Exercise the real handler with only authentication, DB, and network replaced.
function handler(rpcError, upstreamStatus = 200) {
  let fetched = 0;
  const exports = {};
  const code = ts.transpileModule(
    readFileSync(new URL("../lib/api/klipy.ts", import.meta.url), "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    },
  ).outputText;
  const auth = {
    user: { id: "regression-user" },
    supabase: { rpc: async () => ({ error: rpcError }) },
  };
  const modules = {
    "@/lib/auth/withUser": { withUser: (fn) => (request) => fn(auth, request) },
    "@/lib/api/responses": {
      badRequest: (error) => Response.json({ error }, { status: 400 }),
      serverError: () =>
        Response.json({ error: "server error" }, { status: 500 }),
      okPrivateRead: (data) => Response.json(data),
    },
    "next/server": { NextResponse: Response },
    "./mediaSearchLimit": { allowMediaSearch },
    "../uploads/klipyMedia": klipyMedia,
  };
  runInNewContext(code, {
    exports,
    require: (name) => {
      assert.ok(name in modules);
      return modules[name];
    },
    process: { env: { KLIPY_API_KEY: "test-key" } },
    URL,
    URLSearchParams,
    AbortSignal,
    console: { error() {} },
    fetch: async (url) => {
      fetched++;
      assert.equal(new URL(url).searchParams.get("locale"), "us");
      assert.equal(new URL(url).searchParams.get("format_filter"), "gif,webp");
      return Response.json(
        {
          data: {
            data: [
              {
                id: 1,
                file: {
                  sm: { webp: { url: "https://static.klipy.com/small.webp" } },
                  hd: { gif: { url: "https://static.klipy.com/large.gif" } },
                },
              },
            ],
          },
        },
        { status: upstreamStatus },
      );
    },
  });
  return {
    run: (query = "") =>
      exports.klipySearch("gifs")({
        nextUrl: new URL(
          `https://app.test/api/media/klipy/gifs/search${query}`,
        ),
        signal: new AbortController().signal,
      }),
    fetched: () => fetched,
  };
}

test("missing rate-limit migration no longer prevents Klipy fetching", async () => {
  const h = handler({ code: "PGRST202" });
  const response = await h.run();
  assert.equal(response.status, 200);
  assert.equal(h.fetched(), 1);
  assert.equal(
    (await response.json()).items[0].url,
    "https://static.klipy.com/small.webp",
  );
});

test("quota and unexpected database failures do not bypass the guard", async () => {
  for (const [code, status] of [
    ["PT429", 429],
    ["42501", 500],
  ]) {
    const h = handler({ code });
    assert.equal((await h.run()).status, status);
    assert.equal(h.fetched(), 0);
  }
});

test("invalid pages are rejected before contacting Klipy", async () => {
  const h = handler(null);
  assert.equal((await h.run("?page=NaN")).status, 400);
  assert.equal(h.fetched(), 0);
});

test("upstream failure and quota return actionable gateway statuses", async () => {
  assert.equal((await handler(null, 503).run()).status, 502);
  assert.equal((await handler(null, 429).run()).status, 429);
});

test("fallback is bounded per user and resets after a minute", () => {
  const now = Date.now();
  for (let i = 0; i < 60; i++)
    assert.equal(allowMediaSearch("limit-a", now), true);
  assert.equal(allowMediaSearch("limit-a", now), false);
  assert.equal(allowMediaSearch("limit-b", now), true);
  assert.equal(allowMediaSearch("limit-a", now + 60_000), true);
});

test("stored media validates both URLs and keeps older Klipy messages playable", () => {
  const source = "https://static2.klipy.com/media.gif";
  const still = "https://static.klipy.com/still.png";
  const { parseKlipyMedia, withMediaPreview } = klipyMedia;
  assert.deepEqual(parseKlipyMedia(source), {
    url: source,
    previewUrl: null,
    kind: "gif",
  });
  assert.deepEqual(parseKlipyMedia(withMediaPreview(source, still)), {
    url: source,
    previewUrl: still,
    kind: "gif",
  });
  assert.deepEqual(
    parseKlipyMedia(withMediaPreview(source, still, "sticker")),
    {
      url: source,
      previewUrl: still,
      kind: "sticker",
    },
  );
  assert.deepEqual(parseKlipyMedia(withMediaPreview(source, null, "sticker")), {
    url: source,
    previewUrl: null,
    kind: "sticker",
  });
  for (const preview of [
    "https://example.test/preview.png",
    "http://static.klipy.com/still.png",
    source,
  ]) {
    assert.deepEqual(parseKlipyMedia(withMediaPreview(source, preview)), {
      url: source,
      previewUrl: null,
      kind: "gif",
    });
  }
  assert.equal(parseKlipyMedia("https://example.test/media.gif"), null);
});
