// Mini Assessment results dashboard. Reads the Google Sheet through Apps Script; writes nothing.
// Sheet text comes from the public app, so it is only ever put on the page as plain text.
(() => {
  const $ = (id) => document.getElementById(id);
  const STORE = 'ma-dashboard-key';
  const VIEWS = ['Overview', 'Bookings', 'Assessments', 'Feedback', 'Health'];
  let key = localStorage.getItem(STORE) || '';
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
    // POST keeps the key out of the address; text/plain avoids a CORS pre-check
    const response = await fetch(window.DASHBOARD_API, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'dashboard', key }),
    });
    const result = await response.json();
    if (result.status !== 'success') throw new Error(result.message || 'Could not load');
    data = result;
  }

  async function open(remember) {
    const button = $('lock-form').querySelector('button');
    button.disabled = true;
    button.textContent = 'Opening…';
    $('lock-error').textContent = '';
    try {
      await load();
      if (remember) localStorage.setItem(STORE, key);
      $('lock').hidden = true;
      $('app').hidden = false;
      fillFilters();
      render();
    } catch (error) {
      if (error.message === 'Wrong key') localStorage.removeItem(STORE);
      $('lock-error').textContent = error.message === 'Wrong key' ? 'Wrong key.' : 'Could not reach the sheet. Try again.';
    } finally {
      button.disabled = false;
      button.textContent = 'Open dashboard';
    }
  }

  async function refresh() {
    $('refresh').disabled = true;
    $('app-error').textContent = '';
    try {
      await load();
      fillFilters();
      render();
    } catch (error) {
      $('app-error').textContent = 'Refresh failed. The figures shown are from the last successful load.';
    } finally {
      $('refresh').disabled = false;
    }
  }

  /* ---------- filtering ---------- */

  const rows = (tab) => (data.tabs[tab] || []);
  const when = (r) => r.timestamp || r.created_at || r.submitted_at || '';
  const isTest = (r) => /test/i.test(`${r.source || ''} ${r.campaign || ''}`) || /^0+$|^910+$/.test(String(r.phone || ''));

  function fillFilters() {
    for (const [id, field, label] of [['f-source', 'source', 'All sources'], ['f-campaign', 'campaign', 'All campaigns']]) {
      const select = $(id);
      const chosen = select.value;
      const values = [...new Set(['JOINED', 'ASSESSMENTS', 'LEADS'].flatMap((t) => rows(t).map((r) => String(r[field] || ''))))].filter(Boolean).sort();
      select.replaceChildren(el('option', { value: '' }, label), ...values.map((v) => el('option', { value: v }, v)));
      select.value = values.includes(chosen) ? chosen : '';
    }
  }

  // source and campaign of a visit, for tabs that do not carry them
  function tagsById() {
    const map = new Map();
    for (const tab of ['LEADS', 'ASSESSMENTS', 'JOINED'])
      for (const r of rows(tab)) if (r.source || r.campaign) map.set(r.evaluation_id, { source: r.source, campaign: r.campaign, phone: r.phone });
    return map;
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
    const tags = tagsById();
    const out = {};
    for (const tab of Object.keys(data.tabs)) {
      out[tab] = rows(tab).filter((r) => {
        const own = ['JOINED', 'ASSESSMENTS', 'LEADS'].includes(tab) ? r : tags.get(r.evaluation_id) || {};
        if (from && String(when(r)).slice(0, 10) < from) return false;
        if (source && String(own.source) !== source) return false;
        if (campaign && String(own.campaign) !== campaign) return false;
        if (hideTest && (isTest(own) || isTest(r))) return false;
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
      if (!f.LEADS.length) return [card('', empty('No bookings in this period.'))];
      return newest(f.LEADS).map((lead) => {
        let number = String(lead.phone || '').replace(/\D/g, '');
        if (number.length === 10) number = `91${number}`;
        const facts = [lead.grade, lead.syllabus, lead.respondent_role, lead.language].filter(Boolean).join(' · ');
        return el('article', { class: 'card item' },
          el('div', { class: 'top' }, el('span', { class: 'phone' }, number ? `+${number}` : 'No number'), el('span', { class: 'badge' }, lead.call_status || 'New')),
          el('div', {}, facts),
          lead.focus_areas && el('div', {}, `Focus: ${lead.focus_areas}`),
          lead.preferred_time && el('div', {}, `Preferred time: ${lead.preferred_time}`),
          el('div', { class: 'muted' }, `${date(lead.submitted_at)} · ${lead.source || 'direct'} / ${lead.campaign || 'none'} · ${lead.ticket_id || ''}`),
          ['contact_name', 'assigned_to', 'call_date', 'next_follow_up', 'notes'].filter((k) => lead[k]).map((k) => el('div', { class: 'muted' }, `${k.replace(/_/g, ' ')}: ${k.includes('date') || k.includes('follow') ? date(lead[k]) : lead[k]}`)),
          el('div', { class: 'row' },
            number && el('a', { class: 'btn', href: `tel:+${number}` }, 'Call'),
            number && el('a', { class: 'btn wa', href: `https://wa.me/${number}`, target: '_blank', rel: 'noopener noreferrer' }, 'WhatsApp'),
            el('button', { type: 'button', onclick: () => detail(lead.evaluation_id) }, 'Answers and report')));
      });
    },

    Assessments(f) {
      if (!f.ASSESSMENTS.length) return [card('', empty('No assessments in this period.'))];
      return newest(f.ASSESSMENTS).slice(0, 200).map((a) => el('article', { class: 'card item' },
        el('div', { class: 'top' }, el('strong', {}, [a.grade, a.syllabus, a.respondent_role].filter(Boolean).join(' · ') || a.evaluation_id), el('span', { class: 'badge' }, a.status || 'Started')),
        a.focus_areas && el('div', {}, `Focus: ${a.focus_areas}`),
        el('div', { class: 'muted' }, `${date(a.created_at)} · ${a.source || 'direct'} / ${a.campaign || 'none'} · ${a.questions_answered || 0} answers`),
        el('div', { class: 'row' }, el('button', { type: 'button', onclick: () => detail(a.evaluation_id) }, 'Answers and report'))));
    },

    Feedback(f) {
      const rated = f.FEEDBACK.map((r) => Number(r.rating)).filter((n) => n > 0);
      const average = rated.length ? (rated.reduce((a, b) => a + b, 0) / rated.length).toFixed(1) : '–';
      return [
        el('div', { class: 'tiles' }, tile('Feedback received', f.FEEDBACK.length, 'entries'), tile('Average rating', average, `from ${rated.length} ratings`)),
        f.FEEDBACK.length ? [...f.FEEDBACK].reverse().map((r) => el('article', { class: 'card item' },
          el('div', { class: 'top' }, el('strong', {}, r.rating ? `Rating ${r.rating}` : 'Comment'), el('span', { class: 'muted' }, date(r.timestamp))),
          r.comment && el('div', {}, r.comment),
          r.tags && el('div', {}, r.tags),
          el('div', { class: 'muted' }, r.source || ''),
          el('div', { class: 'row' }, el('button', { type: 'button', onclick: () => detail(r.evaluation_id) }, 'Answers and report')))) : card('', empty('No feedback in this period.')),
      ];
    },

    Health(f) {
      return [
        el('div', { class: 'grid' },
          card('What visitors tapped', bars(tally(f.EVENTS, (r) => r.event, 14))),
          card('AI problems by type', bars(tally(f.AI_ERRORS, (r) => r.error_type)))),
        card('Latest AI problems', f.AI_ERRORS.length ? el('dl', {}, [...f.AI_ERRORS].reverse().slice(0, 30).map((r) => el('div', {},
          el('dt', {}, `${date(r.timestamp)} · ${r.step || ''} · ${r.model || ''} · ${r.error_type || ''}`),
          el('dd', {}, String(r.error_detail || '').slice(0, 240))))) : empty('No AI problems in this period.')),
      ];
    },
  };

  /* ---------- one visitor ---------- */

  function fields(record, names) {
    const list = names.filter(([k]) => record[k] !== undefined && record[k] !== '');
    return el('dl', {}, list.map(([k, label]) => el('div', {}, el('dt', {}, label), el('dd', {}, String(record[k]).replace(/; /g, '\n')))));
  }

  function detail(id) {
    const mine = (tab) => rows(tab).filter((r) => r.evaluation_id === id);
    const a = mine('ASSESSMENTS')[0] || {};
    const latest = new Map();
    mine('ANSWERS').forEach((r) => latest.set(String(r.question_no), r));
    const answers = [...latest.values()].sort((x, y) => Number(x.question_no) - Number(y.question_no));
    const box = $('detail');
    box.replaceChildren(
      el('div', { class: 'bar' }, el('h2', {}, [a.grade, a.syllabus, a.respondent_role].filter(Boolean).join(' · ') || 'Visitor'), el('button', { type: 'button', onclick: () => box.close() }, 'Close')),
      el('p', { class: 'muted' }, `${date(a.created_at)} ${id}`),
      el('div', { class: 'block' }, el('h2', {}, 'Answers'), answers.length ? el('dl', {}, answers.map((r) => el('div', {},
        el('dt', {}, `${r.question_no}. ${r.question_text || ''}`),
        el('dd', {}, [r.answer_text || r.selected_options, r.typed_note, r.feeling && `Feeling: ${r.feeling}`].filter(Boolean).join('\n'))))) : empty('No answers saved.')),
      ...mine('REPORTS').map((r) => el('div', { class: 'block' }, el('h2', {}, `Report (${r.language || ''})`), fields(r, [
        ['headline', 'Headline'], ['summary_title', 'Title'], ['summary', 'Summary'], ['chain_seen', 'What is seen'], ['chain_because', 'Because'], ['chain_so', 'So'],
        ['today_action', 'Action for today'], ['ask_child', 'Ask the child'], ['strengths', 'Strengths'], ['areas_to_improve', 'Areas to improve'], ['parent_tips', 'Parent tips'], ['roadmap', 'Roadmap']]))),
      mine('EVENTS').length ? el('div', { class: 'block' }, el('h2', {}, 'Taps'), el('dl', {}, mine('EVENTS').map((r) => el('div', {}, el('dt', {}, date(r.timestamp)), el('dd', {}, [r.event, r.detail].filter(Boolean).join(': ')))))) : null,
    );
    box.querySelectorAll(':scope > :empty').forEach((n) => n.remove());
    box.showModal();
    box.scrollTop = 0;
  }

  function render() {
    $('tip').hidden = true;
    $('updated').textContent = `Updated ${date(data.generated_at)} (India time)`;
    $('nav').replaceChildren(...VIEWS.map((v) => el('button', { type: 'button', 'aria-current': v === view ? 'page' : undefined, onclick: () => { view = v; render(); } }, v)));
    $('view').replaceChildren(...views[view](filtered()).flat().filter(Boolean));
  }

  $('lock-form').addEventListener('submit', (event) => {
    event.preventDefault();
    key = $('key').value.trim();
    open($('remember').checked);
  });
  $('refresh').addEventListener('click', refresh);
  $('signout').addEventListener('click', () => {
    localStorage.removeItem(STORE);
    location.reload();
  });
  for (const id of ['f-range', 'f-source', 'f-campaign', 'f-test']) $(id).addEventListener('change', render);
  addEventListener('scroll', () => { $('tip').hidden = true; }, { passive: true });
  // keeps the figures fresh while the page is open and in view
  setInterval(() => { if (data && !document.hidden && !$('detail').open) refresh(); }, 5 * 60 * 1000);

  if (key) open(true);
})();
