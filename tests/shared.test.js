// Run: node --test tests/
const test = require("node:test");
const assert = require("node:assert");
const S = require("../src/lib/shared.js");

const QA = [
  { question: "My mother name", answer: "ans1" },
  { question: "Name of my first school?", answer: "ans2" },
  { question: "My favourite food", answer: "ans3" },
];

test("matchQuestion: exact, case/punctuation-insensitive", () => {
  assert.strictEqual(S.matchQuestion("My mother name", QA), "ans1");
  assert.strictEqual(S.matchQuestion("  my MOTHER name ", QA), "ans1");
  assert.strictEqual(S.matchQuestion("Name of my first school", QA), "ans2");
});

test("matchQuestion: close wording still matches, unrelated does not", () => {
  assert.strictEqual(S.matchQuestion("My favourite food?", QA), "ans3");
  assert.strictEqual(S.matchQuestion("My pet's name", QA), null);
  assert.strictEqual(S.matchQuestion("", QA), null);
  assert.strictEqual(S.matchQuestion("My mother name", undefined), null);
});

test("extractOtp", () => {
  assert.strictEqual(S.extractOtp("OTP for Sign In in ERP portal is 482913. Valid for 10 min"), "482913");
  assert.strictEqual(S.extractOtp("Roll 2021 ... your OTP: 123456"), "123456");
  assert.strictEqual(S.extractOtp("no code here"), null);
  assert.strictEqual(S.extractOtp("OTP is 4821", 4), "4821");
});

const FEED = `<?xml version="1.0" encoding="UTF-8"?>
<feed version="0.3" xmlns="http://purl.org/atom/ns#">
<title>Gmail - Inbox for someone@gmail.com</title>
<entry>
<title>Newsletter</title><summary>Win 999999 points</summary>
<issued>2026-12-17T16:05:00Z</issued>
<author><name>Shop</name><email>promo@shop.com</email></author>
</entry>
<entry>
<title>OTP for Sign In in ERP Portal</title>
<summary>Dear User, OTP for Sign In in ERP Portal of IIT Kharagpur is 111222 &amp; valid for 10 min</summary>
<issued>2026-12-17T16:02:00Z</issued>
<author><name>ERP IIT KGP</name><email>erpkgp@adm.iitkgp.ac.in</email></author>
</entry>
<entry>
<title>OTP for Sign In in ERP Portal</title>
<summary>OTP for Sign In in ERP Portal of IIT Kharagpur is 999000</summary>
<issued>2026-12-17T10:00:00Z</issued>
<author><name>ERP IIT KGP</name><email>erpkgp@adm.iitkgp.ac.in</email></author>
</entry>
</feed>`;

test("parseAtomFeed: entries sorted newest first, entities decoded", () => {
  const e = S.parseAtomFeed(FEED);
  assert.strictEqual(e.length, 3);
  assert.strictEqual(e[0].fromEmail, "promo@shop.com");
  assert.match(e[1].summary, /111222 & valid/);
});

test("findOtpInFeed: newest ERP mail, ignores spam, old and already-used OTPs", () => {
  const e = S.parseAtomFeed(FEED);
  assert.strictEqual(S.findOtpInFeed(e, {}), "111222");
  assert.strictEqual(S.findOtpInFeed(e, { notBefore: new Date("2026-12-17T16:03:00Z") }), null);
  assert.strictEqual(S.findOtpInFeed(e, { exclude: "111222" }), "999000");
  assert.strictEqual(S.findOtpInFeed(e, { exclude: "111222", notBefore: new Date("2026-12-17T15:00:00Z") }), null);
});
