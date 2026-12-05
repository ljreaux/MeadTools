import assert from "node:assert/strict";
import test from "node:test";
import { brewQrUrl, parseBrewLink } from "../src/links";

const id = "11111111-1111-4111-8111-111111111111";
const origins = ["https://meadtools.com", "http://192.168.1.20:3000"];

test("printed QR URLs and the pages they lead to are brew links, with or without a locale", () => {
  for (const link of [
    brewQrUrl(id, "https://meadtools.com"),
    `https://meadtools.com/brews/${id}/`,
    `https://meadtools.com/de/brews/${id}`,
    `https://meadtools.com/en/brews/${id}`,
    `https://meadtools.com/account/brews/${id}`,
    `https://meadtools.com/de/account/brews/${id}`,
    `https://meadtools.com/recipes/23/brews/${id}`,
    `https://meadtools.com/de/recipes/23/brews/${id}?ref=label#top`,
    `  https://meadtools.com/brews/${id.toUpperCase()}  `,
    brewQrUrl(id, "http://192.168.1.20:3000")
  ]) {
    assert.equal(parseBrewLink(link, origins), id, link);
  }
});

test("app links use the MeadTools schemes", () => {
  assert.equal(parseBrewLink(`meadtools://brews/${id}`, origins), id);
  assert.equal(parseBrewLink(`com.meadtools.mobile://brews/${id}`, origins), id);
  assert.equal(parseBrewLink(`meadtools://recipes/23/brews/${id}`, origins), id);
  assert.equal(parseBrewLink(`otherapp://brews/${id}`, origins), null);
});

test("other sites, malformed IDs and other pages are not brew links", () => {
  for (const link of [
    `https://elsewhere.com/brews/${id}`,
    `https://meadtools.com.evil.example/brews/${id}`,
    `http://meadtools.com/brews/${id}`,
    `https://user:pass@meadtools.com/brews/${id}`,
    `https://meadtools.com:8443/brews/${id}`,
    "https://meadtools.com/brews/not-a-uuid",
    `https://meadtools.com/brews/${id}/entries`,
    `https://meadtools.com/fr/brews/${id}`,
    `https://meadtools.com/recipes/0/brews/${id}`,
    "https://meadtools.com/recipes/23",
    id,
    "",
    "not a url"
  ]) {
    assert.equal(parseBrewLink(link, origins), null, link);
  }
  assert.equal(parseBrewLink(`https://meadtools.com/brews/${id}`, ["not a url"]), null);
});
