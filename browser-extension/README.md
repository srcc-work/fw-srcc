# SRCC browser extension

For Chrome, Edge and other Chromium browsers, in two versions from the same code: **SRCC Teacher** and **SRCC
Admin** (`ROLE` in `config.js`). Opens a side panel on any page:

- **Today**: next class, attendance, doubts and tasks; for the office, what is waiting, today's money and tasks
- **Browser**: address and search bar, back, forward, reload, favourites, and actions for the open page. It drives the
  tab beside the panel. Sites are not shown inside the panel, because many refuse that and it would mean removing their protection
- **Board**: opens `board.html`, a full page with pens, shapes, text, accounting papers, up to 40 pages, PDF and Almira
- **Ask AI**: about a question, the selected text or the open page, with follow-up questions
- **Almira**: find and open files, add files, save the open page or selected text
- **More**: tasks, settings and portal links; for teachers also doubts, questions from text and the teaching plan

Right-click text, a link or a page for the same actions. A notification comes 10 minutes before a class, and the
icon shows how many doubts are waiting (for the office: registrations, enquiries and leave). Both can be switched off in Settings.

## Hidden while teaching

`live.js` decides whether a class is open: any tab, in any window, on `/classroom/` of the teacher portal. While
one is, `background.js` disables the panel (which closes it), hides the menu items, clears the number and sends no
notifications. `panel.js` checks again before it draws anything.

- Google Meet and Zoom in the browser count too, once the teacher allows it in Settings.
- **Hide**, or Alt+Shift+H, hides it by hand until the icon is clicked.
- The admin version knows the classrooms of the admin portal only, not those of the teacher portal.
- The board and writing on a page stay available, because students are meant to see them: click the icon, or press
  Alt+Shift+B (board) or Alt+Shift+W (write on the open page).
- An extension cannot see other recording programs (OBS, QuickTime, the Zoom app). Hide it by hand for those.

## Drawing

`draw.js` is the engine for both the board and `write.js` (writing on a web page). It is a plain script, because Chrome
can only put plain scripts into a page. The board is kept in the browser's own storage until it is saved.
Chrome lets the extension use a page after a click on its icon there, or everywhere if the person allows it in Settings.

## Build and install

    PORTAL_URL=https://<teacher portal> API_URL=https://<api> node build.mjs

Add `ROLE=ADMIN` and the admin portal's address for the office version. Without the two addresses it is built for local development. Then open `chrome://extensions`, turn on
Developer mode, choose "Load unpacked" and pick `dist`. People normally download it from Apps & Plugins in
their own portal. For automatic updates, zip `dist` and publish it in the Chrome Web Store (it can be unlisted).

## How it signs in

It reuses the portal's sign-in cookie (`host-at` for teachers, `admin-at` for the office), so nobody types a password into it. If
the sign-in has expired it asks them to open the portal. The OpenAI key stays on the server.
A page is read only when the person presses a button or menu item for it.
