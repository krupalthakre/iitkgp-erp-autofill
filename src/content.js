/*
 * Runs on the IIT KGP ERP login page.
 *
 * The page's own flow (read from its inline script):
 *   1. blur on #user_id  -> POST getSecurityQues.htm -> question put in #question,
 *                           #answer becomes editable
 *   2. input on #answer  -> #getotp button enabled
 *   3. click #getotp     -> POST getEmilOTP.htm -> mail sent, #email_otp1 editable
 *   4. #loginFormSubmitButton submits #loginForm
 * We drive exactly those steps, then fetch the OTP from Gmail via the worker.
 */
(function () {
  "use strict";

  const form = document.getElementById("loginForm");
  const $ = (id) => document.getElementById(id);
  if (!form || !$("user_id")) return; // not the login form

  const { matchQuestion, normalize } = globalThis.ErpShared;
  const DEFAULT_QUESTION_TEXT = "security question";
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let otpWatcherRunning = false;
  let running = false;

  // ---------- small UI ----------
  let toastEl;
  function toast(text, kind) {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.id = "erp-autofill-toast";
      document.documentElement.appendChild(toastEl);
    }
    toastEl.className = kind || "info";
    toastEl.textContent = "ERP Autofill: " + text;
    toastEl.style.display = "block";
    clearTimeout(toastEl._t);
    if (kind !== "error") toastEl._t = setTimeout(() => (toastEl.style.display = "none"), 8000);
  }

  // ---------- DOM helpers ----------
  function setValue(el, value) {
    el.focus();
    el.value = value;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  async function waitFor(check, timeoutMs, stepMs) {
    const end = Date.now() + timeoutMs;
    while (Date.now() < end) {
      const v = check();
      if (v) return v;
      await sleep(stepMs || 200);
    }
    return null;
  }

  function currentQuestion() {
    const t = ($("question")?.textContent || "").trim();
    return normalize(t) && normalize(t) !== DEFAULT_QUESTION_TEXT ? t : null;
  }

  function errorPopupText() {
    const popup = document.querySelector(".swal2-popup.swal2-icon-error, .swal2-icon-error");
    return popup ? (document.querySelector(".swal2-html-container")?.textContent || "error").trim() : null;
  }

  async function getSettings() {
    const { settings } = await chrome.storage.local.get("settings");
    return settings || {};
  }

  // ---------- step 1: security question ----------
  async function loadQuestion(userId) {
    $("user_id").dispatchEvent(new Event("blur")); // page's jQuery handler fetches it
    let q = await waitFor(currentQuestion, 6000);
    if (q) return q;

    // Fallback: ask the server ourselves, same request the page makes.
    const res = await fetch("getSecurityQues.htm", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "user_id=" + encodeURIComponent(userId),
      credentials: "include",
    });
    const text = (await res.text()).trim();
    if (!text || text.includes("FALSE")) return null;
    $("question").textContent = text;
    $("answer").readOnly = false;
    return text;
  }

  // ---------- step 3+: OTP ----------
  async function watchForOtp(requestedAt) {
    if (otpWatcherRunning) return;
    otpWatcherRunning = true;
    try {
      // Wait for the page to confirm the OTP was sent (field unlocks).
      const sent = await waitFor(() => {
        if (errorPopupText()) return "error";
        return $("email_otp1").readOnly === false ? "ok" : null;
      }, 20000, 300);
      if (sent !== "ok") {
        toast(sent === "error" ? "ERP refused to send the OTP: " + errorPopupText() : "OTP was not sent (no reply from ERP).", "error");
        return;
      }

      const s = await getSettings();
      const { lastOtp } = await chrome.storage.local.get("lastOtp");
      toast("OTP sent. Watching Gmail...");

      let lastError = null;
      const end = Date.now() + 120000;
      while (Date.now() < end) {
        if ($("email_otp1").value.trim()) return; // user typed it themselves
        const r = await chrome.runtime.sendMessage({
          type: "CHECK_OTP",
          since: requestedAt - 60000, // allow for clock skew
          exclude: lastOtp || null,
        });
        if (r && r.otp) {
          setValue($("email_otp1"), r.otp);
          await chrome.storage.local.set({ lastOtp: r.otp });
          if (s.autoLogin) {
            toast("OTP filled (" + r.via + "). Logging in...", "ok");
            await sleep(400);
            $("loginFormSubmitButton").click();
          } else {
            toast("OTP filled (" + r.via + "). Press Log In.", "ok");
            $("loginFormSubmitButton").focus();
          }
          return;
        }
        lastError = r && r.feedError;
        await sleep(3000);
      }
      toast("No OTP mail found in 2 minutes." + (lastError ? " " + lastError : "") + " Type it manually.", "error");
    } finally {
      otpWatcherRunning = false;
    }
  }

  // Whoever clicks "Get OTP" (us or you), learn the answer and start watching.
  $("getotp").addEventListener("click", async () => {
    const requestedAt = Date.now();
    const q = currentQuestion();
    const a = $("answer").value.trim();
    if (q && a) {
      const s = await getSettings();
      const qa = Array.isArray(s.qa) ? s.qa.slice() : [];
      if (!matchQuestion(q, qa)) {
        qa.push({ question: q, answer: a });
        await chrome.storage.local.set({ settings: { ...s, qa } });
        toast("Remembered the answer for '" + q + "'.", "ok");
      }
    }
    watchForOtp(requestedAt);
  });

  // ---------- main ----------
  async function run() {
    if (running) return;
    running = true;
    try {
      const s = await getSettings();
      if (!s.userId || !s.password) {
        toast("Add your User ID and password in the extension settings first.", "error");
        chrome.runtime.sendMessage({ type: "OPEN_OPTIONS" });
        return;
      }

      setValue($("user_id"), s.userId);
      setValue($("password"), s.password);
      toast("Getting security question...");

      const q = await loadQuestion(s.userId);
      if (!q) {
        toast("ERP did not return a security question. Check the User ID.", "error");
        return;
      }

      const answer = matchQuestion(q, s.qa);
      if (!answer) {
        $("answer").focus();
        toast("New question '" + q + "'. Type the answer and press Get OTP; it will be remembered.", "info");
        return;
      }
      setValue($("answer"), answer);

      const btn = await waitFor(() => (!$("getotp").disabled ? $("getotp") : null), 5000);
      if (!btn) {
        toast("Get OTP button stayed disabled (OTP cooldown?). Try again in a minute.", "error");
        return;
      }
      btn.click(); // our click listener above starts the OTP watcher
    } catch (e) {
      toast("Error: " + e.message, "error");
    } finally {
      running = false;
    }
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === "RUN") run();
  });

  // Auto-run, at most once per 90 s per tab, so a failed login can't loop
  // and spam OTP requests.
  (async () => {
    const s = await getSettings();
    if (s.autoRun === false) return;
    const KEY = "erpAutofillLastRun";
    const last = Number(sessionStorage.getItem(KEY) || 0);
    if (Date.now() - last < 90000) {
      toast("Skipped auto-fill (ran less than 90 s ago). Use the toolbar button to run it.");
      return;
    }
    sessionStorage.setItem(KEY, String(Date.now()));
    await sleep(500); // let the page's $(document).ready handlers bind first
    run();
  })();
})();
