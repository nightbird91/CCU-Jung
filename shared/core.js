/* 편람 공통 엔진 (shared/core.js)
   전공심화(advanced/)·기관평가인증 보급용(accreditation/)·내부용(accreditation-internal/) 세 사이트가 함께 씁니다.
   여기를 고치면 세 사이트에 함께 반영되므로, 고친 뒤에는 세 사이트를 모두 열어 확인합니다([공통] 스레드에서 작업).
   - 각 사이트의 app.js 보다 먼저 읽습니다. window.HBCore 로 꺼내 씁니다.
   - 사이트마다 다른 점은 site.config.json(→ window.HB_SITE)과 HBCore.refs({...}) 설정값으로만 구분합니다. */
(function () {
  'use strict';
  var C = window.HBCore = {};

  /* ---------- 사이트 설정 (site.config.json) ----------
     사이트마다 한 장. 제목·데이터 폴더·GitHub 위치·켤 기능(도우미·AI 챗봇)을 적습니다.
     미리보기(한 파일)에서는 <script type="application/json" data-src="site.config.json"> 로 넣어 둔 것을 씁니다.
     window.ACC_ROOT 가 미리 정해져 있으면(미리보기) 그 값이 dataRoot 보다 우선합니다. */
  C.site = {};
  C.ready = (function () {
    var inl = document.querySelector('script[type="application/json"][data-src="site.config.json"]');
    var p = inl ? Promise.resolve(JSON.parse(inl.textContent)) :
      fetch('site.config.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
    return p.catch(function () { return {}; }).then(function (s) {
      s.features = s.features || {};
      if (window.ACC_ROOT != null) s.dataRoot = window.ACC_ROOT; else window.ACC_ROOT = s.dataRoot || '';
      C.site = s; return s;
    });
  })();
  C.feature = function (name) { return !!(C.site.features && C.site.features[name]); };

  /* ---------- 담당자 연락처 (site.config.json 의 contact) ----------
     contact: { org: 대학명, dept: 부서, phone: 전화, email: 메일(비우면 안 보임) }
     설정창 '담당자 연락처'와 '웹페이지'(제작 기관) 줄을 이 값으로 그립니다. 다른 대학은 이 값만 고치면 됩니다.
     사이트 설정에 contact 가 없고 dataRoot 가 있으면(내부용) 그 폴더의 site.config.json 연락처를 함께 씁니다.
     관리자 설정에서 고치면 GitHub 의 그 site.config.json 이 바뀌어 모든 이용자에게 반영됩니다(C.refs 안). */
  var PHONE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/></svg>';
  var MAIL_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>';
  C.contactShared = false;   // true: 다른 사이트(dataRoot)의 연락처를 함께 씀
  C.contact = C.ready.then(function (s) {
    if (s.contact) return s.contact;
    if (!s.dataRoot) return null;
    var inl = document.querySelector('script[type="application/json"][data-src="' + s.dataRoot + 'site.config.json"]');
    var p = inl ? Promise.resolve(JSON.parse(inl.textContent)) :
      fetch(s.dataRoot + 'site.config.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
    return p.then(function (o) { C.contactShared = !!o.contact; return o.contact || null; }, function () { return null; });
  }).then(function (ct) { if (ct) C.applyContact(ct); return ct; });
  C.applyContact = function (ct) {
    C.site.contactNow = ct;
    var box = document.querySelector('.settings-contact');
    if (box) {
      var h = '<span>담당자 연락처</span>';
      if (ct.phone) h += '<a href="tel:' + esc(String(ct.phone).replace(/[^0-9+]/g, '')) + '">' + PHONE_SVG + esc(ct.phone) + '</a>';
      if (ct.email) h += '<a class="ct-mail" href="mailto:' + esc(ct.email) + '">' + MAIL_SVG + esc(ct.email) + '</a>';
      box.innerHTML = h; box.hidden = !ct.phone && !ct.email;
    }
    var mk = document.querySelector('.settings-maker b'), who = [ct.org, ct.dept].filter(Boolean).join(' ');
    if (mk && who) {
      Array.prototype.slice.call(mk.childNodes).forEach(function (n) { if (n.nodeName !== 'IMG') mk.removeChild(n); });
      mk.appendChild(document.createTextNode(who));
    }
  };

  /* ---------- 글자·표시 도우미 ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function caret() {
    return '<svg class="caret" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
  }
  function typeChip(t) { return '<span class="chip ' + esc(t) + '">' + esc(t) + '</span>'; }
  function setTab(name) {
    document.querySelectorAll('.tabbar a').forEach(function (a) {
      a.classList.toggle('on', a.getAttribute('data-tab') === name);
      if (a.getAttribute('data-tab') === name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }

  /* ---------- 암호화 도우미 (참고자료·내부용 담당자 명단이 함께 씀) ----------
     비밀번호 → PBKDF2(SHA-256) 키 → AES-GCM */
  var enc = new TextEncoder(), dec = new TextDecoder();
  function b64(buf) {
    var b = new Uint8Array(buf), s = '';
    for (var i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function unb64(s) { var bin = atob(s), b = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return b; }
  function rand(n) { return crypto.getRandomValues(new Uint8Array(n)); }
  function deriveKey(pw, kdf) {
    return crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveKey']).then(function (base) {
      return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: unb64(kdf.salt), iterations: kdf.iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    });
  }
  function aesEnc(key, data) { var iv = rand(12); return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, data).then(function (ct) { return { iv: b64(iv), ct: ct }; }); }
  function aesDec(key, iv, data) { return crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, key, data); }
  function fmtSize(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(n / 1024)) + 'KB'; }

  /* ---------- 설정 창 (오른쪽 위 톱니바퀴) ---------- */
  var $sBtn = document.getElementById('settingsBtn');
  var $sPanel = document.getElementById('settingsPanel');
  function setSettings(open) { $sPanel.hidden = !open; $sBtn.setAttribute('aria-expanded', open ? 'true' : 'false'); }
  $sBtn.addEventListener('click', function (e) { e.stopPropagation(); setSettings($sPanel.hidden); });
  document.addEventListener('click', function (e) { if (!$sPanel.hidden && !$sPanel.contains(e.target)) setSettings(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setSettings(false); });

  /* 이용 시 유의사항 상자(#noticeBox, 보급용 두 사이트에만 있음): 지금 고른 기준 편람 이름을 보여 줌 */
  function showCurHb() {
    var el = document.querySelector('[data-hb-cur]'), sel = document.getElementById('hbSelect');
    if (el && sel && sel.selectedIndex >= 0) el.textContent = sel.options[sel.selectedIndex].text;
  }
  if (document.querySelector('[data-hb-cur]')) {
    $sBtn.addEventListener('click', showCurHb);
    var $hbSel = document.getElementById('hbSelect');
    if ($hbSel) { $hbSel.addEventListener('change', showCurHb); new MutationObserver(showCurHb).observe($hbSel, { childList: true }); }
  }

  function makeZoomable(scroller, ctl, base, apply, topOf) {
    var ZMIN = 1, ZMAX = 4, z = 1, out = ctl.querySelector('output');
    function show() {
      out.textContent = Math.round(z * 100) + '%';
      ctl.querySelector('[data-zoom="-"]').disabled = z <= ZMIN;
      ctl.querySelector('[data-zoom="+"]').disabled = z >= ZMAX;
    }
    function set(nz, fx, fy) {
      nz = Math.max(ZMIN, Math.min(ZMAX, Math.round(nz * 100) / 100));
      if (nz === z) return;
      var r = nz / z, rect = scroller.getBoundingClientRect();
      if (fx == null) { fx = rect.width / 2; fy = rect.height / 2; }
      var top0 = topOf ? topOf() : 0, cx = scroller.scrollLeft + fx, cy = scroller.scrollTop + fy;
      z = nz; apply(z);
      scroller.scrollLeft = cx * r - fx;
      scroller.scrollTop = (cy > top0 ? top0 + (cy - top0) * r : cy) - fy;
      show();
    }
    ctl.querySelectorAll('[data-zoom]').forEach(function (btn) {
      btn.addEventListener('click', function () { set(z * (btn.getAttribute('data-zoom') === '+' ? 1.25 : 0.8)); });
    });
    var d0 = 0, z0 = 1, lastTap = 0;
    function dist(t) { var dx = t[0].clientX - t[1].clientX, dy = t[0].clientY - t[1].clientY; return Math.sqrt(dx * dx + dy * dy); }
    scroller.addEventListener('touchstart', function (e) {
      if (e.touches.length === 2) { d0 = dist(e.touches); z0 = z; }
      else if (e.touches.length === 1 && !e.target.closest('a, button')) {
        var now = Date.now();
        if (now - lastTap < 300) {   // 두 번 탭: 2배 ↔ 기본
          var r = scroller.getBoundingClientRect(), t = e.touches[0];
          set(z > base() + 0.01 ? base() : base() * 2, t.clientX - r.left, t.clientY - r.top);
          lastTap = 0; e.preventDefault();
        } else lastTap = now;
      }
    }, { passive: false });
    scroller.addEventListener('touchmove', function (e) {
      if (e.touches.length !== 2 || !d0) return;
      e.preventDefault();
      var r = scroller.getBoundingClientRect(), t = e.touches;
      set(z0 * dist(t) / d0, (t[0].clientX + t[1].clientX) / 2 - r.left, (t[0].clientY + t[1].clientY) / 2 - r.top);
    }, { passive: false });
    scroller.addEventListener('touchend', function (e) { if (e.touches.length < 2) d0 = 0; });
    scroller.addEventListener('wheel', function (e) {
      if (!e.ctrlKey) return;
      e.preventDefault();
      var r = scroller.getBoundingClientRect();
      set(z * Math.exp(-e.deltaY / 300), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
    return { reset: function () { z = base(); apply(z); show(); } };
  }

  /* ---------- 공용 팝업 (용어의 정의·판정 기준·작성양식 등) ---------- */
  var $info = null, infoLast = null, infoZoom = null;
  function closeInfo() { if (!$info || $info.hidden) return; $info.hidden = true; document.body.classList.remove('modal-open'); if (infoLast) infoLast.focus(); }
  function openInfo(title, sub, html, wide) {
    if (!$info) {
      $info = document.createElement('div');
      $info.className = 'modal'; $info.id = 'infoModal'; $info.hidden = true;
      $info.setAttribute('role', 'dialog'); $info.setAttribute('aria-modal', 'true'); $info.setAttribute('aria-labelledby', 'infoTitle');
      $info.innerHTML = '<div class="modal-box modal-sm"><div class="modal-head"><b id="infoTitle"></b><button type="button" class="modal-close" aria-label="닫기"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
        '<div class="modal-text"><div class="zoom-in"></div></div>' +
        '<div class="zoom-ctl" role="group" aria-label="확대·축소"><button type="button" data-zoom="-" aria-label="축소"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M5 12h14"/></svg></button><output aria-live="polite">100%</output><button type="button" data-zoom="+" aria-label="확대"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></button></div></div>';
      var $zin = $info.querySelector('.zoom-in');
      infoZoom = makeZoomable($info.querySelector('.modal-text'), $info.querySelector('.zoom-ctl'),
        function () { return 1; }, function (z) { $zin.style.zoom = z; });
      document.body.appendChild($info);
      $info.addEventListener('click', function (e) { if (e.target === $info || e.target.closest('.modal-close')) closeInfo(); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeInfo(); });
      window.addEventListener('hashchange', closeInfo);
    }
    infoLast = document.activeElement;
    $info.querySelector('#infoTitle').innerHTML = esc(title) + (sub ? ' <small>' + esc(sub) + '</small>' : '');
    $info.querySelector('.zoom-in').innerHTML = html;
    infoZoom.reset(); $info.querySelector('.modal-text').scrollTop = 0;
    $info.querySelector('.modal-box').classList.toggle('modal-wide', !!wide);
    $info.hidden = false; document.body.classList.add('modal-open');
    $info.querySelector('.modal-close').focus();
  }

  /* 팝업이 열려 있으면 Tab 키 포커스를 팝업 안에서만 돌게 함 */
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Tab') return;
    var m = document.querySelector('.modal:not([hidden])');
    if (!m) return;
    var f = Array.prototype.filter.call(m.querySelectorAll('a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])'), function (el) { return el.offsetParent !== null; });
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (!m.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  /* 화면 바탕: 자동(기기 설정) · 흰 바탕 · 검은 바탕 (localStorage jsh-theme) */
  function applyTheme(t) {
    if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
    else document.documentElement.removeAttribute('data-theme');
    document.querySelectorAll('[data-theme-set]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-theme-set') === (t || 'auto') ? 'true' : 'false'); });
    var cur = document.getElementById('themeCur'); if (cur) cur.textContent = { light: '흰 바탕', dark: '검은 바탕' }[t] || '자동';
  }
  (function () {
    var t = 'auto'; try { t = localStorage.getItem('jsh-theme') || 'auto'; } catch (e) {}
    applyTheme(t);
    document.querySelectorAll('[data-theme-set]').forEach(function (b) {
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        var v = b.getAttribute('data-theme-set');
        try { localStorage.setItem('jsh-theme', v); } catch (er) {}
        applyTheme(v);
      });
    });
  })();


  C.esc = esc; C.caret = caret; C.typeChip = typeChip; C.setTab = setTab;
  C.enc = enc; C.dec = dec; C.b64 = b64; C.unb64 = unb64; C.rand = rand; C.deriveKey = deriveKey; C.aesEnc = aesEnc; C.aesDec = aesDec; C.fmtSize = fmtSize;
  C.setSettings = setSettings; C.makeZoomable = makeZoomable; C.openInfo = openInfo; C.closeInfo = closeInfo; C.applyTheme = applyTheme;

  /* ---------- 참고자료 화면(#/refs)과 관리자 설정 ----------
     cfg: { app: 본문 요소, setTitle }. 저장소 폴더·데이터 폴더·사이트 주소는 site.config.json 의 github·dataRoot·siteUrl
     돌려주는 값: { viewRefs } */
  C.refs = function (cfg) {
    var $app = cfg.app, setTitle = cfg.setTitle;
    /* ---------- 참고자료 (비밀번호로 암호화된 파일) ----------
       파일은 AES-GCM 으로 암호화해 refs/*.bin 으로 올리고, 목록은 data/refs.json.
       비밀번호 → PBKDF2(SHA-256) 키. 서버가 없으므로 관리자 작업은 GitHub API(관리자 토큰)로 직접 커밋. */
    // 저장소 위치·데이터 폴더·사이트 주소는 site.config.json 에서 (화면은 설정을 읽은 뒤에 그려짐)
    var GH_REPO = 'nightbird91/CCU-Jung', GH_BASE = '', GH_BRANCH = 'main', ROOT = '', SITE_URL = '';
    C.ready.then(function (s) {
      var g = s.github || {};
      GH_REPO = g.repo || GH_REPO; GH_BASE = g.base || ''; GH_BRANCH = g.branch || GH_BRANCH;
      ROOT = s.dataRoot || ''; SITE_URL = s.siteUrl || location.href.split('#')[0];
    });
    var REFS = null, REFKEY = null, REF_OK = 'jsh-refs-ok', refLockOpen = false;
    function checkKey(key, refs) {
      return aesDec(key, refs.check.iv, unb64(refs.check.ct)).then(function (p) { if (dec.decode(p) !== REF_OK) throw new Error('bad'); return key; });
    }
    function loadRefs(fresh) {
      if (REFS && !fresh) return Promise.resolve(REFS);
      var inl = document.querySelector('script[type="application/json"][data-src="data/refs.json"]');
      var p = inl ? Promise.resolve(JSON.parse(inl.textContent)) : fetch(ROOT + 'data/refs.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
      return p.then(function (j) { REFS = j; return j; });
    }
    function unlock(pw) {
      return loadRefs().then(function (refs) {
        if (!refs.check) throw new Error('관리자가 아직 비밀번호를 설정하지 않았습니다.');
        return deriveKey(pw, refs.kdf).then(function (k) { return checkKey(k, refs); }).catch(function (e) {
          if (e && e.message === '관리자가 아직 비밀번호를 설정하지 않았습니다.') throw e;
          throw new Error('비밀번호가 맞지 않습니다.');
        });
      }).then(function (k) { REFKEY = k; syncLock(); return k; });
    }
    function syncLock() {
      var on = !!REFKEY;
      var st = document.getElementById('lockState');
      st.innerHTML = on ? '<b class="lk on">다운로드 가능</b><small>이 창을 닫으면 다시 잠깁니다</small>' : '<b class="lk">잠김</b><small>비밀번호를 넣으면 참고자료를 내려받을 수 있습니다</small>';
      document.getElementById('lockForm').hidden = on;
      document.getElementById('lockOff').hidden = !on;
      if (location.hash.indexOf('#/refs') === 0) viewRefs();
    }
    function msg(id, t, bad) { var m = document.getElementById(id); m.textContent = t || ''; m.classList.toggle('bad', !!bad); }

    document.getElementById('lockForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var $pw = document.getElementById('lockPw');
      if (!$pw.value) { msg('lockMsg', '비밀번호를 입력해 주세요.', true); return; }
      msg('lockMsg', '확인 중…');
      unlock($pw.value).then(function () { $pw.value = ''; msg('lockMsg', ''); }, function (err) { msg('lockMsg', err.message, true); $pw.select(); });
    });
    document.getElementById('lockOff').addEventListener('click', function () { REFKEY = null; refLockOpen = false; syncLock(); msg('lockMsg', '다시 잠갔습니다.'); });

    /* 관리자: GitHub 토큰 (이 기기 localStorage 에만) */
    function ghToken() { try { return localStorage.getItem('jsh-gh-token') || ''; } catch (e) { return ''; } }
    function gh(method, path, body, raw) {
      var t = ghToken();
      if (!t) return Promise.reject(new Error('관리자 설정에서 GitHub 토큰을 먼저 저장해 주세요.'));
      var url = 'https://api.github.com/repos/' + GH_REPO + '/contents/' + (path.charAt(0) === '/' ? path.slice(1) : GH_BASE + path) + (method === 'GET' ? '?ref=' + GH_BRANCH + '&t=' + Date.now() : '');
      return fetch(url, {
        method: method, cache: 'no-store',
        headers: { Authorization: 'Bearer ' + t, Accept: raw ? 'application/vnd.github.raw' : 'application/vnd.github+json' },
        body: body ? JSON.stringify(body) : undefined
      }).catch(function (e) {
        throw new Error('GitHub에 연결하지 못했습니다. 실제 사이트(nightbird91.github.io)에서 다시 시도해 주세요. (' + (e && e.message ? e.message : '네트워크 오류') + ')');
      }).then(function (r) {
        if (r.status === 404 && method === 'GET') return null;
        if (r.status === 401) throw new Error('GitHub가 이 토큰을 받아들이지 않았습니다. 토큰이 잘못 복사되었거나 만료·삭제되었을 수 있습니다. 새로 만들어 붙여 넣어 주세요.');
        if (r.status === 403) throw new Error('GitHub 토큰 권한이 없습니다. 토큰 설정에서 저장소 CCU-Jung 를 고르고 Contents 를 Read and write 로 주었는지 확인해 주세요.');
        if (!r.ok) throw new Error('GitHub 오류 (' + r.status + ')');
        return raw ? r.arrayBuffer() : r.json();
      });
    }
    function ghPut(path, bytes, message) {
      return gh('GET', path).then(function (cur) {
        return gh('PUT', path, { message: message, content: b64(bytes), branch: GH_BRANCH, sha: cur ? cur.sha : undefined });
      });
    }
    function ghDel(path, message) {
      return gh('GET', path).then(function (cur) { if (cur) return gh('DELETE', path, { message: message, sha: cur.sha, branch: GH_BRANCH }); });
    }
    function ghRefs() { return gh('GET', 'data/refs.json', null, true).then(function (b) { return b ? JSON.parse(dec.decode(b)) : { kdf: null, check: null, files: [] }; }); }
    function saveRefs(refs, message) { return ghPut('data/refs.json', enc.encode(JSON.stringify(refs, null, 2) + '\n'), message).then(function () { REFS = refs; return refs; }); }
    function refId() { return 'r' + Date.now().toString(36) + Array.prototype.map.call(rand(3), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }

    var $tok = document.getElementById('ghToken');
    function syncAdmin() {
      $tok.value = ghToken() ? '••••••••••••' : '';
      var $ts = document.getElementById('tokState');
      $ts.textContent = ghToken() ? '저장됨' : '없음'; $ts.classList.toggle('on', !!ghToken());
      var has = REFS && REFS.check;
      document.getElementById('pwForm').hidden = !ghToken();   // 토큰이 없는 기기에는 비밀번호 변경 칸을 숨김
      document.getElementById('pwOldRow').hidden = !has;
      document.getElementById('pwTitle').textContent = has ? '다운로드 비밀번호 변경' : '다운로드 비밀번호 설정';
    }
    syncAdmin();
    document.getElementById('adminBox').addEventListener('toggle', function () { if (this.open) loadRefs().then(syncAdmin, syncAdmin); });
    $tok.addEventListener('focus', function () { if (/^•+$/.test($tok.value)) $tok.value = ''; });
    function tokMsg(t, kind) { var m = document.getElementById('tokMsg'); m.textContent = t || ''; m.className = 'tok-msg' + (kind ? ' ' + kind : ''); if (t && m.scrollIntoView) m.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    document.getElementById('ghSave').addEventListener('click', function () {
      var btn = this, v = $tok.value.replace(/[^\x21-\x7e]/g, '');
      if (!v) { tokMsg(ghToken() ? '이미 토큰이 저장되어 있습니다. 바꾸려면 새 토큰을 붙여 넣고 다시 누르세요.' : '토큰을 붙여 넣은 뒤 눌러 주세요.', ghToken() ? 'ok' : 'bad'); return; }
      try { localStorage.setItem('jsh-gh-token', v); } catch (e) {}
      if (ghToken() !== v) { tokMsg('✕ 이 브라우저에서는 토큰을 저장할 수 없습니다(사생활 보호 모드나 미리보기 화면). 실제 사이트 ' + SITE_URL + ' 를 일반 창으로 열어 다시 저장해 주세요.', 'bad'); return; }
      btn.disabled = true; btn.textContent = '확인 중…'; tokMsg('GitHub에 토큰을 확인하고 있습니다…');
      /* 저장소 쓰기 권한까지 확인: 토큰으로 저장소 정보를 읽어 permissions.push 를 봄 */
      fetch('https://api.github.com/repos/' + GH_REPO, { cache: 'no-store', headers: { Authorization: 'Bearer ' + v, Accept: 'application/vnd.github+json' } }).catch(function (e) {
        throw new Error('GitHub에 연결하지 못했습니다. 실제 사이트(nightbird91.github.io)에서 다시 시도해 주세요. (' + (e && e.message ? e.message : '네트워크 오류') + ')');
      }).then(function (r) {
        if (r.status === 401) throw new Error('GitHub가 이 토큰을 받아들이지 않았습니다. 토큰이 잘못 복사되었거나 만료·삭제되었을 수 있습니다. 새로 만들어 붙여 넣어 주세요.');
        if (!r.ok) throw new Error('GitHub 오류 (' + r.status + ')');
        return r.json();
      }).then(function (repo) {
        if (!repo.permissions || !repo.permissions.push) throw new Error('토큰은 맞지만 저장소에 쓸 권한이 없습니다. 토큰 설정의 Repository access 에서 ‘Only select repositories → CCU-Jung’을 고르고, Permissions 의 Contents 를 ‘Read and write’로 바꿔 주세요.');
        return gh('GET', 'data/refs.json');
      }).then(function () {
        syncAdmin(); tokMsg('✓ 토큰이 저장되었습니다. 이 기기에서 관리자 기능을 쓸 수 있습니다.', 'ok');
        if (location.hash.indexOf('#/refs') === 0) viewRefs();
      }, function (err) {
        try { localStorage.removeItem('jsh-gh-token'); } catch (e) {}
        syncAdmin(); tokMsg('✕ 저장하지 못했습니다. ' + err.message, 'bad');
      }).then(function () { btn.disabled = false; btn.textContent = '토큰 저장'; });
    });
    document.getElementById('ghClear').addEventListener('click', function () {
      try { localStorage.removeItem('jsh-gh-token'); } catch (e) {}
      syncAdmin(); tokMsg('이 기기에서 토큰을 지웠습니다.', 'ok');
      if (location.hash.indexOf('#/refs') === 0) viewRefs();
    });
    var busy = false;
    document.getElementById('pwForm').addEventListener('submit', function (e) {
      e.preventDefault();
      if (busy) return;
      var oldPw = document.getElementById('pwOld').value, nw = document.getElementById('pwNew').value, nw2 = document.getElementById('pwNew2').value;
      if (nw.length < 6) { msg('adminMsg', '새 비밀번호는 6자 이상으로 정해 주세요.', true); return; }
      if (nw !== nw2) { msg('adminMsg', '새 비밀번호 확인이 일치하지 않습니다.', true); return; }
      busy = true; msg('adminMsg', '저장소의 최신 목록을 불러오는 중…');
      var refs, oldKey = null, newKey, kdf = { salt: b64(rand(16)), iter: 250000 }, oldFiles;
      ghRefs().then(function (r) {
        refs = r; oldFiles = refs.files.slice();
        if (!refs.check) return null;
        if (!oldPw) throw new Error('현재 비밀번호를 입력해 주세요.');
        return deriveKey(oldPw, refs.kdf).then(function (k) { return checkKey(k, refs); }).catch(function () { throw new Error('현재 비밀번호가 맞지 않습니다.'); });
      }).then(function (k) {
        oldKey = k;
        return deriveKey(nw, kdf);
      }).then(function (k) {
        newKey = k;
        return aesEnc(newKey, enc.encode(REF_OK));
      }).then(function (chk) {
        var next = { kdf: kdf, check: { iv: chk.iv, ct: b64(chk.ct) }, files: [] };
        // 새 키로 다시 암호화해 새 경로에 올린 뒤 목록을 바꾸고, 마지막에 옛 파일을 지운다 (중간에 끊겨도 옛 상태가 유지됨)
        var chain = Promise.resolve();
        oldFiles.forEach(function (f, i) {
          chain = chain.then(function () {
            msg('adminMsg', '자료 다시 암호화 중… (' + (i + 1) + '/' + oldFiles.length + ')');
            return gh('GET', f.path, null, true);
          }).then(function (buf) {
            if (!buf) return;
            return aesDec(oldKey, f.iv, buf).then(function (plain) { return aesEnc(newKey, plain); }).then(function (c) {
              var nf = Object.assign({}, f, { iv: c.iv, path: 'refs/' + refId() + '.bin' });
              return ghPut(nf.path, new Uint8Array(c.ct), '참고자료: 비밀번호 변경에 따른 재암호화').then(function () { next.files.push(nf); });
            });
          });
        });
        return chain.then(function () { msg('adminMsg', '목록 저장 중…'); return saveRefs(next, refs.check ? '참고자료: 다운로드 비밀번호 변경' : '참고자료: 다운로드 비밀번호 설정'); });
      }).then(function () {
        return oldFiles.reduce(function (p, f) { return p.then(function () { return ghDel(f.path, '참고자료: 옛 암호화 파일 정리'); }); }, Promise.resolve());
      }).then(function () {
        REFKEY = newKey; syncLock(); syncAdmin();
        ['pwOld', 'pwNew', 'pwNew2'].forEach(function (id) { document.getElementById(id).value = ''; });
        msg('adminMsg', '비밀번호를 저장했습니다. 사이트 반영까지 1~2분 걸립니다.');
      }).catch(function (err) { msg('adminMsg', err.message || '저장하지 못했습니다.', true); })
        .then(function () { busy = false; });
    });

    /* 관리자: 담당자 연락처 고치기 → GitHub 의 site.config.json(GH_BASE 폴더) contact 를 바꿔 커밋 */
    (function () {
      var $pf = document.getElementById('pwForm');
      if (!$pf || document.getElementById('ctForm')) return;
      var f = document.createElement('form');
      f.className = 'admin-pw admin-contact'; f.id = 'ctForm'; f.setAttribute('autocomplete', 'off'); f.hidden = true;
      function row(id, label, hint, type, ph) {
        return '<label class="admin-field"><span>' + label + (hint ? ' <small>' + hint + '</small>' : '') + '</span>' +
          '<input type="' + type + '" id="' + id + '" class="lock-input" maxlength="60" spellcheck="false" placeholder="' + ph + '"></label>';
      }
      f.innerHTML = '<b>담당자 연락처</b>' +
        '<p class="admin-help" id="ctHelp">저장하면 이 편람을 여는 모든 이용자에게 반영됩니다(1~2분).</p>' +
        row('ctOrg', '대학명', '', 'text', '예: ○○대학교') +
        row('ctDept', '부서', '', 'text', '예: 교수학습지원실') +
        row('ctPhone', '전화번호', '', 'tel', '예: 043-000-0000') +
        row('ctEmail', '메일', '비워 두면 표시하지 않음', 'email', '예: office@example.ac.kr') +
        '<button type="submit" class="lock-btn">연락처 저장</button>' +
        '<p class="lock-msg" id="ctMsg" role="status" aria-live="polite"></p>';
      $pf.parentNode.insertBefore(f, $pf.nextSibling);
      var keys = ['org', 'dept', 'phone', 'email'], ids = ['ctOrg', 'ctDept', 'ctPhone', 'ctEmail'], saving = false;
      function fill() {
        if (saving) return;
        var ct = C.site.contactNow || {};
        ids.forEach(function (id, i) { document.getElementById(id).value = ct[keys[i]] || ''; });
        if (C.contactShared) document.getElementById('ctHelp').textContent = '보급용 편람의 연락처를 함께 씁니다. 저장하면 보급용·내부용을 여는 모든 이용자에게 반영됩니다(1~2분).';
      }
      function sync() { f.hidden = !ghToken(); fill(); }
      C.contact.then(sync, sync);
      document.getElementById('adminBox').addEventListener('toggle', function () { if (this.open) sync(); });
      document.getElementById('ghSave').addEventListener('click', function () { setTimeout(sync, 1500); });
      document.getElementById('ghClear').addEventListener('click', sync);
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        if (saving) return;
        var ct = {};
        ids.forEach(function (id, i) { ct[keys[i]] = document.getElementById(id).value.replace(/\s+/g, ' ').trim(); });
        if (!ct.org) { msg('ctMsg', '대학명을 적어 주세요.', true); return; }
        if (!ct.phone && !ct.email) { msg('ctMsg', '전화번호나 메일 중 하나는 적어 주세요.', true); return; }
        if (ct.phone && !/^[0-9+()\- ]{7,20}$/.test(ct.phone)) { msg('ctMsg', '전화번호는 숫자와 - 로만 적어 주세요. (예: 043-000-0000)', true); return; }
        if (ct.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ct.email)) { msg('ctMsg', '메일 주소 형식이 맞지 않습니다.', true); return; }
        saving = true; msg('ctMsg', '저장소의 설정 파일을 불러오는 중…');
        // 연락처를 저장할 설정 파일: 다른 사이트 연락처를 함께 쓰면 그 사이트(GH_BASE), 아니면 이 사이트 폴더(github.siteBase, 없으면 GH_BASE)
        var cfPath = '/' + ((C.contactShared ? '' : (C.site.github || {}).siteBase) || GH_BASE) + 'site.config.json';
        gh('GET', cfPath, null, true).then(function (b) {
          if (!b) throw new Error('저장소에서 ' + cfPath.slice(1) + ' 을 찾지 못했습니다.');
          var conf = JSON.parse(dec.decode(b));
          conf.contact = ct;
          msg('ctMsg', '저장 중…');
          return ghPut(cfPath, enc.encode(JSON.stringify(conf, null, 2) + '\n'), '설정: 담당자 연락처 변경');
        }).then(function () {
          C.applyContact(ct);
          msg('ctMsg', '연락처를 저장했습니다. 모든 이용자에게 반영되기까지 1~2분 걸립니다.');
        }).catch(function (err) { msg('ctMsg', err.message || '저장하지 못했습니다.', true); })
          .then(function () { saving = false; });
      });
    })();

    syncLock();

    /* 참고자료 화면 */
    function viewRefs() {
      setTitle('참고자료', '비밀번호를 넣어야 내려받을 수 있습니다');
      setTab('');
      if (!REFS) { $app.innerHTML = '<div class="state" role="status"><span class="spinner"></span><b>참고자료 목록을 불러오는 중입니다</b></div>'; }
      loadRefs().then(renderRefs, function () { $app.innerHTML = '<p class="empty">참고자료 목록을 불러오지 못했습니다.</p>'; });
    }
    function renderRefs(refs) {
      if (location.hash.indexOf('#/refs') !== 0) return;
      var admin = !!ghToken(), h = '';
      if (admin) {
        h += '<section class="card ref-admin"><b>관리자 · 자료 추가</b>' +
          (refs.check ? (REFKEY ? '<p class="muted">파일은 현재 비밀번호로 암호화되어 올라갑니다. 한 파일 20MB까지.</p><label class="ref-pick"><input type="file" multiple data-add><span>파일 선택</span></label>' : '<p class="muted">자료의 \'잠김\'을 눌러 비밀번호를 입력해 잠금을 풀면 자료를 추가할 수 있습니다.</p>')
            : '<p class="muted">설정 → 관리자 설정에서 다운로드 비밀번호를 먼저 정해 주세요.</p>') +
          '<p class="lock-msg" data-admin-msg role="status" aria-live="polite"></p></section>';
      }
      var showLock = !refs.check || REFKEY || refLockOpen;   // 잠긴 상태의 비밀번호 칸은 평소 숨기고, 자료의 '잠김'을 누르면 표시
      if (showLock) {
        h += '<section class="card ref-lock' + (REFKEY ? ' on' : '') + '">';
        if (!refs.check) h += '<b>아직 열 수 없습니다</b><p class="muted">관리자가 다운로드 비밀번호를 설정하면 내려받을 수 있습니다.</p>';
        else if (REFKEY) h += '<b>다운로드 가능</b><p class="muted">이 창을 닫으면 다시 잠깁니다.</p><button type="button" class="lock-link" data-relock>다시 잠그기</button>';
        else h += '<b>잠김</b><p class="muted">다운로드 비밀번호를 입력해 주세요. 비밀번호는 담당자에게 문의해 주세요.</p><form class="lock-form" data-unlock autocomplete="off"><input type="password" class="lock-input" placeholder="다운로드 비밀번호" aria-label="다운로드 비밀번호"><button type="submit" class="lock-btn">확인</button></form><p class="lock-msg" role="status" aria-live="polite"></p>';
        h += '</section>';
      }
      h += '<h3 class="section-title">자료 목록 <span class="muted">' + refs.files.length + '개</span></h3>';
      if (!refs.files.length) h += '<p class="empty">등록된 참고자료가 없습니다.</p>';
      else {
        if (admin && refs.files.length > 1) h += '<div class="ref-order" data-order-bar hidden><span>순서가 바뀌었습니다</span><button type="button" class="lock-btn sm" data-order-save>순서 저장</button><button type="button" class="lock-btn ghost sm" data-order-cancel>취소</button></div>';
        h += '<ul class="ref-list' + (admin ? ' sortable' : '') + '">';
        refs.files.forEach(function (f, i) {
          h += '<li class="card ref-item" data-i="' + i + '">' + (admin && refs.files.length > 1 ? '<button type="button" class="ref-grip" data-grip aria-label="' + esc(f.name) + ' 순서 옮기기. 끌어서 옮기거나 위·아래 화살표 키" title="끌어서 순서 바꾸기"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg></button>' : '') + '<svg class="ref-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/></svg>' +
            '<div class="ref-t"><b>' + esc(f.name) + '</b><small>' + fmtSize(f.size) + (f.date ? ' · ' + esc(f.date) : '') + '</small></div>' +
            '<button type="button" class="ref-dl' + (REFKEY ? '' : ' locked') + '" data-dl="' + i + '"' + (REFKEY ? '' : ' aria-label="' + esc(f.name) + ' 잠김, 눌러서 비밀번호 입력"') + '><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (REFKEY ? '<path d="M12 4v12M7 11l5 5 5-5M5 20h14"/>' : '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>') + '</svg>' + (REFKEY ? '받기' : '잠김') + '</button>' +
            (admin ? '<button type="button" class="ref-del" data-del="' + i + '" aria-label="' + esc(f.name) + ' 삭제">삭제</button>' : '') + '</li>';
        });
        h += '</ul>';
      }
      $app.innerHTML = h;

      var f = $app.querySelector('[data-unlock]');
      if (f) f.addEventListener('submit', function (e) {
        e.preventDefault();
        var inp = f.querySelector('input'), m = $app.querySelector('.ref-lock .lock-msg');
        if (!inp.value) { m.textContent = '비밀번호를 입력해 주세요.'; m.classList.add('bad'); return; }
        m.textContent = '확인 중…'; m.classList.remove('bad');
        unlock(inp.value).catch(function (err) { m.textContent = err.message; m.classList.add('bad'); inp.select(); });
      });
      var rl = $app.querySelector('[data-relock]');
      if (rl) rl.addEventListener('click', function () { REFKEY = null; refLockOpen = false; syncLock(); });
      $app.querySelectorAll('[data-dl]').forEach(function (b) {
        b.addEventListener('click', function () {
          if (!REFKEY) {
            refLockOpen = true; renderRefs(refs);
            var i = $app.querySelector('[data-unlock] input');
            if (i) { i.scrollIntoView({ block: 'center' }); i.focus(); }
            return;
          }
          var file = refs.files[+b.getAttribute('data-dl')], label = b.innerHTML;
          b.disabled = true; b.textContent = '받는 중…';
          fetch(ROOT + file.path + '?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
            .then(function (buf) { return aesDec(REFKEY, file.iv, buf); })
            .then(function (plain) {
              var url = URL.createObjectURL(new Blob([plain], { type: file.type || 'application/octet-stream' }));
              var a = document.createElement('a'); a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
              setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
            })
            .catch(function () { alertMsg('파일을 받지 못했습니다. 잠시 후 다시 시도해 주세요.'); })
            .then(function () { b.disabled = false; b.innerHTML = label; });
        });
      });
      function alertMsg(t) { var m = $app.querySelector('[data-admin-msg]') || $app.querySelector('.ref-lock .lock-msg'); if (m) { m.textContent = t; m.classList.add('bad'); } }
      function adminMsg(t, bad) { var m = $app.querySelector('[data-admin-msg]'); if (m) { m.textContent = t; m.classList.toggle('bad', !!bad); } }
      var add = $app.querySelector('[data-add]');
      if (add) add.addEventListener('change', function () {
        var files = Array.prototype.slice.call(add.files);
        if (!files.length) return;
        var big = files.filter(function (x) { return x.size > 20 * 1048576; });
        if (big.length) { adminMsg(big[0].name + ' 은(는) 20MB를 넘어 올릴 수 없습니다.', true); add.value = ''; return; }
        var added = [];
        var chain = files.reduce(function (p, file, i) {
          return p.then(function () {
            adminMsg('암호화해 올리는 중… ' + file.name + ' (' + (i + 1) + '/' + files.length + ')');
            return file.arrayBuffer();
          }).then(function (buf) { return aesEnc(REFKEY, buf); }).then(function (c) {
            var meta = { id: refId(), name: file.name, size: file.size, type: file.type || '', date: new Date().toISOString().slice(0, 10), iv: c.iv };
            meta.path = 'refs/' + meta.id + '.bin';
            return ghPut(meta.path, new Uint8Array(c.ct), '참고자료 추가: ' + file.name).then(function () { added.push(meta); });
          });
        }, Promise.resolve());
        chain.then(function () { return ghRefs(); }).then(function (latest) {
          latest.files = latest.files.concat(added);
          return saveRefs(latest, '참고자료 목록 갱신 (' + added.length + '개 추가)');
        }).then(function () { renderRefs(REFS); adminMsg(added.length + '개 자료를 올렸습니다. 사이트 반영까지 1~2분 걸립니다.'); },
          function (err) { adminMsg(err.message || '올리지 못했습니다.', true); });
      });
      // 관리자: 손잡이를 끌어 자료 순서 바꾸기 (마우스·터치 공통 pointer 이벤트, 키보드는 위/아래 화살표)
      var $list = $app.querySelector('.ref-list.sortable'), $bar = $app.querySelector('[data-order-bar]');
      function curOrder() { return Array.prototype.map.call($list.children, function (li) { return +li.getAttribute('data-i'); }); }
      function orderChanged() { var o = curOrder(); $bar.hidden = o.every(function (v, k) { return v === k; }); }
      if ($list && $bar) {
        $list.querySelectorAll('[data-grip]').forEach(function (g) {
          var li = g.closest('li');
          g.addEventListener('pointerdown', function (e) {
            if (e.button) return;
            e.preventDefault(); li.classList.add('dragging');   // 항목을 옮기면 포인터 캡처가 풀리므로 document 에서 받는다
            function move(ev) {
              var y = ev.clientY, sib = Array.prototype.filter.call($list.children, function (x) { return x !== li; });
              var before = null;
              for (var k = 0; k < sib.length; k++) { var r = sib[k].getBoundingClientRect(); if (y < r.top + r.height / 2) { before = sib[k]; break; } }
              if (before !== li.nextElementSibling || (!before && li !== $list.lastElementChild)) $list.insertBefore(li, before);
              if (y < 60) window.scrollBy(0, -12); else if (y > window.innerHeight - 60) window.scrollBy(0, 12);
            }
            function up() { li.classList.remove('dragging'); document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up); orderChanged(); }
            document.addEventListener('pointermove', move); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
          });
          g.addEventListener('keydown', function (e) {
            if (e.key === 'ArrowUp' && li.previousElementSibling) $list.insertBefore(li, li.previousElementSibling);
            else if (e.key === 'ArrowDown' && li.nextElementSibling) $list.insertBefore(li.nextElementSibling, li);
            else return;
            e.preventDefault(); g.focus(); orderChanged();
          });
        });
        $bar.querySelector('[data-order-cancel]').addEventListener('click', function () { renderRefs(refs); });
        $bar.querySelector('[data-order-save]').addEventListener('click', function () {
          var btn = this, paths = curOrder().map(function (k) { return refs.files[k].path; });
          btn.disabled = true; adminMsg('순서를 저장하는 중…');
          ghRefs().then(function (latest) {
            var rank = {}; paths.forEach(function (p, k) { rank[p] = k; });
            // 그사이 다른 기기에서 추가된 자료는 맨 뒤에 그대로 둔다
            latest.files.sort(function (a, b) { return (a.path in rank ? rank[a.path] : 1e9) - (b.path in rank ? rank[b.path] : 1e9); });
            return saveRefs(latest, '참고자료 순서 변경');
          }).then(function () { renderRefs(REFS); adminMsg('순서를 저장했습니다. 사이트 반영까지 1~2분 걸립니다.'); },
            function (err) { btn.disabled = false; adminMsg(err.message || '순서를 저장하지 못했습니다.', true); });
        });
      }
      $app.querySelectorAll('[data-del]').forEach(function (b) {
        b.addEventListener('click', function () {
          var file = refs.files[+b.getAttribute('data-del')];
          if (b.getAttribute('data-sure') !== '1') { b.setAttribute('data-sure', '1'); b.textContent = '정말 삭제'; b.classList.add('sure'); return; }
          b.disabled = true; adminMsg('삭제 중… ' + file.name);
          ghRefs().then(function (latest) {
            latest.files = latest.files.filter(function (x) { return x.path !== file.path; });
            return saveRefs(latest, '참고자료 삭제: ' + file.name);
          }).then(function () { return ghDel(file.path, '참고자료 파일 삭제: ' + file.name); })
            .then(function () { renderRefs(REFS); adminMsg(file.name + ' 을(를) 삭제했습니다.'); }, function (err) { b.disabled = false; adminMsg(err.message || '삭제하지 못했습니다.', true); });
        });
      });
    }
    return { viewRefs: viewRefs };
  };
})();
