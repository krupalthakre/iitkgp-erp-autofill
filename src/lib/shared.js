/*
 * Pure helpers shared by the content script, the service worker and the tests.
 * No DOM / chrome APIs in here so it can run anywhere (incl. Node for tests).
 */
(function (root) {
  "use strict";

  /** Lower-case, drop everything that isn't a letter/digit, collapse spaces. */
  function normalize(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  /**
   * Find the stored answer for a security question.
   * qa: array of { question, answer }.
   * Tries exact (normalized) match first, then the best word-overlap match.
   * Returns the answer string or null.
   */
  function matchQuestion(question, qa) {
    const q = normalize(question);
    if (!q || !Array.isArray(qa)) return null;
    const rows = qa.filter((r) => r && normalize(r.question) && r.answer);

    const exact = rows.find((r) => normalize(r.question) === q);
    if (exact) return exact.answer;

    const qWords = new Set(q.split(" "));
    let best = null;
    let bestScore = 0;
    for (const r of rows) {
      const words = normalize(r.question).split(" ");
      const common = words.filter((w) => qWords.has(w)).length;
      const score = common / Math.max(words.length, qWords.size);
      if (score > bestScore) {
        bestScore = score;
        best = r;
      }
    }
    return bestScore >= 0.6 ? best.answer : null;
  }

  function decodeEntities(s) {
    return String(s || "")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&amp;/g, "&");
  }

  function tag(block, name) {
    const m = block.match(new RegExp("<" + name + "[^>]*>([\\s\\S]*?)</" + name + ">", "i"));
    return m ? decodeEntities(m[1]).trim() : "";
  }

  /**
   * Parse a Gmail Atom feed (https://mail.google.com/mail/u/N/feed/atom).
   * Regex based on purpose: MV3 service workers have no DOMParser.
   * Returns [{ title, summary, fromEmail, fromName, issued: Date }] newest first.
   */
  function parseAtomFeed(xml) {
    const entries = [];
    const re = /<entry>([\s\S]*?)<\/entry>/gi;
    let m;
    while ((m = re.exec(String(xml || "")))) {
      const block = m[1];
      const author = tag(block, "author");
      entries.push({
        title: tag(block, "title"),
        summary: tag(block, "summary"),
        fromEmail: tag(author, "email").toLowerCase(),
        fromName: tag(author, "name"),
        issued: new Date(tag(block, "issued") || tag(block, "modified") || 0),
      });
    }
    entries.sort((a, b) => b.issued - a.issued);
    return entries;
  }

  /** Pull an OTP (default: 6 digits) out of a piece of text. */
  function extractOtp(text, digits) {
    const n = Number(digits) || 6;
    const s = String(text || "");
    // Prefer a number that appears right after the word OTP.
    const near = s.match(new RegExp("OTP[^0-9]{0,40}?\\b(\\d{" + n + "})\\b", "i"));
    if (near) return near[1];
    const any = s.match(new RegExp("\\b(\\d{" + n + "})\\b"));
    return any ? any[1] : null;
  }

  /** Does this feed entry look like an ERP OTP mail? */
  function isErpOtpMail(entry, senderFilter) {
    const filter = String(senderFilter || "iitkgp").toLowerCase();
    const from = (entry.fromEmail + " " + entry.fromName).toLowerCase();
    const text = (entry.title + " " + entry.summary).toLowerCase();
    return from.includes(filter) && text.includes("otp");
  }

  /**
   * Pick the OTP from feed entries.
   * notBefore: Date; mails older than this are ignored (old unread OTPs).
   * exclude: an OTP already used, so it is never filled twice.
   */
  function findOtpInFeed(entries, opts) {
    const o = opts || {};
    for (const e of entries) {
      if (o.notBefore && e.issued < o.notBefore) continue;
      if (!isErpOtpMail(e, o.senderFilter)) continue;
      const otp = extractOtp(e.title + " " + e.summary, o.digits);
      if (otp && otp !== o.exclude) return otp;
    }
    return null;
  }

  const api = { normalize, matchQuestion, parseAtomFeed, extractOtp, isErpOtpMail, findOtpInFeed };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.ErpShared = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
