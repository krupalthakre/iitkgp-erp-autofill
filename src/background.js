/*
 * Service worker. Its only job: look in Gmail for the ERP OTP mail.
 *
 * Method 1: Gmail's Atom feed (unread inbox mail), using your existing Gmail
 *           login in this browser. No OAuth, no API key.
 * Method 2: if the feed fails, read the inbox list of an open Gmail tab.
 *
 * The content script asks once every few seconds ("CHECK_OTP"), so each
 * request here is short and the worker never has to stay alive for long.
 */
importScripts("lib/shared.js");

const { parseAtomFeed, findOtpInFeed, extractOtp } = self.ErpShared;

async function getSettings() {
  const { settings } = await chrome.storage.local.get("settings");
  return settings || {};
}

async function otpFromAtomFeed(s, opts) {
  const account = Number(s.gmailAccount) || 0;
  const url = `https://mail.google.com/mail/u/${account}/feed/atom?_=${Date.now()}`;
  const res = await fetch(url, { credentials: "include", cache: "no-store" });
  if (!res.ok || /accounts\.google\.com/.test(res.url)) {
    throw new Error(`Gmail feed unavailable (HTTP ${res.status}). Are you signed in to Gmail account #${account} in this browser?`);
  }
  const xml = await res.text();
  return findOtpInFeed(parseAtomFeed(xml), opts);
}

/** Runs inside the Gmail tab: return text of unread inbox rows. */
function readUnreadGmailRows() {
  return [...document.querySelectorAll("tr.zA.zE")].slice(0, 15).map((r) => r.innerText);
}

async function otpFromGmailTab(s, opts) {
  const tabs = await chrome.tabs.query({ url: "https://mail.google.com/*" });
  for (const tab of tabs) {
    try {
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: readUnreadGmailRows,
      });
      const filter = String(s.senderFilter || "iitkgp").toLowerCase();
      for (const row of result || []) {
        const text = row.toLowerCase();
        if (!text.includes("otp")) continue;
        // Row text shows the sender's display name, not always the address,
        // so accept the row when it mentions ERP / the filter word.
        if (!text.includes(filter) && !text.includes("erp")) continue;
        const otp = extractOtp(row, opts.digits);
        if (otp && otp !== opts.exclude) return otp;
      }
    } catch (_) {
      /* tab not scriptable (e.g. still loading) – try the next one */
    }
  }
  return null;
}

async function checkOtp(msg) {
  const s = await getSettings();
  const opts = {
    notBefore: msg.since ? new Date(msg.since) : null,
    exclude: msg.exclude || null,
    senderFilter: s.senderFilter || "iitkgp",
    digits: Number(s.otpDigits) || 6,
  };
  let feedError = null;
  try {
    const otp = await otpFromAtomFeed(s, opts);
    if (otp) return { otp, via: "gmail-feed" };
  } catch (e) {
    feedError = e.message;
  }
  const otp = await otpFromGmailTab(s, opts);
  if (otp) return { otp, via: "gmail-tab" };
  return { otp: null, feedError };
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg && msg.type === "CHECK_OTP") {
    checkOtp(msg).then(sendResponse, (e) => sendResponse({ otp: null, feedError: e.message }));
    return true; // async response
  }
  if (msg && msg.type === "OPEN_OPTIONS") {
    chrome.runtime.openOptionsPage();
  }
  return false;
});

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === "install") chrome.runtime.openOptionsPage();
});
