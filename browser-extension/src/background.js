const MENU = { search: "Search the web for \"%s\"", ask: "Ask SRCC AI about this", quiz: "Make questions from this", plan: "Save to my teaching plan" };

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    for (const [id, title] of Object.entries(MENU)) chrome.contextMenus.create({ id, title, contexts: ["selection"] });
  });
});

chrome.action.onClicked.addListener((tab) => chrome.sidePanel.open({ windowId: tab.windowId }));

chrome.contextMenus.onClicked.addListener((info, tab) => {
  const text = (info.selectionText || "").slice(0, 20000);
  if (info.menuItemId === "search") return void chrome.search.query({ text: text.slice(0, 300), disposition: "NEW_TAB" });
  // The panel must be opened straight from the click, before anything is awaited.
  chrome.sidePanel.open({ windowId: tab.windowId });
  chrome.storage.session.set({ handoff: { action: info.menuItemId, text, title: tab.title || "", url: tab.url || "", at: Date.now() } });
});
