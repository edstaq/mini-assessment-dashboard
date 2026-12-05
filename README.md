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
| `apps-script/Dashboard.gs` | Read-only data endpoint, part of the logger's Apps Script project |

## Apps Script setup
1. Add `Dashboard.gs` to the project.
2. In `Code.gs`, inside `doPost` after the body is parsed: `if (body.action === 'dashboard') return dashboardReply(body);`
3. Deploy as its own web app deployment (execute as owner, access: anyone). Leave the logger's deployment as it is.
4. After changing `Dashboard.gs`, edit that deployment and choose **New version**.
