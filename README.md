# Mini Assessment dashboard

Static results page (GitHub Pages) for the Mini Assessment. Data stays in a private Google Sheet and is read
through Google Apps Script. This repository holds code only: no data, no keys.

## Parts
| File | Job |
|---|---|
| `index.html`, `styles.css`, `app.js` | The dashboard |
| `config.js` | Address of the Apps Script web app |
| `apps-script/Dashboard.gs` | Read-only data endpoint; add it to the logger's Apps Script project |

## Apps Script setup
1. Add `Dashboard.gs` to the project.
2. In `Code.gs`, inside `doPost` after the body is parsed: `if (body.action === 'dashboard') return dashboardReply(body);`
3. Run `createDashboardKey` once. The key is in Project Settings > Script properties > `DASHBOARD_KEY`.
4. Deploy as a **new** web app deployment (execute as owner, access: anyone). Leave the logger's deployment as it is.
5. Put the new address in `config.js` and push.

## Change the key
Edit or delete `DASHBOARD_KEY` in Script properties (run `createDashboardKey` again after deleting).
