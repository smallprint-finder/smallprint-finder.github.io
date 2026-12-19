/* 작은글씨 조항 찾기 (Smallprint Finder) — assets/app.js
   순수 JavaScript, 의존성 없음. 정적 HTML 위에서 검색·패싯·복사·테마만 담당한다. */
(function () {
  'use strict';

  var PLACEHOLDER = '조문·사건번호·단서 검색';
  var SHORT = { ins: '보험', auto: '자동차', estate: '부동산', finance: '금융' };
  var PAGE_SIZE = 20;
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------- utilities ---------------- */

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function nfkc(s) {
    return String(s == null ? '' : s).normalize ? String(s == null ? '' : s).normalize('NFKC').toLowerCase().trim()
      : String(s == null ? '' : s).toLowerCase().trim();
  }

  function compact(s) { return nfkc(s).replace(/\s+/g, ''); }

  function tokensOf(q) { return nfkc(q).split(/\s+/).filter(Boolean); }

  function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function highlight(raw, tokens) {
    var text = String(raw == null ? '' : raw);
    if (!tokens || !tokens.length) return esc(text);
    var parts = tokens.slice().sort(function (a, b) { return b.length - a.length; }).map(escapeRe);
    if (!parts.length) return esc(text);
    var re = new RegExp('(' + parts.join('|') + ')', 'gi');
    return text.split(re).map(function (part, i) {
      return i % 2 === 1 ? '<mark>' + esc(part) + '</mark>' : esc(part);
    }).join('');
  }

  function postNum(url) {
    var m = String(url || '').match(/\/(\d+)\/?$/);
    return m ? parseInt(m[1], 10) : 0;
  }

  function articleSortKey(a) {
    var parts = String(a || '').split(/(\d+)/);
    return parts.map(function (p) {
      return /^\d+$/.test(p) ? ('000000' + p).slice(-8) : p;
    }).join('\u0001');
  }

  var CAT_ORDER = ['ins', 'auto', 'estate', 'finance'];

  /* ---------------- index loading ---------------- */

  var indexPromise = null;
  var indexCache = null;

  function loadIndex() {
    if (indexPromise) return indexPromise;
    indexPromise = fetch('/clauses-index.json', { credentials: 'same-origin' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        indexCache = data.map(function (it) {
          it._hay = compact([it.id, it.law, it.article, (it.tags || []).join(' '), it.quote || '', it.case_no || ''].join(' '));
          it._hayNoje = it._hay.replace(/제/g, '');
          it._post = postNum(it.post_url);
          return it;
        });
        return indexCache;
      });
    return indexPromise;
  }

  function tokenMatch(it, tokens) {
    for (var i = 0; i < tokens.length; i += 1) {
      var t = compact(tokens[i]);
      if (!t) continue;
      if (it._hay.indexOf(t) !== -1) continue;
      if (/[0-9]/.test(t)) {
        var t2 = t.replace(/제/g, '');
        if (t2 && it._hayNoje.indexOf(t2) !== -1) continue;
      }
      var t3 = t.replace(/-/g, '');
      if (t3 && t3 !== t && it.norm_case && it.norm_case.indexOf(t3) !== -1) continue;
      return false;
    }
    return true;
  }

  function score(it, tokens) {
    var id = compact(it.id);
    var cse = compact(it.case_no || '').replace(/-/g, '');
    var title = compact((it.law || '') + ' ' + (it.article || ''));
    var titleNoje = title.replace(/제/g, '');
    var tags = compact((it.tags || []).join(' '));
    var quote = compact(it.quote || '');
    var s = 0;
    tokens.forEach(function (tok) {
      var t = compact(tok);
      if (!t) return;
      var t2 = /[0-9]/.test(t) ? t.replace(/제/g, '') : '';
      var t3 = t.replace(/-/g, '');
      if (id.indexOf(t) !== -1) s += 6;
      if (cse && (cse.indexOf(t) !== -1 || (t3 && t3 !== t && cse.indexOf(t3) !== -1))) s += 5;
      if (title.indexOf(t) !== -1 || (t2 && titleNoje.indexOf(t2) !== -1)) s += 3;
      if (tags.indexOf(t) !== -1) s += 3;
      if (quote.indexOf(t) !== -1) s += 1;
    });
    return s;
  }

  /* ---------------- client card renderer (matches build output) ---------------- */

  function cardHtml(it, tokens) {
    var badges = [];
    if (it.has_verbatim) badges.push('원문 발췌');
    if (it.has_case) badges.push('판례 연계');
    if (it.has_source) badges.push('공식 출처');
    badges = badges.slice(0, 2);
    var badgeHtml = badges.map(function (b) { return '<span class="badge badge-pos">' + esc(b) + '</span>'; }).join('');
    var artCls = /^제\d+조/.test(it.article || '') ? 'art-mono' : 'art-sans';
    var tags = (it.tags || []).slice(0, 2).map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('');
    var excerpt = it.quote ? '<span class="card-excerpt">' + esc(it.quote) + '</span>' : '';
    return '<a class="card" href="/clause/' + esc(it.id) + '/" data-id="' + esc(it.id) + '" data-domain="' + esc(it.domain) + '">'
      + '<span class="card-meta"><span class="badge badge-cat">' + esc(SHORT[it.domain] || it.domain) + '</span>'
      + '<span class="card-badges">' + badgeHtml + '</span></span>'
      + '<span class="card-title"><span class="card-law">' + highlight(it.law, tokens) + '</span>'
      + '<span class="card-article ' + artCls + '">' + highlight(it.article, tokens) + '</span></span>'
      + '<span class="card-tags">' + tags + '</span>'
      + excerpt
      + '<span class="card-footer mono">' + esc(it.id) + '</span>'
      + '</a>';
  }

  /* ---------------- toast ---------------- */

  var toastEl = null;
  var toastTimer = null;

  function toast(msg) {
    if (!toastEl) toastEl = document.getElementById('toast');
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { toastEl.classList.remove('is-visible'); }, 2200);
  }

  /* ---------------- clipboard ---------------- */

  function legacyCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; })
        .catch(function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }

  function markCopied(btn, ok) {
    var label = btn.querySelector('.btn-label');
    if (!label) return;
    if (!btn.dataset.originalLabel) btn.dataset.originalLabel = label.textContent;
    label.textContent = ok ? '복사 완료' : '복사 실패';
    if (ok) btn.dataset.copied = 'true';
    window.clearTimeout(btn._t);
    btn._t = window.setTimeout(function () {
      label.textContent = btn.dataset.originalLabel;
      delete btn.dataset.copied;
    }, 1600);
  }

  /* ---------------- theme ---------------- */

  var THEME_KEY = 'ci_theme';
  var THEMES = ['system', 'light', 'dark'];

  function applyTheme(state) {
    var dark = state === 'dark' || (state === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#0E1116' : '#F6F7F9');
    var btn = document.getElementById('themeToggle');
    if (btn) {
      btn.setAttribute('data-state', state);
      var label = state === 'system' ? '테마 전환: 현재 시스템' : (state === 'light' ? '테마 전환: 현재 라이트' : '테마 전환: 현재 다크');
      btn.setAttribute('aria-label', label);
      btn.setAttribute('title', label);
    }
  }

  function currentTheme() {
    try {
      var v = window.localStorage.getItem(THEME_KEY);
      return THEMES.indexOf(v) === -1 ? 'system' : v;
    } catch (e) { return 'system'; }
  }

  function initTheme() {
    applyTheme(currentTheme());
    var btn = document.getElementById('themeToggle');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var now = btn.getAttribute('data-state') || currentTheme();
      var next = THEMES[(THEMES.indexOf(now) + 1) % THEMES.length];
      try { window.localStorage.setItem(THEME_KEY, next); } catch (e) { /* ignore */ }
      applyTheme(next);
    });
    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      var onChange = function () { if (currentTheme() === 'system') applyTheme('system'); };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
      else if (mq.addListener) mq.addListener(onChange);
    }
  }

  /* ---------------- autocomplete ---------------- */

  function attachAutocomplete(input, box, opts) {
    if (!input || !box) return;
    opts = opts || {};
    var items = [];
    var active = -1;

    function close() {
      box.hidden = true;
      box.innerHTML = '';
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
      active = -1;
      items = [];
    }

    function render() {
      if (!items.length) { close(); return; }
      var html = '<div class="ac-head">일치 후보</div>';
      items.forEach(function (it, i) {
        html += '<button type="button" class="ac-item" role="option" id="' + box.id + '-opt-' + i + '" aria-selected="' + (i === active ? 'true' : 'false') + '" data-id="' + esc(it.id) + '">'
          + '<span class="ac-item-label">' + esc(it.law) + ' ' + esc(it.article) + '</span>'
          + '<span class="ac-item-id">' + esc(it.id) + '</span></button>';
      });
      box.innerHTML = html;
      box.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      if (active >= 0) input.setAttribute('aria-activedescendant', box.id + '-opt-' + active);
      else input.removeAttribute('aria-activedescendant');
    }

    function suggest(q) {
      var tokens = tokensOf(q);
      if (!tokens.length) { close(); return; }
      loadIndex().then(function (data) {
        var matches = data.filter(function (it) { return tokenMatch(it, tokens); });
        matches.sort(function (a, b) { return score(b, tokens) - score(a, tokens) || (a.id < b.id ? -1 : 1); });
        items = matches.slice(0, 5);
        active = -1;
        render();
      }).catch(function () { close(); });
    }

    var timer = null;
    input.addEventListener('input', function () {
      window.clearTimeout(timer);
      var v = input.value;
      if (!v.trim()) { close(); return; }
      timer = window.setTimeout(function () { suggest(v); }, 120);
    });

    input.addEventListener('focus', function () {
      if (input.value.trim() && !items.length) suggest(input.value);
    });

    input.addEventListener('keydown', function (e) {
      if (box.hidden || !items.length) {
        if (e.key === 'Escape') close();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        active = (active + 1) % items.length;
        render();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        active = (active - 1 + items.length) % items.length;
        render();
      } else if (e.key === 'Enter') {
        if (active >= 0) {
          e.preventDefault();
          window.location.href = '/clause/' + encodeURIComponent(items[active].id) + '/';
        }
      } else if (e.key === 'Escape') {
        close();
      }
    });

    box.addEventListener('mousedown', function (e) {
      var btn = e.target.closest('.ac-item');
      if (!btn) return;
      e.preventDefault();
      window.location.href = '/clause/' + encodeURIComponent(btn.dataset.id) + '/';
    });

    document.addEventListener('click', function (e) {
      if (!box.hidden && !box.contains(e.target) && e.target !== input) close();
    });

    input.addEventListener('focusout', function () {
      window.setTimeout(function () {
        if (!box.contains(document.activeElement)) close();
      }, 120);
    });

    if (opts.clearBtn) {
      var clear = opts.clearBtn;
      function syncClear() { clear.hidden = input.value.length === 0; }
      input.addEventListener('input', syncClear);
      clear.addEventListener('click', function () {
        input.value = '';
        syncClear();
        close();
        input.focus();
        if (opts.onClear) opts.onClear();
      });
      syncClear();
    }
  }

  /* ---------------- header search (390 toggle) ---------------- */

  function initHeaderSearch() {
    var toggle = document.getElementById('hsearchToggle');
    var bar = document.getElementById('hsearchBar');
    var input = document.getElementById('hsearchInput') || document.getElementById('hsearchInputBar');
    var box = document.getElementById('hsearchAc');
    if (input && box) attachAutocomplete(input, box);

    var barInput = document.getElementById('hsearchInputBar');
    var barBox = document.getElementById('hsearchAcBar');
    if (barInput && barBox) attachAutocomplete(barInput, barBox);

    if (!toggle || !bar) return;
    toggle.addEventListener('click', function () {
      var open = bar.hidden;
      bar.hidden = !open;
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? '검색 닫기' : '검색 열기');
      if (open && barInput) barInput.focus();
    });
  }

  /* ---------------- clauses page ---------------- */

  function initClauses() {
    var list = document.getElementById('clauseList');
    if (!list) return;

    var searchInput = document.getElementById('clauseSearch');
    var searchBox = document.getElementById('clauseAc');
    var clearBtn = searchInput ? searchInput.parentNode.querySelector('.search-clear') : null;
    var tabs = document.getElementById('catTabs');
    var sortGroup = document.getElementById('sortGroup');
    var hasGroup = document.getElementById('hasGroup');
    var topicFacet = document.getElementById('topicFacet');
    var topicChips = document.getElementById('topicChips');
    var topicPanel = document.getElementById('topicPanel');
    var topicPanelToggle = document.getElementById('topicPanelToggle');
    var topicPanelList = document.getElementById('topicPanelList');
    var topicPanelSearch = document.getElementById('topicPanelSearch');
    var topicPanelClose = document.getElementById('topicPanelClose');
    var countEl = document.getElementById('resultCount');
    var moreBtn = document.getElementById('moreBtn');
    var moreWrap = moreBtn ? moreBtn.parentNode : null;
    var emptyEl = document.getElementById('emptyState');
    var emptyReset = document.getElementById('emptyReset');
    var emptySuggest = document.getElementById('emptySuggest');
    var emptyEdit = document.getElementById('emptyEdit');
    var resetBtn = document.getElementById('resetBtn');
    var filterToggle = document.getElementById('filterToggle');
    var filterExtra = document.getElementById('filterExtra');
    var filterToggleState = document.getElementById('filterToggleState');
    var SORT_LABEL = { relevance: '관련도순', evidence: '근거 보유순', category: '분야·조문순', latest: '최근 해설순' };
    var HAS_LABEL = { verbatim: '원문 발췌', case: '판례 연계', source: '공식 출처' };
    var narrow = window.matchMedia ? window.matchMedia('(max-width: 639px)') : null;

    function updateFilterState() {
      if (!filterToggleState) return;
      var parts = [SORT_LABEL[state.sort] || '근거 보유순'];
      if (state.has) parts.push(HAS_LABEL[state.has] || '');
      filterToggleState.textContent = parts.filter(Boolean).join(' · ');
    }

    function syncFilterOpen() {
      if (!filterExtra || !filterToggle) return;
      var isNarrow = narrow && narrow.matches;
      if (!isNarrow) {
        filterExtra.hidden = false;
        filterToggle.setAttribute('aria-expanded', 'true');
      } else {
        filterToggle.setAttribute('aria-expanded', filterExtra.hidden ? 'false' : 'true');
      }
    }
    var stateLoading = document.getElementById('stateLoading');
    var stateError = document.getElementById('stateError');
    var retryBtn = document.getElementById('retryBtn');

    var topicsData = null;
    try {
      var node = document.getElementById('topicsData');
      if (node) topicsData = JSON.parse(node.textContent);
    } catch (e) { topicsData = null; }

    var state = {
      q: '', c: 'all', sort: 'evidence', has: '', t: '', shown: PAGE_SIZE, items: [], loaded: false
    };

    function topicsFor(cSlug) {
      if (!topicsData) return [];
      for (var i = 0; i < topicsData.categories.length; i += 1) {
        if (topicsData.categories[i].slug === cSlug) return topicsData.categories[i].topics;
      }
      return [];
    }

    function topicBySlug(cSlug, slug) {
      var list_ = topicsFor(cSlug);
      for (var i = 0; i < list_.length; i += 1) if (list_[i].slug === slug) return list_[i];
      return null;
    }

    function readUrl() {
      var p = new URLSearchParams(window.location.search);
      var c = p.get('c') || 'all';
      if (c !== 'all' && CAT_ORDER.indexOf(c) === -1) c = 'all';
      var sort = p.get('sort') || '';
      if (['relevance', 'evidence', 'category', 'latest'].indexOf(sort) === -1) sort = '';
      var has = p.get('has') || '';
      if (['verbatim', 'case', 'source'].indexOf(has) === -1) has = '';
      var t = p.get('t') || '';
      if (c === 'all') t = '';
      else if (t && !topicBySlug(c, t)) t = '';
      state.q = p.get('q') || '';
      state.c = c;
      state.has = has;
      state.t = t;
      state.sort = sort || (state.q.trim() ? 'relevance' : 'evidence');
      if (searchInput) searchInput.value = state.q;
      if (clearBtn) clearBtn.hidden = !state.q;
    }

    function writeUrl() {
      var p = new URLSearchParams();
      if (state.q.trim()) p.set('q', state.q.trim());
      if (state.c !== 'all') p.set('c', state.c);
      var defSort = state.q.trim() ? 'relevance' : 'evidence';
      if (state.sort !== defSort) p.set('sort', state.sort);
      if (state.has) p.set('has', state.has);
      if (state.t) p.set('t', state.t);
      var qs = p.toString();
      var url = window.location.pathname + (qs ? '?' + qs : '');
      window.history.replaceState(null, '', url);
    }

    function renderControls() {
      if (tabs) {
        Array.prototype.forEach.call(tabs.querySelectorAll('.tab'), function (btn) {
          btn.setAttribute('aria-pressed', btn.dataset.c === state.c ? 'true' : 'false');
        });
      }
      if (sortGroup) {
        Array.prototype.forEach.call(sortGroup.querySelectorAll('.seg'), function (btn) {
          btn.setAttribute('aria-pressed', btn.dataset.sort === state.sort ? 'true' : 'false');
        });
      }
      if (hasGroup) {
        Array.prototype.forEach.call(hasGroup.querySelectorAll('.seg'), function (btn) {
          btn.setAttribute('aria-pressed', btn.dataset.has === state.has ? 'true' : 'false');
        });
      }
      if (resetBtn) {
        var dirty = state.q.trim() || state.c !== 'all' || state.has || state.t;
        resetBtn.hidden = !dirty;
      }
      updateFilterState();
    }

    function renderTopics() {
      if (!topicFacet || !topicChips) return;
      if (state.c === 'all') {
        topicFacet.hidden = true;
        if (topicPanel) topicPanel.hidden = true;
        if (topicPanelToggle) topicPanelToggle.setAttribute('aria-expanded', 'false');
        return;
      }
      topicFacet.hidden = false;
      var topics = topicsFor(state.c);
      var top5 = topics.filter(function (t) { return t.top; }).slice(0, 5);
      var html = top5.map(function (t) {
        var on = t.slug === state.t;
        return '<button type="button" class="topic-chip" data-t="' + esc(t.slug) + '" aria-pressed="' + (on ? 'true' : 'false') + '">'
          + esc(t.label) + '<span class="topic-count">' + (t.count || 0) + '</span></button>';
      }).join('');
      if (state.t) {
        var cur = topicBySlug(state.c, state.t);
        if (cur && !top5.some(function (t) { return t.slug === cur.slug; })) {
          html += '<button type="button" class="topic-chip" data-t="' + esc(cur.slug) + '" aria-pressed="true">'
            + esc(cur.label) + '<span class="topic-count">' + (cur.count || 0) + '</span></button>';
        }
      }
      topicChips.innerHTML = html;
      if (!topicPanel.hidden) renderTopicPanel();
    }

    function renderTopicPanel() {
      if (!topicPanelList) return;
      var topics = topicsFor(state.c);
      var q = topicPanelSearch ? compact(topicPanelSearch.value) : '';
      var found = topics.filter(function (t) { return !q || compact(t.label).indexOf(q) !== -1; });
      if (!found.length) {
        topicPanelList.innerHTML = '<p class="topic-panel-empty">일치하는 주제가 없다.</p>';
        return;
      }
      var ready = found.filter(function (t) { return (t.count || 0) > 0; });
      var pending = found.filter(function (t) { return !(t.count || 0); });
      var html = ready.map(function (t) {
        return '<button type="button" class="topic-chip" data-t="' + esc(t.slug) + '" aria-pressed="' + (t.slug === state.t ? 'true' : 'false') + '">'
          + esc(t.label) + '<span class="topic-count">' + t.count + '</span></button>';
      }).join('');
      if (!ready.length) html += '<p class="topic-panel-empty">조건에 맞는 주제가 아직 없다. 주제명을 줄여 다시 찾는다.</p>';
      if (pending.length) {
        html += '<p class="topic-panel-note">현재 수록 조항이 없는 주제: '
          + pending.map(function (t) { return esc(t.label); }).join(' · ') + '</p>';
      }
      topicPanelList.innerHTML = html;
    }

    function applyFilters(data) {
      var tokens = tokensOf(state.q);
      var out = data.filter(function (it) {
        if (state.c !== 'all' && it.domain !== state.c) return false;
        if (state.has === 'verbatim' && !it.has_verbatim) return false;
        if (state.has === 'case' && !it.has_case) return false;
        if (state.has === 'source' && !it.has_source) return false;
        if (state.t && (it.topic_slugs || []).indexOf(state.t) === -1) return false;
        if (!tokens.length) return true;
        return tokenMatch(it, tokens);
      });
      if (state.sort === 'relevance' && tokens.length) {
        out.sort(function (a, b) { return score(b, tokens) - score(a, tokens) || (a.id < b.id ? -1 : 1); });
      } else if (state.sort === 'latest') {
        out.sort(function (a, b) { return b._post - a._post || (a.id < b.id ? -1 : 1); });
      } else if (state.sort === 'category') {
        out.sort(function (a, b) {
          var ca = CAT_ORDER.indexOf(a.domain), cb = CAT_ORDER.indexOf(b.domain);
          if (ca !== cb) return ca - cb;
          var ka = articleSortKey(a.article), kb = articleSortKey(b.article);
          if (ka !== kb) return ka < kb ? -1 : 1;
          return a.id < b.id ? -1 : 1;
        });
      } else {
        out.sort(function (a, b) {
          var ea = (a.has_verbatim ? 0 : 1) * 4 + (a.has_case ? 0 : 1) * 2 + (a.has_source ? 0 : 1);
          var eb = (b.has_verbatim ? 0 : 1) * 4 + (b.has_case ? 0 : 1) * 2 + (b.has_source ? 0 : 1);
          if (ea !== eb) return ea - eb;
          var ca = CAT_ORDER.indexOf(a.domain), cb = CAT_ORDER.indexOf(b.domain);
          if (ca !== cb) return ca - cb;
          return a.id < b.id ? -1 : 1;
        });
      }
      state.items = out;
      return out;
    }

    function levenshtein1(a, b) {
      if (Math.abs(a.length - b.length) > 1) return false;
      var i = 0, j = 0, diff = 0;
      while (i < a.length && j < b.length) {
        if (a[i] === b[j]) { i += 1; j += 1; continue; }
        diff += 1;
        if (diff > 1) return false;
        if (a.length > b.length) i += 1;
        else if (a.length < b.length) j += 1;
        else { i += 1; j += 1; }
      }
      diff += (a.length - i) + (b.length - j);
      return diff <= 1;
    }

    function buildSuggestions(data, tokens) {
      if (!tokens.length) return null;
      try {
        var vocab = new Set();
        data.forEach(function (it) {
          (it.tags || []).forEach(function (t) { vocab.add(compact(t)); });
          String(it.case_no || '').split(/\s+/).forEach(function (t) { if (t) vocab.add(compact(t)); });
        });
        var words = Array.prototype.slice.call(vocab);
        var fixes = [];
        tokens.forEach(function (tok) {
          var t = compact(tok);
          if (t.length < 2) return;
          for (var i = 0; i < words.length; i += 1) {
            if (levenshtein1(t, words[i]) && words[i].length >= 2) { fixes.push(words[i]); break; }
          }
        });
        return fixes.length ? fixes.slice(0, 2) : null;
      } catch (e) { return null; }
    }

    function renderResults(scrollTop) {
      applyFilters(indexCache || []);
      var total = state.items.length;
      var page = state.items.slice(0, state.shown);
      var tokens = tokensOf(state.q);
      list.innerHTML = page.map(function (it) { return cardHtml(it, tokens); }).join('');

      if (countEl) {
        if (state.q.trim()) {
          countEl.textContent = '"' + state.q.trim() + '" 검색 결과 ' + total + '건';
        } else {
          countEl.textContent = '총 ' + total + '건 중 ' + page.length + '건 표시';
        }
      }
      if (moreBtn && moreWrap) {
        moreWrap.hidden = state.shown >= total;
      }
      if (emptyEl) emptyEl.hidden = total !== 0;
      if (stateError) stateError.hidden = true;
      if (total === 0) {
        var sug = buildSuggestions(indexCache || [], tokens);
        if (emptySuggest) {
          if (sug) {
            emptySuggest.hidden = false;
            emptySuggest.textContent = '이 표현을 찾지 못했다. "' + sug.join('" 또는 "') + '"로 다시 조회해 본다.';
          } else {
            emptySuggest.hidden = true;
          }
        }
        if (emptyEdit) {
          var orTok = tokens.length > 1 ? tokens.join('" 또는 "') : null;
          if (orTok) {
            emptyEdit.hidden = false;
            emptyEdit.textContent = '조건을 모두 넣은 결과가 없다. "' + orTok + '"처럼 조건을 나눠 조회할 수 있다.';
          } else {
            emptyEdit.hidden = true;
          }
        }
      }
      renderControls();
      if (scrollTop) {
        var top = document.querySelector('.results-bar');
        if (top) top.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
      }
    }

    function refresh() {
      writeUrl();
      renderTopics();
      renderResults(false);
    }

    function ensureLoaded() {
      if (state.loaded) { renderResults(false); return; }
      if (stateLoading) stateLoading.hidden = false;
      if (stateError) stateError.hidden = true;
      loadIndex().then(function () {
        state.loaded = true;
        if (stateLoading) stateLoading.hidden = true;
        renderResults(false);
      }).catch(function () {
        if (stateLoading) stateLoading.hidden = true;
        if (stateError) stateError.hidden = false;
      });
    }

    readUrl();
    if (filterExtra && narrow && narrow.matches) {
      filterExtra.hidden = true;
      if (filterToggle) filterToggle.setAttribute('aria-expanded', 'false');
    }
    if (filterToggle) {
      filterToggle.addEventListener('click', function () {
        if (!filterExtra) return;
        var open = filterExtra.hidden;
        filterExtra.hidden = !open;
        filterToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    }
    if (narrow && narrow.addEventListener) {
      narrow.addEventListener('change', syncFilterOpen);
    }
    ensureLoaded();
    renderTopics();

    if (searchInput) {
      var timer = null;
      searchInput.addEventListener('input', function () {
        state.q = searchInput.value;
        if (clearBtn) clearBtn.hidden = !state.q;
        if (!state.q.trim()) state.sort = state.sort === 'relevance' ? 'evidence' : state.sort;
        else if (state.sort === 'evidence') state.sort = 'relevance';
        window.clearTimeout(timer);
        timer = window.setTimeout(function () {
          state.shown = PAGE_SIZE;
          refresh();
        }, 120);
      });
      if (searchBox) {
        attachAutocomplete(searchInput, searchBox, {
          clearBtn: clearBtn,
          onClear: function () { state.q = ''; state.shown = PAGE_SIZE; refresh(); }
        });
      }
      var form = document.getElementById('clauseSearchForm');
      if (form) {
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          state.shown = PAGE_SIZE;
          refresh();
          searchInput.blur();
        });
      }
      if (clearBtn) {
        clearBtn.addEventListener('click', function () {
          state.q = '';
          state.shown = PAGE_SIZE;
          refresh();
          searchInput.focus();
        });
      }
    }

    if (tabs) {
      tabs.addEventListener('click', function (e) {
        var btn = e.target.closest('.tab');
        if (!btn) return;
        state.c = btn.dataset.c;
        state.t = '';
        state.shown = PAGE_SIZE;
        if (topicPanel) topicPanel.hidden = true;
        if (topicPanelToggle) topicPanelToggle.setAttribute('aria-expanded', 'false');
        refresh();
      });
    }

    if (sortGroup) {
      sortGroup.addEventListener('click', function (e) {
        var btn = e.target.closest('.seg');
        if (!btn) return;
        state.sort = btn.dataset.sort;
        state.shown = PAGE_SIZE;
        refresh();
      });
    }

    if (hasGroup) {
      hasGroup.addEventListener('click', function (e) {
        var btn = e.target.closest('.seg');
        if (!btn) return;
        state.has = state.has === btn.dataset.has ? '' : btn.dataset.has;
        state.shown = PAGE_SIZE;
        refresh();
      });
    }

    function onTopicClick(e) {
      var btn = e.target.closest('.topic-chip');
      if (!btn) return;
      state.t = state.t === btn.dataset.t ? '' : btn.dataset.t;
      state.shown = PAGE_SIZE;
      refresh();
    }
    if (topicChips) topicChips.addEventListener('click', onTopicClick);
    if (topicPanelList) topicPanelList.addEventListener('click', onTopicClick);

    if (topicPanelToggle) {
      topicPanelToggle.addEventListener('click', function () {
        var open = topicPanel.hidden;
        topicPanel.hidden = !open;
        topicPanelToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (open) {
          renderTopicPanel();
          if (topicPanelSearch) topicPanelSearch.focus();
        }
      });
    }
    if (topicPanelClose) {
      topicPanelClose.addEventListener('click', function () {
        topicPanel.hidden = true;
        topicPanelToggle.setAttribute('aria-expanded', 'false');
      });
    }
    if (topicPanelSearch) {
      topicPanelSearch.addEventListener('input', renderTopicPanel);
    }

    if (moreBtn) {
      moreBtn.addEventListener('click', function () {
        moreBtn.disabled = true;
        moreBtn.textContent = '추가 항목 불러오는 중';
        window.setTimeout(function () {
          state.shown += PAGE_SIZE;
          renderResults(false);
          moreBtn.disabled = false;
          moreBtn.textContent = '더 보기';
        }, 60);
      });
    }

    function doReset(focus) {
      state.q = '';
      state.c = 'all';
      state.has = '';
      state.t = '';
      state.sort = 'evidence';
      state.shown = PAGE_SIZE;
      if (searchInput) searchInput.value = '';
      if (clearBtn) clearBtn.hidden = true;
      if (topicPanel) topicPanel.hidden = true;
      refresh();
      if (focus && searchInput) searchInput.focus();
    }
    if (resetBtn) resetBtn.addEventListener('click', function () { doReset(false); });
    if (emptyReset) emptyReset.addEventListener('click', function () { doReset(true); });
    if (retryBtn) retryBtn.addEventListener('click', function () {
      indexPromise = null; indexCache = null; state.loaded = false;
      ensureLoaded();
    });

    window.addEventListener('popstate', function () { readUrl(); state.shown = PAGE_SIZE; refresh(); });
  }

  /* ---------------- hub more ---------------- */

  function initHub() {
    var wrap = document.querySelector('.hub-list');
    if (!wrap) return;
    var domain = wrap.dataset.hub || document.body.getAttribute('data-hub');
    var list = document.getElementById('hubList');
    var btn = document.getElementById('hubMore');
    if (!list || !btn || !domain) return;
    var shown = list.querySelectorAll('.card').length;
    btn.addEventListener('click', function () {
      btn.disabled = true;
      btn.textContent = '추가 항목 불러오는 중';
      loadIndex().then(function (data) {
        var items = data.filter(function (it) { return it.domain === domain; });
        items.sort(function (a, b) {
          var ka = articleSortKey(a.article), kb = articleSortKey(b.article);
          if (ka !== kb) return ka < kb ? -1 : 1;
          return a.id < b.id ? -1 : 1;
        });
        var slice = items.slice(shown, shown + PAGE_SIZE);
        var frag = document.createElement('div');
        frag.innerHTML = slice.map(function (it) { return cardHtml(it, []); }).join('');
        while (frag.firstChild) list.appendChild(frag.firstChild);
        shown += slice.length;
        btn.disabled = false;
        btn.textContent = '더 보기';
        btn.parentNode.hidden = shown >= items.length;
      }).catch(function () {
        btn.disabled = false;
        btn.textContent = '더 보기';
      });
    });
  }

  /* ---------------- disputes ---------------- */

  function initDisputes() {
    var list = document.getElementById('disputeList');
    if (!list) return;
    var tabs = document.getElementById('disputeTabs');
    var countEl = document.getElementById('disputeCount');
    var active = 'all';

    function apply() {
      var rows = list.querySelectorAll('.dispute-row');
      var shown = 0;
      Array.prototype.forEach.call(rows, function (row) {
        var ok = active === 'all' || row.dataset.cat === active;
        row.hidden = !ok;
        if (ok) shown += 1;
      });
      if (countEl) countEl.textContent = '총 ' + rows.length + '건 중 ' + shown + '건 표시';
      if (tabs) {
        Array.prototype.forEach.call(tabs.querySelectorAll('.tab'), function (b) {
          b.setAttribute('aria-pressed', b.dataset.c === active ? 'true' : 'false');
        });
      }
    }

    function setFromUrl() {
      var p = new URLSearchParams(window.location.search);
      var c = p.get('c') || 'all';
      active = c === 'all' || CAT_ORDER.indexOf(c) === -1 ? 'all' : c;
      apply();
    }

    if (tabs) {
      tabs.addEventListener('click', function (e) {
        var btn = e.target.closest('.tab');
        if (!btn) return;
        active = btn.dataset.c;
        var p = new URLSearchParams(window.location.search);
        if (active === 'all') p.delete('c'); else p.set('c', active);
        var qs = p.toString();
        window.history.replaceState(null, '', window.location.pathname + (qs ? '?' + qs : '') + window.location.hash);
        apply();
      });
    }

    function focusHash() {
      var id = (window.location.hash || '').slice(1);
      if (!id) return;
      var target = document.getElementById(id);
      if (!target) return;
      if (target.hidden) {
        active = 'all';
        apply();
      }
      Array.prototype.forEach.call(list.querySelectorAll('.is-target'), function (n) { n.classList.remove('is-target'); });
      target.classList.add('is-target');
      target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
      window.setTimeout(function () { target.classList.remove('is-target'); }, 2800);
    }

    setFromUrl();
    focusHash();
    window.addEventListener('hashchange', function () { focusHash(); apply(); });
    window.addEventListener('popstate', setFromUrl);
  }

  /* ---------------- clause detail copy ---------------- */

  function initClauseCopy() {
    var buttons = document.querySelectorAll('.copy-btn');
    if (!buttons.length) return;
    var citeNode = document.getElementById('citeText');
    Array.prototype.forEach.call(buttons, function (btn) {
      btn.addEventListener('click', function () {
        var kind = btn.dataset.copy;
        var text = kind === 'link' ? btn.dataset.url : (citeNode ? citeNode.textContent : btn.dataset.url);
        copyText(text).then(function (ok) {
          markCopied(btn, ok);
          toast(ok ? '복사 완료' : '복사하지 못했다. 직접 선택해 복사한다.');
        });
      });
    });
  }

  /* ---------------- home hero search clear ---------------- */

  function initHeroSearch() {
    var input = document.getElementById('heroSearch');
    if (!input) return;
    var box = document.getElementById('heroAc');
    var clearBtn = input.parentNode.querySelector('.search-clear');
    if (box) attachAutocomplete(input, box, { clearBtn: clearBtn });
  }

  function initHubSearch() {
    var input = document.getElementById('hubSearch');
    if (!input) return;
    var form = input.closest('form');
    if (form) {
      form.addEventListener('submit', function (e) {
        if (!input.value.trim()) { e.preventDefault(); }
      });
    }
  }

  /* ---------------- init ---------------- */

  function init() {
    initTheme();
    initHeaderSearch();
    initHeroSearch();
    initHubSearch();
    initClauses();
    initHub();
    initDisputes();
    initClauseCopy();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
