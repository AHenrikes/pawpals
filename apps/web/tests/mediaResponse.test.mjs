import assert from "node:assert/strict";
import test from "node:test";
import { mediaResponse } from "../lib/api/mediaResponse.ts";

test("private media answers browser byte probes, seeks, and suffix requests", async () => {
  const data = new Blob(["0123456789"]);
  for (const [range, bytes, body] of [
    ["bytes=0-1", "bytes 0-1/10", "01"],
    ["bytes=7-", "bytes 7-9/10", "789"],
    ["bytes=-3", "bytes 7-9/10", "789"],
  ]) {
    const result = mediaResponse(
      data,
      new Headers({ "Cache-Control": "private, no-store" }),
      range,
    );
    assert.equal(result.status, 206);
    assert.equal(result.headers.get("Content-Range"), bytes);
    assert.equal(result.headers.get("Cache-Control"), "private, no-store");
    assert.equal(await result.text(), body);
  }
  const outside = mediaResponse(data, new Headers(), "bytes=12-20");
  assert.equal(outside.status, 416);
  assert.equal(outside.headers.get("Content-Range"), "bytes */10");
  assert.equal(mediaResponse(data, new Headers(), null).status, 200);
});
