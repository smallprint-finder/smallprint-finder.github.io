
(function () {
'use strict';
document.documentElement.classList.remove('no-js');
document.documentElement.classList.add('js');
var SHORT = { ins: '보험', auto: '자동차', estate: '부동산', finance: '금융', med: '의약품' };
var PAGE_SIZE = 20;
var BASE_URL = 'https://smallprint-finder.github.io/';
var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
var LABEL_TEXT = {
conditional_favorable: '유리·가능성 높음(조건부)',
borderline: '경계·다툼 여지',
needs_review: '확인 필요(근거·시점 부족)',
not_applicable: '해당 없음(요건 미충족)'
};
var LABEL_CLASS = {
conditional_favorable: 'lbl-favorable',
borderline: 'lbl-borderline',
needs_review: 'lbl-review',
not_applicable: 'lbl-na'
};
var LABEL_ICON = {
conditional_favorable: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16 9.5"/></svg>',
borderline: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v16"/><path d="M5 7h14"/><path d="m5 7-2 5a3 3 0 0 0 4 0Z"/><path d="m19 7-2 5a3 3 0 0 0 4 0Z"/></svg>',
needs_review: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7"/><path d="M12 17h.01"/></svg>',
not_applicable: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12h8"/></svg>'
};
var DISCLAIMER = '이 사이트는 공개된 약관·계약서와 해설 글을 바탕으로 조건별 갈림길과 근거를 정리한 비자문 정보다. 개별 사안의 권리·의무를 확정하지 않으며 법률 자문·대리를 제공하지 않는다. 계약서·약관 원문과 공인 기관 안내를 함께 확인해야 한다.';
var CAT_ORDER = ['ins', 'auto', 'estate', 'finance', 'med'];
var indexCache = null;
function esc(v) {
return String(v == null ? '' : v)
.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function nfkc(s) {
var t = String(s == null ? '' : s);
return t.normalize ? t.normalize('NFKC').toLowerCase().trim() : t.toLowerCase().trim();
}
function compact(s) { return nfkc(s).replace(/\s+/g, ''); }
function tokensOf(q) { return nfkc(q).split(/\s+/).filter(Boolean); }
function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function highlight(raw, tokens) {
var text = String(raw == null ? '' : raw);
if (!tokens || !tokens.length) return esc(text);
var usable = tokens.filter(function (t) { return t && t.length >= 2; });
if (!usable.length) usable = tokens.slice();
var escaped = usable.map(escapeRe);
if (!escaped.length) return esc(text);
function markSplit(re) {
return text.split(re).map(function (part, i) {
return i % 2 === 1 ? '<mark class="sr-mark">' + esc(part) + '</mark>' : esc(part);
}).join('');
}
try {
var phrase = escaped.join('\\s*');
if (new RegExp('(' + phrase + ')', 'i').test(text)) {
return markSplit(new RegExp('(' + phrase + ')', 'gi'));
}
} catch (e) {  }
var parts = escaped.slice().sort(function (a, b) { return b.length - a.length; });
return markSplit(new RegExp('(' + parts.join('|') + ')', 'gi'));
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
function levenshtein1(a, b) {
if (a === b) return true;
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
function fuzzyContains(tok, text) {
if (!tok || !text) return false;
if (text.indexOf(tok) !== -1) return true;
if (tok.length < 2) return false;
for (var w = tok.length - 1; w <= tok.length + 1; w += 1) {
if (w < 1 || w > text.length) continue;
for (var i = 0; i <= text.length - w; i += 1) {
if (levenshtein1(tok, text.substr(i, w))) return true;
}
}
return false;
}
var cache = {};
function loadJson(url) {
if (cache[url]) return cache[url];
cache[url] = fetch(url, { credentials: 'same-origin' }).then(function (res) {
if (!res.ok) throw new Error('HTTP ' + res.status);
return res.json();
});
return cache[url];
}
function loadIndex() {
return loadJson('/clauses-index.json').then(function (data) {
data.forEach(function (it) {
it._hay = compact([it.id, it.law, it.article, (it.tags || []).join(' '), it.quote || '', it.case_no || ''].join(' '));
it._hayNoje = it._hay.replace(/제/g, '');
it._post = postNum(it.post_url);
});
indexCache = data;
return data;
});
}
function loadScenarios() { return loadJson('/data/scenarios.json'); }
function loadSynonyms() {
return loadJson('/data/synonyms.json').then(function (doc) {
var terms = [];
Object.keys(doc).forEach(function (k) {
if (k === '_meta') return;
terms.push({ term: k, entry: doc[k] });
});
return terms;
});
}
function loadScenarioDetail(id) { return loadJson('/data/scenario/' + encodeURIComponent(id) + '.json'); }
function synonymHits(q, terms) {
var qc = compact(q);
var qtoks = tokensOf(q).map(compact);
var out = [];
if (!qc) return out;
terms.forEach(function (t) {
var e = t.entry || {};
var cands = [t.term].concat(e.aliases || []);
var best = 0;
for (var i = 0; i < cands.length; i += 1) {
var cc = compact(cands[i]);
if (!cc) continue;
if (cc === qc) { best = 1; break; }
if (qc.length >= 2 && cc.length >= 2 && (cc.indexOf(qc) !== -1 || qc.indexOf(cc) !== -1)) { best = Math.max(best, 0.85); continue; }
if (levenshtein1(qc, cc)) { best = Math.max(best, 0.9); continue; }
var allHit = qtoks.length > 0 && qtoks.every(function (tk) {
return tk && (cc.indexOf(tk) !== -1 || fuzzyContains(tk, cc));
});
if (allHit) best = Math.max(best, 0.6);
}
if (best > 0) out.push({ term: t.term, entry: e, strength: best });
});
return out;
}
function scoreScenario(s, q, synHits) {
var qc = compact(q);
var qtoks = tokensOf(q).map(compact);
var score = 0;
var title = compact(s.title);
if (title === qc) score += 5.0;
else if (qc.length >= 2 && title.indexOf(qc) !== -1) score += 4.2;
else {
var th = 0;
qtoks.forEach(function (t) { if (t && title.indexOf(t) !== -1) th += 1; });
score += 3.2 * (th / Math.max(1, qtoks.length));
}
var kwScore = 0;
(s.keywords || []).forEach(function (k) {
var kc = compact(k);
if (!kc) return;
if (kc === qc) kwScore = Math.max(kwScore, 3.0);
else if (qc.length >= 2 && (kc.indexOf(qc) !== -1 || qc.indexOf(kc) !== -1)) kwScore = Math.max(kwScore, 2.7);
else {
var hit = 0;
qtoks.forEach(function (t) { if (t && fuzzyContains(t, kc)) hit += 1; });
if (hit) kwScore = Math.max(kwScore, 2.4 * (hit / qtoks.length));
}
});
score += kwScore;
var boost = 0;
synHits.forEach(function (h) {
var b = h.entry.scenario_boost && h.entry.scenario_boost[s.scenario_id];
if (b) boost = Math.max(boost, 2.2 * b * h.strength);
});
score += boost;
var sum = compact(s.summary || '');
var sh = 0;
qtoks.forEach(function (t) { if (t && sum.indexOf(t) !== -1) sh += 1; });
if (sh) score += 0.6 * (sh / qtoks.length);
return score;
}
function scoreClause(it, q, synHits) {
var qc = compact(q);
var qtoks = tokensOf(q).map(compact);
var tags = compact((it.tags || []).join(' '));
var title = compact((it.law || '') + ' ' + (it.article || ''));
var quote = compact(it.quote || '');
var cid = compact(it.id || '');
var cse = compact(it.case_no || '').replace(/-/g, '');
function fieldScore(field, weight) {
if (!field) return 0;
if (qc.length >= 2 && field.indexOf(qc) !== -1) return weight;
var hits = 0;
qtoks.forEach(function (t) {
if (!t) return;
if (field.indexOf(t) !== -1) hits += 1;
else if (fuzzyContains(t, field)) hits += 0.7;
});
return weight * Math.min(1, hits / Math.max(1, qtoks.length));
}
var s = 0;
s += fieldScore(tags, 1.5) + fieldScore(title, 1.2) + fieldScore(cse, 1.0) + fieldScore(quote, 0.5) + fieldScore(cid, 0.4);
var boost = 0;
synHits.forEach(function (h) {
var b = h.entry.clause_boost && h.entry.clause_boost[it.id];
if (b) boost = Math.max(boost, 2.2 * b * h.strength);
});
return s + boost;
}
function searchAll(q, scenarios, clauses, terms) {
var query = String(q || '').trim();
var res = { q: query, tokens: tokensOf(query), scenarios: [], clauses: [], disputes: [] };
if (!query) return res;
var synHits = synonymHits(query, terms);
scenarios.forEach(function (s) {
var sc = scoreScenario(s, query, synHits);
if (sc > 0.08) res.scenarios.push({ item: s, score: sc });
});
res.scenarios.sort(function (a, b) { return b.score - a.score || (a.item.scenario_id < b.item.scenario_id ? -1 : 1); });
if (res.scenarios.length && res.tokens.length > 1) {
var topS = res.scenarios[0].score;
res.scenarios = res.scenarios.filter(function (x) { return x.score >= Math.max(0.6, topS * 0.45); });
}
var caseMap = {};
clauses.forEach(function (it) {
var sc = scoreClause(it, query, synHits);
if (sc > 0.08) {
res.clauses.push({ item: it, score: sc });
if (it.case_no && !caseMap[it.case_no]) {
caseMap[it.case_no] = { case_no: it.case_no, anchor: it.case_anchor || '', clause: it, score: sc };
}
}
});
res.clauses.sort(function (a, b) { return b.score - a.score || (a.item.id < b.item.id ? -1 : 1); });
if (res.clauses.length && res.tokens.length > 1) {
var topC = res.clauses[0].score;
res.clauses = res.clauses.filter(function (x) { return x.score >= Math.max(0.5, topC * 0.25); });
}
res.disputes = Object.keys(caseMap).map(function (k) { return caseMap[k]; });
res.disputes.sort(function (a, b) { return b.score - a.score; });
return res;
}
function resultsHtml(res, opts) {
opts = opts || {};
var scLimit = opts.scenarioLimit || 4;
var clLimit = opts.clauseLimit || 5;
var dpLimit = opts.disputeLimit || 3;
var html = '';
if (res.scenarios.length) {
html += '<div class="sr-group"><p class="sr-head">진단 시나리오</p>';
res.scenarios.slice(0, scLimit).forEach(function (it) {
var s = it.item;
html += '<a class="sr-item" href="/check/' + esc(s.scenario_id) + '/" data-save-recent="1">'
+ '<span class="sr-title">' + highlight(s.title, res.tokens) + '</span>'
+ '<span class="sr-meta">' + esc(SHORT[s.category] || '') + ' · ' + s.question_count + '문항 · 최저 등급 ' + esc(s.summary_tier) + '</span>'
+ '<span class="sr-summary">' + highlight(s.summary, res.tokens) + '</span></a>';
});
html += '</div>';
}
if (res.clauses.length) {
html += '<div class="sr-group"><p class="sr-head">조항</p>';
res.clauses.slice(0, clLimit).forEach(function (it) {
var c = it.item;
html += '<a class="sr-item" href="/clause/' + esc(c.id) + '/">'
+ '<span class="sr-title">' + highlight(c.law + ' ' + c.article, res.tokens) + '</span>'
+ '<span class="sr-meta">' + esc(SHORT[c.domain] || '') + ' · <span class="mono">' + esc(c.id) + '</span>' + (c.has_verbatim ? '' : ' · 원문 미기재') + (c.has_date ? '' : ' · 기준일 미기재') + '</span></a>';
});
if (res.clauses.length > clLimit) {
html += '<a class="sr-more" href="/clauses/?q=' + encodeURIComponent(res.q) + '">전체 조항에서 보기 (관련 ' + res.clauses.length + '건)</a>';
}
html += '</div>';
}
if (res.disputes.length) {
html += '<div class="sr-group"><p class="sr-head">판례·분쟁조정례</p>';
res.disputes.slice(0, dpLimit).forEach(function (d) {
html += '<a class="sr-item" href="/disputes/#' + esc(d.anchor) + '">'
+ '<span class="sr-title mono">' + highlight(d.case_no, res.tokens) + '</span>'
+ '<span class="sr-meta">' + esc(d.clause.law + ' ' + d.clause.article) + '</span></a>';
});
html += '</div>';
}
if (!res.scenarios.length && !res.clauses.length && !res.disputes.length) {
html += '<div class="sr-empty"><strong>일치하는 시나리오가 없습니다.</strong> 아래 대표 진단을 선택하세요. '
+ '<a href="/clauses/?q=' + encodeURIComponent(res.q) + '">전체 조항에서 보기</a></div>';
if (opts.emptyChips) {
html += '<div class="hero-chips">' + opts.emptyChips.map(function (s) {
return '<a class="chip" href="/check/' + esc(s.scenario_id) + '/">' + esc(s.title) + '</a>';
}).join('') + '</div>';
}
}
return html;
}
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
function citationOf(c) {
var lines = ['[작은글씨 조항 찾기] ' + c.law_or_term + ' ' + c.article_no + ' (' + c.clause_id + ')'];
if (c.effective_from) lines.push('기준일: ' + c.effective_from);
if (c.exception_text_verbatim) lines.push('단서·예외 원문: "' + c.exception_text_verbatim + '"');
if (c.dispute_case_no) lines.push('판례·분쟁조정례: ' + c.dispute_case_no);
lines.push('해설: ' + c.post_url);
if (c.source_url) lines.push('공식 출처: ' + c.source_url);
lines.push(BASE_URL + 'clause/' + c.clause_id + '/');
return lines.join('\n');
}
var sheetState = { open: null, lastQuery: '' };
function openSheet(id) {
var el = document.getElementById(id);
if (!el) return;
closeSheets(true);
el.hidden = false;
var bd = document.getElementById('sheetBackdrop');
if (bd) bd.hidden = false;
sheetState.open = id;
var trigger = document.querySelector('[data-open-sheet="' + id + '"]');
if (trigger) trigger.setAttribute('aria-expanded', 'true');
var focusEl = el.querySelector('input, a, button');
if (id === 'searchSheet') focusEl = document.getElementById('sheetSearchInput') || focusEl;
if (focusEl) focusEl.focus();
if (id === 'searchSheet') renderRecent();
}
function closeSheets(keepBackdrop) {
Array.prototype.forEach.call(document.querySelectorAll('.sheet'), function (el) { el.hidden = true; });
if (!keepBackdrop) {
var bd = document.getElementById('sheetBackdrop');
if (bd) bd.hidden = true;
}
Array.prototype.forEach.call(document.querySelectorAll('[data-open-sheet]'), function (b) {
b.setAttribute('aria-expanded', 'false');
});
sheetState.open = null;
}
function getRecent() {
try {
var raw = window.localStorage.getItem('spf_v2_recent');
var arr = raw ? JSON.parse(raw) : [];
return Array.isArray(arr) ? arr.filter(function (x) { return typeof x === 'string' && x.trim(); }).slice(0, 5) : [];
} catch (e) { return []; }
}
function addRecent(q) {
q = String(q || '').trim();
if (!q) return;
try {
var arr = getRecent().filter(function (x) { return x !== q; });
arr.unshift(q);
window.localStorage.setItem('spf_v2_recent', JSON.stringify(arr.slice(0, 5)));
} catch (e) {  }
}
function renderRecent() {
var box = document.getElementById('sheetRecent');
if (!box) return;
var recent = getRecent();
if (!recent.length) { box.hidden = true; box.innerHTML = ''; return; }
box.hidden = false;
box.innerHTML = '<span>최근 검색</span>' + recent.map(function (q) {
return '<button type="button" class="chip" data-sheet-q="' + esc(q) + '">' + esc(q) + '</button>';
}).join('');
}
function runSearch(q, targetEl, opts) {
var query = String(q || '').trim();
if (!query) {
targetEl.hidden = false;
targetEl.innerHTML = '<p class="sr-empty">검색어를 입력해 주세요.</p>';
return Promise.resolve(null);
}
targetEl.hidden = false;
targetEl.innerHTML = '<p class="sr-empty">검색 중…</p>';
return Promise.all([loadScenarios(), loadIndex(), loadSynonyms()]).then(function (all) {
var res = searchAll(query, all[0], all[1], all[2]);
sheetState.lastQuery = query;
res._chips = all[0];
targetEl.innerHTML = resultsHtml(res, opts);
return res;
}).catch(function () {
targetEl.innerHTML = '<p class="sr-empty">검색 결과를 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요.</p>';
return null;
});
}
function initSheets() {
Array.prototype.forEach.call(document.querySelectorAll('[data-open-sheet]'), function (btn) {
btn.addEventListener('click', function () { openSheet(btn.dataset.openSheet); });
});
Array.prototype.forEach.call(document.querySelectorAll('[data-close-sheet]'), function (btn) {
btn.addEventListener('click', function () { closeSheets(false); });
});
var bd = document.getElementById('sheetBackdrop');
if (bd) bd.addEventListener('click', function () { closeSheets(false); });
document.addEventListener('keydown', function (e) {
if (e.key === 'Escape' && sheetState.open) { closeSheets(false); }
});
var sheetInput = document.getElementById('sheetSearchInput');
var sheetResults = document.getElementById('sheetResults');
var sheetForm = document.getElementById('sheetSearchForm');
if (sheetInput && sheetResults) {
var timer = null;
sheetInput.addEventListener('input', function () {
window.clearTimeout(timer);
var v = sheetInput.value;
if (!v.trim()) { sheetResults.hidden = true; sheetResults.innerHTML = ''; return; }
timer = window.setTimeout(function () { runSearch(v, sheetResults, { scenarioLimit: 4, clauseLimit: 5, disputeLimit: 3 }); }, 120);
});
if (sheetForm) {
sheetForm.addEventListener('submit', function (e) {
e.preventDefault();
var v = sheetInput.value.trim();
if (!v) { sheetResults.hidden = false; sheetResults.innerHTML = '<p class="sr-empty">검색어를 입력해 주세요.</p>'; return; }
addRecent(v);
renderRecent();
runSearch(v, sheetResults, { scenarioLimit: 4, clauseLimit: 5, disputeLimit: 3 });
});
}
sheetResults.addEventListener('click', function (e) {
if (e.target.closest('a')) addRecent(sheetState.lastQuery || sheetInput.value);
});
}
document.addEventListener('click', function (e) {
var chip = e.target.closest('[data-sheet-q]');
if (!chip) return;
if (sheetInput && sheetResults) {
sheetInput.value = chip.dataset.sheetQ;
addRecent(chip.dataset.sheetQ);
renderRecent();
runSearch(chip.dataset.sheetQ, sheetResults, { scenarioLimit: 4, clauseLimit: 5, disputeLimit: 3 });
}
});
}
function initHeroSearch() {
var input = document.getElementById('heroSearch');
var form = document.getElementById('heroForm');
var results = document.getElementById('heroResults');
var chips = document.getElementById('heroChips');
if (!input || !results) return;
function run(q) {
results.hidden = false;
if (!q.trim()) {
results.innerHTML = '<p class="sr-empty">검색어를 입력해 주세요.</p>';
return;
}
loadScenarios().then(function (scs) {
var opts = { scenarioLimit: 4, clauseLimit: 5, disputeLimit: 3, emptyChips: scs.slice(0, 3).map(function (s) { return { scenario_id: s.scenario_id, title: s.title }; }) };
return Promise.all([loadIndex(), loadSynonyms()]).then(function (more) {
var res = searchAll(q, scs, more[0], more[1]);
results.innerHTML = resultsHtml(res, opts);
sheetState.lastQuery = q.trim();
});
}).catch(function () {
results.innerHTML = '<p class="sr-empty">검색 결과를 불러오지 못했습니다.</p>';
});
}
var timer = null;
input.addEventListener('input', function () {
window.clearTimeout(timer);
var v = input.value;
if (!v.trim()) { results.hidden = true; results.innerHTML = ''; return; }
timer = window.setTimeout(function () { run(v); }, 120);
});
if (form) {
form.addEventListener('submit', function (e) {
e.preventDefault();
var v = input.value.trim();
if (!v) { run(''); return; }
addRecent(v);
run(v);
});
}
if (chips) {
chips.addEventListener('click', function (e) {
var chip = e.target.closest('.chip[data-q]');
if (!chip) return;
input.value = chip.dataset.q;
run(chip.dataset.q);
});
}
results.addEventListener('click', function (e) {
if (e.target.closest('a') && sheetState.lastQuery) addRecent(sheetState.lastQuery);
});
}
function cardHtml(it, tokens) {
var badges = [];
if (it.has_verbatim) badges.push('원문 발췌');
if (it.has_case) badges.push('판례 연계');
if (it.has_source) badges.push('공식 출처');
badges = badges.slice(0, 2);
var badgeHtml = badges.map(function (b) { return '<span class="badge badge-pos">' + esc(b) + '</span>'; }).join('');
var artCls = /^제\d+조/.test(it.article || '') ? 'art-mono' : 'art-sans';
var tags = (it.tags || []).slice(0, 3).map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('');
var excerpt = it.quote ? '<span class="card-excerpt">' + esc(it.quote) + '</span>' : '';
var missing = '';
if (!it.has_date) missing += '<span class="card-missing">기준일 미기재</span>';
if (!it.has_verbatim) missing += '<span class="card-missing">원문 미기재</span>';
return '<a class="card" href="/clause/' + esc(it.id) + '/" data-id="' + esc(it.id) + '" data-domain="' + esc(it.domain) + '">'
+ '<span class="card-meta"><span class="badge badge-cat">' + esc(SHORT[it.domain] || it.domain) + '</span>'
+ '<span class="card-badges">' + badgeHtml + '</span></span>'
+ '<span class="card-title"><span class="card-law">' + highlight(it.law, tokens) + '</span>'
+ '<span class="card-article ' + artCls + '">' + highlight(it.article, tokens) + '</span></span>'
+ '<span class="card-tags">' + tags + '</span>'
+ excerpt
+ '<span class="card-footer"><span class="mono">' + esc(it.id) + '</span><span class="card-missing-wrap">' + missing + '</span></span>'
+ '</a>';
}
function initClauses() {
var list = document.getElementById('clauseList');
if (!list) return;
var searchInput = document.getElementById('clauseSearch');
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
var stateLoading = document.getElementById('stateLoading');
var stateError = document.getElementById('stateError');
var retryBtn = document.getElementById('retryBtn');
var SORT_LABEL = { relevance: '관련도순', evidence: '근거 보유순', category: '분야·조문순', latest: '최근 해설순' };
var HAS_LABEL = { verbatim: '원문 발췌', case: '판례 연계', source: '공식 출처' };
var narrow = window.matchMedia ? window.matchMedia('(max-width: 767px)') : null;
var topicsData = null;
try {
var node = document.getElementById('topicsData');
if (node) topicsData = JSON.parse(node.textContent);
} catch (e) { topicsData = null; }
var state = { q: '', c: 'all', sort: 'evidence', has: '', t: '', shown: PAGE_SIZE, items: [], loaded: false, scoreMap: {}, synFound: false };
function topicsFor(cSlug) {
if (!topicsData) return [];
for (var i = 0; i < topicsData.categories.length; i += 1) {
if (topicsData.categories[i].slug === cSlug) return topicsData.categories[i].topics;
}
return [];
}
function topicBySlug(cSlug, slug) {
var l = topicsFor(cSlug);
for (var i = 0; i < l.length; i += 1) if (l[i].slug === slug) return l[i];
return null;
}
function updateFilterState() {
if (!filterToggleState) return;
var parts = [SORT_LABEL[state.sort] || '근거 보유순'];
if (state.has) parts.push(HAS_LABEL[state.has] || '');
filterToggleState.textContent = parts.filter(Boolean).join(' · ');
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
state.c = c; state.has = has; state.t = t;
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
window.history.replaceState(null, '', window.location.pathname + (qs ? '?' + qs : ''));
}
function renderControls() {
if (tabs) Array.prototype.forEach.call(tabs.querySelectorAll('.tab'), function (b) { b.setAttribute('aria-pressed', b.dataset.c === state.c ? 'true' : 'false'); });
if (sortGroup) Array.prototype.forEach.call(sortGroup.querySelectorAll('.seg'), function (b) { b.setAttribute('aria-pressed', b.dataset.sort === state.sort ? 'true' : 'false'); });
if (hasGroup) Array.prototype.forEach.call(hasGroup.querySelectorAll('.seg'), function (b) { b.setAttribute('aria-pressed', b.dataset.has === state.has ? 'true' : 'false'); });
if (resetBtn) resetBtn.hidden = !(state.q.trim() || state.c !== 'all' || state.has || state.t);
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
var top5 = topicsFor(state.c).filter(function (t) { return t.top; }).slice(0, 5);
var html = top5.map(function (t) {
return '<button type="button" class="topic-chip" data-t="' + esc(t.slug) + '" aria-pressed="' + (t.slug === state.t ? 'true' : 'false') + '">'
+ esc(t.label) + '<span class="topic-count">' + (t.count || 0) + '</span></button>';
}).join('');
if (state.t) {
var cur = topicBySlug(state.c, state.t);
if (cur && !top5.some(function (t) { return t.slug === cur.slug; })) {
html += '<button type="button" class="topic-chip" data-t="' + esc(cur.slug) + '" aria-pressed="true">' + esc(cur.label) + '<span class="topic-count">' + (cur.count || 0) + '</span></button>';
}
}
topicChips.innerHTML = html;
if (topicPanel && !topicPanel.hidden) renderTopicPanel();
}
function renderTopicPanel() {
if (!topicPanelList) return;
var q = topicPanelSearch ? compact(topicPanelSearch.value) : '';
var found = topicsFor(state.c).filter(function (t) { return !q || compact(t.label).indexOf(q) !== -1; });
if (!found.length) { topicPanelList.innerHTML = '<p class="topic-panel-empty">일치하는 주제가 없다.</p>'; return; }
var ready = found.filter(function (t) { return (t.count || 0) > 0; });
var pending = found.filter(function (t) { return !(t.count || 0); });
var html = ready.map(function (t) {
return '<button type="button" class="topic-chip" data-t="' + esc(t.slug) + '" aria-pressed="' + (t.slug === state.t ? 'true' : 'false') + '">' + esc(t.label) + '<span class="topic-count">' + t.count + '</span></button>';
}).join('');
if (!ready.length) html += '<p class="topic-panel-empty">조건에 맞는 주제가 아직 없다. 주제명을 줄여 다시 찾는다.</p>';
if (pending.length) html += '<p class="topic-panel-note">현재 수록 조항이 없는 주제: ' + pending.map(function (t) { return esc(t.label); }).join(' · ') + '</p>';
topicPanelList.innerHTML = html;
}
var allScenarios = null, allTerms = null;
function ensureSearchLoaded() {
if (state.scoreMap && state.scoreMap._ready) return Promise.resolve();
return Promise.all([loadScenarios(), loadSynonyms()]).then(function (all) {
allScenarios = all[0]; allTerms = all[1];
});
}
function applyFilters(data) {
var tokens = tokensOf(state.q);
state.scoreMap = {};
state.synFound = false;
var out = data.filter(function (it) {
if (state.c !== 'all' && it.domain !== state.c) return false;
if (state.has === 'verbatim' && !it.has_verbatim) return false;
if (state.has === 'case' && !it.has_case) return false;
if (state.has === 'source' && !it.has_source) return false;
if (state.t && (it.topic_slugs || []).indexOf(state.t) === -1) return false;
if (!tokens.length) return true;
// synonyms + fuzzy scored search
var synHits = synonymHits(state.q, allTerms || []);
var sc = scoreClause(it, state.q, synHits);
if (sc > 0.08) { state.scoreMap[it.id] = sc; return true; }
return false;
});
if (tokens.length) {
// note: scenario hits are surfaced by synonym score only; clauses ranked by score
state.scoreMap._ready = true;
}
if (state.sort === 'relevance' && tokens.length) {
out.sort(function (a, b) { return (state.scoreMap[b.id] || 0) - (state.scoreMap[a.id] || 0) || (a.id < b.id ? -1 : 1); });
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
function renderResults() {
applyFilters(indexCache || []);
var total = state.items.length;
var page = state.items.slice(0, state.shown);
var tokens = tokensOf(state.q);
list.innerHTML = page.map(function (it) { return cardHtml(it, tokens); }).join('');
if (countEl) {
if (state.q.trim()) countEl.textContent = '"' + state.q.trim() + '" 검색 결과 ' + total + '건';
else countEl.textContent = '총 ' + total + '건 중 ' + page.length + '건 표시';
}
if (moreBtn && moreWrap) moreWrap.hidden = state.shown >= total;
if (emptyEl) emptyEl.hidden = total !== 0;
if (stateError) stateError.hidden = true;
if (total === 0 && tokens.length) {
if (emptySuggest) {
emptySuggest.hidden = false;
emptySuggest.textContent = '한 글자 오타나 생활어 별칭으로도 찾지 못했습니다. 조건을 줄이거나 다른 표현으로 다시 찾아보세요.';
}
if (emptyEdit) {
var orTok = tokens.length > 1 ? tokens.join('" 또는 "') : null;
if (orTok) { emptyEdit.hidden = false; emptyEdit.textContent = '조건을 모두 넣은 결과가 없다. "' + orTok + '"처럼 조건을 나눠 조회할 수 있다.'; }
else emptyEdit.hidden = true;
}
} else if (emptySuggest) {
emptySuggest.hidden = true;
if (emptyEdit) emptyEdit.hidden = true;
}
renderControls();
}
function refresh() { writeUrl(); renderTopics(); renderResults(); }
function ensureLoaded() {
if (state.loaded) { renderResults(); return; }
if (stateLoading) stateLoading.hidden = false;
if (stateError) stateError.hidden = true;
loadIndex().then(function () { return ensureSearchLoaded(); }).then(function () {
state.loaded = true;
if (stateLoading) stateLoading.hidden = true;
renderResults();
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
timer = window.setTimeout(function () { state.shown = PAGE_SIZE; refresh(); }, 120);
});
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
state.c = btn.dataset.c; state.t = ''; state.shown = PAGE_SIZE;
if (topicPanel) topicPanel.hidden = true;
if (topicPanelToggle) topicPanelToggle.setAttribute('aria-expanded', 'false');
refresh();
});
}
if (sortGroup) {
sortGroup.addEventListener('click', function (e) {
var btn = e.target.closest('.seg');
if (!btn) return;
state.sort = btn.dataset.sort; state.shown = PAGE_SIZE; refresh();
});
}
if (hasGroup) {
hasGroup.addEventListener('click', function (e) {
var btn = e.target.closest('.seg');
if (!btn) return;
state.has = state.has === btn.dataset.has ? '' : btn.dataset.has;
state.shown = PAGE_SIZE; refresh();
});
}
function onTopicClick(e) {
var btn = e.target.closest('.topic-chip');
if (!btn) return;
state.t = state.t === btn.dataset.t ? '' : btn.dataset.t;
state.shown = PAGE_SIZE; refresh();
}
if (topicChips) topicChips.addEventListener('click', onTopicClick);
if (topicPanelList) topicPanelList.addEventListener('click', onTopicClick);
if (topicPanelToggle) {
topicPanelToggle.addEventListener('click', function () {
var open = topicPanel.hidden;
topicPanel.hidden = !open;
topicPanelToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
if (open) { renderTopicPanel(); if (topicPanelSearch) topicPanelSearch.focus(); }
});
}
if (topicPanelClose) {
topicPanelClose.addEventListener('click', function () {
topicPanel.hidden = true;
topicPanelToggle.setAttribute('aria-expanded', 'false');
});
}
if (topicPanelSearch) topicPanelSearch.addEventListener('input', renderTopicPanel);
if (moreBtn) {
moreBtn.addEventListener('click', function () {
state.shown += PAGE_SIZE;
renderResults();
});
}
function doReset(focus) {
state.q = ''; state.c = 'all'; state.has = ''; state.t = ''; state.sort = 'evidence'; state.shown = PAGE_SIZE;
if (searchInput) searchInput.value = '';
if (clearBtn) clearBtn.hidden = true;
if (topicPanel) topicPanel.hidden = true;
refresh();
if (focus && searchInput) searchInput.focus();
}
if (resetBtn) resetBtn.addEventListener('click', function () { doReset(false); });
if (emptyReset) emptyReset.addEventListener('click', function () { doReset(true); });
if (retryBtn) retryBtn.addEventListener('click', function () {
delete cache['/clauses-index.json'];
state.loaded = false;
ensureLoaded();
});
window.addEventListener('popstate', function () { readUrl(); state.shown = PAGE_SIZE; refresh(); });
}
function initHub() {
var wrap = document.querySelector('.hub-list');
if (!wrap) return;
var domain = wrap.dataset.hub || document.body.getAttribute('data-hub');
var list = document.getElementById('hubList');
var btn = document.getElementById('hubMore');
if (!list || !btn || !domain) return;
var shown = list.querySelectorAll('.card').length;
btn.addEventListener('click', function () {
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
btn.parentNode.hidden = shown >= items.length;
}).catch(function () { toast('목록을 불러오지 못했습니다.'); });
});
}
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
if (tabs) Array.prototype.forEach.call(tabs.querySelectorAll('.tab'), function (b) {
b.setAttribute('aria-pressed', b.dataset.c === active ? 'true' : 'false');
});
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
if (target.hidden) { active = 'all'; apply(); }
target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
}
setFromUrl();
focusHash();
window.addEventListener('hashchange', function () { focusHash(); apply(); });
window.addEventListener('popstate', setFromUrl);
}
function initClauseCopy() {
var buttons = document.querySelectorAll('.copy-btn');
if (!buttons.length) return;
var citeNode = document.getElementById('citeText');
Array.prototype.forEach.call(buttons, function (btn) {
btn.addEventListener('click', function () {
var kind = btn.dataset.copy;
var text = kind === 'link' ? btn.dataset.url : (citeNode ? citeNode.textContent : btn.dataset.url);
copyText(text).then(function (ok) {
var label = btn.querySelector('.btn-label');
if (label && !btn.dataset.originalLabel) btn.dataset.originalLabel = label.textContent;
if (label) label.textContent = ok ? '복사 완료' : '복사 실패';
toast(ok ? '복사 완료' : '복사하지 못했다. 직접 선택해 복사한다.');
if (ok) window.setTimeout(function () { if (label) label.textContent = btn.dataset.originalLabel; }, 1600);
});
});
});
}
var exprCache = {};
function lexCondition(expr) {
var tokens = [];
var i = 0;
var n = expr.length;
var re = /(&&|\|\||>=|<=|!=|=|>|<|\(|\)|,)|(\d+(?:\.\d+)?)|('[^']*'|"[^"]*")|([A-Za-z_][A-Za-z0-9_\-]*)/y;
while (i < n) {
var ws = /^\s+/.exec(expr.slice(i));
if (ws) { i += ws[0].length; continue; }
re.lastIndex = i;
var m = re.exec(expr);
if (!m) throw new Error('bad token');
if (m[1]) tokens.push({ k: 'op', v: m[1] });
else if (m[2]) tokens.push({ k: 'num', v: parseFloat(m[2]) });
else if (m[3]) tokens.push({ k: 'str', v: m[3].slice(1, -1) });
else tokens.push({ k: 'id', v: m[4] });
i = re.lastIndex;
}
return tokens;
}
function parseCondition(expr) {
if (exprCache[expr]) return exprCache[expr];
var toks = lexCondition(expr);
var pos = 0;
function peek() { return toks[pos] || null; }
function take() { if (!toks[pos]) throw new Error('eof'); return toks[pos++]; }
function expect(v) { var t = peek(); if (!t || t.v !== v) throw new Error('expect ' + v); return take(); }
function literal() {
var t = take();
if (t.k === 'num') return t.v;
if (t.k === 'str') return t.v;
if (t.k === 'id') return t.v;
throw new Error('literal');
}
function parseComparison() {
var left = take();
if (left.k !== 'id') throw new Error('left');
var nxt = peek();
if (!nxt) throw new Error('op missing');
if (nxt.k === 'id' && nxt.v === 'in') {
take(); expect('(');
var values = [];
while (true) {
values.push(literal());
var t = peek();
if (!t) throw new Error('in close');
if (t.v === ',') { take(); continue; }
if (t.v === ')') { take(); break; }
throw new Error('in token');
}
return { t: 'in', q: left.v, vals: values };
}
if (nxt.k !== 'op' || ['=', '!=', '>=', '<=', '>', '<'].indexOf(nxt.v) === -1) throw new Error('op');
var op = take().v;
var right = literal();
return { t: 'cmp', q: left.v, op: op, r: right };
}
function parsePrimary() {
var t = peek();
if (!t) throw new Error('eof');
if (t.k === 'op' && t.v === '(') {
take();
var node = parseOr();
expect(')');
return node;
}
return parseComparison();
}
function parseAnd() {
var items = [parsePrimary()];
while (peek() && peek().v === '&&') { take(); items.push(parsePrimary()); }
return items.length === 1 ? items[0] : { t: 'and', items: items };
}
function parseOr() {
var items = [parseAnd()];
while (peek() && peek().v === '||') { take(); items.push(parseAnd()); }
return items.length === 1 ? items[0] : { t: 'or', items: items };
}
var ast = parseOr();
if (peek()) throw new Error('trailing');
exprCache[expr] = ast;
return ast;
}
function numOf(v) {
if (typeof v === 'number') return v;
if (typeof v === 'string' && v.trim() !== '' && !isNaN(Number(v))) return Number(v);
return null;
}
function answerOf(answers, qid) {
if (!Object.prototype.hasOwnProperty.call(answers, qid)) return null;
var v = answers[qid];
if (v === null || v === undefined) return null;
if (typeof v === 'string' && (v.trim() === '' || v === 'unknown' || v === '모름')) return null;
return v;
}
function valuesEqual(a, b) {
var na = numOf(a), nb = numOf(b);
if (na !== null && nb !== null) return na === nb;
return String(a) === String(b);
}
function evalAst(node, answers) {
if (node.t === 'and') {
for (var i = 0; i < node.items.length; i += 1) if (!evalAst(node.items[i], answers)) return false;
return true;
}
if (node.t === 'or') {
for (var j = 0; j < node.items.length; j += 1) if (evalAst(node.items[j], answers)) return true;
return false;
}
var left = answerOf(answers, node.q);
if (left === null) return false;
if (node.t === 'in') {
for (var k = 0; k < node.vals.length; k += 1) if (valuesEqual(left, node.vals[k])) return true;
return false;
}
if (node.op === '=') return valuesEqual(left, node.r);
if (node.op === '!=') return !valuesEqual(left, node.r);
var ln = numOf(left), rn = numOf(node.r);
if (ln === null || rn === null) return false;
if (node.op === '>=') return ln >= rn;
if (node.op === '<=') return ln <= rn;
if (node.op === '>') return ln > rn;
if (node.op === '<') return ln < rn;
return false;
}
function evalCondition(expr, answers) {
try { return evalAst(parseCondition(expr), answers); } catch (e) { return false; }
}
function isShown(q, answers) {
if (!q.show_if) return true;
return evalCondition(q.show_if, answers);
}
function conditionQids(expr) {
var out = [];
String(expr || '').replace(/([A-Za-z_][A-Za-z0-9_]*)\s*(?:=|!=|>=|<=|>|<|\bin\b)/g, function (m, g) {
if (out.indexOf(g) === -1) out.push(g);
return m;
});
return out;
}
function answerPresent(answers, qid) {
if (!Object.prototype.hasOwnProperty.call(answers, qid)) return false;
var v = answers[qid];
return v !== undefined && v !== null && String(v).trim() !== '';
}
function isSkipped(q, answers) {
// show_if의 참조 문항이 모두 답변된 뒤에만 건너뜀으로 확정한다(초기 분모는 전체 문항 수 유지).
if (!q.show_if) return false;
var deps = conditionQids(q.show_if);
for (var i = 0; i < deps.length; i += 1) if (!answerPresent(answers, deps[i])) return false;
return !evalCondition(q.show_if, answers);
}
function visibleQuestions(scn, answers) {
return (scn.questions || []).filter(function (q) { return !isSkipped(q, answers); });
}
function skippedIds(scn, answers) {
return (scn.questions || []).filter(function (q) { return isSkipped(q, answers); }).map(function (q) { return q.id; });
}
function evaluateScenario(scn, answers) {
var rules = scn.rules || [];
for (var i = 0; i < rules.length; i += 1) {
var r = rules[i];
if (evalCondition(r.when || '', answers)) {
return {
matched: 'rule', rule_id: r.id, rule: r,
label: r.label, label_text: LABEL_TEXT[r.label] || r.label,
verdict: r.verdict, evidence_tier: r.evidence_tier,
clause_ids: (r.clause_ids || []).slice(), case_nos: (r.case_nos || []).slice(),
next_actions: (r.next_actions || []).slice()
};
}
}
var fb = scn.fallback || {};
var label = fb.label || 'needs_review';
return {
matched: 'fallback', rule_id: null, rule: null,
label: label, label_text: LABEL_TEXT[label] || label,
verdict: fb.verdict || '', evidence_tier: null,
clause_ids: (fb.clause_ids || []).slice(), case_nos: [], next_actions: []
};
}
function initCheck() {
var wizEl = document.getElementById('wizard');
if (!wizEl) return;
var sid = wizEl.dataset.scenario;
var body = document.getElementById('wizBody');
var stepLabel = document.getElementById('wizStepLabel');
var bar = document.getElementById('wizBar');
var barFill = document.getElementById('wizBarFill');
var prevBtn = document.getElementById('wizPrev');
var nextBtn = document.getElementById('wizNext');
var nextLabel = document.getElementById('wizNextLabel');
var quitEl = document.querySelector('.wiz-quit');
var resultArea = document.getElementById('resultArea');
var live = document.getElementById('wizLive');
var form = document.getElementById('checkForm');
var state = { answers: {}, currentQid: null, mode: 'wizard', editMode: false, doc: null };
var storageKey = 'spf_v2_' + sid;
loadScenarioDetail(sid).then(function (doc) {
state.doc = doc;
document.documentElement.classList.add('js');
wizEl.hidden = false;
// hash > sessionStorage > fresh
var parsed = parseHash();
if (parsed.hasAny) {
state.answers = parsed.answers;
} else {
try {
var saved = JSON.parse(window.sessionStorage.getItem(storageKey) || 'null');
if (saved && saved.answers && typeof saved.answers === 'object') state.answers = saved.answers;
} catch (e) {  }
}
bindCopyDelegation();
var vis = visibleQuestions(doc, state.answers);
var allAnswered = vis.length > 0 && vis.every(function (q) { return hasAnswer(q, state.answers); });
if (parsed.result === true || (allAnswered && parsed.hasAny)) {
showResult(false);
} else {
var firstOpen = vis.filter(function (q) { return !hasAnswer(q, state.answers); })[0] || vis[0];
state.currentQid = firstOpen ? firstOpen.id : null;
state.mode = 'wizard';
showWizard();
}
}).catch(function () {
document.documentElement.classList.remove('js');
wizEl.hidden = true;
});
function hasAnswer(q, answers) {
var a = answers[q.id];
if (a === undefined || a === null) return false;
if (typeof a === 'string' && a.trim() === '') return false;
return true;
}
function parseHash() {
var raw = (window.location.hash || '').replace(/^#/, '');
var answers = {}, result = false, hasAny = false;
if (!raw) return { answers: answers, result: false, hasAny: false };
raw.split('&').forEach(function (part) {
if (!part) return;
var idx = part.indexOf('=');
var k = idx >= 0 ? part.slice(0, idx) : part;
var v = idx >= 0 ? part.slice(idx + 1) : '';
try { v = decodeURIComponent(v); } catch (e) {  }
if (k === 'skip') return;
if (k === 'result') { result = v === '1' || v === 'true'; return; }
answers[k] = v;
hasAny = true;
});
return { answers: answers, result: result, hasAny: hasAny };
}
function buildHash(result) {
var parts = [];
(state.doc.questions || []).forEach(function (q) {
if (Object.prototype.hasOwnProperty.call(state.answers, q.id)) {
parts.push(q.id + '=' + encodeURIComponent(String(state.answers[q.id])));
}
});
var skip = skippedIds(state.doc, state.answers);
if (skip.length) parts.push('skip=' + skip.join(','));
if (result) parts.push('result=1');
return parts.length ? '#' + parts.join('&') : '#';
}
function updateHash(replace, result) {
var url = window.location.pathname + window.location.search + buildHash(result);
if (replace) window.history.replaceState(null, '', url);
else window.history.pushState(null, '', url);
}
function saveSession() {
try { window.sessionStorage.setItem(storageKey, JSON.stringify({ answers: state.answers })); } catch (e) {  }
}
function qById(id) {
var qs = state.doc.questions || [];
for (var i = 0; i < qs.length; i += 1) if (qs[i].id === id) return qs[i];
return null;
}
function answerLabel(q, val) {
if (val === 'unknown') return '모름';
if (q.type === 'number') return String(val) + (q.unit || '');
var opts = q.options || [];
for (var i = 0; i < opts.length; i += 1) if (opts[i].value === String(val)) return opts[i].label;
return String(val);
}
function showWizard() {
resultArea.hidden = true;
resultArea.innerHTML = '';
wizEl.hidden = false;
document.body.classList.add('wizard-active');
state.mode = 'wizard';
renderStep();
}
function renderStep() {
var doc = state.doc;
var vis = visibleQuestions(doc, state.answers);
if (!vis.length) { showResult(false); return; }
var idx = -1;
for (var i = 0; i < vis.length; i += 1) if (vis[i].id === state.currentQid) { idx = i; break; }
if (idx < 0) { idx = 0; state.currentQid = vis[0].id; }
var q = vis[idx];
var n = vis.length;
stepLabel.textContent = (idx + 1) + ' / ' + n + '단계';
bar.setAttribute('aria-valuemin', '1');
bar.setAttribute('aria-valuemax', String(n));
bar.setAttribute('aria-valuenow', String(idx + 1));
barFill.style.width = Math.round(((idx + 1) / n) * 100) + '%';
var cur = state.answers[q.id];
var html = '<div class="wiz-q" data-qid="' + esc(q.id) + '">'
+ '<p class="wiz-q-meta">문항 ' + (idx + 1) + ' / ' + n + (state.editMode ? ' · 답을 바꾸면 바로 다시 판정합니다' : '') + '</p>'
+ '<h2 class="wiz-q-prompt" id="wizPrompt">' + esc(q.prompt) + '</h2>';
if (q.type === 'number') {
html += '<div class="wiz-number-row">'
+ '<label class="sr-only" for="wizNumberInput">' + esc(q.prompt) + '</label>'
+ '<input class="wiz-input" id="wizNumberInput" type="number" inputmode="numeric" min="0" step="1" value="' + (cur !== undefined && cur !== 'unknown' ? esc(cur) : '') + '" aria-describedby="wizHint">'
+ '<span class="wiz-unit">' + esc(q.unit || '') + '</span>'
+ '<button type="button" class="wiz-opt wiz-opt--unknown" id="wizNumberUnknown" role="radio" aria-checked="' + (cur === 'unknown' ? 'true' : 'false') + '">모름 — 잘 모르겠음</button>'
+ '</div>'
+ '<p class="wiz-hint" id="wizHint">숫자만 입력하세요. 단위: ' + esc(q.unit || '값') + ' · 모르면 모름을 선택하세요.</p>'
+ '<p class="wiz-error" id="wizError" hidden></p>';
} else {
var opts = q.options || [];
var normal = opts.filter(function (o) { return o.value !== 'unknown'; });
var unknownOpt = opts.filter(function (o) { return o.value === 'unknown'; })[0];
html += '<div class="wiz-options" id="wizOptions" role="radiogroup" aria-labelledby="wizPrompt">';
normal.forEach(function (o, oi) {
html += '<button type="button" class="wiz-opt" role="radio" aria-checked="' + (String(cur) === o.value ? 'true' : 'false') + '" data-value="' + esc(o.value) + '" id="opt-' + esc(q.id) + '-' + oi + '">'
+ '<span class="wiz-opt-key mono" aria-hidden="true">' + (oi < 9 ? (oi + 1) : '') + '</span>'
+ '<span class="wiz-opt-label">' + esc(o.label) + '</span></button>';
});
if (unknownOpt || true) {
html += '<div class="wiz-divider" role="presentation">또는</div>';
html += '<button type="button" class="wiz-opt wiz-opt--unknown" role="radio" aria-checked="' + (cur === 'unknown' ? 'true' : 'false') + '" data-value="unknown" id="opt-' + esc(q.id) + '-unknown">'
+ '<span class="wiz-opt-key mono" aria-hidden="true">0</span><span class="wiz-opt-label">모름 — 잘 모르겠음</span></button>';
}
html += '</div>';
}
html += '</div>';
body.innerHTML = html;
if (quitEl) {
quitEl.innerHTML = state.editMode
? '<a href="#" id="wizCancelEdit">결과로 돌아가기</a>'
: '<a href="/">그만두기</a>';
var cancel = document.getElementById('wizCancelEdit');
if (cancel) cancel.addEventListener('click', function (e) { e.preventDefault(); showResult(false); });
}
prevBtn.disabled = idx === 0;
nextBtn.hidden = false;
if (q.type === 'number') {
var input = document.getElementById('wizNumberInput');
var unknownBtn = document.getElementById('wizNumberUnknown');
var errEl = document.getElementById('wizError');
function syncNumber() {
var v = input.value.trim();
if (v === '') {
if (state.answers[q.id] === 'unknown') {  }
else delete state.answers[q.id];
errEl.hidden = true;
} else if (isNaN(Number(v)) || Number(v) < 0) {
errEl.hidden = false;
errEl.textContent = '0 이상의 숫자를 입력해 주세요.';
delete state.answers[q.id];
} else {
state.answers[q.id] = String(Math.floor(Number(v)));
errEl.hidden = true;
unknownBtn.setAttribute('aria-checked', 'false');
}
saveSession();
syncNext();
if (state.editMode && state.answers[q.id] !== undefined) {  }
updateHash(true, false);
}
input.addEventListener('input', syncNumber);
input.addEventListener('keydown', function (e) {
if (e.key === 'Enter') { e.preventDefault(); if (!nextBtn.disabled) nextBtn.click(); }
});
unknownBtn.addEventListener('click', function () {
state.answers[q.id] = 'unknown';
input.value = '';
unknownBtn.setAttribute('aria-checked', 'true');
errEl.hidden = true;
saveSession();
if (state.editMode) { showResult(true); return; }
syncNext();
updateHash(true, false);
});
if (document.activeElement === document.body) {
// focus input for quick typing (desktop & mobile) without scroll jump
try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); }
}
} else {
var group = document.getElementById('wizOptions');
if (group) {
group.addEventListener('click', function (e) {
var btn = e.target.closest('.wiz-opt');
if (!btn) return;
selectOption(btn, true);
});
group.addEventListener('keydown', function (e) {
var radios = Array.prototype.slice.call(group.querySelectorAll('.wiz-opt'));
var curIdx = radios.indexOf(document.activeElement);
if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
e.preventDefault();
var ni = curIdx < 0 ? 0 : (curIdx + 1) % radios.length;
selectOption(radios[ni], true);
radios[ni].focus();
} else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
e.preventDefault();
var pi = curIdx < 0 ? 0 : (curIdx - 1 + radios.length) % radios.length;
selectOption(radios[pi], true);
radios[pi].focus();
} else if (/^[0-9]$/.test(e.key)) {
var found = radios.filter(function (r) {
var k = r.querySelector('.wiz-opt-key');
return k && k.textContent.trim() === e.key;
})[0];
if (found) { e.preventDefault(); selectOption(found, true); found.focus(); }
} else if (e.key === 'Enter') {
if (hasAnswer(q, state.answers)) {
e.preventDefault();
nextBtn.click();
}
}
});
}
}
syncNext();
nextLabel.textContent = state.editMode ? '다시 판정' : (idx === n - 1 ? '결과 보기' : '다음');
}
function selectOption(btn, fromUser) {
var qid = state.currentQid;
var q = qById(qid);
state.answers[qid] = btn.dataset.value;
saveSession();
var group = btn.closest('.wiz-options');
if (group) Array.prototype.forEach.call(group.querySelectorAll('.wiz-opt'), function (r) { r.setAttribute('aria-checked', r === btn ? 'true' : 'false'); });
syncNext();
if (state.editMode && fromUser) {
showResult(true);
return;
}
updateHash(true, false);
}
function syncNext() {
var q = state.currentQid ? qById(state.currentQid) : null;
if (!q) { nextBtn.disabled = true; return; }
if (q.type === 'number') {
var v = state.answers[q.id];
var ok = v === 'unknown' || (v !== undefined && v !== '' && !isNaN(Number(v)) && Number(v) >= 0);
nextBtn.disabled = !ok;
} else {
nextBtn.disabled = !hasAnswer(q, state.answers);
}
}
nextBtn.addEventListener('click', function () {
if (nextBtn.disabled) return;
if (state.editMode) { showResult(true); return; }
var vis = visibleQuestions(state.doc, state.answers);
var idx = -1;
for (var i = 0; i < vis.length; i += 1) if (vis[i].id === state.currentQid) { idx = i; break; }
if (idx === vis.length - 1) { showResult(false); return; }
state.currentQid = vis[idx + 1].id;
updateHash(false, false);
renderStep();
});
prevBtn.addEventListener('click', function () {
if (prevBtn.disabled) return;
var vis = visibleQuestions(state.doc, state.answers);
var idx = -1;
for (var i = 0; i < vis.length; i += 1) if (vis[i].id === state.currentQid) { idx = i; break; }
if (idx > 0) {
state.currentQid = vis[idx - 1].id;
updateHash(false, false);
renderStep();
}
});
function syncFromHash() {
if (sheetState.open) return;
var p = parseHash();
if (!p.hasAny) return;
state.answers = p.answers;
state.editMode = false;
if (p.result) showResult(false);
else { state.mode = 'wizard'; showWizard(); }
}
window.addEventListener('hashchange', syncFromHash);
window.addEventListener('popstate', syncFromHash);
// keyboard completion: digits 1~9 / 0(모름), Enter → 다음, even when focus is on body
document.addEventListener('keydown', function (e) {
if (e.defaultPrevented || state.mode !== 'wizard' || wizEl.hidden || sheetState.open) return;
var tag = e.target && e.target.tagName ? e.target.tagName : '';
if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
var q = state.currentQid ? qById(state.currentQid) : null;
if (!q) return;
var group = document.getElementById('wizOptions');
if (q.type !== 'number' && group) {
if (/^[0-9]$/.test(e.key)) {
var found = null;
Array.prototype.forEach.call(group.querySelectorAll('.wiz-opt'), function (r) {
var k = r.querySelector('.wiz-opt-key');
if (!found && k && k.textContent.trim() === e.key) found = r;
});
if (found) { e.preventDefault(); selectOption(found, true); found.focus(); }
} else if (e.key === 'Enter') {
if (hasAnswer(q, state.answers) && !nextBtn.disabled) { e.preventDefault(); nextBtn.click(); }
}
}
});
function shortOptLabel(q, value) {
if (value === 'unknown') return '모름';
if (q.type === 'number') return String(value) + (q.unit || '');
var opts = q.options || [];
for (var i = 0; i < opts.length; i += 1) {
if (opts[i].value === String(value)) {
var l = String(opts[i].label || '').split(/[—(]/)[0].trim();
return l || String(opts[i].label || value);
}
}
return String(value);
}
function yesnoPhrase(q, value) {
var p = String(q.prompt || '').replace(/\s*(인가요|하나요|있나요|였나요|건가요|되나요|해당하나요|맞나요)\??\s*$/, '').trim();
p = p.replace(/^혹시\s*/, '');
return p + (value === 'yes' ? ' — 예' : ' — 아니오');
}
function termPhrase(node) {
var q = qById(node.q);
if (!q) return node.q;
if (node.t === 'in') {
var labels = node.vals.map(function (v) {
return q.type === 'yesno' ? yesnoPhrase(q, String(v)) : shortOptLabel(q, String(v));
});
if (labels.length <= 2) return labels.join(' 또는 ');
return labels.slice(0, 2).join(' 또는 ') + ' 외 ' + (labels.length - 2) + '개';
}
if (q.type === 'number') {
var unit = q.unit || '';
var op = node.op, r = node.r;
if (op === '>=') return r + unit + ' 이상';
if (op === '<=') return r + unit + ' 이하';
if (op === '>') return r + unit + ' 초과';
if (op === '<') return r + unit + ' 미만';
if (op === '=') return r + unit;
if (op === '!=') return r + unit + ' 아님';
return node.q;
}
if (q.type === 'yesno') {
var v = String(node.r);
if (node.op === '!=') v = v === 'yes' ? 'no' : 'yes';
return yesnoPhrase(q, v);
}
if (node.op === '!=') return shortOptLabel(q, String(node.r)) + ' 아님';
return shortOptLabel(q, String(node.r));
}
function condPhrase(expr) {
var ast;
try { ast = parseCondition(expr); } catch (e) { return String(expr || ''); }
function walk(node, top) {
if (node.t === 'and') {
return node.items.map(function (c) { return walk(c, false); }).join(' · ');
}
if (node.t === 'or') {
var parts = node.items.map(function (c) { return walk(c, false); });
return top ? parts.join(' 또는 ') : '(' + parts.join(' 또는 ') + ')';
}
return termPhrase(node);
}
return walk(ast, true);
}
function missingOfClauses(clauses) {
var m = [];
if (clauses.some(function (c) { return !c.exception_text_verbatim; })) m.push('원문 미기재');
if (clauses.some(function (c) { return !c.effective_from; })) m.push('기준일 미기재');
if (clauses.some(function (c) { return !c.dispute_case_no; })) m.push('판례 미기재');
if (clauses.some(function (c) { return !c.source_url; })) m.push('출처 미기재');
return m;
}
function qidsOfWhen(when) {
var out = [];
String(when || '').replace(/([A-Za-z_][A-Za-z0-9_]*)\s*(?:=|!=|>=|<=|>|<|\bin\b)/g, function (m, g) {
if (out.indexOf(g) === -1) out.push(g);
return m;
});
return out;
}
function forkHtml(res) {
if (res.matched === 'fallback') {
var labels = [];
(state.doc.rules || []).forEach(function (r) {
var lt = LABEL_TEXT[r.label] || r.label;
if (labels.indexOf(lt) === -1) labels.push(lt);
});
return '<p class="fork-line">답을 조금 더 구체적으로 고르면 판정이 아래 갈림길로 나뉩니다: ' + esc(labels.join(' / ')) + '</p>';
}
var curQids = qidsOfWhen(res.rule ? res.rule.when : '');
var alts = (state.doc.rules || []).filter(function (r) { return r.id !== res.rule_id && r.label !== res.label; }).map(function (r) {
var qs = qidsOfWhen(r.when);
var overlap = qs.filter(function (q) { return curQids.indexOf(q) !== -1; }).length;
return { rule: r, overlap: overlap };
});
alts.sort(function (a, b) { return b.overlap - a.overlap; });
var seen = {};
var lines = [];
alts.forEach(function (a) {
if (lines.length >= 2 || seen[a.rule.label]) return;
seen[a.rule.label] = true;
lines.push('<div class="fork-line">'
+ '<p class="fork-cond">' + esc(condPhrase(a.rule.when)) + '</p>'
+ '<p class="fork-label"><span class="fork-arrow">→</span> <strong class="' + (LABEL_CLASS[a.rule.label] || '') + '">' + esc(LABEL_TEXT[a.rule.label] || a.rule.label) + '</strong></p>'
+ '<details class="fork-detail"><summary>이유 보기</summary><p>' + esc(a.rule.verdict) + '</p></details>'
+ '</div>');
});
if (!lines.length) lines.push('<div class="fork-line"><p class="fork-line-text">다른 답을 고르면 판정이 달라질 수 있습니다.</p></div>');
return lines.join('');
}
function caseAnchor(caseNo) {
return (state.doc.case_anchors && state.doc.case_anchors[caseNo]) || '';
}
function evidenceCardHtml(c, ruleTier) {
var tier = c.tier || 'D';
var quote = c.exception_text_verbatim
? '<p class="ev-quote-cap">약관 원문 인용</p><blockquote class="ev-quote">' + esc(c.exception_text_verbatim) + '</blockquote>'
: '<p class="ev-missing">원문 미기재</p>';
var facts = '';
facts += c.effective_from
? '<span class="ev-date">기준일 <time class="mono" datetime="' + esc(c.effective_from) + '">' + esc(c.effective_from) + '</time></span>'
: '<span class="ev-missing-inline">기준일 미기재</span>';
if (c.dispute_case_no) {
facts += '<a class="mono ev-case" href="/disputes/#' + esc(caseAnchor(c.dispute_case_no)) + '">' + esc(c.dispute_case_no) + '</a>';
} else {
facts += '<span class="ev-missing-inline">판례 미기재</span>';
}
if (c.source_url) {
facts += '<a class="ev-link ev-source" href="' + esc(c.source_url) + '" target="_blank" rel="noopener noreferrer">공식 출처</a>';
} else {
facts += '<span class="ev-missing-inline">출처 미기재</span>';
}
var links = '<a class="ev-link" href="/clause/' + esc(c.clause_id) + '/">근거 조항 보기</a>'
+ '<a class="ev-link" href="' + esc(c.post_url) + '" target="_blank" rel="noopener noreferrer">해설 원문</a>';
links += '<button class="ev-link ev-copy" type="button" data-copy-cite="' + esc(c.clause_id) + '">인용 복사</button>';
return '<article class="evidence-card" data-clause-id="' + esc(c.clause_id) + '">'
+ '<p class="ev-meta"><span class="badge badge-tier tier-' + esc(tier) + '">증거 등급 ' + esc(tier) + '</span>'
+ '<span class="badge badge-cat">' + esc(SHORT[c.domain] || '') + '</span></p>'
+ '<h3 class="ev-title"><span class="ev-law">' + esc(c.law_or_term) + '</span> <span class="ev-art">' + esc(c.article_no) + '</span></h3>'
+ '<p class="ev-id mono">' + esc(c.clause_id) + '</p>'
+ quote
+ '<p class="ev-facts">' + facts + '</p>'
+ '<div class="ev-actions">' + links + '</div>'
+ '</article>';
}
function showResult(announce) {
var doc = state.doc;
var res = evaluateScenario(doc, state.answers);
var clauses = res.clause_ids.map(function (id) { return doc.clauses[id]; }).filter(Boolean);
var tiers = clauses.map(function (c) { return c.tier || 'D'; });
var worst = tiers.length ? tiers.slice().sort(function (a, b) { return (TIER_ORDER[b] || 0) - (TIER_ORDER[a] || 0); })[0] : doc.summary_tier;
var dates = clauses.map(function (c) { return c.effective_from; }).filter(Boolean).sort();
var dateHtml = dates.length
? '기준일 <time class="mono" datetime="' + esc(dates[dates.length - 1]) + '">' + esc(dates[dates.length - 1]) + '</time>'
: '<span class="fact-missing">기준일 미기재</span>';
var missingList = clauses.length ? missingOfClauses(clauses) : (doc.missing_notices || []);
var missing = missingList.join(' · ') || '없음';
var missingHtml = missingList.length
? missingList.map(function (m) { return '<span class="miss-item">' + esc(m) + '</span>'; }).join('<span class="miss-sep"> · </span>')
: '<span class="miss-item">없음</span>';
// summary rows (visible questions only)
var vis = visibleQuestions(doc, state.answers);
var sumRows = vis.map(function (q) {
if (!hasAnswer(q, state.answers)) return '';
return '<div class="sum-row" data-qid="' + esc(q.id) + '">'
+ '<span class="sum-q">' + esc(q.prompt) + '</span>'
+ '<span class="sum-a">' + esc(answerLabel(q, state.answers[q.id])) + '</span>'
+ '<button type="button" class="sum-edit" data-edit-qid="' + esc(q.id) + '">수정</button>'
+ '</div>';
}).join('');
var evHtml = clauses.map(function (c) { return evidenceCardHtml(c); }).join('');
// case nos referenced by rule but not on clause cards
var clauseCases = {};
clauses.forEach(function (c) { if (c.dispute_case_no) clauseCases[c.dispute_case_no] = true; });
var extraCases = (res.case_nos || []).filter(function (c) { return !clauseCases[c]; });
var extraCaseHtml = extraCases.length
? '<p class="ev-facts">연결 판례·분쟁조정례: ' + extraCases.map(function (c) {
return '<a class="mono ev-case" href="/disputes/#' + esc(caseAnchor(c)) + '">' + esc(c) + '</a>';
}).join(' · ') + '</p>'
: '';
var actions = (res.next_actions && res.next_actions.length) ? res.next_actions : ['계약서·약관 원문에서 특약과 기준일을 대조하세요.', '해설 원문에서 근거를 확인하세요.'];
var relatedHtml = (doc.related || []).map(function (s) {
return '<a class="related-card" href="/check/' + esc(s.scenario_id) + '/">'
+ '<span class="badge badge-cat">' + esc(SHORT[s.category] || '') + '</span>'
+ '<span class="related-title">' + esc(s.title) + '</span>'
+ '<span class="related-sum">' + esc(s.summary) + '</span></a>';
}).join('');
var labelText = LABEL_TEXT[res.label] || res.label || '확인 필요(근거·시점 부족)';
var html = '<div class="result-head">'
+ '<div class="verdict-badge ' + LABEL_CLASS[res.label] + '" data-label="' + esc(res.label) + '">' + (LABEL_ICON[res.label] || '') + '<span class="verdict-label">' + esc(labelText) + '</span></div>'
+ '<p class="verdict-text" id="resultTitle" tabindex="-1">' + esc(res.verdict) + '</p>'
+ '<p class="result-facts">'
+ '<span class="fact">규칙 <span class="mono">' + esc(res.rule_id || 'fallback') + '</span></span>'
+ '<span class="fact">규칙 등급 <span class="mono">' + esc(res.evidence_tier || '—') + '</span></span>'
+ '<span class="fact">조항 최저 등급 <span class="mono">' + esc(worst) + '</span></span>'
+ '<span class="fact">' + dateHtml + '</span>'
+ '</p>'
+ '<p class="result-facts"><span class="fact fact-missing">결손 고지: ' + missingHtml + '</span></p>'
+ '<div class="result-fork"><p class="fork-title">당신의 갈림길</p>' + forkHtml(res) + '</div>'
+ '</div>'
+ '<section class="result-section" aria-labelledby="sumTitle"><h2 class="result-h2" id="sumTitle">입력 요약 수정</h2><div class="sum-table">' + sumRows + '</div></section>'
+ '<section class="result-section" aria-labelledby="evTitle"><h2 class="result-h2" id="evTitle">근거 조문·판례</h2><div class="evidence-list">' + evHtml + '</div>' + extraCaseHtml + '</section>'
+ '<section class="result-section" aria-labelledby="nextTitle"><h2 class="result-h2" id="nextTitle">다음 행동</h2><ul class="next-actions">' + actions.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul></section>'
+ '<p class="result-disclaimer">비자문 고지: ' + esc(DISCLAIMER) + '</p>'
+ '<section class="result-related" aria-labelledby="relTitle"><h2 class="result-h2" id="relTitle">관련 시나리오</h2><div class="related-grid">' + relatedHtml + '</div></section>'
+ '<div class="result-actions"><button class="btn btn-secondary" type="button" id="copyLinkBtn">링크 복사</button>'
+ '<button class="btn btn-primary" type="button" id="rerunBtn">체크리스트 다시 하기</button></div>';
resultArea.innerHTML = html;
resultArea.hidden = false;
wizEl.hidden = true;
document.body.classList.remove('wizard-active');
state.mode = 'result';
state.editMode = false;
updateHash(true, true);
saveSession();
var titleEl = document.getElementById('resultTitle');
if (titleEl && announce) {
try { titleEl.focus({ preventScroll: true }); } catch (e) {  }
}
if (announce) live.textContent = '판정이 갱신되었습니다: ' + labelText;
resultArea.querySelectorAll('.sum-edit').forEach(function (btn) {
btn.addEventListener('click', function () {
var qid = btn.dataset.editQid;
state.editMode = true;
state.currentQid = qid;
showWizard();
var prompt = document.getElementById('wizPrompt');
if (prompt) { prompt.setAttribute('tabindex', '-1'); try { prompt.focus({ preventScroll: true }); } catch (e) {  } }
});
});
var copyBtn = document.getElementById('copyLinkBtn');
if (copyBtn) copyBtn.addEventListener('click', function () {
copyText(window.location.href).then(function (ok) { toast(ok ? '링크를 복사했습니다.' : '링크를 복사하지 못했습니다.'); });
});
var rerun = document.getElementById('rerunBtn');
if (rerun) rerun.addEventListener('click', function () {
state.answers = {};
state.editMode = false;
state.currentQid = null;
try { window.sessionStorage.removeItem(storageKey); } catch (e) {  }
showWizard();
updateHash(true, false);
live.textContent = '체크리스트를 다시 시작합니다.';
});
}
function bindCopyDelegation() {
if (window._spfCopyBound) return;
window._spfCopyBound = true;
document.addEventListener('click', function (e) {
var btn = e.target.closest('[data-copy-cite]');
if (!btn) return;
var cid = btn.dataset.copyCite;
var c = state.doc && state.doc.clauses ? state.doc.clauses[cid] : null;
if (!c) return;
copyText(citationOf(c)).then(function (ok) { toast(ok ? '인용문을 복사했습니다.' : '인용문을 복사하지 못했습니다.'); });
});
}
}
var TIER_ORDER = { A: 0, B: 1, C: 2, D: 3 };
function init() {
initSheets();
initHeroSearch();
initClauses();
initHub();
initDisputes();
initClauseCopy();
initCheck();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
})();
