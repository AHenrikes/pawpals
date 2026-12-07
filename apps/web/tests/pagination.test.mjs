import assert from "node:assert/strict";
import test from "node:test";
import { parseCursor } from "../lib/api/pagination.ts";

test("cursor rejects partial, invalid, and mixed-resource cursors", () => {
  const id = "a1111111-aaaa-4111-8111-111111111111";

  for (const query of [
    "beforeAt=invalid",
    "beforeId=" + id,
    "beforeAt=2026-01-01&beforeId=bad",
  ]) {
    assert.equal(parseCursor(new URLSearchParams(query)), null);
  }

  const group = new URLSearchParams({
    beforeAt: "2026-01-01T00:00:00.123456Z",
    beforeId: `g_${id}`,
  });

  assert.equal(parseCursor(group), null);
  assert.equal(parseCursor(group, true).p_before_id, `g_${id}`);
  assert.equal(
    parseCursor(group, true).p_before_at,
    "2026-01-01T00:00:00.123456Z",
  );
});
