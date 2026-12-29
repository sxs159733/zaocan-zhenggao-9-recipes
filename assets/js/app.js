/* ============================================================
   四季食养记 · 单主题互动食谱站  —  interaction layer
   ============================================================ */
(function () {
  'use strict';
  var S = window.SITE;
  if (!S) return;
  var R = S.recipes;
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var ico = function (n, cls) { return '<svg class="ico' + (cls ? ' ' + cls : '') + '"><use href="#i-' + n + '"/></svg>'; };
  var byNo = {};
  R.forEach(function (r) { byNo[r.no] = r; });
  var DAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  var KEY = 'ssy_' + S.id + '_';

  /* ---------- storage ---------- */
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(KEY + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
  };

  var state = {
    q: '', cat: '全部', favOnly: false,
    favs: (store.get('favs', []) || []).filter(function (n) { return byNo[n]; }),
    plan: (store.get('plan', [null, null, null, null, null, null, null]) || []).slice(0, 7),
    cart: (store.get('cart', []) || []).filter(function (n) { return byNo[n]; }),
    doneIng: store.get('ing', {}) || {},
    doneStep: store.get('stp', {}) || {},
    current: null, pickDay: -1, lb: 0, randomPick: null, rolling: false
  };
  while (state.plan.length < 7) state.plan.push(null);
  state.favs = state.favs.map(Number);
  state.cart = state.cart.map(Number);
  state.plan = state.plan.map(function (n) { return n == null ? null : (byNo[n] ? Number(n) : null); });

  var saveFavs = function () { store.set('favs', state.favs); };
  var savePlan = function () { store.set('plan', state.plan); };
  var saveCart = function () { store.set('cart', state.cart); };
  var hasFav = function (no) { return state.favs.indexOf(no) > -1; };

  /* ---------- toast ---------- */
  var toastTimer = null;
  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('on'); }, 2400);
  }

  /* ---------- media helper ---------- */
  function mediaHTML(r) {
    if (r.img) {
      return '<img src="' + esc(r.img) + '" alt="' + esc(r.name) + '" loading="lazy" decoding="async" />';
    }
    var hr = ((r.no * 53) % 300) - 150;
    return '<div class="ph" style="--hr:' + hr + 'deg"><b>' + esc(String(r.name).slice(0, 1)) + '</b><i>VOL.' + esc(S.id) + ' · No.' + pad(r.no) + '</i></div>';
  }

  /* ---------- hero ---------- */
  function renderHero() {
    var host = $('#heroArt');
    if (!host) return;
    var withImg = R.filter(function (r) { return !!r.img; });
    var p = withImg.slice(0, 3);
    var html = '';
    if (p[0]) {
      html += '<div class="ha-card ha-1' + (p[0].poster ? ' poster' : '') + '">' + mediaHTML(p[0]) + '</div>';
    } else {
      html += '<div class="ha-card ha-1"><div class="ph" style="--hr:0deg"><b>' + esc(String(S.themeName).slice(0, 1)) + '</b><i>VOL.' + esc(S.id) + '</i></div></div>';
    }
    if (p[1]) html += '<div class="ha-card ha-2' + (p[1].poster ? ' poster' : '') + '">' + mediaHTML(p[1]) + '</div>';
    if (p[2]) html += '<div class="ha-card ha-3' + (p[2].poster ? ' poster' : '') + '">' + mediaHTML(p[2]) + '</div>';
    html += '<div class="ha-badge b1">' + ico('spark') + esc(S.tagline) + '</div>';
    html += '<div class="ha-badge b2">' + ico('calendar') + esc(R.length) + ' 道做法</div>';
    if (p[0]) html += '<div class="ha-note"><b>' + esc(p[0].name) + '</b><span>' + esc(p[0].cat) + ' · ' + esc(p[0].serv) + '</span></div>';
    host.innerHTML = html;
  }

  /* ---------- ribbon ---------- */
  function renderRibbon() {
    var track = $('#ribbon');
    if (!track) return;
    var names = R.map(function (r) { return r.name; });
    var once = names.map(function (n) { return '<span>' + esc(n) + '</span>'; }).join('');
    track.innerHTML = once + once;
  }

  /* ---------- chips ---------- */
  function renderChips() {
    var host = $('#catChips');
    var counts = {};
    R.forEach(function (r) { counts[r.cat] = (counts[r.cat] || 0) + 1; });
    var cats = Object.keys(counts);
    var html = '<button class="chip' + (state.cat === '全部' ? ' active' : '') + '" data-cat="全部">全部<small>' + R.length + '</small></button>';
    cats.forEach(function (c) {
      html += '<button class="chip' + (state.cat === c ? ' active' : '') + '" data-cat="' + esc(c) + '">' + esc(c) + '<small>' + counts[c] + '</small></button>';
    });
    host.innerHTML = html;
  }

  /* ---------- filter + grid ---------- */
  function filtered() {
    var q = state.q.trim().toLowerCase();
    return R.filter(function (r) {
      if (state.cat !== '全部' && r.cat !== state.cat) return false;
      if (state.favOnly && !hasFav(r.no)) return false;
      if (q) {
        var hay = [r.name, r.cat, r.meta, r.serv, (r.tags || []).join(' ')]
          .concat((r.ing || []).map(function (i) { return i.n; }))
          .concat((r.steps || []).map(function (s) { return s.t + ' ' + s.d; }))
          .concat(r.tips || []).join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  function cardHTML(r, i) {
    return '<article class="card" data-open="' + r.no + '" style="animation-delay:' + Math.min(i * 45, 360) + 'ms">' +
      '<div class="c-media' + (r.poster ? ' is-poster' : '') + '">' +
        mediaHTML(r) +
        '<span class="c-tag">' + esc(r.cat) + '</span>' +
        '<span class="c-no">No.' + pad(r.no) + '</span>' +
        '<button class="fav' + (hasFav(r.no) ? ' on' : '') + '" data-fav="' + r.no + '" aria-label="收藏 ' + esc(r.name) + '" aria-pressed="' + (hasFav(r.no) ? 'true' : 'false') + '">' + ico('heart') + '</button>' +
      '</div>' +
      '<div class="c-body">' +
        '<h3>' + esc(r.name) + '</h3>' +
        '<p class="c-meta">' + esc(r.meta) + '</p>' +
        '<div class="c-tags">' + (r.tags || []).slice(0, 3).map(function (t, k) { return '<span class="t' + (k % 2 ? ' alt' : '') + '">' + esc(t) + '</span>'; }).join('') + '</div>' +
        '<div class="c-foot">' +
          '<span class="c-serv">' + ico('users') + esc(r.serv) + '</span>' +
          '<span class="c-open">看做法 ' + ico('arrow-right') + '</span>' +
        '</div>' +
      '</div>' +
    '</article>';
  }

  function renderGrid() {
    var list = filtered();
    var grid = $('#grid');
    var empty = $('#empty');
    var res = $('#result');
    var favTotal = state.favs.length;
    grid.innerHTML = list.map(cardHTML).join('');
    grid.classList.toggle('few', list.length > 0 && list.length <= 3);
    empty.hidden = list.length > 0;
    grid.hidden = list.length === 0;
    var parts = [];
    if (state.cat !== '全部') parts.push('分类「' + esc(state.cat) + '」');
    if (state.q.trim()) parts.push('关键词「' + esc(state.q.trim()) + '」');
    if (state.favOnly) parts.push('只看收藏');
    res.innerHTML = parts.length
      ? '当前条件：' + parts.join(' + ') + '，找到 <b>' + list.length + '</b> / ' + R.length + ' 道做法'
      : '共 <b>' + R.length + '</b> 道做法' + (favTotal ? '，已收藏 <b>' + favTotal + '</b> 道' : '，点右上角的小爱心可以收藏喜欢的');
    $('#resetBtn').hidden = !(parts.length);
    $('#favChip').classList.toggle('on', state.favOnly);
    $('#favOnly').classList.toggle('on', state.favOnly);
    var fc = $('#favCount');
    fc.hidden = favTotal === 0;
    fc.textContent = favTotal;
  }

  /* ---------- knowledge ---------- */
  function boldLabel(text) {
    return esc(text).replace(/^([^：:，。]{2,14})[：:]/, '<b>$1</b>：');
  }
  function renderKnowledge() {
    var host = $('#knowGrid');
    if (!host) return;
    host.innerHTML = (S.knowledge || []).map(function (k, i) {
      return '<article class="k-card rv" style="transition-delay:' + (i * 70) + 'ms">' +
        '<div class="k-top"><span class="k-ico">' + ico(i === 0 ? 'bulb' : 'leaf') + '</span><h3>' + esc(k.title) + '</h3>' +
        (k.page ? '<span class="k-pg">P.' + esc(k.page) + '</span>' : '') + '</div>' +
        '<ul class="k-list">' + (k.points || []).map(function (p) { return '<li>' + boldLabel(p) + '</li>'; }).join('') + '</ul>' +
        (k.page ? '<div class="k-foot"><span>来自原版海报第 ' + esc(k.page) + ' 页</span><button data-lbpage="' + esc(k.page) + '">查看这一页 ' + ico('arrow-right') + '</button></div>' : '') +
      '</article>';
    }).join('');
  }

  /* ---------- tips ---------- */
  function renderTips() {
    var list = S.tips || [];
    var host = $('#tipList');
    if (!list.length) { var sec = $('#tips'); if (sec) sec.hidden = true; return; }
    host.innerHTML = list.map(function (t, i) {
      var body = t.t ? '<b>' + esc(t.t) + '</b>　' + esc(t.d) : esc(t.d);
      return '<div class="tip"><span class="tip-i">' + pad(i + 1) + '</span><p>' + body + '</p></div>';
    }).join('');
  }

  /* ---------- planner ---------- */
  function renderPlan() {
    var host = $('#planGrid');
    if (!host) return;
    host.innerHTML = DAYS.map(function (d, i) {
      var no = state.plan[i];
      var r = no ? byNo[no] : null;
      var media = r
        ? '<div class="slot filled" data-day="' + i + '" role="button" tabindex="0" aria-label="更换' + d + '的做法">' + mediaHTML(r) +
            '<span class="s-name">' + esc(r.name) + '</span>' +
            '<button class="s-x" data-day-clear="' + i + '" aria-label="移除' + d + '的安排">' + ico('close') + '</button>' +
          '</div>'
        : '<div class="slot" data-day="' + i + '" role="button" tabindex="0" aria-label="为' + d + '挑一道做法">' + ico('plus') + '</div>';
      return '<div class="day' + (r ? ' filled' : '') + '">' +
        '<div class="day-name">' + d + '<span>' + (r ? esc(r.cat) : '待安排') + '</span></div>' + media + '</div>';
    }).join('');
    var filled = state.plan.filter(function (n) { return n != null; }).length;
    var sum = $('#planSum');
    if (sum) {
      sum.innerHTML = filled === 0
        ? ico('calendar') + '还没有安排。点任意一天开始挑，或者点「帮我排满一周」。'
        : ico('calendar') + '已安排 <b>' + filled + '</b> / 7 天' + (filled === 7 ? '，这一周稳稳的。' : '，还差 ' + (7 - filled) + ' 天。') + ' 计划会自动保存在这台设备上。';
    }
  }

  function openPicker(day) {
    state.pickDay = day;
    $('#pkTitle').textContent = '安排' + DAYS[day];
    var cur = state.plan[day];
    var host = $('#pkList');
    host.innerHTML = R.map(function (r) {
      return '<button class="pk-item" data-pick="' + r.no + '">' +
        '<span class="pk-thumb">' + mediaHTML(r) + '</span>' +
        '<span class="pk-info"><b>' + esc(r.name) + '</b><span>' + esc(r.cat) + ' · ' + esc(r.serv) + (cur === r.no ? ' · 当前安排' : '') + '</span></span>' +
        '<span class="pk-go">选它</span></button>';
    }).join('');
    openModal('pickerModal', host.parentNode);
  }

  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* ---------- cart ---------- */
  function cartItemsText() {
    var lines = ['【采购清单】四季食养记 VOL.' + S.id + ' ' + S.title, ''];
    state.cart.forEach(function (no, i) {
      var r = byNo[no];
      lines.push((i + 1) + '. ' + r.name);
      (r.ing || []).forEach(function (it) { lines.push('   · ' + it.n + '  ' + (it.a || '')); });
      (r.extra || []).forEach(function (e) { lines.push('   [' + e.label + '] ' + e.items); });
      lines.push('');
    });
    return lines.join('\n').trim();
  }

  function renderCart() {
    var body = $('#cartBody');
    var badge = $('#cartCount');
    badge.hidden = state.cart.length === 0;
    badge.textContent = state.cart.length;
    var nIng = 0;
    state.cart.forEach(function (no) { nIng += (byNo[no].ing || []).length; });
    $('#cartSub').textContent = state.cart.length ? state.cart.length + ' 道做法 · ' + nIng + ' 项食材' : '还没有添加食材';
    if (!state.cart.length) {
      body.innerHTML = '<div class="dr-empty">' + ico('cart') + '<p>清单还是空的。<br />在做法详情里点「加入采购清单」，<br />或者到「一周计划」一键加入。</p></div>';
      return;
    }
    body.innerHTML = state.cart.map(function (no) {
      var r = byNo[no];
      return '<div class="cart-group">' +
        '<div class="cg-head">' + ico('bowl') + '<span>' + esc(r.name) + '</span><button data-cart-del="' + no + '">移除</button></div>' +
        '<div class="cg-list">' + (r.ing || []).map(function (it) { return '<div><span>' + esc(it.n) + '</span><span>' + esc(it.a || '') + '</span></div>'; }).join('') + '</div>' +
      '</div>';
    }).join('');
  }

  function addToCart(nos, silent) {
    var added = 0, existed = 0;
    nos.forEach(function (no) {
      if (!byNo[no]) return;
      if (state.cart.indexOf(no) === -1) { state.cart.push(no); added++; } else existed++;
    });
    if (added) { saveCart(); renderCart(); }
    if (!silent) {
      if (added && !existed) toast('已加入采购清单');
      else if (added) toast('已加入 ' + added + ' 道，其余本来就在清单里');
      else toast('这道菜已经在清单里了');
    }
    return added;
  }

  function copyText(text, okMsg) {
    var done = function () { toast(okMsg || '已复制'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
    } else fallbackCopy(text, done);
  }
  function fallbackCopy(text, done) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { toast('复制失败，请手动选择文本复制'); }
    document.body.removeChild(ta);
  }

  /* ---------- modal helpers ---------- */
  function openModal(id, scrollHost) {
    var m = $('#' + id);
    if (!m) return;
    m.classList.add('on');
    m.setAttribute('aria-hidden', 'false');
    var card = scrollHost || $('.m-card', m);
    if (card && card.scrollTop) card.scrollTop = 0;
    syncLock();
  }
  function closeModal(id) {
    var m = $('#' + id);
    if (!m) return;
    m.classList.remove('on');
    m.setAttribute('aria-hidden', 'true');
    if (id === 'randomModal') state.rolling = false;
    syncLock();
  }
  function anyOpen() {
    return !!document.querySelector('.modal.on, .lb.on, .drawer.on');
  }
  function syncLock() { document.body.classList.toggle('lock', anyOpen()); }

  /* ---------- recipe modal ---------- */
  function openRecipe(no) {
    var r = byNo[no];
    if (!r) return;
    state.current = no;
    renderRecipe(no);
    openModal('recipeModal', $('#recipeCard'));
    if (location.hash !== '#recipe-' + no) {
      try { history.replaceState(null, '', '#recipe-' + no); } catch (e) { /* file:// */ }
    }
  }
  function closeRecipe() {
    closeModal('recipeModal');
    if (location.hash.indexOf('#recipe-') === 0) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ignore */ }
    }
    state.current = null;
  }

  function renderRecipe(no) {
    var r = byNo[no];
    var card = $('#recipeCard');
    var di = state.doneIng[no] || [];
    var ds = state.doneStep[no] || [];
    var steps = r.steps || [];
    var poster = r.img
      ? '<aside class="rm-poster"><img src="' + esc(r.img) + '" alt="' + esc(r.name) + ' 原版海报" data-lbpage="' + esc(r.posterNo || '') + '" />' +
        (r.posterNo ? '<span class="rm-zoom">' + ico('zoom') + '原版海报 P.' + esc(r.posterNo) + '</span>' : '') + '</aside>'
      : '';
    card.innerHTML =
      '<button class="m-close" data-close="recipeModal" aria-label="关闭">' + ico('close') + '</button>' +
      '<div class="rm-head">' +
        '<div class="rm-top"><span class="rm-cat">' + esc(r.cat) + '</span><span class="rm-cat ghost">No.' + pad(r.no) + '</span>' + (r.serv ? '<span class="rm-cat ghost">' + esc(r.serv) + '</span>' : '') + '</div>' +
        '<h3>' + esc(r.name) + '</h3>' +
        (r.meta ? '<p>' + esc(r.meta) + '</p>' : '') +
      '</div>' +
      '<div class="rm-body">' + poster +
        '<div class="rm-main">' +
          '<section>' +
            '<div class="rm-h">' + ico('cart') + '<h4>食材清单</h4><span id="ingProg"></span></div>' +
            '<div class="bar"><i id="ingBar"></i></div>' +
            '<ul class="ing">' + (r.ing || []).map(function (it, k) {
              return '<li><label><input type="checkbox" data-ing="' + k + '"' + (di.indexOf(k) > -1 ? ' checked' : '') + ' /><span class="cb">' + ico('check') + '</span><span class="nm">' + esc(it.n) + '</span><span class="am">' + esc(it.a || '') + '</span></label></li>';
            }).join('') + '</ul>' +
            (r.extra || []).map(function (e) { return '<div class="extra-box"><b>' + esc(e.label) + '</b><p>' + esc(e.items) + '</p></div>'; }).join('') +
            (r.tags && r.tags.length ? '<div class="c-tags" style="margin-top:14px">' + r.tags.map(function (t) { return '<span class="t">' + esc(t) + '</span>'; }).join('') + '</div>' : '') +
            '<div class="rm-tools">' +
              '<button class="btn btn-pri btn-sm" data-cart="' + r.no + '">' + ico('cart') + '加入采购清单</button>' +
              '<button class="btn btn-soft btn-sm" data-copying="' + r.no + '">' + ico('copy') + '复制食材</button>' +
            '</div>' +
          '</section>' +
          '<section>' +
            '<div class="rm-h">' + ico('bowl') + '<h4>做法步骤</h4><span id="stepProg"></span></div>' +
            '<div class="bar"><i id="stepBar"></i></div>' +
            '<ol class="steps">' + steps.map(function (s, k) {
              return '<li><label><input type="checkbox" data-step="' + k + '"' + (ds.indexOf(k) > -1 ? ' checked' : '') + ' /><span class="num">' + (k + 1) + '</span><span class="st"><span class="st-t">' + esc(s.t) + '</span><span class="st-d">' + esc(s.d) + '</span></span></label></li>';
            }).join('') + '</ol>' +
          '</section>' +
          (r.tips && r.tips.length ? '<div class="rm-tip"><h5>' + ico('bulb') + '小贴士</h5><ul>' + r.tips.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul></div>' : '') +
        '</div>' +
      '</div>';
    updateProgress(no);
  }

  function updateProgress(no) {
    var r = byNo[no];
    if (!r) return;
    var nIng = (r.ing || []).length, nStep = (r.steps || []).length;
    var di = (state.doneIng[no] || []).length, ds = (state.doneStep[no] || []).length;
    var ip = $('#ingProg'), ib = $('#ingBar'), sp = $('#stepProg'), sb = $('#stepBar');
    if (ip) ip.textContent = di + ' / ' + nIng + ' 已备好';
    if (ib) ib.style.width = (nIng ? Math.round(di / nIng * 100) : 0) + '%';
    if (sp) sp.textContent = ds + ' / ' + nStep + ' 已完成';
    if (sb) sb.style.width = (nStep ? Math.round(ds / nStep * 100) : 0) + '%';
  }

  function toggleCheck(kind, no, idx) {
    var bag = kind === 'ing' ? state.doneIng : state.doneStep;
    var arr = bag[no] || [];
    var pos = arr.indexOf(idx);
    if (pos > -1) arr.splice(pos, 1); else arr.push(idx);
    arr.sort(function (a, b) { return a - b; });
    bag[no] = arr;
    store.set(kind === 'ing' ? 'ing' : 'stp', bag);
    updateProgress(no);
  }

  /* ---------- random ---------- */
  var rollTimer = null;
  function startRoll() {
    if (state.rolling) return;
    state.rolling = true;
    var stage = $('#randStage'), nameEl = $('#randName'), metaEl = $('#randMeta');
    stage.classList.add('rolling');
    var t0 = Date.now(), dur = 1150;
    rollTimer = setInterval(function () {
      if (!state.rolling) { clearInterval(rollTimer); return; }
      var tmp = R[Math.floor(Math.random() * R.length)];
      nameEl.textContent = tmp.name;
      metaEl.textContent = tmp.cat + ' · ' + tmp.serv;
      if (Date.now() - t0 > dur) {
        clearInterval(rollTimer);
        state.rolling = false;
        state.randomPick = tmp;
        stage.classList.remove('rolling');
        nameEl.textContent = tmp.name;
        metaEl.textContent = tmp.meta || (tmp.cat + ' · ' + tmp.serv);
      }
    }, 75);
  }
  function openRandom() {
    openModal('randomModal');
    state.randomPick = null;
    $('#randStage').classList.remove('rolling');
    $('#randName').textContent = '…';
    $('#randMeta').textContent = '正在翻牌';
    state.rolling = false;
    startRoll();
  }

  /* ---------- gallery & lightbox ---------- */
  function renderGallery() {
    var track = $('#galTrack');
    if (!track) return;
    track.innerHTML = (S.posters || []).map(function (p, i) {
      return '<div class="g-item">' +
        '<div class="g-pic" data-lb="' + i + '"><img src="' + esc(p.src) + '" alt="原版海报 ' + esc(p.no) + '" loading="lazy" decoding="async" /><span class="g-zoom">' + ico('zoom') + '</span></div>' +
        '<div class="g-cap"><b>P.' + esc(p.no) + '</b><span>' + esc(p.cap) + '</span></div>' +
      '</div>';
    }).join('');
  }
  function posterIndexByPage(page) {
    var t = String(parseInt(page, 10));
    for (var i = 0; i < (S.posters || []).length; i++) {
      if (String(parseInt(S.posters[i].no, 10)) === t) return i;
    }
    return -1;
  }
  function primeLB() {
    var list = S.posters || [];
    var im = $('#lbImg');
    if (im && list.length && !im.getAttribute('src')) { im.src = list[0].src; im.alt = list[0].cap; }
  }
  function openLB(i) {
    var list = S.posters || [];
    if (!list.length) return;
    state.lb = (i + list.length) % list.length;
    var p = list[state.lb];
    $('#lbImg').src = p.src;
    $('#lbImg').alt = '原版海报 ' + p.no + ' · ' + p.cap;
    $('#lbCap').textContent = 'P.' + p.no + ' · ' + p.cap;
    $('#lbNo').textContent = (state.lb + 1) + ' / ' + list.length;
    var lb = $('#lb');
    lb.classList.add('on');
    lb.setAttribute('aria-hidden', 'false');
    syncLock();
  }
  function closeLB() {
    var lb = $('#lb');
    lb.classList.remove('on');
    lb.setAttribute('aria-hidden', 'true');
    syncLock();
  }
  function stepLB(d) { openLB(state.lb + d); }

  /* ---------- drawer ---------- */
  function openCart() {
    $('#cartDrawer').classList.add('on');
    $('#cartDrawer').setAttribute('aria-hidden', 'false');
    $('#scrim').classList.add('on');
    syncLock();
  }
  function closeCart() {
    $('#cartDrawer').classList.remove('on');
    $('#cartDrawer').setAttribute('aria-hidden', 'true');
    $('#scrim').classList.remove('on');
    syncLock();
  }

  function closeTop() {
    if ($('#lb').classList.contains('on')) { closeLB(); return true; }
    var modals = $$('.modal.on');
    if (modals.length) {
      var m = modals[modals.length - 1];
      if (m.id === 'recipeModal') closeRecipe(); else closeModal(m.id);
      return true;
    }
    if ($('#cartDrawer').classList.contains('on')) { closeCart(); return true; }
    if ($('#mNav').classList.contains('on')) { $('#mNav').classList.remove('on'); $('#menuBtn').setAttribute('aria-expanded', 'false'); return true; }
    return false;
  }

  /* ---------- events ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target;
    var hit;
    if ((hit = t.closest('[data-close]'))) { var id = hit.getAttribute('data-close'); if (id === 'recipeModal') closeRecipe(); else closeModal(id); return; }
    if ((hit = t.closest('[data-fav]'))) {
      e.stopPropagation();
      var no = Number(hit.getAttribute('data-fav'));
      var pos = state.favs.indexOf(no);
      if (pos > -1) { state.favs.splice(pos, 1); toast('已取消收藏'); } else { state.favs.push(no); toast('已收藏，可在右上角「只看收藏」里找到'); }
      saveFavs();
      $$('[data-fav="' + no + '"]').forEach(function (b) { var on = hasFav(no); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      if (state.favOnly) renderGrid(); else { renderGrid(); }
      return;
    }
    if ((hit = t.closest('[data-cat]'))) { state.cat = hit.getAttribute('data-cat'); renderChips(); renderGrid(); return; }
    if ((hit = t.closest('[data-lb]'))) { openLB(Number(hit.getAttribute('data-lb'))); return; }
    if ((hit = t.closest('[data-lbpage]'))) {
      var idx = posterIndexByPage(hit.getAttribute('data-lbpage'));
      if (idx > -1) openLB(idx); else toast('没有找到这一页海报');
      return;
    }
    if ((hit = t.closest('[data-cart]'))) {
      e.stopPropagation();
      addToCart([Number(hit.getAttribute('data-cart'))]);
      var card = $('#recipeCard');
      if (card && card.contains(hit)) { hit.classList.add('btn-soft'); }
      return;
    }
    if ((hit = t.closest('[data-copying]'))) {
      var rc = byNo[Number(hit.getAttribute('data-copying'))];
      if (rc) copyText('【' + rc.name + '】食材\n' + (rc.ing || []).map(function (i) { return '· ' + i.n + '  ' + (i.a || ''); }).join('\n'), '已复制食材清单');
      return;
    }
    if ((hit = t.closest('[data-cart-del]'))) {
      var dno = Number(hit.getAttribute('data-cart-del'));
      state.cart = state.cart.filter(function (n) { return n !== dno; });
      saveCart(); renderCart(); return;
    }
    if ((hit = t.closest('[data-day-clear]'))) {
      e.stopPropagation();
      state.plan[Number(hit.getAttribute('data-day-clear'))] = null;
      savePlan(); renderPlan(); return;
    }
    if ((hit = t.closest('[data-day]'))) { openPicker(Number(hit.getAttribute('data-day'))); return; }
    if ((hit = t.closest('[data-pick]'))) {
      var pno = Number(hit.getAttribute('data-pick'));
      if (state.pickDay > -1) { state.plan[state.pickDay] = pno; savePlan(); renderPlan(); closeModal('pickerModal'); toast(DAYS[state.pickDay] + '安排好了：' + byNo[pno].name); }
      return;
    }
    if ((hit = t.closest('[data-open]'))) {
      if (t.closest('button, a')) return;
      openRecipe(Number(hit.getAttribute('data-open'))); return;
    }
    // backdrop clicks
    if (t.classList && t.classList.contains('modal')) { if (t.id === 'recipeModal') closeRecipe(); else closeModal(t.id); return; }
    if (t.id === 'scrim') { closeCart(); return; }
  });

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.matches && t.matches('input[data-ing]')) {
      toggleCheck('ing', state.current, Number(t.getAttribute('data-ing')));
    } else if (t.matches && t.matches('input[data-step]')) {
      toggleCheck('step', state.current, Number(t.getAttribute('data-step')));
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { if (closeTop()) e.preventDefault(); return; }
    var lbOn = $('#lb').classList.contains('on');
    if (lbOn && e.key === 'ArrowLeft') { stepLB(-1); return; }
    if (lbOn && e.key === 'ArrowRight') { stepLB(1); return; }
    if ((e.key === 'Enter' || e.key === ' ') && document.activeElement && document.activeElement.matches('[data-day]')) {
      e.preventDefault(); openPicker(Number(document.activeElement.getAttribute('data-day'))); return;
    }
    if (e.key === '/' && !/input|textarea/i.test((document.activeElement || {}).tagName || '')) {
      e.preventDefault(); var q = $('#q'); if (q) q.focus();
    }
  });

  function bind() {
    var q = $('#q'), qClear = $('#qClear');
    if (q) q.addEventListener('input', function () {
      state.q = q.value; qClear.hidden = !q.value; renderGrid();
    });
    if (qClear) qClear.addEventListener('click', function () { q.value = ''; state.q = ''; qClear.hidden = true; renderGrid(); q.focus(); });
    var favChip = $('#favChip');
    if (favChip) favChip.addEventListener('click', function () {
      if (!state.favOnly && state.favs.length === 0) { toast('还没有收藏。点卡片右下角的小爱心试试'); return; }
      state.favOnly = !state.favOnly; renderGrid();
    });
    var favOnly = $('#favOnly');
    if (favOnly) favOnly.addEventListener('click', function () {
      if (!state.favOnly && state.favs.length === 0) { toast('还没有收藏。点卡片右下角的小爱心试试'); return; }
      state.favOnly = !state.favOnly; renderGrid();
      var g = $('#recipes'); if (g) g.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    var reset = function () { state.q = ''; state.cat = '全部'; state.favOnly = false; if (q) q.value = ''; qClear.hidden = true; renderChips(); renderGrid(); };
    $('#resetBtn').addEventListener('click', reset);
    $('#emptyReset').addEventListener('click', reset);
    var menuBtn = $('#menuBtn');
    menuBtn.addEventListener('click', function () {
      var nav = $('#mNav'); var on = nav.classList.toggle('on'); menuBtn.setAttribute('aria-expanded', on ? 'true' : 'false');
    });
    $$('#mNav a').forEach(function (a) { a.addEventListener('click', function () { $('#mNav').classList.remove('on'); $('#menuBtn').setAttribute('aria-expanded', 'false'); }); });
    $('#heroRandom').addEventListener('click', openRandom);
    $('#randAgain').addEventListener('click', function () { state.rolling = false; clearInterval(rollTimer); state.randomPick = null; startRoll(); });
    $('#randOpen').addEventListener('click', function () {
      var p = state.randomPick || R[Math.floor(Math.random() * R.length)];
      closeModal('randomModal'); openRecipe(p.no);
    });
    $('#cartOpen').addEventListener('click', openCart);
    $('#cartClose').addEventListener('click', closeCart);
    $('#cartClear').addEventListener('click', function () {
      if (!state.cart.length) { toast('清单本来就是空的'); return; }
      state.cart = []; saveCart(); renderCart(); toast('采购清单已清空');
    });
    $('#cartCopy').addEventListener('click', function () {
      if (!state.cart.length) { toast('清单还是空的，先加几道菜吧'); return; }
      copyText(cartItemsText(), '已复制采购清单，去粘贴给买菜的人吧');
    });
    var autoPlan = $('#autoPlan'), clearPlan = $('#clearPlan'), planToCart = $('#planToCart');
    if (autoPlan) autoPlan.addEventListener('click', function () {
      var pool = shuffle(R);
      var next = [null, null, null, null, null, null, null];
      for (var i = 0; i < 7; i++) next[i] = pool[i % pool.length].no;
      state.plan = next; savePlan(); renderPlan(); toast('已为你排好一周，不满意可以点某一天单独更换');
    });
    if (clearPlan) clearPlan.addEventListener('click', function () {
      if (!state.plan.some(function (n) { return n != null; })) { toast('计划本来就是空的'); return; }
      state.plan = [null, null, null, null, null, null, null]; savePlan(); renderPlan(); toast('已清空一周计划');
    });
    if (planToCart) planToCart.addEventListener('click', function () {
      var nos = state.plan.filter(function (n, i, a) { return n != null && a.indexOf(n) === i; });
      if (!nos.length) { toast('先安排几道菜，再一键加入采购清单'); return; }
      var added = addToCart(nos, true);
      openCart();
      toast(added ? '已把 ' + nos.length + ' 道菜的食材加入采购清单' : '计划里的食材都已经在清单里了');
    });
    var gal = $('#galTrack');
    $('#galPrev').addEventListener('click', function () { gal.scrollBy({ left: -gal.clientWidth * 0.8, behavior: 'smooth' }); });
    $('#galNext').addEventListener('click', function () { gal.scrollBy({ left: gal.clientWidth * 0.8, behavior: 'smooth' }); });
    $('#lbClose').addEventListener('click', closeLB);
    $('#lbPrev').addEventListener('click', function () { stepLB(-1); });
    $('#lbNext').addEventListener('click', function () { stepLB(1); });
    $('#lbStage').addEventListener('click', function (e) { if (e.target.id === 'lbStage') closeLB(); });
    var toTop = $('#toTop');
    toTop.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
    // touch swipe on lightbox
    var tx = 0;
    $('#lbStage').addEventListener('touchstart', function (e) { tx = e.touches[0].clientX; }, { passive: true });
    $('#lbStage').addEventListener('touchend', function (e) {
      var dx = e.changedTouches[0].clientX - tx;
      if (Math.abs(dx) > 46) stepLB(dx < 0 ? 1 : -1);
    }, { passive: true });
  }

  /* ---------- scroll ---------- */
  function onScroll() {
    var st = window.pageYOffset || document.documentElement.scrollTop;
    var h = document.documentElement.scrollHeight - window.innerHeight;
    var bar = $('#progress');
    if (bar) bar.style.width = (h > 0 ? Math.min(100, st / h * 100) : 0) + '%';
    $('#hdr').classList.toggle('scrolled', st > 8);
    $('#toTop').classList.toggle('on', st > 560);
  }

  function initObservers() {
    if ('IntersectionObserver' in window) {
      var rv = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); rv.unobserve(en.target); } });
      }, { threshold: 0.08, rootMargin: '0px 0px -6% 0px' });
      $$('.rv').forEach(function (el) { rv.observe(el); });

      var links = $$('#nav a');
      var map = {};
      links.forEach(function (a) { map[a.getAttribute('href').slice(1)] = a; });
      var nav = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) {
            links.forEach(function (a) { a.classList.remove('active'); });
            var a = map[en.target.id]; if (a) a.classList.add('active');
          }
        });
      }, { rootMargin: '-45% 0px -50% 0px' });
      Object.keys(map).forEach(function (id) { var el = document.getElementById(id); if (el) nav.observe(el); });
    } else {
      $$('.rv').forEach(function (el) { el.classList.add('in'); });
    }
  }

  function renderAll() {
    renderHero(); renderRibbon(); renderChips(); renderGrid();
    renderKnowledge(); renderTips(); renderPlan(); renderCart(); renderGallery(); primeLB();
    $$('.rv').forEach(function (el) { if (!('IntersectionObserver' in window)) el.classList.add('in'); });
  }

  function init() {
    renderAll();
    bind();
    initObservers();
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    // deep link: #recipe-3 or #p-03
    var m = /^#recipe-(\d+)$/.exec(location.hash);
    if (m && byNo[Number(m[1])]) setTimeout(function () { openRecipe(Number(m[1])); }, 250);
    if (/^#p-\d+$/.test(location.hash)) {
      var idx = posterIndexByPage(location.hash.slice(3));
      if (idx > -1) setTimeout(function () { openLB(idx); }, 250);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
