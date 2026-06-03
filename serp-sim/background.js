// Click toolbar icon → open simulator tab (or focus existing one)
chrome.action.onClicked.addListener(async () => {
  const simUrl = chrome.runtime.getURL('simulator.html');

  // Check if simulator tab already exists
  const tabs = await chrome.tabs.query({ url: simUrl });
  if (tabs.length > 0) {
    // Focus existing tab
    await chrome.tabs.update(tabs[0].id, { active: true });
    await chrome.windows.update(tabs[0].windowId, { focused: true });
  } else {
    // Open new tab
    await chrome.tabs.create({ url: simUrl });
  }
});
