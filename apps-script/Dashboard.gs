/**
 * MINI ASSESSMENT DASHBOARD: read-only data for the owner's dashboard.
 * Lives in the same Apps Script project as the logger (Code.gs), which holds SPREADSHEET_ID and reply().
 * Code.gs sends requests with action "dashboard" here. Nothing in this file writes to the sheet.
 * The access key is kept in Script properties, never in code.
 */

var DASHBOARD_TABS = ['JOINED', 'ASSESSMENTS', 'ANSWERS', 'REPORTS', 'LEADS', 'FEEDBACK', 'EVENTS', 'AI_ERRORS'];
var DASHBOARD_MAX_ROWS = 5000; // newest rows of each tab

// Run once from the editor. The key then shows in Project Settings > Script properties.
function createDashboardKey() {
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('DASHBOARD_KEY')) {
    props.setProperty('DASHBOARD_KEY', Utilities.getUuid().replace(/-/g, '').slice(0, 24));
  }
  Logger.log('Done. Copy DASHBOARD_KEY from Project Settings > Script properties.');
}

function dashboardReply(body) {
  var key = PropertiesService.getScriptProperties().getProperty('DASHBOARD_KEY');
  if (!key || String(body.key || '') !== key) {
    Utilities.sleep(1500); // slows down guessing
    return reply('error', 'Wrong key');
  }
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  var zone = ss.getSpreadsheetTimeZone();
  var tabs = {};
  DASHBOARD_TABS.forEach(function (name) { tabs[name] = dashboardRows(ss.getSheetByName(name), zone); });
  return ContentService.createTextOutput(JSON.stringify({
    status: 'success',
    generated_at: Utilities.formatDate(new Date(), zone, "yyyy-MM-dd'T'HH:mm:ss"),
    tabs: tabs
  })).setMimeType(ContentService.MimeType.JSON);
}

function dashboardRows(sheet, zone) {
  if (!sheet || sheet.getLastRow() < 2) return [];
  var columns = sheet.getLastColumn();
  var headers = sheet.getRange(1, 1, 1, columns).getValues()[0];
  var count = Math.min(sheet.getLastRow() - 1, DASHBOARD_MAX_ROWS);
  var values = sheet.getRange(sheet.getLastRow() - count + 1, 1, count, columns).getValues();
  return values.map(function (row) {
    var item = {};
    headers.forEach(function (h, i) {
      var v = row[i];
      if (!h || v === '') return;
      item[h] = v instanceof Date ? Utilities.formatDate(v, zone, "yyyy-MM-dd'T'HH:mm:ss") : v;
    });
    return item;
  }).filter(function (item) { return Object.keys(item).length > 0; });
}

// Run from the editor to confirm the sheet can be read. Logs row counts only.
function checkDashboard() {
  var key = PropertiesService.getScriptProperties().getProperty('DASHBOARD_KEY');
  var result = JSON.parse(dashboardReply({ key: key }).getContent());
  Logger.log(result.status + ' ' + DASHBOARD_TABS.map(function (n) { return n + ' ' + result.tabs[n].length; }).join(', '));
}
