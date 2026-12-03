/* 편람 도우미 (shared/helper.js) — 화면 오른쪽 아래 버튼
   세 사이트가 함께 쓰는 부품입니다. site.config.json 의 features 로 켜고 끕니다.
   - helper: 서버 없는 검색형 도우미. 편람·백문백답에서 관련 대목을 찾아 "원문 그대로" 출처와 함께 보여 줍니다(비용 없음).
   - aiChat: AI 답변(내부용 시범). 검색으로 찾은 대목만 Cloudflare Worker(../shared/ai-worker/)로 보내
             Claude 가 그 범위 안에서 문장으로 정리합니다. 답마다 [번호] 출처를 달고, 편람 원문 우선 안내를 붙입니다.
   - 각 사이트 app.js 가 HBCore.corpus(함수) 로 검색할 문서 목록을 넘겨 줍니다.
     문서 한 줄 = { id: 묶음 키, title: 묶음 제목, label: 짧은 표시(예: 평가요소 1.1.1), where: 항목 이름, text: 원문,
                   href: 화면 주소, cite: 출처 문구, kind: 'hb'(편람) | 'brief'(설명회 해설) | 'qa'(백문백답) }
   - 설정창 '내 기기 설정 → 편람 도우미'에서 도우미 버튼을 켜고 끕니다(이 기기에만 적용, 처음 값은 site.config.json features).
     내부용(aiChat 설정이 있는 곳)은 AI 챗봇이 메인: 버튼·창 제목이 기본 'AI 챗봇'(말풍선 아이콘)이고,
     AI 챗봇을 끄거나 서버 미연결·연결 실패·오류로 답하지 못하면 '편람 도우미'(책·돋보기, 검색형)로 바뀌어 답합니다.
   - 기기 저장(localStorage): hb-ai-code(AI 이용 코드), hb-feat-helper·hb-feat-ai(켬 on / 끔 off) */
