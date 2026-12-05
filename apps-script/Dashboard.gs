/**
 * MINI ASSESSMENT DASHBOARD: read-only figures for the open dashboard (no access key).
 * Anyone can call this, so only the columns listed below ever leave the sheet, plus the LAST 4 digits of a
 * booking's phone. Never add full numbers, names, ticket or evaluation IDs, answers, report text, comments,
 * notes or error details.
 * This is its own Apps Script project, used only by the dashboard. Nothing here writes to the sheet.
 */

var SPREADSHEET_ID = '1-GcffFH0XPjoCB-xj_3US5DTiRvANd7GkBHpJnUoDO8';

function doPost() {
  try {
    return dashboardReply();
  } catch (error) {
    console.error(error);
    return reply('error', 'Could not read the sheet');
  }
}

function doGet() {
  return reply('online', 'Mini Assessment dashboard data is active.');
}

function reply(status, message) {
  return ContentService.createTextOutput(JSON.stringify({ status: status, message: message }))
    .setMimeType(ContentService.MimeType.JSON);
}

var PUBLIC_COLUMNS = {
  JOINED: 'timestamp source campaign device',
  ASSESSMENTS: 'created_at source campaign status respondent_role grade syllabus language focus_areas questions_answered',
  LEADS: 'submitted_at source campaign respondent_role grade syllabus language call_status',
  FEEDBACK: 'timestamp rating',
  EVENTS: 'timestamp event',
  AI_ERRORS: 'timestamp step model error_type'
};
// These tabs have no source or campaign of their own: it is looked up by visit, and the ID is not sent
var TAGGED_BY_VISIT = ['FEEDBACK', 'EVENTS', 'AI_ERRORS'];
var DASHBOARD_MAX_ROWS = 5000; // newest rows of each tab

function dashboardReply() {
  var cache = CacheService.getScriptCache();
  var text = cache.get('dashboard');
  if (!text) {
    text = JSON.stringify(dashboardData());
    // a short memory, so many page loads do not use up the quota the logger needs
    if (text.length < 90000) cache.put('dashboard', text, 60);
  }
  return ContentService.createTextOutput(text).setMimeType(ContentService.MimeType.JSON);
}

function dashboardData() {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  var zone = ss.getSpreadsheetTimeZone();
  var all = {};
  Object.keys(PUBLIC_COLUMNS).forEach(function (name) { all[name] = dashboardRows(ss.getSheetByName(name), zone); });
  var visits = {};
  ['LEADS', 'ASSESSMENTS', 'JOINED'].forEach(function (name) {
    all[name].forEach(function (r) { if (r.source || r.campaign) visits[r.evaluation_id] = r; });
  });
  var tabs = {};
  Object.keys(PUBLIC_COLUMNS).forEach(function (name) {
    var columns = PUBLIC_COLUMNS[name].split(' ');
    tabs[name] = all[name].map(function (r) {
      var item = {};
      columns.forEach(function (h) { if (r[h] !== undefined) item[h] = r[h]; });
      if (name === 'LEADS') {
        var digits = String(r.phone || '').replace(/[^0-9]/g, '');
        if (digits.length >= 8) item.phone_last4 = digits.slice(-4); // never the whole number
      }
      if (TAGGED_BY_VISIT.indexOf(name) > -1) {
        var visit = visits[r.evaluation_id] || {};
        item.source = visit.source;
        item.campaign = visit.campaign;
      }
      return item;
    });
  });
  return { status: 'success', generated_at: Utilities.formatDate(new Date(), zone, "yyyy-MM-dd'T'HH:mm:ss"), tabs: tabs };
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

// Run from the editor to confirm the sheet can be read. Logs row counts and the columns sent out.
function checkDashboard() {
  var result = dashboardData();
  Logger.log(result.status + ' ' + Object.keys(result.tabs).map(function (n) {
    var columns = {};
    result.tabs[n].forEach(function (r) { Object.keys(r).forEach(function (k) { columns[k] = 1; }); });
    return n + ' ' + result.tabs[n].length + ' [' + Object.keys(columns).join(' ') + ']';
  }).join(', '));
}
