// Mini Assessment results dashboard. Reads the Google Sheet through Apps Script; writes nothing.
// Sheet text comes from the public app, so it is only ever put on the page as plain text.
(() => {
  const $ = (id) => document.getElementById(id);
  const VIEWS = ['Overview', 'Bookings', 'Assessments', 'Feedback', 'Health'];
  let data = null;
  let view = 'Overview';

  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(props)) {
      if (value === undefined || value === null) continue;
      if (name === 'class') node.className = value;
      else if (name.startsWith('on')) node.addEventListener(name.slice(2), value);
      else node.setAttribute(name, value);
    }
    for (const child of children.flat()) {
      if (child === undefined || child === null || child === false || child === '') continue;
      node.append(child instanceof Node ? child : String(child));
    }
    return node;
  }

  /* ---------- loading ---------- */

  async function load() {
    // text/plain avoids a CORS pre-check
    const response = await fetch(window.DASHBOARD_API, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'dashboard' }),
    });
    const result = await response.json();
    if (result.status !== 'success') throw new Error(result.message || 'Could not load');
    data = result;
  }

  async function refresh() {
    $('refresh').disabled = true;
    $('app-error').textContent = '';
    try {
      await load();
      fillFilters();
      render();
    } catch (error) {
      if (!data) $('updated').textContent = '';
      $('app-error').textContent = data ? 'Refresh failed. The figures shown are from the last successful load.' : 'Could not reach the sheet. Tap Refresh to try again.';
    } finally {
      $('refresh').disabled = false;
    }
  }

  /* ---------- filtering ---------- */

  const rows = (tab) => (data.tabs[tab] || []);
  const when = (r) => r.timestamp || r.created_at || r.submitted_at || '';
  const isTest = (r) => /test/i.test(`${r.source || ''} ${r.campaign || ''}`);

  function fillFilters() {
    for (const [id, field, label] of [['f-source', 'source', 'All sources'], ['f-campaign', 'campaign', 'All campaigns']]) {
      const select = $(id);
      const chosen = select.value;
      const values = [...new Set(['JOINED', 'ASSESSMENTS', 'LEADS'].flatMap((t) => rows(t).map((r) => String(r[field] || ''))))].filter(Boolean).sort();
      select.replaceChildren(el('option', { value: '' }, label), ...values.map((v) => el('option', { value: v }, v)));
      select.value = values.includes(chosen) ? chosen : '';
    }
  }

  function filtered() {
    const days = $('f-range').value;
    let from = '';
    if (days !== 'all') {
      // generated_at is the sheet's own clock (India time)
      const start = new Date(`${data.generated_at.slice(0, 10)}T00:00:00Z`);
      start.setUTCDate(start.getUTCDate() - (Number(days) - 1));
      from = start.toISOString().slice(0, 10);
    }
    const source = $('f-source').value;
    const campaign = $('f-campaign').value;
    const hideTest = $('f-test').checked;
    const out = {};
    for (const tab of Object.keys(data.tabs)) {
      out[tab] = rows(tab).filter((r) => {
        if (from && String(when(r)).slice(0, 10) < from) return false;
        if (source && String(r.source) !== source) return false;
        if (campaign && String(r.campaign) !== campaign) return false;
        if (hideTest && isTest(r)) return false;
        return true;
      });
    }
    return out;
  }

  /* ---------- pieces ---------- */

  const date = (s) => {
    const m = /^(\d{4})-(\d\d)-(\d\d)(?:T(\d\d):(\d\d))?/.exec(String(s || ''));
    if (!m) return String(s || '');
    const month = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m[2] - 1];
    return `${Number(m[3])} ${month}${m[4] ? `, ${m[4]}:${m[5]}` : ''}`;
  };
  const newest = (list) => [...list].sort((a, b) => String(when(b)).localeCompare(String(when(a))));
  const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '–');
  const card = (title, ...body) => el('section', { class: 'card' }, title && el('h2', {}, title), ...body);
  const empty = (text) => el('p', { class: 'muted' }, text);
  const tile = (label, value, note) => el('div', { class: 'card tile' }, el('div', { class: 'muted' }, label), el('div', { class: 'value' }, value), el('div', { class: 'muted' }, note));

  function bars(entries, note) {
    if (!entries.length) return empty('No data yet.');
    const max = Math.max(...entries.map((e) => e[1]), 1);
    return el('div', {}, entries.map(([label, value]) => {
      const fill = el('div', { class: 'fill' });
      fill.style.width = `${(value / max) * 100}%`;
      return el('div', { class: 'hbar' }, el('span', {}, label), el('div', { class: 'track' }, fill), el('span', { class: 'num' }, note ? note(value) : value));
    }));
  }

  function tally(list, pick, limit = 8) {
    const counts = new Map();
    for (const item of list) for (const value of [].concat(pick(item) || [])) {
      const name = String(value).trim();
      if (name) counts.set(name, (counts.get(name) || 0) + 1);
    }
    const sorted = [...counts].sort((a, b) => b[1] - a[1]);
    if (sorted.length <= limit) return sorted;
    return [...sorted.slice(0, limit - 1), ['Other', sorted.slice(limit - 1).reduce((s, e) => s + e[1], 0)]];
  }

  function tooltip(node, text) {
    const tip = $('tip');
    const show = () => {
      tip.textContent = text;
      tip.hidden = false;
      const box = node.getBoundingClientRect();
      tip.style.left = `${Math.max(8, Math.min(box.left, innerWidth - tip.offsetWidth - 8))}px`;
      tip.style.top = `${Math.max(8, box.top - tip.offsetHeight - 6)}px`;
    };
    const hide = () => { tip.hidden = true; };
    node.addEventListener('pointerenter', show);
    node.addEventListener('focus', show);
    node.addEventListener('pointerleave', hide);
    node.addEventListener('blur', hide);
    return node;
  }

  function daily(f) {
    const day = (r) => String(when(r)).slice(0, 10);
    const all = [...f.JOINED, ...f.ASSESSMENTS, ...f.LEADS].map(day).filter((d) => /^\d{4}-/.test(d)).sort();
    if (!all.length) return empty('No visits in this period.');
    const days = [];
    for (const d = new Date(`${all[0]}T00:00:00Z`); d.toISOString().slice(0, 10) <= all[all.length - 1]; d.setUTCDate(d.getUTCDate() + 1)) days.push(d.toISOString().slice(0, 10));
    const shown = days.slice(-60).map((d) => ({ d, opened: f.JOINED.filter((r) => day(r) === d).length, started: f.ASSESSMENTS.filter((r) => day(r) === d).length, booked: f.LEADS.filter((r) => day(r) === d).length }));
    const max = Math.max(...shown.map((s) => s.opened), 1);
    return el('div', {},
      el('p', { class: 'muted' }, `Highest day: ${max === 1 && !shown.some((s) => s.opened) ? 0 : max} opened`),
      el('div', { class: 'columns' }, shown.map((s) => {
        const text = `${date(s.d)}\nOpened ${s.opened}\nStarted ${s.started}\nBooked ${s.booked}`;
        const fill = el('i');
        fill.style.height = `${(s.opened / max) * 100}%`;
        return tooltip(el('button', { type: 'button', class: 'column', 'aria-label': text.replace(/\n/g, ', ') }, fill), text);
      })),
      el('div', { class: 'axis' }, el('span', {}, date(shown[0].d)), shown.length > 1 && el('span', {}, date(shown[shown.length - 1].d))));
  }

  const reached = (a) => a.status === 'Report seen' || a.status === 'Booked';

  function sourceTable(f) {
    const groups = new Map();
    const group = (r) => {
      const name = `${r.source || 'direct'} / ${r.campaign || 'none'}`;
      if (!groups.has(name)) groups.set(name, { opened: 0, started: 0, report: 0, booked: 0 });
      return groups.get(name);
    };
    f.JOINED.forEach((r) => group(r).opened++);
    f.ASSESSMENTS.forEach((r) => { group(r).started++; if (reached(r)) group(r).report++; });
    f.LEADS.forEach((r) => group(r).booked++);
    if (!groups.size) return empty('No data yet.');
    return el('div', { class: 'scroll' }, el('table', {},
      el('thead', {}, el('tr', {}, ['Source', 'Opened', 'Started', 'Report', 'Booked'].map((h) => el('th', {}, h)))),
      el('tbody', {}, [...groups].sort((a, b) => b[1].opened - a[1].opened).map(([name, g]) => el('tr', {}, [[name.split(' / ')[0], el('small', {}, name.split(' / ')[1])], g.opened, g.started, g.report, g.booked].map((v) => el('td', {}, v)))))));
  }

  /* ---------- views ---------- */

  const views = {
    Overview(f) {
      const opened = f.JOINED.length;
      const started = f.ASSESSMENTS.length;
      const report = f.ASSESSMENTS.filter(reached).length;
      const booked = f.LEADS.length;
      const split = (v) => String(v || '').split(';');
      return [
        el('div', { class: 'tiles' }, tile('Opened', opened, 'visits'), tile('Started', started, `${pct(started, opened)} of opened`), tile('Report seen', report, `${pct(report, started)} of started`), tile('Bookings', booked, `${pct(booked, opened)} of opened`)),
        el('div', { class: 'grid' },
          card('Funnel', bars([['Opened', opened], ['Started', started], ['Report seen', report], ['Booked', booked]])),
          card('Visits per day', daily(f))),
        card('By source and campaign', sourceTable(f)),
        el('div', { class: 'grid' },
          card('Class', bars(tally(f.ASSESSMENTS, (a) => a.grade, 14))),
          card('Syllabus', bars(tally(f.ASSESSMENTS, (a) => a.syllabus))),
          card('Who answered', bars(tally(f.ASSESSMENTS, (a) => a.respondent_role))),
          card('Language', bars(tally(f.ASSESSMENTS, (a) => a.language))),
          card('Main focus areas', bars(tally(f.ASSESSMENTS, (a) => split(a.focus_areas)))),
          card('Phone or computer', bars(tally(f.JOINED, (r) => r.device)))),
      ];
    },

    Bookings(f) {
      const note = card('', empty('This page is open to anyone with the link, so only the last 4 digits are shown. Full numbers are in the LEADS tab of the Google Sheet.'));
      if (!f.LEADS.length) return [note, card('', empty('No bookings in this period.'))];
      return [note, ...newest(f.LEADS).map((lead) => el('article', { class: 'card item' },
        el('div', { class: 'top' }, el('span', { class: 'phone' }, lead.phone_last4 ? `•••••• ${lead.phone_last4}` : 'No number'), el('span', { class: 'badge' }, lead.call_status || 'New')),
        el('div', {}, [lead.grade, lead.syllabus, lead.respondent_role].filter(Boolean).join(' · ')),
        el('div', { class: 'muted' }, [date(lead.submitted_at), `${lead.source || 'direct'} / ${lead.campaign || 'none'}`, lead.language].filter(Boolean).join(' · '))))];
    },

    Assessments(f) {
      if (!f.ASSESSMENTS.length) return [card('', empty('No assessments in this period.'))];
      return newest(f.ASSESSMENTS).slice(0, 200).map((a) => el('article', { class: 'card item' },
        el('div', { class: 'top' }, el('strong', {}, [a.grade, a.syllabus, a.respondent_role].filter(Boolean).join(' · ') || 'Assessment'), el('span', { class: 'badge' }, a.status || 'Started')),
        a.focus_areas && el('div', {}, `Focus: ${a.focus_areas}`),
        el('div', { class: 'muted' }, `${date(a.created_at)} · ${a.source || 'direct'} / ${a.campaign || 'none'} · ${a.questions_answered || 0} answers`)));
    },

    Feedback(f) {
      const rated = f.FEEDBACK.map((r) => Number(r.rating)).filter((n) => n > 0);
      const average = rated.length ? (rated.reduce((a, b) => a + b, 0) / rated.length).toFixed(1) : '–';
      return [
        el('div', { class: 'tiles' }, tile('Feedback received', f.FEEDBACK.length, 'entries'), tile('Average rating', average, `from ${rated.length} ratings`)),
        card('Ratings given', bars(tally(f.FEEDBACK, (r) => (r.rating ? `Rating ${r.rating}` : '')))),
        card('', empty('Written comments stay in the FEEDBACK tab of the Google Sheet.')),
      ];
    },

    Health(f) {
      return [
        el('div', { class: 'grid' },
          card('What visitors tapped', bars(tally(f.EVENTS, (r) => r.event, 14))),
          card('AI problems by type', bars(tally(f.AI_ERRORS, (r) => r.error_type)))),
        card('Latest AI problems', f.AI_ERRORS.length ? el('dl', {}, newest(f.AI_ERRORS).slice(0, 30).map((r) => el('div', {},
          el('dt', {}, date(r.timestamp)),
          el('dd', {}, [r.step, r.model, r.error_type].filter(Boolean).join(' · '))))) : empty('No AI problems in this period.')),
      ];
    },
  };

  function render() {
    $('tip').hidden = true;
    $('updated').textContent = `Updated ${date(data.generated_at)} (India time)`;
    $('nav').replaceChildren(...VIEWS.map((v) => el('button', { type: 'button', 'aria-current': v === view ? 'page' : undefined, onclick: () => { view = v; render(); } }, v)));
    $('view').replaceChildren(...views[view](filtered()).flat().filter(Boolean));
  }

  $('refresh').addEventListener('click', refresh);
  for (const id of ['f-range', 'f-source', 'f-campaign', 'f-test']) $(id).addEventListener('change', render);
  addEventListener('scroll', () => { $('tip').hidden = true; }, { passive: true });
  // keeps the figures fresh while the page is open and in view
  setInterval(() => { if (!document.hidden) refresh(); }, 5 * 60 * 1000);

  localStorage.removeItem('ma-dashboard-key'); // left over from the locked version
  $('updated').textContent = 'Loading…';
  refresh();
})();
