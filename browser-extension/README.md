# SRCC Teacher browser extension

For Chrome, Edge and other Chromium browsers. Opens a side panel on any page:

- **Today**: classes, attendance, and links to the rest of the portal
- **Search**: web search, with NCERT, CBSE, ICAI, YouTube and PDF filters
- **Ask AI**: about a question, the selected text or the open page
- **Questions**: turn text into easy, medium and hard questions and save a draft test
- **Doubts**: answer students, with an optional AI draft
- **Plan**: save to the teaching plan

Right-click selected text for the same actions.

## Build and install

    PORTAL_URL=https://<teacher portal> API_URL=https://<api> node build.mjs

Without the two addresses it is built for local development. Then open `chrome://extensions`, turn on
Developer mode, choose "Load unpacked" and pick `dist`. To give it to all teachers, zip `dist` and publish it
in the Chrome Web Store (it can be unlisted).

## How it signs in

It reuses the teacher portal's sign-in cookie (`host-at`), so teachers never type a password into it. If
the sign-in has expired it asks them to open the portal. The OpenAI key stays on the server.
A page is read only when the teacher clicks the icon or a menu item on it.
