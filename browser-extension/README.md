# SRCC Teacher browser extension

For Chrome, Edge and other Chromium browsers. Opens a side panel on any page:

- **Today**: next class with a countdown, attendance, doubts waiting, tasks
- **Ask AI**: about a question, the selected text or the open page, with follow-up questions
- **Almira**: find and open files, add files, save the open page or selected text
- **Doubts**: answer students, with an optional AI draft
- **More**: web search, questions from text to a draft test, teaching plan, tasks, settings, portal links

Right-click text, a link or a page for the same actions. A notification comes 10 minutes before a class, and the
icon shows how many doubts are waiting. Both can be switched off in Settings.

## Hidden while teaching

`live.js` decides whether a class is open: any tab, in any window, on `/classroom/` of the teacher portal. While
one is, `background.js` disables the panel (which closes it), hides the menu items, clears the number and sends no
notifications. `panel.js` checks again before it draws anything.

- Google Meet and Zoom in the browser count too, once the teacher allows it in Settings.
- **Hide**, or Alt+Shift+H, hides it by hand until the icon is clicked.
- An extension cannot see other recording programs (OBS, QuickTime, the Zoom app). Hide it by hand for those.

## Build and install

    PORTAL_URL=https://<teacher portal> API_URL=https://<api> node build.mjs

Without the two addresses it is built for local development. Then open `chrome://extensions`, turn on
Developer mode, choose "Load unpacked" and pick `dist`. To give it to all teachers, zip `dist` and publish it
in the Chrome Web Store (it can be unlisted).

## How it signs in

It reuses the teacher portal's sign-in cookie (`host-at`), so teachers never type a password into it. If
the sign-in has expired it asks them to open the portal. The OpenAI key stays on the server.
A page is read only when the teacher clicks the icon or a menu item on it.
