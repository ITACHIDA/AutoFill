chrome.runtime.onInstalled.addListener(() => {
  console.log("Job Bid Autofill installed");
});

async function sendToActiveTab(message) {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return;
    chrome.tabs.sendMessage(tab.id, message, () => {
      const err = chrome.runtime.lastError;
      if (err && !err.message?.includes("Receiving end does not exist")) {
        console.warn("Job Bid Autofill: sendMessage error", err.message);
      }
    });
  } catch (err) {
    console.warn("Job Bid Autofill: sendMessage failed", err);
  }
}

chrome.commands.onCommand.addListener((command) => {
  if (command === "toggle-panel") {
    sendToActiveTab({ type: "TOGGLE_PANEL" });
  }
  if (command === "fill-form") {
    sendToActiveTab({ type: "FILL_REQUESTED" });
  }
});

chrome.action.onClicked.addListener(() => {
  sendToActiveTab({ type: "TOGGLE_PANEL" });
});