(function () {
  'use strict';
  var C = window.HBCore, esc = C.esc;
  var provider = null, CORPUS = null, DF = null;
  C.corpus = function (fn) { provider = fn; CORPUS = null; };

  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function put(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }

  /* ---------- 검색 (서버 없음) ----------
     낱말(조사·어미를 떼어 냄) 일치 + 두 글자 묶음(바이그램) 겹침으로 점수를 매기고, 같은 평가요소·지표·질문끼리 묶습니다. */
  var STOP = ' 무엇 무엇인가 무엇인가요 어떻게 어떤 어디 언제 왜 뭐 뭔가 뭐야 있나 있나요 있는지 있는가 없나요 되나요 되는지 하나요 해야 해야하나요 하는지 해도 알려줘 알려주세요 궁금 궁금합니다 대한 관련 관해 대해 경우 기준은 방법 무엇을 인가요 인지 입니까 습니까 그리고 또는 및 '.split(' ').reduce(function (o, w) { if (w) o[w] = 1; return o; }, {});
  var TAIL = /(으로서|으로써|에서는|에서도|이라는|이라면|입니까|인가요|인지요|하나요|되나요|합니까|됩니까|해야|에서|으로|에게|까지|부터|이나|이랑|하고|이란|라는|라면|인지|은|는|이|가|을|를|의|에|와|과|도|만|로|나|요)$/;
  function norm(s) { return String(s || '').toLowerCase().replace(/<[^>]+>/g, ' ').replace(/[^0-9a-z가-힣.%]+/g, ' ').trim(); }
  function terms(q) {
    var out = [];
    norm(q).split(/\s+/).forEach(function (w) {
      if (!w || STOP[w]) return;
      var t = w; for (var i = 0; i < 2 && t.length > 2 && TAIL.test(t); i++) t = t.replace(TAIL, '');
      if (STOP[t] || (t.length < 2 && !/\d/.test(t))) return;
      if (out.indexOf(t) < 0) out.push(t);
    });
    return out;
  }
  function grams(s) { var g = {}, t = norm(s).replace(/\s+/g, ''); for (var i = 0; i < t.length - 1; i++) g[t.substr(i, 2)] = 1; return g; }
  function corpus() {
    if (CORPUS) return CORPUS;
    CORPUS = (provider ? provider() : []).filter(function (d) { return d && d.text; });
    CORPUS.forEach(function (d) { d._n = norm(d.title + ' ' + d.where + ' ' + d.text); d._t = norm(d.title); });
    DF = {};
    return CORPUS;
  }
  function idf(t) {
    if (DF[t] == null) { var n = 0; CORPUS.forEach(function (d) { if (d._n.indexOf(t) >= 0) n++; }); DF[t] = n; }
    return Math.log(1 + CORPUS.length / (1 + DF[t]));
  }
  /* 돌려주는 값: [{ id, title, label, href, cite, kind, score, hits:[문서…] }] (점수 높은 순) */
  function search(q, maxGroups) {
    var docs = corpus(), ts = terms(q), qg = grams(ts.join('')), qgn = Object.keys(qg).length;
    if (!ts.length) return [];
    var w = ts.map(idf), wsum = w.reduce(function (a, b) { return a + b; }, 0);
    var groups = {}, order = [];
    docs.forEach(function (d) {
      var s = 0;
      ts.forEach(function (t, i) { if (d._n.indexOf(t) >= 0) s += w[i] * (d._t.indexOf(t) >= 0 ? 1.3 : 1); });
      if (!s && qgn < 3) return;
      if (qgn) { var dg = d._g || (d._g = grams(d.where + ' ' + d.text)), hit = 0; for (var k in qg) if (dg[k]) hit++; s += (hit / qgn) * wsum * 0.6; }
      if (s < wsum * 0.45) return;
      var g = groups[d.id];
      if (!g) { g = groups[d.id] = { id: d.id, title: d.title, label: d.label, href: d.href, cite: d.cite, kind: d.kind, hits: [] }; order.push(g); }
      g.hits.push({ d: d, s: s });
    });
    order.forEach(function (g) {
      g.hits.sort(function (a, b) { return b.s - a.s; });
      g.score = g.hits[0].s + g.hits.slice(1, 3).reduce(function (a, h) { return a + h.s * 0.25; }, 0);
      g.hits = g.hits.slice(0, 3).map(function (h) { return h.d; });
    });
    order.sort(function (a, b) { return b.score - a.score; });
    return order.slice(0, maxGroups || 5);
  }
  C.helperSearch = search;

  function mark(t, ts) {
    var h = esc(t);
    ts.forEach(function (w) { h = h.replace(new RegExp(esc(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), function (m) { return '<mark>' + m + '</mark>'; }); });
    return h;
  }
  function cut(t, ts) {
    if (t.length <= 240) return t;
    var lo = t.toLowerCase(), i = -1;
    ts.some(function (w) { i = lo.indexOf(w); return i >= 0; });
    var s = Math.max(0, i - 60);
    return (s ? '…' : '') + t.slice(s, s + 220) + (s + 220 < t.length ? '…' : '');
  }
  var KIND = { hb: '편람', brief: '설명회 해설', qa: '백문백답' };

  /* ---------- 화면 ---------- */
  var ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v15H5.5A1.5 1.5 0 0 0 4 20.5z"/><path d="M11 4h5.5A1.5 1.5 0 0 1 18 5.5V10"/><circle cx="16.5" cy="15.5" r="3"/><path d="M18.7 17.7L21 20"/></svg>';
  /* AI 챗봇 아이콘: 말풍선 + 반짝임(검색형 '책·돋보기'와 구분) */
  var AI_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 11.5a8 8 0 0 1-11.7 7.1L4 20l1.4-4.4A8 8 0 1 1 20.5 11.5z"/><path d="M12.5 7.5l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z" fill="currentColor" stroke-width="1.2"/></svg>';
  var AI_NAME = 'AI 챗봇';
  function face(m) { return m === 'ai' ? AI_ICON + '<span>' + AI_NAME + '</span>' : ICON + '<span>' + esc(H.name || '편람 도우미') + '</span>'; }
  var CLOSE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var SEND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  var $fab, $panel, $log, $form, $q, mode = 'search', H = {}, busy = false;

  /* ---------- 켜기/끄기: 설정창 값(이 기기) → 없으면 site.config.json ---------- */
  var FEAT = { helper: 'hb-feat-helper', aiChat: 'hb-feat-ai' };
  function hasAI() { return !!C.site.aiChat; }
  /* 설정창에 고른 값(없으면 site.config.json). AI 답변은 도우미 아래 항목이라 도우미가 꺼지면 함께 꺼짐 */
  function pick(name) { var v = get(FEAT[name]); return v === 'on' ? true : v === 'off' ? false : C.feature(name); }
  function on(name) { return name === 'aiChat' ? hasAI() && pick('helper') && pick('aiChat') : pick(name); }
  function searchOn() { return on('helper'); }
  function aiOn() { return on('aiChat'); }
  function aiCfg() { return C.site.aiChat || {}; }
  /* AI 챗봇이 메인: 켜져 있고 서버 주소가 있으면 AI 챗봇으로 시작. 이번 접속에서 AI가 안 되면(aiDown) 편람 도우미로 바뀜 */
  var aiDown = false;
  function aiReady() { return aiOn() && !!aiCfg().endpoint; }

  function teardown() {
    if ($fab) $fab.remove(); if ($panel) $panel.remove();
    $fab = $panel = null; busy = false;
    document.body.classList.remove('has-helper', 'helper-open');
  }
  function refresh() { teardown(); if (searchOn()) build(); }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $panel && !$panel.hidden && !document.querySelector('.modal:not([hidden])')) setOpen(false); });

  function build() {
    H = C.site.helper || {};
    document.body.classList.add('has-helper');
    $fab = document.createElement('button');
    $fab.type = 'button'; $fab.className = 'helper-fab'; $fab.setAttribute('aria-haspopup', 'dialog'); $fab.setAttribute('aria-expanded', 'false');
    $fab.innerHTML = face('search');
    $panel = document.createElement('section');
    $panel.className = 'helper-panel'; $panel.hidden = true;
    $panel.setAttribute('role', 'dialog'); $panel.setAttribute('aria-label', H.name || '편람 도우미');
    var both = aiReady();
    mode = aiReady() && !aiDown ? 'ai' : 'search';   // 기본은 AI 챗봇, 안 되면 편람 도우미
    $panel.innerHTML =
      '<div class="helper-head"><b class="helper-title">' + face('search') + '</b>' +
      (both ? '<div class="helper-mode" role="group" aria-label="답변 방식"><button type="button" data-mode="ai">' + AI_ICON + 'AI 챗봇</button><button type="button" data-mode="search">' + ICON + '편람 도우미</button></div>' : '') +
      '<button type="button" class="helper-x" aria-label="닫기">' + CLOSE + '</button></div>' +
      '<div class="helper-log" aria-live="polite"></div>' +
      '<p class="helper-note">편람 원문이 우선합니다. 도우미의 답은 찾아보기를 돕는 참고용입니다.</p>' +
      '<form class="helper-form"><label class="sr-only" for="helperQ">질문</label><input id="helperQ" type="text" autocomplete="off" maxlength="200" placeholder="예: ' + esc((H.examples || ['교육과정'])[0]) + '"><button type="submit" aria-label="보내기">' + SEND + '</button></form>';
    document.body.appendChild($panel); document.body.appendChild($fab);
    $log = $panel.querySelector('.helper-log'); $form = $panel.querySelector('.helper-form'); $q = $form.querySelector('input');
    $fab.addEventListener('click', function () { setOpen($panel.hidden); });
    $panel.querySelector('.helper-x').addEventListener('click', function () { setOpen(false); });
    $panel.querySelectorAll('[data-mode]').forEach(function (b) { b.addEventListener('click', function () { setMode(b.getAttribute('data-mode')); }); });
    $form.addEventListener('submit', function (e) { e.preventDefault(); ask($q.value); });
    $log.addEventListener('click', function (e) {
      var ex = e.target.closest('[data-ex]'); if (ex) { ask(ex.getAttribute('data-ex')); return; }
      var a = e.target.closest('a[href^="#"]'); if (a && window.matchMedia('(max-width: 999px)').matches) setOpen(false);
    });
    setMode(mode, true);
  }
  function setOpen(open) {
    $panel.hidden = !open; $fab.setAttribute('aria-expanded', open ? 'true' : 'false');
    document.body.classList.toggle('helper-open', open);
    if (open) { if (!$log.children.length) welcome(); setTimeout(function () { $q.focus(); }, 30); } else $fab.focus();
  }
  function setMode(m, quiet) {
    if (m === 'ai' && !quiet) aiDown = false;   // 'AI 챗봇'을 직접 누르면 다시 시도
    mode = m === 'ai' && aiReady() ? 'ai' : 'search';
    $panel.querySelectorAll('[data-mode]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-mode') === mode ? 'true' : 'false'); });
    $panel.classList.toggle('is-ai', mode === 'ai');
    /* 버튼·창 제목의 아이콘과 이름을 답변 방식에 맞춤 */
    $fab.innerHTML = face(mode); $fab.classList.toggle('is-ai', mode === 'ai');
    $fab.setAttribute('aria-label', mode === 'ai' ? AI_NAME + ' 열기' : (H.name || '편람 도우미') + ' 열기');
    $panel.querySelector('.helper-title').innerHTML = face(mode);
    $panel.setAttribute('aria-label', mode === 'ai' ? AI_NAME : (H.name || '편람 도우미'));
    if (!quiet) { $log.innerHTML = ''; welcome(); }
  }
  function welcome() {
    var ex = (H.examples || []).map(function (x) { return '<button type="button" class="helper-ex" data-ex="' + esc(x) + '">' + esc(x) + '</button>'; }).join('');
    var t = mode === 'ai'
      ? '편람과 백문백답에서 관련 대목을 찾은 뒤, AI가 그 대목만 근거로 답을 정리합니다. 답의 [번호]를 누르면 출처 화면으로 갑니다.'
      : (H.intro || '궁금한 내용을 적으면 편람에서 관련 대목을 찾아 원문 그대로 보여 드립니다.');
    add('bot', '<p>' + esc(t) + '</p>' + (ex ? '<div class="helper-exs">' + ex + '</div>' : '') + (mode === 'ai' ? aiSetupNote() : ''));
  }
  function aiSetupNote() {
    if (!aiCfg().endpoint) return '<p class="helper-warn">AI 챗봇 서버가 아직 연결되지 않아, 질문하시면 검색형으로 편람 대목을 찾아 드립니다.</p>';
    if (aiCfg().accessCode && !get('hb-ai-code')) return codeForm();
    return '';
  }
  function codeForm() {
    return '<form class="helper-code" data-code><label for="helperCode">AI 이용 코드</label><small>담당 부서에서 안내한 코드를 넣어 주세요. 이 기기에 저장됩니다.</small>' +
      '<span><input id="helperCode" type="password" autocomplete="off"><button type="submit">저장</button></span></form>';
  }
  function add(who, html) {
    var d = document.createElement('div'); d.className = 'helper-msg ' + who; d.innerHTML = html;
    $log.appendChild(d);
    var f = d.querySelector('[data-code]');
    if (f) f.addEventListener('submit', function (e) { e.preventDefault(); var v = f.querySelector('input').value.trim(); if (!v) return; put('hb-ai-code', v); f.outerHTML = '<p class="helper-ok">코드를 저장했습니다. 질문을 적어 주세요.</p>'; $q.focus(); });
    show(d);
    return d;
  }
  /* 새 답은 첫머리가 보이게(긴 답이 아래로 밀려 안 보이는 일이 없도록) */
  function show(d) { $log.scrollTop = d.classList.contains('me') ? $log.scrollHeight : Math.max(0, d.offsetTop - $log.offsetTop - 8); }
  function srcCard(g, ts, n) {
    return '<article class="helper-src">' +
      '<a class="helper-src-t" href="' + esc(g.href) + '">' + (n ? '<span class="helper-n">' + n + '</span>' : '') + '<span class="helper-kind k-' + esc(g.kind) + '">' + esc(KIND[g.kind] || '편람') + '</span><b>' + esc(g.title) + '</b></a>' +
      g.hits.map(function (d) { return '<blockquote><small>' + esc(d.where) + '</small>' + mark(cut(d.text, ts), ts) + '</blockquote>'; }).join('') +
      '<p class="helper-cite">출처: ' + esc(g.cite) + '</p></article>';
  }

  function ask(q) {
    q = String(q || '').trim(); if (!q || busy) return;
    $q.value = '';
    add('me', '<p>' + esc(q) + '</p>');
    var ts = terms(q);
    if (!ts.length) { add('bot', '<p>찾을 낱말을 조금 더 구체적으로 적어 주세요. 예: ' + esc((H.examples || ['교육과정'])[0]) + '</p>'); return; }
    if (mode === 'ai') return askAI(q, ts);
    var res = search(q, 5);
    if (!res.length) { add('bot', '<p>편람에서 맞는 대목을 찾지 못했습니다. 다른 낱말로 적어 보거나 화면 위쪽 <a href="#/search">검색</a>을 이용해 주세요.</p>'); return; }
    add('bot', '<p>관련 대목 ' + res.length + '곳을 찾았습니다. 원문을 그대로 옮겼습니다.</p>' + res.map(function (g) { return srcCard(g, ts); }).join(''));
  }

  /* ---------- AI 답변 (내부용) ----------
     AI 답변을 받지 못하면(서버 미연결·연결 실패·오류) 자동으로 검색형 결과를 보여 줍니다. */
  var FALLBACK = 'AI 챗봇이 답하지 못해 편람 도우미(검색형)로 찾은 결과를 보여 드립니다.';
  function fallbackHtml(res, ts, why) {
    return '<p class="helper-warn">' + FALLBACK + (why ? ' (' + esc(why) + ')' : '') + '</p>' +
      (res.length ? '<p>관련 대목 ' + res.length + '곳을 찾았습니다. 원문을 그대로 옮겼습니다.</p>' + res.map(function (g) { return srcCard(g, ts); }).join('')
        : '<p>편람에서 맞는 대목을 찾지 못했습니다. 다른 낱말로 적어 보거나 화면 위쪽 <a href="#/search">검색</a>을 이용해 주세요.</p>');
  }
  function askAI(q, ts) {
    var cfg = aiCfg();
    if (!cfg.endpoint) { add('bot', fallbackHtml(search(q, 5), ts, '서버 미연결')); setMode('search', true); return; }
    if (cfg.accessCode && !get('hb-ai-code')) { add('bot', codeForm()); return; }
    var res = search(q, 6);
    if (!res.length) { add('bot', '<p>편람과 백문백답에서 근거가 될 대목을 찾지 못해 AI 답변을 만들지 않았습니다. 다른 낱말로 다시 물어봐 주세요.</p>'); return; }
    var passages = [];
    res.forEach(function (g, i) { g.hits.forEach(function (d) { passages.push({ n: i + 1, cite: g.cite + ' · ' + d.where, text: d.text.slice(0, 1200) }); }); });
    busy = true;
    var wait = add('bot', '<p class="helper-wait"><span class="spinner" aria-hidden="true"></span>편람 대목 ' + res.length + '곳을 근거로 답을 정리하는 중입니다…</p>');
    fetch(cfg.endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: q, site: C.site.title || '', passages: passages, code: get('hb-ai-code') || '' })
    }).catch(function () { throw new Error('AI 서버 연결 실패: 인터넷 연결을 확인해 주세요. 미리보기 화면에서는 AI 챗봇이 작동하지 않습니다'); }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.status === 401) { put('hb-ai-code', null); throw new Error('AI 이용 코드가 맞지 않습니다. 다시 넣어 주세요.'); }
        if (!r.ok) throw new Error(j.error || ('AI 서버 오류 (' + r.status + ')'));
        return j;
      });
    }).then(function (j) {
      var ans = esc(j.answer || '').replace(/\[(\d{1,2})\]/g, function (m, n) { var g = res[n - 1]; return g ? '<a class="helper-ref" href="' + esc(g.href) + '" title="' + esc(g.cite) + '">[' + n + ']</a>' : m; });
      wait.innerHTML = '<div class="helper-ai"><span class="helper-badge">AI 정리</span>' + ans.split(/\n{2,}/).map(function (p) { return '<p>' + p.replace(/\n/g, '<br>') + '</p>'; }).join('') + '</div>' +
        '<p class="helper-warn">AI가 아래 편람 대목만 근거로 정리한 답입니다. 편람 원문이 우선하며, 평가 판단 전에는 반드시 원문을 확인하세요.</p>' +
        '<details class="helper-more" open><summary>근거 대목 ' + res.length + '곳</summary>' + res.map(function (g, i) { return srcCard(g, ts, i + 1); }).join('') + '</details>';
    }, function (err) {
      var code = /코드/.test(err.message || '');
      wait.innerHTML = (code ? '<p class="helper-warn">' + esc(err.message) + '</p>' + codeForm() : '') +
        fallbackHtml(res.slice(0, 5), ts, code ? '' : err.message) +
        (code ? '' : '<p class="helper-cite">다음 질문부터는 편람 도우미로 답합니다. 위쪽 \'AI 챗봇\'을 누르면 다시 시도합니다.</p>');
      if (!code) { aiDown = true; setMode('search', true); }
      var f = wait.querySelector('[data-code]');
      if (f) f.addEventListener('submit', function (e) { e.preventDefault(); var v = f.querySelector('input').value.trim(); if (!v) return; put('hb-ai-code', v); f.outerHTML = '<p class="helper-ok">코드를 저장했습니다. 다시 질문해 주세요.</p>'; });
    }).then(function () { busy = false; show(wait); });
  }

  /* ---------- 설정창 '편람 도우미' (내 기기 설정 블록 안, 화면 바탕 아래) ---------- */
  function settingsUI() {
    var anchor = document.getElementById('themeBox'); if (!anchor || document.getElementById('helperBox')) return;
    var rows = [['helper', '버튼 표시', '끄면 오른쪽 아래 버튼이 사라짐']];
    if (hasAI()) rows.push(['aiChat', 'AI 챗봇', '끄거나 안 되면 편람 도우미(검색형)로 답함']);
    var box = document.createElement('details');
    box.className = 'settings-theme settings-helper'; box.id = 'helperBox';
    box.innerHTML = '<summary><span>' + (hasAI() ? AI_NAME : esc(H.name || (C.site.helper || {}).name || '편람 도우미')) + '</span><b id="helperCur"></b>' +
      '<svg class="caret" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg></summary>' +
      rows.map(function (r) {
        return '<div class="helper-set"><span id="hs-' + r[0] + '">' + (r[0] === 'aiChat' ? AI_ICON : (hasAI() ? '' : ICON)) + '<b>' + esc(r[1]) + '</b><small>' + esc(r[2]) + '</small></span>' +
          '<div class="theme-seg seg-2" role="group" aria-labelledby="hs-' + r[0] + '">' +
          '<button type="button" data-feat="' + r[0] + '" data-val="on">켬</button><button type="button" data-feat="' + r[0] + '" data-val="off">끔</button></div></div>';
      }).join('') +
      (hasAI() ? '<p class="helper-set-note">AI 챗봇은 버튼 표시가 켜져 있을 때만 고를 수 있습니다.</p>' : '');
    anchor.parentNode.insertBefore(box, anchor.nextSibling);
    box.querySelectorAll('[data-feat]').forEach(function (b) {
      b.addEventListener('click', function () { put(FEAT[b.getAttribute('data-feat')], b.getAttribute('data-val')); syncSettings(); refresh(); });
    });
    syncSettings();
  }
  function syncSettings() {
    var box = document.getElementById('helperBox'); if (!box) return;
    box.querySelectorAll('[data-feat]').forEach(function (b) {
      var f = b.getAttribute('data-feat');
      b.setAttribute('aria-pressed', pick(f) === (b.getAttribute('data-val') === 'on') ? 'true' : 'false');
      b.disabled = f === 'aiChat' && !pick('helper');
    });
    var s = searchOn(), a = aiOn();
    document.getElementById('helperCur').textContent = !s ? '끔' : !hasAI() ? '켬' : a ? 'AI 챗봇' : '편람 도우미';
  }

  C.ready.then(function () { settingsUI(); refresh(); });
})();
