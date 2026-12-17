"use strict";

const DEFAULTS = {
  userId: "",
  password: "",
  qa: [],
  gmailAccount: 0,
  senderFilter: "iitkgp",
  otpDigits: 6,
  autoRun: true,
  autoLogin: false,
};

const el = (id) => document.getElementById(id);
const qaBox = el("qa");

function addQaRow(question = "", answer = "") {
  const row = document.createElement("div");
  row.className = "qa-row";
  row.innerHTML =
    '<input type="text" class="q" placeholder="Question, e.g. My mother name">' +
    '<input type="password" class="a" placeholder="Answer">' +
    '<button type="button" title="Remove">✕</button>';
  row.querySelector(".q").value = question;
  row.querySelector(".a").value = answer;
  row.querySelector("button").onclick = () => row.remove();
  qaBox.appendChild(row);
}

async function load() {
  const { settings } = await chrome.storage.local.get("settings");
  const s = { ...DEFAULTS, ...(settings || {}) };
  el("userId").value = s.userId;
  el("password").value = s.password;
  el("gmailAccount").value = s.gmailAccount;
  el("senderFilter").value = s.senderFilter;
  el("otpDigits").value = s.otpDigits;
  el("autoRun").checked = s.autoRun;
  el("autoLogin").checked = s.autoLogin;
  qaBox.innerHTML = "";
  (s.qa.length ? s.qa : [{}, {}, {}]).forEach((r) => addQaRow(r.question, r.answer));
}

el("addQa").onclick = () => addQaRow();

el("form").onsubmit = async (e) => {
  e.preventDefault();
  const qa = [...qaBox.querySelectorAll(".qa-row")]
    .map((r) => ({ question: r.querySelector(".q").value.trim(), answer: r.querySelector(".a").value.trim() }))
    .filter((r) => r.question && r.answer);
  const settings = {
    userId: el("userId").value.trim(),
    password: el("password").value,
    qa,
    gmailAccount: Number(el("gmailAccount").value) || 0,
    senderFilter: el("senderFilter").value.trim() || "iitkgp",
    otpDigits: Number(el("otpDigits").value) || 6,
    autoRun: el("autoRun").checked,
    autoLogin: el("autoLogin").checked,
  };
  await chrome.storage.local.set({ settings });
  el("status").textContent = "Saved ✓";
  setTimeout(() => (el("status").textContent = ""), 2500);
};

el("clear").onclick = async () => {
  if (!confirm("Delete your saved ERP login, answers and settings from this browser?")) return;
  await chrome.storage.local.clear();
  await load();
  el("status").textContent = "Deleted.";
};

load();
