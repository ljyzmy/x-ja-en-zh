const input = document.querySelector("#enabled");

function setToggle(enabled) {
  if (!input) return;
  input.checked = enabled !== false;
}

try {
  chrome.storage.sync.get({ enabled: true }, (stored) => {
    if (chrome.runtime.lastError) {
      setToggle(true);
      return;
    }
    setToggle(stored && stored.enabled);
  });
} catch (error) {
  setToggle(true);
}

if (input) {
  input.addEventListener("change", () => {
    try {
      chrome.storage.sync.set({ enabled: input.checked });
    } catch (error) {}
  });
}
