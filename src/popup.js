"use strict";

const ERP_LOGIN = "https://erp.iitkgp.ac.in/";
const msg = (t) => (document.getElementById("msg").textContent = t);

document.getElementById("settings").onclick = () => chrome.runtime.openOptionsPage();

document.getElementById("run").onclick = async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab && tab.url && tab.url.startsWith("https://erp.iitkgp.ac.in/SSOAdministration/")) {
    try {
      await chrome.tabs.sendMessage(tab.id, { type: "RUN" });
      window.close();
    } catch (_) {
      msg("Reload the ERP page and try again.");
    }
  } else {
    // Not on the login page: open it; the content script auto-runs there.
    await chrome.tabs.create({ url: ERP_LOGIN });
    window.close();
  }
};
