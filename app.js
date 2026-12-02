/* AYALLA'S — weekend menu ordering site */
(function () {
  'use strict';

  // ---------- settings (easy to edit) ----------
  var WHATSAPP_NUMBER = '972585381645';   // 058-5381645 in international format
  var DELIVERY_FEE = 15;                  // delivery fee in ₪ (added only when "משלוח" is chosen)
  var ORDER_DEADLINE_DAY = 4;             // Thursday (0=Sunday)
  var ORDER_DEADLINE_HOUR = 20;           // orders for Friday close Thursday at 20:00
  var FRIDAYS_TO_SHOW = 4;

  // ---------- products: read from products.js (window.MENU_TEXT) ----------
  var FIELD_NAMES = {
    'שם': 'name', 'מחיר': 'price', 'תמונה': 'img', 'תיאור': 'desc',
    'תגיות': 'notes', 'מדבקה': 'tag', 'להסתיר': 'hide'
  };
  function slug(s) {
    var h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return 'p' + (h >>> 0).toString(36);
  }
  function parseMenu(text) {
    var cats = [], cat = null, cur = null;
    function finish() {
      if (!cur) return;
      var price = parseFloat(String(cur.price || '').replace(/[^\d.]/g, ''));
      var hidden = /^(כן|yes|true|1)$/i.test((cur.hide || '').trim());
      if (!cur.name) {
        console.warn('products.js: נמצא מוצר בלי שם — דילגתי עליו', cur);
      } else if (!(price > 0)) {
        console.warn('products.js: למוצר "' + cur.name + '" חסר מחיר תקין — דילגתי עליו');
      } else if (!hidden && cat) {
        var p = {
          id: slug(cur.name), name: cur.name, price: price,
          img: (cur.img || '').trim(), desc: cur.desc || '', tag: cur.tag || '',
          notes: (cur.notes || '').split(/[,،]/).map(function (s) { return s.trim(); }).filter(Boolean)
        };
        if (!byId[p.id]) { byId[p.id] = p; cat.items.push(p); }
      }
      cur = null;
    }
    String(text || '').split(/\r?\n/).forEach(function (raw) {
      var line = raw.trim();
      if (/^##/.test(line)) {
        finish();
        cat = { title: line.replace(/^#+/, '').trim(), items: [] };
        cats.push(cat);
        return;
      }
      if (!cat) return;                       // intro / instructions before the first category
      if (/^-{3,}$/.test(line)) { finish(); return; }
      var m = line.match(/^([^:：]+)[:：](.*)$/);
      if (!m) return;
      var key = FIELD_NAMES[m[1].trim()];
      if (!key) return;
      if (key === 'name' && cur && cur.name) finish();   // forgot the --- line? start a new product anyway
      cur = cur || {};
      cur[key] = m[2].trim();
    });
    finish();
    return cats.filter(function (c) { return c.items.length; });
  }

  var byId = {};
  var CATEGORIES = parseMenu(window.MENU_TEXT);
  var PRODUCTS = [];
  CATEGORIES.forEach(function (c) { PRODUCTS = PRODUCTS.concat(c.items); });
  var LOGO = 'images/logo.jpg';   // shown on products that have no photo
  var isSample = function (url) { return /unsplash\.com/.test(url); };

  // ---------- storage (best effort) ----------
  var STORE_KEY = 'ayallas_cart_v1';
  function loadCart() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      var obj = raw ? JSON.parse(raw) : {};
      Object.keys(obj).forEach(function (k) { if (!byId[k] || !(obj[k] > 0)) delete obj[k]; });
      return obj;
    } catch (e) { return {}; }
  }
  function saveCart() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(cart)); } catch (e) { /* ignore */ }
  }
  var cart = loadCart();

  // ---------- helpers ----------
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var money = function (n) { return '₪' + n.toLocaleString('he-IL'); };
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function count() { return Object.keys(cart).reduce(function (a, k) { return a + cart[k]; }, 0); }
  function total() { return Object.keys(cart).reduce(function (a, k) { return a + cart[k] * byId[k].price; }, 0); }
  function isDelivery() {
    var r = document.querySelector('input[name="method"]:checked');
    return !!r && r.value === 'משלוח';
  }
  function deliveryFee() { return isDelivery() ? DELIVERY_FEE : 0; }
  function grandTotal() { return total() + deliveryFee(); }

  // ---------- render product cards ----------
  function qtyControl(id, q) {
    return '<div class="qty" data-id="' + id + '">' +
      '<button type="button" data-act="inc" aria-label="הוספת יחידה">+</button>' +
      '<output aria-live="polite">' + q + '</output>' +
      '<button type="button" data-act="dec" aria-label="הסרת יחידה">−</button>' +
      '</div>';
  }
  function cardActions(p) {
    var q = cart[p.id] || 0;
    if (!q) {
      return '<button type="button" class="add-btn" data-add="' + p.id + '">' +
        '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>' +
        'הוספה לסל</button>';
    }
    return qtyControl(p.id, q);
  }
  function cardHTML(p, i) {
    return '<article class="card reveal" style="transition-delay:' + (i % 3) * 90 + 'ms" id="card-' + p.id + '">' +
      '<div class="card__media' + (p.img ? '' : ' card__media--logo') + '">' +
        (p.img
          ? '<img src="' + esc(p.img) + '" alt="' + esc(p.name) + (isSample(p.img) ? ' (תמונה להמחשה)' : '') + '" loading="lazy" onerror="this.src=\'' + LOGO + '\';this.parentNode.classList.add(\'card__media--logo\')">'
          : '<img src="' + LOGO + '" alt="" loading="lazy">') +
        (p.tag ? '<span class="card__tag">' + esc(p.tag) + '</span>' : '') +
        (isSample(p.img) ? '<span class="sample-tag">תמונה להמחשה</span>' : '') +
      '</div>' +
      '<div class="card__body">' +
        '<div class="card__top"><h4 class="card__name">' + esc(p.name) + '</h4>' +
        '<span class="card__price">' + p.price + '<small>₪</small></span></div>' +
        (p.desc ? '<p class="card__desc">' + esc(p.desc) + '</p>' : '') +
        (p.notes.length ? '<ul class="card__notes">' + p.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>' : '') +
        '<div class="card__actions" data-actions="' + p.id + '">' + cardActions(p) + '</div>' +
      '</div>' +
    '</article>';
  }
  function categoryHTML(c) {
    return '<div class="cat reveal"><h3 class="cat__title"><span>' + esc(c.title) + '</span></h3></div>' +
      '<div class="grid">' + c.items.map(cardHTML).join('') + '</div>';
  }
  function renderCards() {
    // first category above the big photo, the rest below it
    $('#menuCats').innerHTML = CATEGORIES.slice(0, 1).map(categoryHTML).join('');
    $('#menuCatsAfter').innerHTML = CATEGORIES.slice(1).map(categoryHTML).join('');
    if (!CATEGORIES.length) {
      $('#menuCats').innerHTML = '<p class="section-head__lead" style="text-align:center">התפריט מתעדכן — אפשר להזמין בינתיים בוואטסאפ 058-5381645</p>';
    }
  }
  function refreshCard(id) {
    var box = document.querySelector('[data-actions="' + id + '"]');
    if (box) box.innerHTML = cardActions(byId[id]);
  }

  // ---------- cart drawer ----------
  function renderCart() {
    var ids = Object.keys(cart);
    var list = $('#cartList');
    list.innerHTML = ids.map(function (id) {
      var p = byId[id];
      return '<li class="cart-item">' +
        (p.img ? '<img src="' + esc(p.img.replace('w=900', 'w=160')) + '" alt="" loading="lazy">' : '<img class="is-logo" src="' + LOGO + '" alt="" loading="lazy">') +
        '<div><h4>' + esc(p.name) + '</h4><p>' + money(p.price) + ' ליחידה · ' + money(p.price * cart[id]) + '</p></div>' +
        qtyControl(id, cart[id]) +
      '</li>';
    }).join('');
    var empty = ids.length === 0;
    $('#cartEmpty').hidden = !empty;
    $('#orderForm').hidden = empty;
    $('#drawerFoot').hidden = empty;

    var c = count(), t = total();
    $$('[data-cart-count]').forEach(function (el) {
      el.textContent = c;
      if (el.classList.contains('badge-count')) el.classList.toggle('has', c > 0);
    });
    var fee = c > 0 ? deliveryFee() : 0;
    $$('[data-cart-total]').forEach(function (el) { el.textContent = money(t + fee); });
    $('#sumLines').hidden = !fee;
    $('#sumItems').textContent = money(t);
    $('#sumDelivery').textContent = money(fee);
    var note = $('#deliveryNote');
    note.hidden = !isDelivery();
    note.textContent = '🚚 נבחר משלוח – תתווסף עלות של ' + DELIVERY_FEE + ' ₪ להזמנה';
    $('#cartbar').classList.toggle('show', c > 0 && !drawerOpen);
  }

  function setQty(id, q, sourceEl) {
    var prev = cart[id] || 0;
    q = Math.max(0, Math.min(30, q));
    if (q === 0) delete cart[id]; else cart[id] = q;
    saveCart();
    refreshCard(id);
    renderCart();
    if (q > prev) {
      bump();
      if (sourceEl) fly(sourceEl);
      if (prev === 0) toast('נוסף לסל: ' + byId[id].name + ' 🤎');
    }
  }

  // ---------- micro-interactions ----------
  function bump() {
    var targets = [$('#topCart .badge-count'), $('#cartbar')];
    targets.forEach(function (el) {
      if (!el) return;
      el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
    });
  }
  function fly(fromEl) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var to = $('#cartbar').classList.contains('show') ? $('#cartbar') : $('#topCart');
    var a = fromEl.getBoundingClientRect(), b = to.getBoundingClientRect();
    var dot = document.createElement('div');
    dot.className = 'fly';
    dot.style.left = (a.left + a.width / 2 - 9) + 'px';
    dot.style.top = (a.top + a.height / 2 - 9) + 'px';
    document.body.appendChild(dot);
    var dx = (b.left + b.width / 2) - (a.left + a.width / 2);
    var dy = (b.top + b.height / 2) - (a.top + a.height / 2);
    var anim = dot.animate([
      { transform: 'translate(0,0) scale(1)', opacity: 1 },
      { transform: 'translate(' + dx * 0.5 + 'px,' + (dy * 0.5 - 80) + 'px) scale(1.2)', opacity: 1, offset: 0.5 },
      { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.4)', opacity: 0.2 }
    ], { duration: 650, easing: 'cubic-bezier(.4,.0,.2,1)' });
    anim.onfinish = function () { dot.remove(); };
  }
  var toastTimer;
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('on'); }, 1800);
  }

  // ---------- drawer open/close ----------
  var drawerOpen = false, lastFocus = null;
  function openDrawer() {
    drawerOpen = true; lastFocus = document.activeElement;
    var scrim = $('#scrim'); scrim.hidden = false;
    requestAnimationFrame(function () { scrim.classList.add('on'); });
    $('#drawer').classList.add('open');
    $('#drawer').setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    renderCart();
    setTimeout(function () { $('#closeDrawer').focus(); }, 50);
  }
  function closeDrawer() {
    drawerOpen = false;
    var scrim = $('#scrim'); scrim.classList.remove('on');
    setTimeout(function () { if (!drawerOpen) scrim.hidden = true; }, 300);
    $('#drawer').classList.remove('open');
    $('#drawer').setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    renderCart();
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  // ---------- Fridays & countdown ----------
  function deadlineFor(friday) {
    var d = new Date(friday);
    d.setDate(d.getDate() - (5 - ORDER_DEADLINE_DAY));
    d.setHours(ORDER_DEADLINE_HOUR, 0, 0, 0);
    return d;
  }
  function upcomingFridays(n) {
    var out = [], now = new Date();
    var d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7));
    while (out.length < n) {
      if (deadlineFor(d) > now) out.push(new Date(d));
      d.setDate(d.getDate() + 7);
    }
    return out;
  }
  var fridays = upcomingFridays(FRIDAYS_TO_SHOW);
  var fmt = function (d) { return d.getDate() + '.' + (d.getMonth() + 1); };

  // Hebrew date, e.g. "י״ד בכסלו" (empty if the browser can't do it)
  function gematria(n) {
    if (n === 15) return 'ט״ו';
    if (n === 16) return 'ט״ז';
    var s = ['', 'י', 'כ', 'ל'][Math.floor(n / 10)] + ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'][n % 10];
    return s.length === 1 ? s + '׳' : s.slice(0, -1) + '״' + s.slice(-1);
  }
  function hebDate(d) {
    try {
      var parts = new Intl.DateTimeFormat('he-u-ca-hebrew', { day: 'numeric', month: 'long' }).formatToParts(d);
      var day = 0, month = '';
      parts.forEach(function (p) {
        if (p.type === 'day') day = parseInt(p.value, 10);
        if (p.type === 'month') month = p.value;
      });
      if (!day || !month) return '';
      if (month.charAt(0) !== 'ב') month = 'ב' + month;
      return gematria(day) + ' ' + month;
    } catch (e) { return ''; }
  }
  function fridayLabel(d) {
    var h = hebDate(d);
    return fmt(d) + (h ? ' (' + h + ')' : '');
  }

  function renderFridays() {
    $('#fridayChips').innerHTML = fridays.map(function (d, i) {
      var label = i === 0 ? 'השישי הקרוב' : (i === 1 ? 'שבוע הבא' : 'בעוד ' + i + ' שבועות');
      var h = hebDate(d);
      return '<label><input type="radio" name="friday" value="' + esc(fridayLabel(d)) + '"' + (i === 0 ? ' checked' : '') + '>' +
        '<span>' + (h ? 'שישי ' + h + '<em>' + fmt(d) + '</em>' : 'שישי ' + fmt(d)) + '<small>' + label + '</small></span></label>';
    }).join('');
  }

  function tick() {
    var dl = deadlineFor(fridays[0]);
    var ms = dl - new Date();
    if (ms <= 0) { fridays = upcomingFridays(FRIDAYS_TO_SHOW); renderFridays(); return tick(); }
    var d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60;
    $('[data-cd="d"]').textContent = d;
    $('[data-cd="h"]').textContent = h;
    $('[data-cd="m"]').textContent = m;
    $('#deadlineText').textContent = 'ההזמנות לשישי ' + fridayLabel(fridays[0]) + ' נסגרות בעוד';
  }

  // ---------- WhatsApp order ----------
  function buildMessage(form) {
    var fd = new FormData(form);
    var lines = ['שלום! 🎀 אני רוצה להזמין מ-AYALLA\'S:', ''];
    Object.keys(cart).forEach(function (id) {
      var p = byId[id];
      lines.push('• ' + cart[id] + ' × ' + p.name + ' — ' + money(p.price * cart[id]));
    });
    if (deliveryFee()) {
      lines.push('', 'סכום המוצרים: ' + money(total()));
      lines.push('משלוח: ' + money(deliveryFee()));
      lines.push('סה״כ לתשלום: ' + money(grandTotal()));
    } else {
      lines.push('', 'סה״כ: ' + money(total()));
    }
    lines.push('ליום שישי: ' + fd.get('friday'));
    var method = fd.get('method');
    lines.push('אופן קבלה: ' + method + (method === 'משלוח' && fd.get('address') ? ' — ' + fd.get('address').trim() : ''));
    lines.push('שם: ' + fd.get('name').trim());
    var notes = (fd.get('notes') || '').trim();
    if (notes) lines.push('הערות: ' + notes);
    lines.push('', 'תודה! 🤍');
    return lines.join('\n');
  }

  // encodeURIComponent leaves ' ! ( ) * as-is; WhatsApp cuts the text at an unencoded apostrophe
  function encodeAll(text) {
    return encodeURIComponent(text).replace(/[!'()*]/g, function (c) {
      return '%' + c.charCodeAt(0).toString(16).toUpperCase();
    });
  }

  function sendOrder() {
    var form = $('#orderForm');
    var err = $('#formError');
    var name = form.elements.name, addr = form.elements.address;
    var isDelivery = form.elements.method.value === 'משלוח';
    name.classList.remove('invalid'); addr.classList.remove('invalid');
    err.textContent = '';
    if (!count()) { err.textContent = 'הסל ריק — הוסיפו משהו טעים 🙂'; return; }
    if (!name.value.trim()) { name.classList.add('invalid'); err.textContent = 'נשמח לדעת את שמכם'; name.focus(); return; }
    if (isDelivery && !addr.value.trim()) { addr.classList.add('invalid'); err.textContent = 'חסרה כתובת למשלוח'; addr.focus(); return; }
    var url = 'https://wa.me/' + WHATSAPP_NUMBER + '?text=' + encodeAll(buildMessage(form));
    // open through a real link click (no double-open, works in mobile in-app browsers)
    var a = document.createElement('a');
    a.href = url; a.target = '_blank'; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();

    // order handed to WhatsApp -> empty the cart for the next order
    Object.keys(cart).forEach(function (id) { delete cart[id]; refreshCard(id); });
    saveCart();
    form.elements.notes.value = '';
    closeDrawer();
    toast('ההזמנה הועברה לוואטסאפ 🤍');
  }

  // ---------- events ----------
  document.addEventListener('click', function (e) {
    var add = e.target.closest('[data-add]');
    if (add) { setQty(add.dataset.add, (cart[add.dataset.add] || 0) + 1, add); return; }
    var btn = e.target.closest('.qty button');
    if (btn) {
      var id = btn.parentElement.dataset.id;
      var delta = btn.dataset.act === 'inc' ? 1 : -1;
      setQty(id, (cart[id] || 0) + delta, delta > 0 ? btn : null);
      return;
    }
  });
  $('#topCart').addEventListener('click', openDrawer);
  $('#cartbar').addEventListener('click', openDrawer);
  $('#closeDrawer').addEventListener('click', closeDrawer);
  $('#scrim').addEventListener('click', closeDrawer);
  $('#emptyToMenu').addEventListener('click', function () { closeDrawer(); location.hash = '#menu'; });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && drawerOpen) closeDrawer(); });
  $('#sendWa').addEventListener('click', sendOrder);
  $('#orderForm').addEventListener('submit', function (e) { e.preventDefault(); sendOrder(); });
  $('#orderForm').addEventListener('change', function (e) {
    if (e.target.name === 'method') {
      $('#addrField').hidden = e.target.value !== 'משלוח';
      renderCart();
    }
  });

  // ---------- scroll: reveal, parallax, header ----------
  function setupReveal() {
    var els = $$('.reveal');
    if (!('IntersectionObserver' in window)) { els.forEach(function (el) { el.classList.add('in'); }); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    els.forEach(function (el) { io.observe(el); });
  }

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var px = $$('[data-parallax]');
  var topbar = $('#topbar');
  var ticking = false;
  function onScroll() {
    var y = window.scrollY;
    topbar.classList.toggle('solid', y > window.innerHeight * 0.6);
    if (!reduce) {
      px.forEach(function (el) {
        var r = el.parentElement.getBoundingClientRect();
        if (r.bottom < 0 || r.top > window.innerHeight) return;
        var speed = parseFloat(el.dataset.parallax);
        var offset = (r.top + r.height / 2 - window.innerHeight / 2) * -speed;
        el.style.transform = 'translate3d(0,' + offset.toFixed(1) + 'px,0) scale(1.06)';
      });
    }
    ticking = false;
  }
  window.addEventListener('scroll', function () {
    if (!ticking) { requestAnimationFrame(onScroll); ticking = true; }
  }, { passive: true });
  window.addEventListener('resize', onScroll);

  // ---------- init ----------
  $$('[data-delivery-fee]').forEach(function (el) { el.textContent = '+' + DELIVERY_FEE + ' ₪'; });
  renderCards();
  renderFridays();
  renderCart();
  setupReveal();
  onScroll();
  tick();
  setInterval(tick, 30000);
})();
