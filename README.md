# Mini Assessment dashboard

Static results page (GitHub Pages) for the Mini Assessment. Data stays in a Google Sheet and is read
through Google Apps Script. The page is **open to anyone with the link** (owner's choice), so the script sends
only the columns in `PUBLIC_COLUMNS` and the last 4 digits of a booking's phone: no full numbers, names, IDs,
answers, report text or comments.

## Parts
| File | Job |
|---|---|
| `index.html`, `styles.css`, `app.js` | The dashboard |
| `config.js` | Address of the Apps Script web app |
| `apps-script/Dashboard.gs` | Read-only data endpoint: the `Code.gs` of its own Apps Script project |

## Apps Script setup
Project "Mini Assessment Dashboard" (separate from the logger):
https://script.google.com/home/projects/1nKxqsegJg4D2roDutKnoU_aLhlAx7zkOIpN5FFt1sxH7lObJVw684TGZ/edit

1. Paste `apps-script/Dashboard.gs` into `Code.gs` and save.
2. Deploy as a web app (execute as owner, access: anyone); put its address in `config.js`.
3. After a change, edit that deployment and choose **New version**, so the address stays the same.
