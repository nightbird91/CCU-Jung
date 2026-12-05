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
   - 기기 저장(localStorage): hb-ai-code(AI 이용 코드), hb-ai-code-ok(서버에서 맞다고 확인됨), hb-feat-helper·hb-feat-ai(켬 on / 끔 off) */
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
      if (!g) { g = groups[d.id] = { id: d.id, title: d.title, label: d.label, href: d.href, cite: d.cite, kind: d.kind, hbp: d.hbp || '', hits: [] }; order.push(g); }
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
  var KIND = { hb: '편람', brief: '설명회', qa: '백문백답' };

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
  /* 창 바깥(본문·사이드바 등)을 누르면 닫힘. 도우미 버튼·창 안·열린 팝업(편람 쪽 보기 등)·페이지 스크롤바는 제외 */
  document.addEventListener('pointerdown', function (e) {
    if (!$panel || $panel.hidden) return;
    var t = e.target;
    if (!t || !t.closest || t === document.documentElement || !document.contains(t)) return;
    if ($panel.contains(t) || $fab.contains(t) || t.closest('.modal')) return;
    setOpen(false, true);
  });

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
  function setOpen(open, outside) {
    $panel.hidden = !open; $fab.setAttribute('aria-expanded', open ? 'true' : 'false');
    document.body.classList.toggle('helper-open', open);
    if (open) { if (!$log.children.length) welcome(); setTimeout(function () { $q.focus(); }, 30); } else if (!outside) $fab.focus();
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
  /* ---------- AI 이용 코드: 넣을 때 바로 확인(맞음·틀림 표시), 입력 내용 보기, 잊었을 때 안내 ---------- */
  var EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  var codeSeq = 0;
  function eyeBtn() { return '<button type="button" class="helper-eye" data-eye aria-pressed="false" aria-label="입력한 내용 보기" title="입력한 내용 보기">' + EYE + '</button>'; }
  function forgotHelp(kind) {
    return kind === 'admin'
      ? '<details class="helper-forgot"><summary>관리자 코드를 잊었나요?</summary><ol>' +
          '<li>관리자 코드는 Cloudflare 에 비밀(Secret)로만 보관되어 <b>누구도 다시 볼 수 없습니다.</b> 새 코드를 정해 바꿉니다.</li>' +
          '<li>Cloudflare 대시보드에 로그인 → Workers &amp; Pages → AI 챗봇 Worker → Settings → Variables and Secrets 에서 <code>ADMIN_CODE</code> 를 편집해 새 값을 넣고 Deploy.</li>' +
          '<li>Cloudflare 계정도 열 수 없으면 계정 이메일로 비밀번호를 재설정합니다.</li>' +
          '<li>바꾼 뒤에는 이 화면에서 새 코드를 넣고 <b>코드 확인</b>을 눌러 ✓ 표시가 나오는지 봅니다. AI 이용 코드와 다르게 정하고, 정한 코드는 정해 둔 보관 장소(봉인 문서·비밀번호 관리 앱 등)에 적어 둡니다.</li>' +
          '<li>5번 연속 틀려 잠겼다면 새 코드로 바꾼 뒤에도 남은 시간(최대 5분)이 지나야 넣을 수 있습니다.</li></ol></details>'
      : '<details class="helper-forgot"><summary>코드를 잊었나요?</summary><ul>' +
          '<li><b>담당자</b>: 설정창 맨 아래 연락처의 담당 부서에 문의해 주세요.</li>' +
          '<li><b>관리자</b>: 코드는 Cloudflare 에 비밀(Secret)로만 보관되어 다시 볼 수 없습니다. Cloudflare 대시보드 → Workers &amp; Pages → AI 챗봇 Worker → Settings → Variables and Secrets 에서 <code>ACCESS_CODE</code> 를 새 값으로 바꾸고 Deploy 한 뒤, 담당자들에게 새 코드를 알려 주세요(모든 기기에서 다시 넣어야 합니다).</li></ul></details>';
  }
  function codeForm() {
    var id = 'helperCode' + (++codeSeq);
    return '<form class="helper-code" data-code novalidate><label for="' + id + '">AI 이용 코드</label><small>담당 부서에서 안내한 코드를 넣어 주세요. 넣으면 바로 맞는지 확인하고 이 기기에 저장합니다.</small>' +
      '<span><span class="helper-pw"><input id="' + id + '" type="password" autocomplete="off" spellcheck="false" autocapitalize="off">' + eyeBtn() + '</span><button type="submit">확인·저장</button></span>' +
      '<p class="helper-code-msg" role="status" aria-live="polite"></p>' + forgotHelp() + '</form>';
  }
  function bindEyes(root) {
    root.querySelectorAll('[data-eye]').forEach(function (b) {
      if (b._hb) return; b._hb = 1;
      b.addEventListener('click', function () {
        var i = b.parentNode.querySelector('input'), on = i.type === 'password';
        i.type = on ? 'text' : 'password'; b.setAttribute('aria-pressed', String(on));
        b.setAttribute('aria-label', on ? '입력한 내용 숨기기' : '입력한 내용 보기'); b.title = b.getAttribute('aria-label');
      });
    });
  }
  /* 코드를 서버(Worker)에 보내 맞는지만 확인합니다. Claude 를 부르지 않으므로 토큰이 들지 않습니다.
     결과: 'ok' 맞음 · 'bad' 틀림 · 그 밖의 문자열 = 확인하지 못한 까닭 */
  function verifyCode(v) {
    return fetch(aiCfg().endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'check', code: v }) })
      .then(function (r) {
        if (r.status === 401) return 'bad';
        // 코드 검사는 질문 검사보다 먼저 하므로 200(새 Worker)·400(질문 없음, 이전 Worker)·429(한도)는 코드가 맞다는 뜻
        if (r.ok || r.status === 400 || r.status === 429) return 'ok';
        return 'AI 서버 오류 (' + r.status + ')';
      }, function () { return '서버에 연결하지 못함'; });
  }
  function bindCode(f, done) {
    if (!f || f._hb) return; f._hb = 1;
    bindEyes(f);
    var i = f.querySelector('input'), b = f.querySelector('button[type=submit]'), m = f.querySelector('.helper-code-msg');
    function say(t, cls) { m.textContent = t; m.className = 'helper-code-msg' + (cls ? ' ' + cls : ''); }
    i.addEventListener('input', function () { if (m.classList.contains('bad')) say(''); f.classList.remove('is-bad'); });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = i.value.trim();
      if (!v) { say('코드를 넣어 주세요.', 'bad'); i.focus(); return; }
      b.disabled = true; say('코드를 확인하는 중…');
      verifyCode(v).then(function (res) {
        b.disabled = false;
        if (res === 'bad') {
          f.classList.add('is-bad');
          say('✕ 코드가 맞지 않습니다. 눈 모양 버튼으로 입력한 내용을 확인해 주세요(대소문자·띄어쓰기 구분). 저장하지 않았습니다.', 'bad');
          i.focus(); i.select(); return;
        }
        put('hb-ai-code', v); put('hb-ai-code-ok', res === 'ok' ? '1' : null);
        if (res === 'ok') done('<p class="helper-ok">✓ 코드가 맞습니다. 이 기기에 저장했습니다.</p>', true);
        else done('<p class="helper-warn">코드를 저장했지만 맞는지 확인하지 못했습니다(' + esc(res) + '). 질문할 때 다시 확인하며, 틀리면 다시 넣도록 안내합니다.</p>', false);
      });
    });
  }
  function add(who, html) {
    var d = document.createElement('div'); d.className = 'helper-msg ' + who; d.innerHTML = html;
    $log.appendChild(d);
    var f = d.querySelector('[data-code]');
    if (f) bindCode(f, function (html) { f.outerHTML = html.replace('</p>', ' 질문을 적어 주세요.</p>'); $q.focus(); });
    show(d);
    return d;
  }
  /* 새 답은 첫머리가 보이게(긴 답이 아래로 밀려 안 보이는 일이 없도록) */
  function show(d) { $log.scrollTop = d.classList.contains('me') ? $log.scrollHeight : Math.max(0, d.offsetTop - $log.offsetTop - 8); }
  /* 편람 대목이면 누를 때 편람 원문 쪽 팝업(app.js 의 [data-hbp] 처리)을 엶 */
  function hbpAttr(g) { return g.hbp ? ' data-hbp="' + esc(g.hbp) + '" data-hbt="' + esc(g.title) + '"' : ''; }
  function srcCard(g, ts, n) {
    return '<article class="helper-src">' +
      '<a class="helper-src-t" href="' + esc(g.href) + '"' + hbpAttr(g) + '>' + (n ? '<span class="helper-n">' + n + '</span>' : '') + '<span class="helper-kind k-' + esc(g.kind) + '">' + esc(KIND[g.kind] || '편람') + '</span><b>' + esc(g.title) + '</b></a>' +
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
    /* 가장 맞는 첫 묶음은 그 평가요소(질문·절)의 대목을 모두(최대 30줄·6,000자), 나머지는 맞는 대목 3줄씩 보냄 */
    res.forEach(function (g, i) {
      var list = g.hits, size = 0;
      if (i === 0) list = corpus().filter(function (d) { return d.id === g.id; }).filter(function (d) { size += Math.min(d.text.length, 1200); return size <= 6000; }).slice(0, 30);
      list.forEach(function (d) { passages.push({ n: i + 1, cite: g.cite + ' · ' + d.where, text: d.text.slice(0, 1200) }); });
    });
    busy = true;
    var wait = add('bot', '<p class="helper-wait"><span class="spinner" aria-hidden="true"></span>편람 대목 ' + res.length + '곳을 근거로 답을 정리하는 중입니다…</p>');
    fetch(cfg.endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: q, site: C.site.title || '', passages: passages, code: get('hb-ai-code') || '' })
    }).catch(function () { throw new Error('AI 서버 연결 실패: 인터넷 연결을 확인해 주세요. 미리보기 화면에서는 AI 챗봇이 작동하지 않습니다'); }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.status === 401) { put('hb-ai-code', null); put('hb-ai-code-ok', null); throw new Error('AI 이용 코드가 맞지 않습니다. 다시 넣어 주세요.'); }
        if (!r.ok) throw new Error(j.error || ('AI 서버 오류 (' + r.status + ')'));
        return j;
      });
    }).then(function (j) {
      var ans = esc(j.answer || '').replace(/\[(\d{1,2})\]/g, function (m, n) { var g = res[n - 1]; return g ? '<a class="helper-ref" href="' + esc(g.href) + '"' + hbpAttr(g) + ' title="' + esc(g.cite) + '">[' + n + ']</a>' : m; });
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
      if (f) bindCode(f, function (html) { f.outerHTML = html.replace('</p>', ' 다시 질문해 주세요.</p>'); $q.focus(); });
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

  /* ---------- 설정창 '토큰 관리' (내부용, 관리자 설정 아래) ----------
     Worker 가 답변마다 쓴 토큰을 달별로 모읍니다. 남은 양 = 담당자가 정한 월 한도 - 이번 달 사용량.
     실제 충전 잔액은 Anthropic 이 API 로 알려 주지 않아 Console 결제 화면 링크로 안내합니다. */
  function num(n) { return Math.round(n || 0).toLocaleString('ko-KR'); }
  function tokenUI() {
    var anchor = document.getElementById('adminBox');
    if (!hasAI() || !anchor || document.getElementById('tokenBox')) return;
    var box = document.createElement('details');
    box.className = 'settings-admin settings-token'; box.id = 'tokenBox';
    box.innerHTML = '<summary><span>토큰 관리</span><small id="tokCur">AI 챗봇 사용량</small>' +
      '<svg class="caret" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg></summary>' +
      '<div class="admin-body" id="tokBody"></div>';
    anchor.parentNode.insertBefore(box, anchor.nextSibling);
    box.addEventListener('toggle', function () { if (box.open) loadUsage(); });
  }
  function usageCall(extra) {
    var b = { action: 'usage', code: get('hb-ai-code') || '' };
    for (var k in extra) b[k] = extra[k];
    return fetch(aiCfg().endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) })
      .catch(function () { throw new Error('AI 서버에 연결하지 못했습니다. 미리보기 화면에서는 사용량을 볼 수 없습니다.'); })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (r.status === 401) { put('hb-ai-code', null); put('hb-ai-code-ok', null); throw new Error('AI 이용 코드가 맞지 않습니다. 다시 넣어 주세요.'); }
          if (!r.ok) { var er = new Error(j.error || ('AI 서버 오류 (' + r.status + ')')); er.status = r.status; er.left = j.left; er.locked = !!j.locked; er.wait = j.wait; throw er; }
          return j;
        });
      });
  }
  var CONSOLE_BILLING = 'https://console.anthropic.com/settings/billing';
  function consoleLink() {
    return '<a class="admin-link" href="' + CONSOLE_BILLING + '" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>실제 충전 잔액 보기<small>새 창 · Anthropic Console 결제(Billing) 화면</small></a>';
  }
  function loadUsage(extra, note, codeNote) {
    var body = document.getElementById('tokBody'); if (!body) return;
    var cfg = aiCfg();
    if (!cfg.endpoint) { body.innerHTML = '<p class="admin-help">AI 서버가 아직 연결되지 않았습니다.</p>'; return; }
    if (cfg.accessCode && !get('hb-ai-code')) {
      body.innerHTML = '<p class="admin-help">사용량을 보려면 AI 이용 코드를 먼저 넣어 주세요.</p>' + codeForm();
      bindCode(body.querySelector('[data-code]'), function (html, ok) { loadUsage(null, null, html); });
      return;
    }
    if (!extra) body.innerHTML = '<p class="tok-msg">사용량을 불러오는 중…</p>';
    usageCall(extra).then(function (u) { renderUsage(u, note, codeNote); }, function (err) {
      if (extra) { var m = document.getElementById('limMsg'); if (m) { m.textContent = err.message + (/관리자 코드가 맞지/.test(err.message) ? ' 눈 모양 버튼으로 입력한 내용을 확인하고, 잊었다면 \'관리자 코드를 잊었나요?\'를 펼쳐 보세요.' : ''); m.className = 'tok-msg bad'; } var b = body.querySelector('[data-lim-save]'); if (b) b.disabled = false; return; }
      body.innerHTML = '<p class="tok-msg bad">' + esc(err.message) + '</p>' + consoleLink();
      if (!get('hb-ai-code') && cfg.accessCode) loadUsage();
    });
  }
  /* 단위(시간·일·주·월)별 사용량과 추정 사용 가능량. 모든 시각은 한국 시간(Worker 가 준 now 기준) */
  var UNITS = [['hour', '시간'], ['day', '일'], ['week', '주'], ['month', '월']];
  var lastUsage = null;
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function unitView(u, unit) {
    var c = u.cur || {}, p = u.prev || {}, lim = u.limit || 0, tot = (c.in || 0) + (c.out || 0);
    var t = String(u.now || '').match(/(\d+)-(\d+)-(\d+)T(\d+)/) || [0, 2026, 1, 1, 0];
    var Y = +t[1], M = +t[2], D = +t[3], H = +t[4];
    var dim = new Date(Date.UTC(Y, M, 0)).getUTCDate(), pdim = new Date(Date.UTC(Y, M - 1, 0)).getUTCDate();
    var left = Math.max(0, lim - tot), perQ = c.n ? tot / c.n : 0;
    // 날짜(이번 달 d>0, 지난달은 d<=0 → 지난달 pdim+d 일)의 토큰·질문 수
    function day(d) { if (d <= -pdim) return [0, 0]; var r = d > 0 ? c : p, k = pad2(d > 0 ? d : pdim + d); return [(r.days || {})[k] || 0, (r.dn || {})[k] || 0]; }
    function hour(d, h) { var r = d > 0 ? c : p, v = (r.hours || {})[pad2(d > 0 ? d : pdim + d) + '-' + pad2(h)]; return v || [0, 0]; }
    function dlabel(d) { var x = new Date(Date.UTC(Y, M - 1, d)); return (x.getUTCMonth() + 1) + '/' + x.getUTCDate(); }
    function qn(v) { return v < 10 ? String(Math.round(v * 10) / 10) : num(v); }
    var series = [], elapsed, remain, per, curLbl, avgLbl, unitWord;
    if (unit === 'hour') {
      for (var k = 23; k >= 0; k--) { var hh = H - k, dd = D; while (hh < 0) { hh += 24; dd--; } var v = hour(dd, hh); series.push({ l: hh + '시', f: dlabel(dd) + ' ' + hh + '시', t: v[0], n: v[1] }); }
      elapsed = (D - 1) * 24 + H + 1; remain = dim * 24 - elapsed + 1; per = 1; curLbl = '이번 시간 (' + H + '시)'; avgLbl = '시간당 평균'; unitWord = '시간';
    } else if (unit === 'day') {
      for (var k2 = 13; k2 >= 0; k2--) { var v2 = day(D - k2); series.push({ l: dlabel(D - k2).replace(/^\d+\//, ''), f: dlabel(D - k2), t: v2[0], n: v2[1] }); }
      elapsed = D; remain = dim - D + 1; per = 24; curLbl = '오늘 (' + M + '/' + D + ')'; avgLbl = '하루 평균'; unitWord = '일';
    } else if (unit === 'week') {
      var dow = (new Date(Date.UTC(Y, M - 1, D)).getUTCDay() + 6) % 7;   // 월요일 0
      for (var w = 5; w >= 0; w--) {
        var start = D - dow - w * 7, s1 = 0, s2 = 0;
        for (var x = 0; x < 7; x++) { var dd2 = start + x; if (dd2 > D || dd2 <= -pdim) continue; var v3 = day(dd2); s1 += v3[0]; s2 += v3[1]; }
        series.push({ l: dlabel(start), f: dlabel(start) + '~' + dlabel(start + 6) + ' 주', t: s1, n: s2 });
      }
      elapsed = D / 7; remain = (dim - D + 1) / 7; per = 168; curLbl = '이번 주 (' + dlabel(D - dow) + '~)'; avgLbl = '주당 평균'; unitWord = '주';
    } else {
      series = [{ l: (M === 1 ? 12 : M - 1) + '월', f: (M === 1 ? 12 : M - 1) + '월', t: (p.in || 0) + (p.out || 0), n: p.n || 0 }, { l: M + '월', f: M + '월', t: tot, n: c.n || 0 }];
      elapsed = (D - 1 + (H + 1) / 24) / dim; remain = 1; per = dim * 24; curLbl = '이번 달 (' + M + '월)'; avgLbl = '월말 예상 사용량'; unitWord = '달';
    }
    var curP = series[series.length - 1], avg = elapsed > 0 ? tot / elapsed : 0;
    var avail = lim ? left / Math.max(remain, 1e-9) : 0;
    if (unit === 'month') avail = left;
    // 지금 속도(이번 달 시간당 평균)로 남은 양을 쓰면 언제 한도에 닿는지
    var hrs = (D - 1) * 24 + H + 1, rate = hrs ? tot / hrs : 0, eta = '';
    if (lim) {
      if (!left) eta = '이미 한도에 닿음';
      else if (!rate) eta = '사용 기록이 없어 아직 예상할 수 없음';
      else {
        var at = Date.UTC(Y, M - 1, D, H) + left / rate * 3600e3, end = Date.UTC(Y, M, 1);
        if (at >= end) eta = '이 속도면 이번 달 안에 한도에 닿지 않음';
        else { var e = new Date(at); eta = '이 속도면 약 ' + (e.getUTCMonth() + 1) + '월 ' + e.getUTCDate() + '일 ' + e.getUTCHours() + '시쯤 한도에 닿음'; }
      }
    }
    var max = Math.max.apply(null, series.map(function (s) { return s.t; }).concat([lim && unit !== 'month' ? avail : 0, 1]));
    var every = series.length > 14 ? 6 : series.length > 7 ? 2 : 1;
    var chart = '<div class="tok-chart" role="img" aria-label="' + esc(UNITS.filter(function (x) { return x[0] === unit; })[0][1]) + '별 사용량 그래프">' +
      series.map(function (s, i) {
        return '<span class="tok-col' + (i === series.length - 1 ? ' now' : '') + '" title="' + esc(s.f + ' · ' + num(s.t) + ' 토큰 · ' + s.n + '건') + '"><i style="height:' + Math.max(s.t ? 3 : 0, Math.round(s.t / max * 100)) + '%"></i>' +
          '<em>' + ((series.length - 1 - i) % every === 0 ? esc(s.l) : '') + '</em></span>';
      }).join('') +
      (lim && unit !== 'month' && avail ? '<b class="tok-line" style="bottom:calc(16px + (100% - 16px) * ' + Math.min(1, avail / max).toFixed(3) + ')" title="추정 사용 가능량"></b>' : '') + '</div>';
    if (lim && unit !== 'month' && avail) chart += '<p class="tok-legend"><i></i>점선: ' + unitWord + '당 추정 사용 가능량</p>';
    return chart + '<dl class="tok-dl">' +
      '<dt>' + esc(curLbl) + '</dt><dd>' + num(curP.t) + ' 토큰 · ' + num(curP.n) + '건</dd>' +
      (unit === 'month'
        ? '<dt>' + avgLbl + '</dt><dd>' + num(avg) + ' 토큰' + (lim ? (avg > lim ? ' (한도 넘음)' : '') : '') + '</dd>'
        : '<dt>' + avgLbl + '</dt><dd>' + num(avg) + ' 토큰 <small>이번 달 사용 속도 기준</small></dd>') +
      (lim ? '<dt>사용 가능(추정)</dt><dd><b>' + (unit === 'month' ? '' : unitWord + '당 ') + num(avail) + ' 토큰</b>' + (perQ ? ' · 질문 약 ' + qn(avail / perQ) + '건' : '') +
        '<small>' + (unit === 'month' ? '월 한도 − 이번 달 사용량' : '남은 양 ' + num(left) + ' ÷ 남은 ' + (unit === 'week' ? '약 ' + (Math.round(remain * 10) / 10) : num(remain)) + unitWord) + '</small></dd>' +
        '<dt>한도 도달</dt><dd>' + esc(eta) + '</dd>'
        : '<dt>사용 가능</dt><dd>월 한도가 없어 계산하지 않음</dd>') +
      '</dl>';
  }
  /* 이 기기에 저장된 AI 이용 코드 상태와 '다시 넣기·지우기' */
  function codeRow(codeNote) {
    return '<div class="tok-code" id="tokCode">' + (codeNote || '') +
      '<p class="admin-help"><b>AI 이용 코드</b> · 이 기기에 저장됨' + (get('hb-ai-code-ok') ? ' <span class="helper-ok">✓ 확인됨</span>' : '') + '</p>' +
      '<div class="admin-row"><button type="button" class="lock-btn ghost sm" data-code-re>코드 다시 넣기</button><button type="button" class="lock-btn ghost sm" data-code-del>코드 지우기</button></div></div>';
  }
  function bindCodeRow(body) {
    var box = body.querySelector('#tokCode'); if (!box) return;
    box.querySelector('[data-code-re]').addEventListener('click', function () {
      box.innerHTML = codeForm(); var f = box.querySelector('[data-code]');
      bindCode(f, function (html) { loadUsage(null, null, html); }); f.querySelector('input').focus();
    });
    box.querySelector('[data-code-del]').addEventListener('click', function () { put('hb-ai-code', null); put('hb-ai-code-ok', null); loadUsage(); });
  }
  /* AI 모델 고르기 (관리자 코드로 저장). 질문당 비용은 이번 달 평균 토큰 수(없으면 입력 3,000·출력 400 가정)로 어림 */
  function modelName(u, id) { var x = (u.models || []).filter(function (m) { return m.id === id; })[0]; return x ? x.name : id; }
  function perQuestion(u, x) {
    var c = u.cur || {}, n = c.n || 0, i = n ? c.in / n : 3000, o = n ? c.out / n : 400, p = x.price || [0, 0];
    var won = (i * p[0] + o * p[1]) / 1e6 * (u.krw || 1450);
    return won < 1 ? '질문당 1원 미만' : '질문당 약 ' + (won < 10 ? Math.round(won * 10) / 10 : num(won)) + '원';
  }
  function modelNote(u, id) {
    var x = (u.models || []).filter(function (m) { return m.id === id; })[0]; if (!x) return '';
    return '<b>' + esc(x.name) + '</b> · ' + esc(x.note) + ' · 100만 토큰당 입력 $' + x.price[0] + ' / 출력 $' + x.price[1] +
      (id === u.model ? ' <span class="helper-ok">지금 쓰는 모델</span>' : ' <span class="tok-pending">저장하면 바로 바뀜</span>');
  }
  function modelPicker(u) {
    var ms = u.models || [];
    if (!ms.length) return '<div class="admin-field"><span>AI 모델</span><p class="admin-help">지금 모델: ' + esc(u.model || '') + '. 모델을 고르려면 Cloudflare 에 새 worker.js 를 붙여 넣어 주세요(설치 안내 7단계).</p></div>';
    return '<div class="admin-field tok-models"><span>AI 모델 <small>모든 담당자에게 함께 적용</small></span>' +
      '<div class="theme-seg seg-4 tok-model-seg" role="group" aria-label="AI 모델">' +
      ms.map(function (x) {
        return '<button type="button" data-model="' + esc(x.id) + '" aria-pressed="' + (x.id === u.model) + '"><span>' + esc(x.name) + '</span><small>' + esc(perQuestion(u, x)) + '</small></button>';
      }).join('') + '</div><p class="admin-help tok-model-note" id="modelNote">' + modelNote(u, u.model) + '</p></div>';
  }
  function renderUsage(u, note, codeNote) {
    var body = document.getElementById('tokBody'); if (!body) return;
    lastUsage = u;
    var c = u.cur || {}, p = u.prev || {}, tot = (c.in || 0) + (c.out || 0), lim = u.limit || 0;
    var pct = lim ? Math.min(100, Math.round(tot / lim * 100)) : 0, left = Math.max(0, lim - tot);
    var mon = parseInt(String(u.month).slice(5), 10), pmon = parseInt(String(u.prevMonth).slice(5), 10);
    var won = function (usd) { return Math.round((usd || 0) * (u.krw || 1450)); };
    var perTok = tot ? (c.usd || 0) / tot : 5 / 1e6;                  // 토큰당 평균 단가(사용 이력이 없으면 입력:출력 15:1 가정)
    var unit = get('hb-tok-unit') || 'day'; if (!UNITS.some(function (x) { return x[0] === unit; })) unit = 'day';
    var models = u.models || [], curModel = models.filter(function (x) { return x.id === u.model; })[0];
    var mName = curModel ? curModel.name : (u.model || '');
    var cur = document.getElementById('tokCur');
    if (cur) cur.textContent = (lim ? '이번 달 ' + pct + '% 사용' : '이번 달 ' + num(tot) + ' 토큰') + (mName ? ' · ' + mName : '');
    body.innerHTML =
      (u.kv ? '' : '<p class="tok-msg bad">Worker 에 사용량 저장소(USAGE)가 아직 연결되지 않아 사용량을 모으지 못하고 있습니다. 설치 안내 6단계를 확인해 주세요.</p>') +
      '<div class="tok-meter' + (lim && pct >= 90 ? ' hot' : '') + '">' +
        '<p class="tok-big"><span>' + mon + '월 사용</span> <b>' + num(tot) + '</b> 토큰' + (lim ? ' <span>/ 한도 ' + num(lim) + '</span>' : ' <span>(월 한도 없음)</span>') + '</p>' +
        (lim ? '<div class="tok-bar" role="progressbar" aria-label="이번 달 한도 사용률" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '"><i style="width:' + pct + '%"></i></div>' +
          '<p class="tok-sub">남은 양 ' + num(left) + ' 토큰 (' + (100 - pct) + '%)</p>' : '') +
        '<p class="tok-sub">질문 ' + num(c.n) + '건 · 예상 비용 약 ' + num(won(c.usd)) + '원' + (lim ? ' (한도 약 ' + num(won(lim * perTok)) + '원)' : '') +
          ' · ' + pmon + '월 ' + num((p.in || 0) + (p.out || 0)) + ' 토큰</p>' +
      '</div>' +
      '<div class="theme-seg seg-4 tok-units" role="group" aria-label="보기 단위">' +
        UNITS.map(function (x) { return '<button type="button" data-unit="' + x[0] + '" aria-pressed="' + (x[0] === unit) + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      '<div class="tok-view" id="tokView">' + unitView(u, unit) + '</div>' +
      '<p class="admin-help">한국 시간 기준 달마다 새로 셉니다. 사용 가능량은 이번 달 남은 양을 남은 기간에 고르게 나눈 추정치입니다. 한도에 닿으면 AI 챗봇은 다음 달 1일까지 쉬고 편람 도우미(검색형)로 답합니다. 비용은 답한 모델별 요금과 환율 ' + num(u.krw) + '원으로 계산한 어림값입니다.</p>' +
      '<form class="admin-pw" id="limForm" autocomplete="off"><b>AI 챗봇 관리자 <small>AI 모델 · 월 한도</small></b>' +
        modelPicker(u) +
        '<label class="admin-field"><span>월 한도 <small>토큰 · 0이면 한도 없음</small></span><input type="number" min="0" step="100000" id="limVal" class="lock-input" value="' + lim + '" inputmode="numeric"></label>' +
        '<div class="admin-field adm-code"><label for="limAdmin">관리자 코드 <small>AI 이용 코드와 다름 · 저장하지 않음</small></label>' +
          '<span class="adm-row"><span class="helper-pw"><input type="password" id="limAdmin" class="lock-input" autocomplete="off" spellcheck="false" autocapitalize="off" aria-describedby="admMsg">' + eyeBtn() + '</span>' +
          '<button type="button" class="lock-btn ghost sm" data-adm-check' + (u.adminCode ? '' : ' disabled') + '>코드 확인</button></span>' +
          '<p class="adm-msg" id="admMsg" role="status" aria-live="polite"></p></div>' +
        '<button type="submit" class="lock-btn" data-lim-save' + (u.adminCode ? '' : ' disabled') + '>저장</button>' +
        (u.adminCode ? '' : '<p class="admin-help">Worker 에 관리자 코드(ADMIN_CODE)가 아직 없어 모델과 한도를 바꿀 수 없습니다.</p>') +
      forgotHelp('admin') + '</form><p class="tok-msg' + (note ? ' ok' : '') + '" id="limMsg" role="status" aria-live="polite">' + (note ? esc(note) : '') + '</p>' +
      '<div class="admin-row"><button type="button" class="lock-btn ghost sm" data-tok-reload>새로 고침</button></div>' +
      consoleLink() + (aiCfg().accessCode ? codeRow(codeNote) : '');
    bindCodeRow(body); bindEyes(body);
    body.querySelectorAll('[data-unit]').forEach(function (b) {
      b.addEventListener('click', function () {
        var v = b.getAttribute('data-unit'); put('hb-tok-unit', v);
        body.querySelectorAll('[data-unit]').forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); });
        document.getElementById('tokView').innerHTML = unitView(lastUsage, v);
      });
    });
    body.querySelector('[data-tok-reload]').addEventListener('click', function () { loadUsage(); });
    body.querySelectorAll('[data-model]').forEach(function (b) {
      b.addEventListener('click', function () {
        body.querySelectorAll('[data-model]').forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); });
        var n = document.getElementById('modelNote'); if (n) n.innerHTML = modelNote(u, b.getAttribute('data-model'));
      });
    });
    var f = document.getElementById('limForm');
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = parseInt(document.getElementById('limVal').value, 10), a = document.getElementById('limAdmin').value.trim(), m = document.getElementById('limMsg');
      var pick = body.querySelector('[data-model][aria-pressed="true"]'), mv = pick ? pick.getAttribute('data-model') : u.model;
      var jobs = [], said = [];
      if (models.length && mv !== u.model) { jobs.push({ action: 'setModel', admin: a, model: mv }); said.push('AI 모델을 ' + modelName(u, mv) + '로'); }
      if (v !== lim) { jobs.push({ action: 'setLimit', admin: a, limit: v }); said.push(v ? '월 한도를 ' + num(v) + ' 토큰으로' : '월 한도를 없음으로'); }
      if (!(v >= 0)) { m.textContent = '한도는 0 이상의 숫자로 넣어 주세요.'; m.className = 'tok-msg bad'; return; }
      if (!jobs.length) { m.textContent = '바뀐 내용이 없습니다. 모델이나 한도를 고친 뒤 저장해 주세요.'; m.className = 'tok-msg'; return; }
      if (admLocked()) { adm.show(); return; }
      if (!a) { adm.say('관리자 코드를 넣어 주세요.', 'bad'); document.getElementById('limAdmin').focus(); return; }
      f.querySelector('[data-lim-save]').disabled = true; m.textContent = '저장 중…'; m.className = 'tok-msg';
      var chain = Promise.resolve(null);
      jobs.forEach(function (j) { chain = chain.then(function () { return usageCall(j); }); });
      chain.then(function (nu) { admPass(); renderUsage(nu, '✓ 관리자 코드가 맞습니다. ' + said.join(', ') + ' 저장했습니다.'); }, function (err) {
        f.querySelector('[data-lim-save]').disabled = false;
        if (admFail(err)) { m.textContent = '저장하지 않았습니다.'; m.className = 'tok-msg bad'; adm.show(); return; }
        m.textContent = err.message; m.className = 'tok-msg bad';
      });
    });
    var adm = admBinder(body, u);
  }

  /* ---------- 관리자 코드: 맞음·틀림 바로 표시, 5번 연속 틀리면 5분 잠금 ----------
     서버(Worker)가 접속별로 세고 잠그며(남은 횟수 left·잠김 wait 를 알려 줌), 이 기기에도 같은 기록을 둡니다.
     이전 Worker·KV 없는 Worker 처럼 서버가 세지 않으면 이 기기 기록만으로 잠급니다. */
  var ADM_MAX = 5, ADM_LOCK = 5 * 60e3, admTimer = null;
  function admLockUntil() { var t = parseInt(get('hb-adm-lock') || '0', 10); return t > Date.now() ? t : 0; }
  function admLocked() { return !!admLockUntil(); }
  function admFails() { return parseInt(get('hb-adm-fail') || '0', 10) || 0; }
  function admPass() { put('hb-adm-fail', null); put('hb-adm-lock', null); }
  /* 틀림·잠김이면 기록하고 true. 그 밖의 오류(연결 실패 등)는 false */
  function admFail(err) {
    if (err.locked) { put('hb-adm-fail', null); put('hb-adm-lock', String(Date.now() + (err.wait || ADM_LOCK / 1000) * 1000)); return true; }
    if (!/관리자 코드가 맞지/.test(err.message || '')) return false;
    var n = typeof err.left === 'number' ? ADM_MAX - err.left : admFails() + 1;
    if (n >= ADM_MAX) { put('hb-adm-fail', null); put('hb-adm-lock', String(Date.now() + ADM_LOCK)); }
    else put('hb-adm-fail', String(n));
    return true;
  }
  function mmss(ms) { var s = Math.ceil(ms / 1000), m = Math.floor(s / 60); s %= 60; return (m ? m + '분 ' : '') + (s < 10 && m ? '0' : '') + s + '초'; }
  function admBinder(body, u) {
    var i = body.querySelector('#limAdmin'), chk = body.querySelector('[data-adm-check]'), save = body.querySelector('[data-lim-save]'), msg = body.querySelector('#admMsg'), field = body.querySelector('.adm-code');
    var forgot = function () { var d = body.querySelector('#limForm .helper-forgot'); if (d) d.open = true; };
    function say(t, cls) { msg.innerHTML = t; msg.className = 'adm-msg' + (cls ? ' ' + cls : ''); field.classList.toggle('is-bad', cls === 'bad' || cls === 'lock'); field.classList.toggle('is-ok', cls === 'ok'); }
    function show() {
      clearInterval(admTimer); admTimer = null;
      var until = admLockUntil();
      i.disabled = !!until; if (chk) chk.disabled = !!until || !u.adminCode; save.disabled = !!until || !u.adminCode;
      if (until) {
        var tick = function () {
          if (!document.body.contains(msg)) { clearInterval(admTimer); return; }
          var left = until - Date.now();
          if (left <= 0) { put('hb-adm-lock', null); show(); say('잠금이 풀렸습니다. 관리자 코드를 다시 넣을 수 있습니다.'); i.focus(); return; }
          say('🔒 관리자 코드를 ' + ADM_MAX + '번 연속 잘못 넣어 잠겼습니다. <b>' + mmss(left) + '</b> 뒤에 다시 넣을 수 있습니다. 코드를 잊었다면 아래 \'관리자 코드를 잊었나요?\'를 보세요.', 'lock');
        };
        tick(); admTimer = setInterval(tick, 1000); forgot(); return;
      }
      var n = admFails();
      if (n) say('✕ 관리자 코드가 맞지 않습니다. 눈 모양 버튼으로 입력한 내용을 확인해 주세요(대소문자·띄어쓰기 구분). <b>남은 기회 ' + (ADM_MAX - n) + '번</b> · ' + ADM_MAX + '번 연속 틀리면 5분 동안 잠깁니다.', 'bad');
      else if (!msg.classList.contains('ok')) say('');
    }
    i.addEventListener('input', function () { if (!admLocked() && msg.className.indexOf('ok') > -1) say(''); field.classList.remove('is-bad'); });
    i.addEventListener('keydown', function (e) { if (e.key === 'Enter' && chk && !e.isComposing) { e.preventDefault(); chk.click(); } });
    if (chk) chk.addEventListener('click', function () {
      if (admLocked()) { show(); return; }
      var a = i.value.trim();
      if (!a) { say('관리자 코드를 넣어 주세요.', 'bad'); i.focus(); return; }
      chk.disabled = true; say('관리자 코드를 확인하는 중…');
      usageCall({ action: 'checkAdmin', admin: a }).then(function (j) {
        chk.disabled = false;
        if (!j || j.ok !== true) { say('이 Worker 는 코드만 따로 확인하지 못합니다(설치 안내 8단계의 새 worker.js 필요). 저장을 누르면 그때 확인합니다.'); return; }
        admPass(); show(); say('✓ 관리자 코드가 맞습니다. 모델이나 한도를 고친 뒤 저장하세요.', 'ok');
      }, function (err) {
        chk.disabled = false;
        if (admFail(err)) { show(); if (!admLocked()) { i.focus(); i.select(); } return; }
        if (err.status === 400) { say('이 Worker 는 코드만 따로 확인하지 못합니다(설치 안내 8단계의 새 worker.js 필요). 저장을 누르면 그때 확인합니다.'); return; }
        say(esc(err.message), 'bad');
      });
    });
    show();
    return { say: say, show: show };
  }

  C.ready.then(function () { settingsUI(); tokenUI(); refresh(); });
})();
