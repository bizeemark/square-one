// Square One: the settings window's sections as tabs down the left, and a
// search box that finds any setting (as in Play Nice's settings page).
//
// Tabs: a click (or the arrow keys, Home and End once a tab has focus) shows
// its panel. The window opens on the tab last used, else the first.
//
// Search: typing lists the settings that match (a card, a setting in it, a
// search engine or a news source); a click, or Enter on the highlighted one,
// brings up its tab, scrolls to it, gives it a brief glow and puts the
// keyboard there.
(() => {
  'use strict';

  // ---------- tabs ----------
  const tabList = document.getElementById('setTabs');
  const tabs = [...tabList.querySelectorAll('[role="tab"]')];
  const KEY = 'squareone_settings_tab';
  const panelOf = (tab) => document.getElementById(tab.getAttribute('aria-controls'));

  function select(tab, { focus = false } = {}) {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      panelOf(t).classList.toggle('on', on);
    }
    document.getElementById('setPanels').scrollTop = 0;
    if (focus) tab.focus();
    try { localStorage.setItem(KEY, tab.dataset.tab); } catch (_) { /* storage blocked: just not remembered */ }
  }

  for (const tab of tabs) tab.addEventListener('click', () => select(tab));
  tabList.addEventListener('keydown', (e) => {
    const i = tabs.indexOf(document.activeElement);
    if (i < 0) return;
    const to = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    select(tabs[(to + tabs.length) % tabs.length], { focus: true });
  });

  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch (_) { /* no storage */ }
  select(tabs.find((t) => t.dataset.tab === saved) || tabs[0]);

  const tabOf = (el) => {
    const panel = el.closest('.set-panel');
    return panel && tabs.find((t) => panelOf(t) === panel);
  };
  globalThis.SquareOneSettingsTabs = {
    /** Show the tab whose panel holds `el` (for the search, and for links into Settings). */
    show(el) {
      const tab = tabOf(el);
      if (tab && tab.getAttribute('aria-selected') !== 'true') select(tab);
    },
  };

  // ---------- search ----------
  const input = document.getElementById('setSearch');
  const list = document.getElementById('setSearchResults');
  const MAX = 8;
  let results = [];
  let active = -1;

  const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const fold = (s) => clean(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  // Laid out (its tab may be out of sight, but it isn't hidden by a setting).
  const shown = (el) => !!el && !el.closest('[hidden]');

  /** Everything there is to find, as it is now (engines and sources change). */
  function index() {
    const items = [];
    for (const card of document.querySelectorAll('.set-panel > section.card')) {
      const h3 = card.querySelector(':scope > h3');
      const where = clean(h3 && h3.textContent);
      if (!where || !shown(card)) continue;
      const tab = clean(tabOf(card)?.textContent);
      const intro = card.querySelector(':scope > p.hint');
      items.push({ title: where, where: tab !== where ? tab : '', text: intro ? intro.textContent : '', target: card, rank: 0 });
      // A setting: its name in bold, and the note under it.
      for (const row of card.querySelectorAll('.set')) {
        const name = row.querySelector('.set-text strong');
        if (!name || !shown(row)) continue;
        const note = row.querySelector('.set-text .muted');
        items.push({ title: clean(name.textContent), where, text: note ? note.textContent : '', target: row, rank: 1 });
      }
      for (const h4 of card.querySelectorAll('h4, details > summary')) {
        if (shown(h4)) items.push({ title: clean(h4.textContent), where, text: '', target: h4, rank: 1 });
      }
      // Search engines and news sources by name, so "brave" finds where Brave is set up.
      for (const eng of card.querySelectorAll('details.eng')) {
        const n = eng.querySelector('.eng-name');
        if (n) items.push({ title: clean(n.textContent), where, text: '', target: eng, rank: 2 });
      }
      for (const feed of card.querySelectorAll('.feed-row')) {
        const n = feed.querySelector('input[type="text"]');
        const url = feed.querySelector('.feed-url');
        const title = clean(n ? n.value : '') || clean(url && url.textContent);
        if (title) items.push({ title, where, text: url ? url.textContent : '', target: feed, rank: 2 });
      }
    }
    return items;
  }

  /** Each word of the query found in the name (best), the card's name or the note. */
  function search(query) {
    const words = fold(query).split(' ').filter(Boolean);
    if (!words.length) return [];
    const scored = [];
    for (const item of index()) {
      const title = fold(item.title);
      const all = `${title} ${fold(item.where)} ${fold(item.text)}`;
      if (!words.every((w) => all.includes(w))) continue;
      let score = item.rank;
      if (title.startsWith(words[0])) score -= 3;
      else if (words.every((w) => title.includes(w))) score -= 2;
      else if (!words.some((w) => title.includes(w))) score += 3; // only in the note
      scored.push({ ...item, score });
    }
    return scored.sort((a, b) => a.score - b.score).slice(0, MAX);
  }

  /** `text` with the query's words picked out. */
  function marked(text, query) {
    const frag = document.createDocumentFragment();
    const words = fold(query).split(' ').filter(Boolean);
    const lower = fold(text);
    let i = 0;
    while (i < text.length) {
      let at = -1;
      let len = 0;
      for (const w of words) {
        const j = lower.indexOf(w, i);
        if (j !== -1 && (at === -1 || j < at)) [at, len] = [j, w.length];
      }
      if (at === -1) break;
      frag.append(text.slice(i, at));
      const m = document.createElement('mark');
      m.textContent = text.slice(at, at + len);
      frag.append(m);
      i = at + len;
    }
    frag.append(text.slice(i));
    return frag;
  }

  function render() {
    const query = input.value;
    results = search(query);
    active = results.length ? 0 : -1;
    list.replaceChildren();
    if (!clean(query)) return close();
    if (!results.length) {
      const li = document.createElement('li');
      li.className = 'none';
      li.textContent = `Nothing matches "${clean(query)}".`;
      list.append(li);
    }
    results.forEach((r, i) => {
      const li = document.createElement('li');
      li.id = `setSearchResult${i}`;
      li.setAttribute('role', 'option');
      li.append(marked(r.title, query));
      if (r.where) {
        const where = document.createElement('span');
        where.className = 'where';
        where.textContent = r.where;
        li.append(where);
      }
      // mousedown, not click: picking it before the box loses focus and closes the list.
      li.addEventListener('mousedown', (e) => {
        e.preventDefault();
        go(i);
      });
      li.addEventListener('mousemove', () => highlight(i));
      list.append(li);
    });
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    highlight(active);
  }
  function highlight(i) {
    active = i;
    [...list.children].forEach((li, j) => li.getAttribute('role') === 'option' && li.setAttribute('aria-selected', String(j === i)));
    const li = list.children[i];
    if (li && li.id) {
      input.setAttribute('aria-activedescendant', li.id);
      li.scrollIntoView({ block: 'nearest' });
    } else input.removeAttribute('aria-activedescendant');
  }
  function close() {
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }

  /** To the setting: its tab, scrolled to the middle, glowing, the keyboard on its control. */
  function go(i) {
    const r = results[i];
    if (!r) return;
    close();
    const el = r.target;
    SquareOneSettingsTabs.show(el);
    if (el.matches('summary')) el.parentElement.open = true;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    el.classList.remove('search-hit');
    void el.offsetWidth; // restart the glow if it's still going
    el.classList.add('search-hit');
    setTimeout(() => el.classList.remove('search-hit'), 2600);
    const control = el.matches('summary') ? el
      : el.querySelector('input:not([type="hidden"]):not([hidden]), select, button, summary');
    if (control && shown(control)) control.focus({ preventScroll: true });
  }

  input.addEventListener('input', render);
  input.addEventListener('focus', () => clean(input.value) && render());
  input.addEventListener('blur', close);
  input.addEventListener('keydown', (e) => {
    const n = results.length;
    if (e.key === 'ArrowDown' && n) {
      e.preventDefault();
      if (list.hidden) render();
      else highlight((active + 1) % n);
    } else if (e.key === 'ArrowUp' && n) {
      e.preventDefault();
      highlight((active - 1 + n) % n);
    } else if (e.key === 'Enter') {
      e.preventDefault(); // not a submit: that would close the settings
      if (!list.hidden && active >= 0) go(active);
    } else if (e.key === 'Escape' && (!list.hidden || input.value)) {
      // First Esc closes the list, the next clears the box; only then does Esc close the settings.
      e.preventDefault();
      if (!list.hidden) close();
      else input.value = '';
    }
  });

  // A fresh search each time the settings open; "/" goes to the search box while they're open.
  const dialog = document.getElementById('settings');
  dialog.addEventListener('close', () => { input.value = ''; close(); });
  dialog.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    const el = document.activeElement;
    if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
    e.preventDefault();
    e.stopPropagation();
    input.focus();
    input.select();
  });
})();
