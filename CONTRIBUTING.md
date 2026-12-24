# Changing the Flow Corporate demo

Read this first, and give it to your AI coding assistant if you use one.

This repository is the demo website, live at https://zzllchen.github.io/flow-corporate-demo/. It is made from a private original. Your change is copied into that original first, so the next update of the website keeps it.

**`main` is locked.** Work on a branch and send a pull request. The owner looks at it, and it goes live after their OK.

## How to work

1. First time: `git clone https://github.com/zzllchen/flow-corporate-demo.git`
2. Every time, get the newest version: `git checkout main`, then `git pull`
3. Make your own branch: `git checkout -b short-name-of-the-change`
4. Try it on your PC: run `python -m http.server 8080` in the folder, open http://localhost:8080/ and choose **Open the demo company**
5. Commit, then `git push -u origin short-name-of-the-change`
6. Open a pull request on GitHub, and send the owner its link.

One pull request for one change. Small ones go live faster. To see a fresh demo again: your name at the top right, **Reset the demo**.

## Where things are

| Part | Files |
| --- | --- |
| Screens, one or two files for each department | `corp/modules/` |
| Calculations, records, who may see what | `corp/core/` (all figures come from `logic.js`) |
| The sample company | `corp/data/light.js` |
| Malay and Chinese | `corp/words/ms.js`, `corp/words/zh.js` (the English text is the key) |
| Colours and look | `corp/css/theme.css`, then `corp/css/` |
| Name, logo and which parts are switched on | `corp/edition.js` |
| Name card scanner and the older claim tool | `js/`, `css/` |

## Rules

- **Leave the version number alone** (`?v=` in `index.html` and `corp/version.json`). The owner raises it when your change is published, and every phone and browser that has the app open then updates itself. A new file of yours in `corp/` gets the same number as the lines around it.
- **New words go in both** `ms.js` and `zh.js`.
- **At most ten of everything** in the sample company, and no list longer than ten lines.
- **Check it at phone width** (390 px) and on a computer. Nothing cut off, nothing wider than the screen.
- **Keep it calm and simple:** few words, white panels, WFC blue as the only strong colour. Use the building blocks in `corp/core/ui.js`.
- **This repository is public.** No keys, passwords, prices, real customers, real receipts or phone numbers. Sample data must be made up.
- **No server.** GitHub Pages only serves files: plain HTML, CSS and JavaScript.
- **Ask the owner first** before touching `corp/isolate.js`, `corp/core/store.js`, `auth-redirect.html`, anything about signing in, or before adding a new library or an outside service.
- **Don't edit** this file or `README.md` here. They are made by the owner's publish step.

## In the pull request, say

What changed, how you tried it (also at phone width), and anything new it stores or connects to.
