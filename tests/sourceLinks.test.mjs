import test from "node:test";
import assert from "node:assert/strict";
import { sourceLinks } from "../src/sourceLinks.ts";

test("commas, bullets, prose and duplicates", () => {
  const expected = ["https://www.site.com/", "https://www.site2.com/"];
  for (const text of [
    "https://www.site.com,https://www.site2.com",
    "- https://www.site.com\n- https://www.site2.com",
    "See www.site.com, http://www.site2.com. Also https://www.site.com/",
    "[https://www.site.com](https://www.site.com), [tour](https://www.site2.com)",
  ]) assert.deepEqual(sourceLinks(text), expected);
});

test("keeps URL parameters, ignores existing and malformed links", () => {
  const url = "https://partyflock.nl/artist/194115:ring-noord?x=1,2&y=3#tour";
  assert.deepEqual(sourceLinks("https://site.com, (" + url + "). https://bad https://user:pass@site.com", ["https://site.com/"]), [url]);
});
