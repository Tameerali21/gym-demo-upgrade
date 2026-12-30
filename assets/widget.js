/* Kai — "Never Miss a Customer" demo chat engine (gym / fitness coaching edition).
   100% client-side. No network calls, no tracking. Works from file:// .
   Test hooks: ?fast=1 skips delays; window.__maya exposes state + send(). */
(function () {
  'use strict';

  var qs = new URLSearchParams(location.search);
  var FAST = qs.get('fast') === '1';

  /* ---------- business profile (personalizable via ?biz= etc.) ---------- */
  var BIZ = {
    name:    qs.get('biz')     || 'VoltHaus Performance Coaching',
    tagline: qs.get('tagline') || 'Online Fitness & Performance Coaching',
    city:    qs.get('city')    || 'Raleigh, NC',
    address: qs.get('addr') || qs.get('address') || '214 Fayetteville St, Raleigh, NC 27601',
    phone:   qs.get('phone')   || '(919) 555-0148',
    host: 'Kai'
  };
  // short ref prefix from the name's initials, e.g. "VoltHaus Performance" -> "VP", "Hessey Performance" -> "HP"
  BIZ.refPrefix = (BIZ.name.split(/\s+/).map(function (w) { return w.charAt(0); }).filter(function (c) { return /[A-Za-z]/.test(c); }).join('').slice(0, 2).toUpperCase()) || 'VP';

  /* apply personalization to the page */
  function personalize() {
    document.querySelectorAll('[data-biz="name"]').forEach(function (el) { el.textContent = BIZ.name; });
    document.querySelectorAll('[data-biz="tagline"]').forEach(function (el) { el.textContent = BIZ.tagline; });
    document.querySelectorAll('[data-biz="city"]').forEach(function (el) { el.textContent = BIZ.city; });
    document.querySelectorAll('[data-biz="address"]').forEach(function (el) { el.textContent = BIZ.address; });
    document.querySelectorAll('[data-biz="phone"]').forEach(function (el) { el.textContent = BIZ.phone; });
    /* tap-to-call must dial the personalized number, not the hardcoded default (fleet QA rule).
       digits-and-plus-only in the href so a hostile ?phone= param can't smuggle markup/JS. */
    document.querySelectorAll('#call-cta, a[data-biz="phone"]').forEach(function (el) { el.setAttribute('href', 'tel:' + String(BIZ.phone).replace(/[^+\d]/g, '')); });
    document.querySelectorAll('[data-biz="host"]').forEach(function (el) { el.textContent = BIZ.host; });
    document.querySelectorAll('[data-biz="host-initial"]').forEach(function (el) { el.textContent = BIZ.host.charAt(0); });
    /* addr-card heading (fleet pattern: explicit id binding) */
    var ab = document.getElementById('addr-biz');
    if (ab) ab.textContent = BIZ.name;
    document.title = BIZ.name + ' — ' + BIZ.tagline + ' | ' + BIZ.city;
  }
  /* ---------- deep personalization: ?services= ?hours= ----------
     services: pipe-separated REAL service names -> rendered into the services grid (max 8).
     hours: pipe-separated "Day(s): time" pairs -> rendered into the hours table (max 6).
     Graceful fallback: the page keeps its built-in fictional content when a param is absent. */
  function dpEsc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function deepPersonalize() {
    var svc = qs.get('services');
    if (svc) {
      var items = svc.split('|').map(function (s) { return s.trim(); }).filter(function (s) { return s; }).slice(0, 8);
      var grid = document.querySelector('#services .menu-grid, #menu .menu-grid, #rooms .menu-grid, #practice .menu-grid, #services .cards');
      if (grid && items.length) {
        var isCards = grid.classList.contains('cards');
        grid.innerHTML = items.map(function (name) {
          var n = dpEsc(name);
          if (isCards) {
            return '<div class="card"><div class="ico">&#10003;</div><h3>' + n + '</h3>' +
              '<p>Offered at ' + dpEsc(BIZ.name) + ' &mdash; chat below for details &amp; pricing.</p></div>';
          }
          return '<div class="menu-card"><div class="cat">Programme</div><h3>' + n + '</h3>' +
            '<p>Offered at ' + dpEsc(BIZ.name) + ' &mdash; ask ' + dpEsc(BIZ.host) + ' below for details &amp; pricing.</p></div>';
        }).join('');
      }
    }
    var hrs = qs.get('hours');
    if (hrs) {
      var rows = hrs.split('|').map(function (s) { return s.trim(); }).filter(function (s) { return s; }).slice(0, 6);
      var table = document.querySelector('table.hours') || document.querySelector('#visit table');
      if (table && rows.length) {
        var chatCell = null;
        Array.prototype.forEach.call(table.rows, function (r) {
          if (/chat/i.test(r.textContent) && r.cells[1]) chatCell = r.cells[1].innerHTML;
        });
        var html = rows.map(function (r) {
          var i = r.indexOf(':');
          var day = (i > 0 ? r.slice(0, i) : r).trim();
          var time = (i > 0 ? r.slice(i + 1) : '').trim();
          return '<tr><td>' + dpEsc(day) + '</td><td>' + dpEsc(time) + '</td></tr>';
        }).join('');
        if (chatCell) html += '<tr><td>Chat with ' + dpEsc(BIZ.host) + '</td><td>' + chatCell + '</td></tr>';
        table.innerHTML = html;
      }
    }
  }


  /* ---------- leads (localStorage only) ---------- */
  var LEAD_KEY = 'nmc_gym_leads';
  var leads = [];
  try { leads = JSON.parse(localStorage.getItem(LEAD_KEY) || '[]'); } catch (e) { leads = []; }
  function saveLead(l) {
    l.at = new Date().toISOString(); l.biz = BIZ.name;
    leads.push(l);
    try { localStorage.setItem(LEAD_KEY, JSON.stringify(leads)); } catch (e) {}
    renderInbox(); /* keep the prospect-visible inbox panel live */
  }

  /* ---------- captured-leads inbox preview (prospect-visible panel) ---------- */
  var inboxEls = null;
  function inboxDom() {
    if (!inboxEls) {
      var p = document.getElementById('inbox-panel'),
          l = document.getElementById('inbox-list'),
          t = document.getElementById('inbox-toggle'),
          c = document.getElementById('inbox-count');
      if (!p || !l || !t) return null;
      inboxEls = { panel: p, list: l, toggle: t, count: c };
    }
    return inboxEls;
  }
  function fmtLeadTime(iso) {
    try {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return iso || '';
      return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
    } catch (e) { return iso || ''; }
  }
  function renderInbox() {
    var dom = inboxDom();
    if (!dom) return;
    if (dom.count) dom.count.textContent = String(leads.length);
    if (!leads.length) {
      dom.list.innerHTML = '<div class="inbox-empty"><b>No leads yet</b> &mdash; try the &#127769; 11:42 PM after-hours flow in the chat &mdash; the captured lead will appear right here.</div>';
      return;
    }
    dom.list.innerHTML = leads.slice().reverse().map(function (l) {
      var when = l.at
        ? '<time datetime="' + escapeHtml(l.at) + '">' + escapeHtml(fmtLeadTime(l.at)) + '</time>'
        : '&mdash;';
      var detail = (l.details && l.details !== '\u2014' && l.details !== '-')
        ? '<div class="lead-detail">&ldquo;' + escapeHtml(l.details) + '&rdquo;</div>'
        : '';
      return '<div class="lead-row">' +
        '<span class="lead-name">' + escapeHtml(l.name || '\u2014') + '</span>' +
        '<span class="lead-tag">' + escapeHtml(l.topic || 'Lead') + '</span>' +
        '<span class="lead-phone">' + escapeHtml(l.phone || '\u2014') + '</span>' +
        '<span class="lead-src">' + escapeHtml(l.source || '') + '</span>' +
        '<div class="lead-when">Captured ' + when + '</div>' +
        detail +
        '</div>';
    }).join('');
  }

  /* ---------- dom ---------- */
  var panel, msgs, chipsBox, input, bubble, unread, closeBtn;
  var opened = false, autoOpened = false, greeted = false;

  /* conversation state */
  var S = {
    mode: 'idle',          // idle | booking | afterhours | review | quiz | prepquiz | schedquiz | nutriquiz | recoveryquiz | trialquiz | goalquiz | strengthquiz | competitionquiz | signaturequiz
    step: 0,
    booking: {},
    ah: {},
    quiz: {},
    prepquiz: {},
    nutriquiz: {},
    recoveryquiz: {},
    trialquiz: {},
    goalquiz: {},
    strengthquiz: {},
    competitionquiz: {},
    signaturequiz: {},
    lastTopic: null
  };

  function $(id) { return document.getElementById(id); }

  function delay(ms) {
    return new Promise(function (res) { setTimeout(res, FAST ? 0 : ms); });
  }

  function scrollDown() { msgs.scrollTop = msgs.scrollHeight; }

  function el(tag, cls, html) {
    var d = document.createElement(tag);
    if (cls) d.className = cls;
    if (html !== undefined) d.innerHTML = html;
    return d;
  }

  /* ---------- rendering ---------- */
  function addUser(text) {
    var row = el('div', 'mrow user');
    row.appendChild(el('div', 'bubble', escapeHtml(text)));
    msgs.appendChild(row); scrollDown();
  }

  function addBot(html, opts) {
    var row = el('div', 'mrow bot');
    row.appendChild(el('div', 'mavatar', BIZ.host.charAt(0)));
    var b = el('div', 'bubble', html);
    row.appendChild(b);
    msgs.appendChild(row);
    if (opts && opts.notice) b.classList.add('notice');
    scrollDown();
    return b;
  }

  function addNotice(html) {
    var row = el('div', 'mrow bot');
    row.appendChild(el('div', 'notice', html));
    row.style.maxWidth = '100%';
    msgs.appendChild(row); scrollDown();
  }

  function addDashCard(rows) {
    var row = el('div', 'mrow bot');
    var card = el('div', 'dashcard');
    card.appendChild(el('div', 'dl-head', '&#128203; Saved to your dashboard'));
    rows.forEach(function (r) {
      card.appendChild(el('div', 'dl-row', '<span>' + r[0] + ':</span> <b>' + escapeHtml(r[1]) + '</b>'));
    });
    row.appendChild(card);
    row.style.maxWidth = '100%';
    msgs.appendChild(row); scrollDown();
  }

  function showTyping() {
    var row = el('div', 'mrow bot', '');
    row.id = 'maya-typing-row';
    row.appendChild(el('div', 'mavatar', BIZ.host.charAt(0)));
    var b = el('div', 'bubble typing', '<i></i><i></i><i></i>');
    row.appendChild(b);
    msgs.appendChild(row); scrollDown();
  }
  function hideTyping() {
    var t = $('maya-typing-row');
    if (t) t.remove();
  }

  function setChips(list) {
    chipsBox.innerHTML = '';
    (list || []).forEach(function (c) {
      var btn = el('button', 'chip', c.label);
      btn.type = 'button';
      btn.addEventListener('click', function () { userSays(c.value || btn.textContent, c.silent); });
      chipsBox.appendChild(btn);
    });
    scrollDown();
  }

  function showStars() {
    chipsBox.innerHTML = '';
    var wrap = el('div', 'stars-row');
    for (var i = 1; i <= 5; i++) {
      (function (n) {
        var s = el('button', 'star-btn', '&#11088;');
        s.type = 'button';
        s.setAttribute('aria-label', n + ' star' + (n > 1 ? 's' : ''));
        s.addEventListener('click', function () { pickStars(n); });
        wrap.appendChild(s);
      })(i);
    }
    chipsBox.appendChild(wrap);
    scrollDown();
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------- tap-to-call helper (fleet standard) ----------
     href is digits-and-plus-only (XSS-safe even from a hostile ?phone= param);
     the visible text reuses the normal phone escaping. */
  function callLinkHtml() {
    var href = 'tel:' + String(BIZ.phone).replace(/[^+\d]/g, '');
    return '<a class="call-link" href="' + escapeHtml(href) + '">&#128222; Call ' + escapeHtml(BIZ.phone) + '</a>';
  }

  /* ---------- bot speech ---------- */
  function say(html, chips, opts) {
    showTyping();
    var wait = Math.min(700 + html.length * 6, 1900);
    return delay(wait).then(function () {
      hideTyping();
      addBot(html);
      setChips(chips);
    });
  }

  function sayMany(items) {
    // items: [{html, chips, notice, dash}]
    var p = Promise.resolve();
    items.forEach(function (it) {
      p = p.then(function () {
        showTyping();
        var wait = Math.min(600 + (it.html || '').length * 5, 1700);
        return delay(wait).then(function () {
          hideTyping();
          if (it.dash) { addDashCard(it.dash); }
          else if (it.notice) { addNotice(it.html); }
          else { addBot(it.html); }
          setChips(it.chips);
        });
      });
    });
    return p;
  }

  /* ---------- helpers ---------- */
  function makeRef() {
    var chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    var r = '';
    for (var i = 0; i < 5; i++) r += chars.charAt(Math.floor(Math.random() * chars.length));
    return BIZ.refPrefix + '-' + r;
  }

  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  /* word-start keyword match (proven 2026-10-03 standard): "anywhere" must not
     trigger the "where" branch, "recall" must not trigger the "call you" branch,
     "foreclosure" must not trip the "close" hours keyword, "starving" must not
     trip the "stars" review branch. Prefix keywords like 'schedul'/'nutrit'
     still match 'schedule'/'nutrition'; phrases keep word-start match. */
  function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function has(t) {
    var words = Array.prototype.slice.call(arguments, 1);
    return words.some(function (w) {
      return new RegExp('(^|[^a-z])' + escRe(w)).test(t);
    });
  }

  /* ---------- intent answers ---------- */
  function hoursHtml() {
    return '<b>Coaching hours:</b><br>Mon&ndash;Fri &middot; 6 AM &ndash; 8 PM<br>' +
      'Saturday &middot; 8 AM &ndash; 12 PM<br>Sunday &middot; rest day<br><br>' +
      'Discovery calls and check-ins run in those hours &mdash; but I answer messages <b>24/7</b>. Want me to book your free discovery call?';
  }

  function pricingHtml() {
    return 'Here&rsquo;s the full menu &mdash; these are the <b>demo prices</b> listed on this page:<br><br>' +
      '&#127947; <b>1:1 Online Coaching</b> &mdash; $249/mo<br>' +
      '&#128293; <b>12-Week Signature Programme</b> &mdash; $599 one-time<br>' +
      '&#9889; <b>Hybrid Coaching</b> &mdash; $349/mo<br>' +
      '&#128101; <b>Small-Group Coaching</b> (max 6) &mdash; $149/mo<br>' +
      '&#129367; <b>Nutrition Check-Ins</b> add-on &mdash; $79/mo<br>' +
      '&#127942; <b>Competition Prep</b> &mdash; $449/mo<br><br>' +
      'Every plan starts with a <b>free discovery call</b> &mdash; no card, no pressure. Want me to book yours?';
  }

  function servicesHtml() {
    return 'Everything is built around one thing: a plan you&rsquo;ll actually follow. &#128170;<br><br>' +
      'Ask me about <b>1:1 coaching</b>, the <b>12-week signature programme</b>, <b>nutrition check-ins</b> or <b>competition prep</b> &mdash; or ask for <b>prices</b> and I&rsquo;ll list them all. ' +
      'Or skip ahead: shall I book your <b>free discovery call</b>?';
  }

  function signatureHtml() {
    return 'The <b>12-Week Signature Programme</b> is our flagship: a full training block built around your goal, nutrition targets set from week 1, and weekly check-ins so the plan adapts as you progress. &#128293;<br><br>' +
      'It&rsquo;s <b>$599 one-time</b> (demo price) &mdash; and it starts with a free discovery call so we can check it&rsquo;s the right fit before you commit. Book yours?';
  }

  function nutritionHtml() {
    return 'Nutrition is half the result. &#129367;<br><br>' +
      'With <b>Nutrition Check-Ins ($79/mo add-on)</b> you send your food diary each week and get macro targets adjusted to your training &mdash; no crash diets, no banned foods. ' +
      'It&rsquo;s included free inside the 12-Week Signature Programme. Want to talk it through on a free discovery call?';
  }

  function oneOnOneHtml() {
    return '<b>1:1 Online Coaching</b> is the full package: a custom programme built for your goal and schedule, weekly check-ins, nutrition targets, and direct message access to the coach. &#127947;<br><br>' +
      'It&rsquo;s <b>$249/mo</b> (demo price) with no lock-in contract &mdash; and it starts with a free discovery call. Shall I book you in?';
  }

  function groupHtml() {
    return '<b>Small-Group Coaching</b> keeps the crew tiny &mdash; max 6 people per group &mdash; so you still get individual targets and form checks, at <b>$149/mo</b> (demo price). &#128101;<br><br>' +
      'Great if you train better with people counting on you. Want a free discovery call to see if a group fits?';
  }

  function compHtml() {
    return '<b>Competition Prep</b> is our advanced track: full prep programming, peak-week planning, posing check-ins, and show-day support &mdash; <b>$449/mo</b> (demo price). &#127942;<br><br>' +
      'It&rsquo;s application-only so the coach can check your timeline is realistic. A free discovery call is the first step &mdash; book one?';
  }

  function onlineHtml() {
    return 'All coaching is delivered <b>online</b> &mdash; you train wherever you are: home, gym, or a hotel room at 6 AM. &#128241;<br><br>' +
      'Your programme lives in the coaching app, you send form-check videos, and we adjust everything at your weekly check-in. Hybrid clients add one in-person session a month at our HQ in ' + escapeHtml(BIZ.city) + '. Sound good?';
  }

  function resultsHtml() {
    return 'Honest answer: <b>nobody can promise you a number on the scale</b> &mdash; and you should run from any coach who does. &#127939;<br><br>' +
      'What we <i>can</i> promise: a plan built for you, weekly check-ins, and adjustments when life gets in the way. Clients who follow the plan consistently see steady, measurable progress. Want a realistic plan for your goal? Book a free discovery call.';
  }

  function injuryHtml() {
    return 'Quick note on that: we&rsquo;re coaches, not doctors &mdash; if you&rsquo;re injured or managing a medical condition, please get cleared by your physician first. &#129658;<br><br>' +
      'Once you&rsquo;re cleared, we adapt training around limitations all the time. Want to talk it through on a free discovery call?';
  }

  function defaultChips() {
    return [
      { label: '&#129522; 60-sec training quiz', value: 'quiz' },
      { label: '&#128203; 60-sec consult-prep quiz', value: 'prep quiz' },
      { label: '&#128467; 60-sec schedule-fit quiz', value: 'schedule quiz' },
      { label: '&#129367; 60-sec nutrition quiz', value: 'nutrition quiz' },
      { label: '&#129496; 60-sec recovery quiz', value: 'recovery quiz' },
      { label: '&#127915; 60-sec trial-class quiz', value: 'trial-class quiz' },
      { label: '&#127919; 60-sec goal quiz', value: 'goal quiz' },
      { label: '&#127947; 60-sec strength quiz', value: 'strength quiz' },
      { label: '&#127942; 60-sec competition quiz', value: 'competition quiz' },
      { label: '&#128293; 60-sec signature quiz', value: 'signature quiz' },
      { label: '&#9889; 60-sec hybrid quiz', value: 'hybrid quiz' },
      { label: '&#129517; 60-sec accountability quiz', value: 'accountability quiz' },
      { label: '&#128257; 60-sec consistency quiz', value: 'consistency quiz' },
      { label: '&#128170; Programmes &amp; prices' },
      { label: '&#128197; Book a free discovery call' },
      { label: '&#127769; After-hours demo' },
      { label: '&#11088; Rate your experience' }
    ];
  }

  function greet() {
    greeted = true;
    return say(
      'Hey! I\'m <b>' + escapeHtml(BIZ.host) + '</b>, ' + escapeHtml(BIZ.name) + '\'s coaching coordinator. &#128170;<br><br>' +
      'Ask me about <b>programmes</b>, <b>prices</b> or <b>nutrition</b> &mdash; or I can book your <b>free discovery call</b> right now. What are you working towards?',
      defaultChips()
    );
  }

  /* ---------- flows ---------- */
  var GOALS = ['Fat Loss', 'Build Muscle', 'Athletic Performance', 'General Fitness', 'Nutrition Coaching'];

  function startBooking() {
    S.mode = 'booking'; S.step = 0; S.booking = {};
    return say('Love it &mdash; your first step is a <b>free discovery call</b> with the coach (20 minutes, zero pressure). <b>What\'s your main goal?</b>',
      GOALS.map(function (g) { return { label: g }; }));
  }

  function bookingStep(text) {
    var t = text.toLowerCase().trim();
    if (S.step === 0) {
      var goal = 'General Fitness';
      if (has(t, 'fat', 'lose', 'weight loss', 'weight', 'slim', 'lean out')) goal = 'Fat Loss';
      else if (has(t, 'muscle', 'bulk', 'gain muscle', 'build', 'bigger', 'hypertrophy')) goal = 'Build Muscle';
      else if (has(t, 'performance', 'athletic', 'sport', 'strength', 'faster', 'compete', 'competition')) goal = 'Athletic Performance';
      else if (has(t, 'nutrition', 'food', 'diet', 'meal', 'macro', 'eat')) goal = 'Nutrition Coaching';
      else if (has(t, 'general', 'fit', 'fitness', 'healthy', 'start', 'beginner', 'shape')) goal = 'General Fitness';
      S.booking.goal = goal; S.step = 1;
      return say('<b>' + escapeHtml(goal) + '</b> &mdash; perfect, that\'s exactly what the discovery call is for. <b>What\'s your name?</b>');
    }
    if (S.step === 1) {
      var name = text.trim();
      if (name.length < 2 || name.length > 40) {
        return say('And your <b>name</b> for the booking?');
      }
      S.booking.name = name; S.step = 2;
      return say('Thanks, ' + escapeHtml(cap(name.split(' ')[0])) +
        '! Want a <b>text reminder</b> before your call? Drop your number &mdash; or skip it.',
        [{ label: 'Skip', value: 'skip' }]);
    }
    if (S.step === 2) {
      var digits = t.replace(/\D/g, '');
      if (t !== 'skip' && digits.length < 7) {
        return say('Hmm, that doesn\'t look like a complete number &mdash; mind double-checking it? <i>(or tap Skip)</i>',
          [{ label: 'Skip', value: 'skip' }]);
      }
      if (t !== 'skip') S.booking.phone = text.trim();
      S.step = 3;
      return say('<b>Which day</b> works best for your call?',
        [{ label: 'Tomorrow' }, { label: 'Monday' }, { label: 'Wednesday' }, { label: 'Saturday' }]);
    }
    if (S.step === 3) {
      var day = 'Monday';
      if (has(t, 'tomorrow', 'today')) day = 'Tomorrow';
      else {
        var dm = t.match(/monday|tuesday|wednesday|thursday|friday|saturday|sunday/);
        if (dm) day = cap(dm[0]);
      }
      S.booking.day = day; S.step = 4;
      return say('<b>' + escapeHtml(day) + '</b> it is. <b>Morning or evening</b> &mdash; what time suits you?',
        [{ label: '7:00 AM' }, { label: '9:00 AM' }, { label: '12:00 PM' }, { label: '5:30 PM' }, { label: '7:00 PM' }]);
    }
    if (S.step === 4) {
      var tm = t.match(/\d{1,2}(:\d{2})?\s*(am|pm)?/);
      if (!tm) {
        return say('What <b>time</b> should I hold for you? <i>(e.g. 5:30 PM)</i>',
          [{ label: '7:00 AM' }, { label: '12:00 PM' }, { label: '5:30 PM' }]);
      }
      var time = text.trim();
      if (!/am|pm/i.test(time)) time += ' PM';
      var ref = makeRef();
      S.booking.ref = ref;
      var line = '<b>&#9989; You\'re booked in!</b><br><br><b>Free discovery call &middot; ' + escapeHtml(S.booking.goal) + '</b> &middot; ' +
        escapeHtml(S.booking.day) + ' at <b>' + escapeHtml(time) + '</b><br>Name: <b>' + escapeHtml(S.booking.name) + '</b><br>' +
        'Reference: <span class="ref">' + ref + '</span><br><br>';
      if (S.booking.phone) line += 'We\'ll text your reminder. ';
      line += 'The coach will call you at your chosen time &mdash; have your questions ready. Anything else I can help with?<br><br>Prefer to talk it through? ' + callLinkHtml();
      S.mode = 'idle'; S.step = 0;
      return say(line, [{ label: '&#128170; Programmes & prices' }, { label: '&#128336; Hours & HQ' }]);
    }
  }

  function startAfterHours() {
    S.mode = 'afterhours'; S.step = 0; S.ah = {};
    return sayMany([
      {
        notice: true,
        html: '&#127769; <b>It\'s 11:42 PM</b> &mdash; the coach is done training clients for the day, but I\'m ' + escapeHtml(BIZ.host) +
          ', ' + escapeHtml(BIZ.name) + '\'s coaching coordinator, and I never clock out. <b>No enquiry waits till morning.</b>'
      },
      { html: 'Thinking about getting started? Leave your <b>name</b> and I\'ll make sure the coach sees you first tomorrow &mdash; <b>new enquiries jump the queue</b>.' }
    ]);
  }

  function afterHoursStep(text) {
    var t = text.trim();
    if (S.step === 0) {
      if (t.length < 2 || t.length > 40 || /\d/.test(t)) {
        return say('What <b>name</b> should I save this under?');
      }
      S.ah.name = t; S.step = 1;
      return say('Thanks, ' + escapeHtml(cap(t.split(' ')[0])) + '! And the best <b>number</b> for the coach to reach you on tomorrow?');
    }
    if (S.step === 1) {
      var digits = t.replace(/\D/g, '');
      if (digits.length < 7) {
        return say('Hmm, that doesn\'t look like a complete number &mdash; mind double-checking it? <i>(digits only is fine)</i>');
      }
      S.ah.phone = t; S.step = 2;
      return say('Got it. Last one &mdash; <b>what\'s your goal?</b> <i>(e.g. "lose fat", "build muscle")</i>',
        [{ label: 'Lose fat', value: 'Fat loss goal' }, { label: 'Build muscle', value: 'Muscle gain goal' }, { label: 'Perform better', value: 'Performance goal' }, { label: 'Skip', value: 'skip' }]);
    }
    if (S.step === 2) {
      S.ah.concern = (t.toLowerCase() === 'skip') ? 'General enquiry' : t;
      saveLead({ name: S.ah.name, phone: S.ah.phone, concern: S.ah.concern, topic: S.ah.concern, details: '—', source: 'after-hours 11:42 PM' });
      S.mode = 'idle'; S.step = 0;
      return sayMany([
        { html: '<b>&#9989; Saved!</b> The coach will reach out <b>first thing tomorrow</b> &mdash; no need to lie awake wondering if anyone saw your message.' },
        {
          dash: [
            ['New lead', S.ah.name],
            ['Phone', S.ah.phone],
            ['Goal', S.ah.concern],
            ['Captured', '11:42 PM (after hours)']
          ]
        },
        {
          html: 'That\'s the whole point &mdash; <b>every late-night "I need to change" moment becomes a booked call</b>, not a lead lost to the next coach. Anything else tonight?',
          chips: defaultChips()
        }
      ]);
    }
  }

  function startReview() {
    S.mode = 'review'; S.step = 0;
    return say('We\'d love to hear it &mdash; <b>how is your coaching going?</b> Tap the stars:').then(function () {
      showStars();
    });
  }

  function pickStars(n) {
    chipsBox.innerHTML = '';
    addUser('\u2B50'.repeat(n));
    if (n === 5) {
      S.mode = 'idle';
      say('That fired the whole team up! &#128525;<br><br>Would you <b>share that on Google</b>? It genuinely keeps a small coaching business like ours growing.',
        [{ label: 'Not now', value: 'not now' }]).then(function () {
          var row = document.querySelector('#maya-msgs .mrow.bot:last-child .bubble');
          if (row) {
            var a = document.createElement('a');
            a.className = 'gbtn'; a.href = 'https://www.google.com/maps'; a.target = '_blank'; a.rel = 'noopener';
            a.textContent = '\u2B50 Leave a Google review';
            row.appendChild(document.createElement('br'));
            row.appendChild(a); scrollDown();
          }
        });
    } else {
      S.mode = 'review'; S.step = 1;
      say('Thank you for being honest &mdash; that\'s how we get better. <b>What could we do better</b> next time?');
    }
  }

  function reviewStep(text) {
    S.mode = 'idle'; S.step = 0;
    saveLead({ name: '(review feedback)', phone: '\u2014', topic: 'Private feedback', details: text.trim(), source: 'review routing' });
    return say('<b>Noted &mdash; truly.</b> The coach will personally follow up on this.<br><br>' +
      'We\'d love a chance to earn those last stars back. Can I book you a <b>free follow-up call</b> to make it right?',
      [{ label: '&#128197; Book a free discovery call' }, { label: 'No thanks', value: 'no thanks' }]);
  }

  /* ---------- 60-sec training quiz (lead-capture, fleet port 2026-10-25, salon pattern) ----------
     HONESTY (hard rule): Kai NEVER invents results, guarantees, before/afters, prices
     beyond the demo prices already labelled on this page, or availability — the quiz
     promises a personalized training-plan recommendation from the coach, nothing more.
     ROUTER AUDIT 2026-10-25: NO gym router keyword starts with 'qui', so the chip
     value 'quiz' can never be hijacked; and none of the trigger phrases below
     word-start-match an existing keyword (the real-estate 'buy'/'buyer' class does
     not apply here — 'programme' was deliberately NOT used as a trigger phrase,
     because it IS an existing services keyword). */
  var QUIZ_GOALS = ['Fat Loss', 'Build Muscle', 'Athletic Performance', 'General Fitness', 'Nutrition Coaching'];
  var QUIZ_PROGRAMMES = ['1:1 Online Coaching', '12-Week Signature Programme', 'Hybrid Coaching', 'Small-Group Coaching', 'Nutrition Check-Ins', 'Competition Prep'];
  var QUIZ_TIMELINES = ['ASAP', 'This week', 'This month', 'Just exploring'];

  function canonChoice(t, options) {
    var tl = t.toLowerCase();
    for (var i = 0; i < options.length; i++) {
      if (tl === options[i].toLowerCase()) return options[i];
    }
    return t.trim().slice(0, 60); /* free text accepted, length-capped */
  }

  function startQuiz() {
    S.mode = 'quiz'; S.step = 0; S.quiz = {};
    return say('The <b>60-second training quiz!</b> &#129522;<br><br>' +
      'Three quick questions and I&rsquo;ll build your <b>training profile</b> &mdash; then the coach puts together a <b>personalized training-plan recommendation</b> for you. No spam, no guesswork.<br><br>' +
      '<b>What&rsquo;s your fitness goal?</b>',
      QUIZ_GOALS.map(function (c) { return { label: c }; }));
  }

  function quizStep(text) {
    var t = text.trim();
    if (S.step === 0) {
      S.quiz.goal = canonChoice(t, QUIZ_GOALS); S.step = 1;
      return say('Got it &mdash; <b>' + escapeHtml(S.quiz.goal) + '</b>. &#128170;<br><br><b>Which programme</b> interests you most?',
        QUIZ_PROGRAMMES.map(function (c) { return { label: c }; }));
    }
    if (S.step === 1) {
      S.quiz.programme = canonChoice(t, QUIZ_PROGRAMMES); S.step = 2;
      return say('Noted &mdash; <b>' + escapeHtml(S.quiz.programme) + '</b> it is. &#128170;<br><br><b>When</b> are you looking to start?',
        QUIZ_TIMELINES.map(function (x) { return { label: x }; }));
    }
    if (S.step === 2) {
      S.quiz.timeline = canonChoice(t, QUIZ_TIMELINES); S.step = 3;
      return say('Noted &mdash; <b>' + escapeHtml(S.quiz.timeline) + '</b>. &#128170;<br><br><b>What&rsquo;s your name</b> for the training profile?');
    }
    if (S.step === 3) {
      if (t.length < 2 || t.length > 40) {
        return say('And your <b>name</b> for the training profile?');
      }
      S.quiz.name = t; S.step = 4;
      return say('Thanks, ' + escapeHtml(cap(t.split(' ')[0])) + '! And the best <b>number</b> to send your training-plan recommendation to?');
    }
    if (S.step === 4) {
      var digits = t.replace(/\D/g, '');
      if (digits.length < 7) {
        return say('Hmm, that doesn\'t look like a complete number &mdash; mind double-checking it? <i>(digits only is fine)</i>');
      }
      S.quiz.phone = t;
      return finishQuiz();
    }
  }

  function finishQuiz() {
    var q = S.quiz;
    saveLead({
      name: q.name,
      phone: q.phone,
      topic: 'Training quiz — qualified lead',
      details: 'Goal ' + q.goal + ' · Programme ' + q.programme + ' · Timeline ' + q.timeline,
      source: 'training quiz'
    });
    S.mode = 'idle'; S.step = 0; S.quiz = {};
    return sayMany([
      { html: '<b>&#9989; Quiz complete!</b> &#129522;<br><br>Here&rsquo;s your training profile:' },
      {
        dash: [
          ['Goal', q.goal],
          ['Programme', q.programme],
          ['Timeline', q.timeline]
        ]
      },
      {
        html: 'The coach will put together your <b>personalized training-plan recommendation</b> and send it to your number. ' +
          'No invented promises here &mdash; your plan is built around your goal and schedule, and the free discovery call is where the coach confirms the details with you. ' +
          'That&rsquo;s the whole point &mdash; <b>every visitor becomes a coaching conversation</b>, not a lead lost to the next coach. Anything else I can help with?',
        chips: defaultChips()
      }
    ]);
  }

  /* ---------- 60-sec consult-prep quiz (fleet second-quiz port, 2026-10-30, salon pattern) ----------
     HONESTY (hard rule): Kai NEVER invents results, guarantees, before/afters, prices
     beyond the demo prices already labelled on this page, or availability — the quiz
     promises a personalized consultation/training plan built around the visitor's
     priority, plus what to bring to the first session, nothing more.
     ROUTER AUDIT 2026-10-30: the chip value 'prep quiz' contains 'quiz', so the
     training quiz's word-start 'quiz' match would hijack it (real-estate
     'buy'/'buyer' bug class, 2026-10-20) — hence the prep trigger sits BEFORE the
     training-quiz trigger. Gym-specific: it also sits BEFORE the booking branch,
     because booking's 'consult' keyword would otherwise hijack the 'consult prep
     quiz' phrase. Bare 'prep' alone triggers nothing. */
  var PREP_PRIORS = ['New to training', 'Trained before', 'Training regularly'];
  var PREP_PRIORITIES = ['Lose fat', 'Build muscle', 'Get stronger', 'Stay consistent'];

  function startPrepQuiz() {
    S.mode = 'prepquiz'; S.step = 0; S.prepquiz = {};
    return say('<b>&#128203; The 60-second consult-prep quiz!</b><br><br>' +
      'Two quick questions and I&rsquo;ll build your <b>consult-prep profile</b> &mdash; then the coach puts together a <b>personalized consultation plan</b> built around what matters most to you, plus what to bring to your first session. No spam, no guesswork.<br><br>' +
      '<b>First: what&rsquo;s your training experience?</b>',
      PREP_PRIORS.map(function (c) { return { label: c }; }));
  }

  function prepQuizStep(text) {
    var t = text.trim();
    if (S.step === 0) {
      S.prepquiz.prior = canonChoice(t, PREP_PRIORS); S.step = 1;
      return say('Got it &mdash; <b>' + escapeHtml(S.prepquiz.prior) + '</b>. &#128203;<br><br><b>What matters most</b> for your training?',
        PREP_PRIORITIES.map(function (x) { return { label: x }; }));
    }
    if (S.step === 1) {
      S.prepquiz.priority = canonChoice(t, PREP_PRIORITIES); S.step = 2;
      return say('Noted &mdash; <b>' + escapeHtml(S.prepquiz.priority) + '</b> it is. &#128203;<br><br><b>What&rsquo;s your name</b> for the consult-prep profile?');
    }
    if (S.step === 2) {
      if (t.length < 2 || t.length > 40) {
        return say('And your <b>name</b> for the consult-prep profile?');
      }
      S.prepquiz.name = t; S.step = 3;
      return say('Thanks, ' + escapeHtml(cap(t.split(' ')[0])) + '! And the best <b>number</b> to send your consultation plan to?');
    }
    if (S.step === 3) {
      var digits = t.replace(/\D/g, '');
      if (digits.length < 7) {
        return say('Hmm, that doesn\'t look like a complete number &mdash; mind double-checking it? <i>(digits only is fine)</i>');
      }
      S.prepquiz.phone = t;
      return finishPrepQuiz();
    }
  }

  function finishPrepQuiz() {
    var q = S.prepquiz;
    saveLead({
      name: q.name,
      phone: q.phone,
      topic: 'Consult-prep quiz — qualified lead',
      details: 'Prior ' + q.prior + ' · Priority ' + q.priority,
      source: 'consult-prep quiz'
    });
    S.mode = 'idle'; S.step = 0; S.prepquiz = {};
    return sayMany([
      { html: '<b>&#9989; Quiz complete!</b> &#128203;<br><br>Here&rsquo;s your consult-prep profile:' },
      {
        dash: [
          ['Prior', q.prior],
          ['Priority', q.priority]
        ]
      },
      {
        html: 'The coach will put together your <b>personalized consultation plan</b> built around your priority and send it to your number &mdash; plus what to bring to your first session (a note of your training history, any injuries or limitations, and your questions), so your first session is all signal, no guesswork. ' +
          'No invented promises here &mdash; your plan is built around your goal and schedule, and the free discovery call is where the coach confirms the details with you. ' +
          'That&rsquo;s the whole point &mdash; <b>every visitor becomes a coaching conversation</b>, not a lead lost to the next coach. Anything else I can help with?',
        chips: defaultChips()
      }
    ]);
  }


  /* ---------- 60-sec schedule-fit quiz (fleet third-quiz port, 2026-11-01, restaurant/real-estate/hotel pattern) ----------
     HONESTY (hard rule): Kai NEVER invents results, guarantees, before/afters, prices
     beyond the demo prices already labelled on this page, or availability — the quiz
     promises a personalized schedule-fit plan built around the visitor's format + preferred
     time, and the free discovery call is where the coach confirms the actual slot, nothing more.
     ROUTER AUDIT 2026-11-01: the chip value 'schedule quiz' contains 'quiz', so the
     training quiz's word-start 'quiz' match would hijack it (real-estate
     'buy'/'buyer' bug class, 2026-10-20) — hence the schedule trigger sits BEFORE the
     training-quiz trigger. It ALSO sits BEFORE the booking branch, because booking's
     'schedul' keyword word-start-matches 'schedule' itself. Bare 'schedule' alone
     triggers nothing new (it still falls through to booking, as before); bare 'quiz'
     still starts the training quiz; bare 'fit' triggers nothing. */
  var SCHED_FORMATS = ['1:1 online', 'Small group', 'Hybrid', 'App-only check-ins'];
  var SCHED_TIMES = ['Early morning', 'Lunchtime', 'Evening', 'Weekends only'];

  function startSchedQuiz() {
    S.mode = 'schedquiz'; S.step = 0; S.schedquiz = {};
    return say('<b>&#128467; The 60-second schedule-fit quiz!</b><br><br>' +
      'Two quick questions and I&rsquo;ll build your <b>schedule-fit profile</b> &mdash; then the coach puts together a <b>personalized schedule-fit plan</b> built around how and when you actually train, and confirms your slot on the free discovery call. No spam, no guesswork.<br><br>' +
      '<b>First: how do you like to train?</b>',
      SCHED_FORMATS.map(function (c) { return { label: c }; }));
  }

  function schedQuizStep(text) {
    var t = text.trim();
    if (S.step === 0) {
      S.schedquiz.format = canonChoice(t, SCHED_FORMATS); S.step = 1;
      return say('Got it &mdash; <b>' + escapeHtml(S.schedquiz.format) + '</b>. &#128467;<br><br><b>When</b> do you usually have time to train?',
        SCHED_TIMES.map(function (x) { return { label: x }; }));
    }
    if (S.step === 1) {
      S.schedquiz.time = canonChoice(t, SCHED_TIMES); S.step = 2;
      return say('Noted &mdash; <b>' + escapeHtml(S.schedquiz.time) + '</b> it is. &#128467;<br><br><b>What&rsquo;s your name</b> for the schedule-fit profile?');
    }
    if (S.step === 2) {
      if (t.length < 2 || t.length > 40) {
        return say('And your <b>name</b> for the schedule-fit profile?');
      }
      S.schedquiz.name = t; S.step = 3;
      return say('Thanks, ' + escapeHtml(cap(t.split(' ')[0])) + '! And the best <b>number</b> to send your schedule-fit plan to?');
    }
    if (S.step === 3) {
      var digits = t.replace(/\D/g, '');
      if (digits.length < 7) {
        return say('Hmm, that doesn\'t look like a complete number &mdash; mind double-checking it? <i>(digits only is fine)</i>');
      }
      S.schedquiz.phone = t;
      return finishSchedQuiz();
    }
  }

  function finishSchedQuiz() {
    var q = S.schedquiz;
    saveLead({
      name: q.name,
      phone: q.phone,
      topic: 'Schedule-fit quiz — qualified lead',
      details: 'Format ' + q.format + ' · Time ' + q.time,
      source: 'schedule-fit quiz'
    });
    S.mode = 'idle'; S.step = 0; S.schedquiz = {};
    return sayMany([
      { html: '<b>&#9989; Quiz complete!</b> &#128467;<br><br>Here&rsquo;s your schedule-fit profile:' },
      {
        dash: [
          ['Format', q.format],
          ['Time', q.time]
        ]
      },
      {
        html: 'The coach will put together your <b>personalized schedule-fit plan</b> built around your format and preferred time and send it to your number &mdash; and on the free discovery call the coach confirms the actual slot with you, so your training fits your life instead of fighting it. ' +
          'No invented promises here &mdash; no slot is held until the coach confirms it with you. ' +
          'That&rsquo;s the whole point &mdash; <b>every visitor becomes a coaching conversation</b>, not a lead lost to the next coach. Anything else I can help with?',
        chips: defaultChips()
      }
    ]);
  }

  /* ---------- 60-sec nutrition quiz (fleet fourth-quiz port, 2026-11-06, restaurant takeout pattern) ----------
     HONESTY (hard rule): Kai NEVER invents results, guarantees, before/afters, prices
     beyond the demo prices already labelled on this page, or availability — the quiz
     promises a personalized nutrition plan built around the visitor's struggle +
     approach, with macro targets, and the coach confirms the details on the free
     discovery call — no slot is held until the coach confirms it.
     ROUTER AUDIT 2026-11-06: the chip value 'nutrition quiz' contains 'quiz', so the
     training quiz's word-start 'quiz' match would hijack it (real-estate
     'buy'/'buyer' bug class, 2026-10-20) — hence the nutrition trigger sits FIRST,
     before the prep-quiz trigger. 'nutrition'/'nutrit' is also an existing
     service-branch keyword (nutritionHtml): bare 'nutrition' still reaches
     nutritionHtml; only the full phrase 'nutrition quiz' starts the quiz. Bare
     'quiz' still starts the training quiz; 'prep quiz' still starts the prep quiz;
     'schedule quiz' still starts the schedule-fit quiz. */
  var NUTRI_STRUGGLES = ['Portion sizes', 'Late-night snacking', 'No time to cook', 'Sweet tooth'];
  var NUTRI_APPROACHES = ['App tracking', 'Weekly check-ins', 'Simple meal plan', 'Not sure yet'];

  function startNutriQuiz() {
    S.mode = 'nutriquiz'; S.step = 0; S.nutriquiz = {};
    return say('<b>&#129367; The 60-second nutrition quiz!</b><br><br>' +
      'Two quick questions and I&rsquo;ll build your <b>nutrition profile</b> &mdash; then the coach puts together a <b>personalized nutrition plan</b> built around your biggest food struggle and the approach that fits your life, with macro targets to match your training. No spam, no guesswork.<br><br>' +
      '<b>First: what&rsquo;s your biggest food struggle?</b>',
      NUTRI_STRUGGLES.map(function (c) { return { label: c }; }));
  }

  function nutriQuizStep(text) {
    var t = text.trim();
    if (S.step === 0) {
      S.nutriquiz.struggle = canonChoice(t, NUTRI_STRUGGLES); S.step = 1;
      return say('Got it &mdash; <b>' + escapeHtml(S.nutriquiz.struggle) + '</b>. &#129367;<br><br><b>How</b> would you like to tackle it?',
        NUTRI_APPROACHES.map(function (x) { return { label: x }; }));
    }
    if (S.step === 1) {
      S.nutriquiz.approach = canonChoice(t, NUTRI_APPROACHES); S.step = 2;
      return say('Noted &mdash; <b>' + escapeHtml(S.nutriquiz.approach) + '</b> it is. &#129367;<br><br><b>What&rsquo;s your name</b> for the nutrition profile?');
    }
    if (S.step === 2) {
      if (t.length < 2 || t.length > 40) {
        return say('And your <b>name</b> for the nutrition profile?');
      }
      S.nutriquiz.name = t; S.step = 3;
      return say('Thanks, ' + escapeHtml(cap(t.split(' ')[0])) + '! And the best <b>number</b> to send your nutrition plan to?');
    }
    if (S.step === 3) {
      var digits = t.replace(/\D/g, '');
      if (digits.length < 7) {
        return say('Hmm, that doesn\'t look like a complete number &mdash; mind double-checking it? <i>(digits only is fine)</i>');
      }
      S.nutriquiz.phone = t;
      return finishNutriQuiz();
    }
  }

  function finishNutriQuiz() {
    var q = S.nutriquiz;
    saveLead({
      name: q.name,
      phone: q.phone,
      topic: 'Nutrition quiz — qualified lead',
      details: 'Struggle ' + q.struggle + ' · Approach ' + q.approach,
      source: 'nutrition quiz'
    });
    S.mode = 'idle'; S.step = 0; S.nutriquiz = {};
    return sayMany([
      { html: '<b>&#9989; Quiz complete!</b> &#129367;<br><br>Here&rsquo;s your nutrition profile:' },
      {
        dash: [
          ['Struggle', q.struggle],
          ['Approach', q.approach]
        ]
      },
      {
        html: 'The coach will put together your <b>personalized nutrition plan</b> built around your struggle and approach, with macro targets to match your training, and send it to your number &mdash; and on the free discovery call the coach confirms the details with you. ' +
          'No invented promises here &mdash; no slot is held until the coach confirms it with you. ' +
          'That&rsquo;s the whole point &mdash; <b>every visitor becomes a coaching conversation</b>, not a lead lost to the next coach. Anything else I can help with?',
        chips: defaultChips()
      }
    ]);
  }

  /* ---------- 60-sec recovery quiz (fleet fifth-quiz port, 2026-11-11, hotel loyalty / real-estate investment / restaurant brunch pattern) ----------
     HONESTY (hard rule): Kai NEVER invents results, guarantees, before/afters, prices
     beyond the demo prices already labelled on this page, or availability — the quiz
     promises a personalized recovery plan built around the visitor's recovery goal +
     method, and the coach confirms the details on the free discovery call — no slot
     is held until the coach confirms it.
     ROUTER AUDIT 2026-11-11: 'recovery'/'recover' appears NOWHERE in this file or
     index.html as a router keyword or page keyword, so no earlier branch matches
     'recovery quiz' — except the training quiz's word-start 'quiz' match, which
     would hijack the chip value (real-estate 'buy'/'buyer' bug class, 2026-10-20)
     — hence the recovery trigger sits FIRST, before the nutrition-quiz trigger.
     Bare 'recovery' triggers nothing and reaches the graceful fallback; bare
     'quiz' still starts the training quiz; 'prep quiz' / 'schedule quiz' /
     'nutrition quiz' still start theirs. Q1 chip 'Stay injury-free' contains
     'injur' and Q1 chip 'Sore less' contains 'sore' — both are safe because the
     mode dispatch above the router sends quiz-mode input to recoveryQuizStep
     before any branch is checked. */
  var RECOVERY_GOALS = ['Sleep better', 'Sore less', 'Train more often', 'Stay injury-free'];
  var RECOVERY_METHODS = ['Stretching & mobility', 'Sleep routine', 'Rest-day plan', 'Massage & cold therapy'];

  function startRecoveryQuiz() {
    S.mode = 'recoveryquiz'; S.step = 0; S.recoveryquiz = {};
    return say('<b>&#129496; The 60-second recovery quiz!</b><br><br>' +
      'Two quick questions and I&rsquo;ll build your <b>recovery profile</b> &mdash; then the coach puts together a <b>personalized recovery plan</b> built around your recovery goal and the method that fits your life, so you bounce back faster between sessions. No spam, no guesswork.<br><br>' +
      '<b>First: what&rsquo;s your recovery goal?</b>',
      RECOVERY_GOALS.map(function (c) { return { label: c }; }));
  }

  function recoveryQuizStep(text) {
    var t = text.trim();
    if (S.step === 0) {
      S.recoveryquiz.goal = canonChoice(t, RECOVERY_GOALS); S.step = 1;
      return say('Got it &mdash; <b>' + escapeHtml(S.recoveryquiz.goal) + '</b>. &#129496;<br><br><b>How</b> would you like to recover?',
        RECOVERY_METHODS.map(function (x) { return { label: x }; }));
    }
    if (S.step === 1) {
      S.recoveryquiz.method = canonChoice(t, RECOVERY_METHODS); S.step = 2;
      return say('Noted &mdash; <b>' + escapeHtml(S.recoveryquiz.method) + '</b> it is. &#129496;<br><br><b>What&rsquo;s your name</b> for the recovery profile?');
    }
    if (S.step === 2) {
      if (t.length < 2 || t.length > 40) {
        return say('And your <b>name</b> for the recovery profile?');
      }
      S.recoveryquiz.name = t; S.step = 3;
      return say('Thanks, ' + escapeHtml(cap(t.split(' ')[0])) + '! And the best <b>number</b> to send your recovery plan to?');
    }
    if (S.step === 3) {
      var digits = t.replace(/\D/g, '');
      if (digits.length < 7) {
        return say('Hmm, that doesn\'t look like a complete number &mdash; mind double-checking it? <i>(digits only is fine)</i>');
      }
      S.recoveryquiz.phone = t;
      return finishRecoveryQuiz();
    }
  }

  function finishRecoveryQuiz() {
    var q = S.recoveryquiz;
    saveLead({
      name: q.name,
      phone: q.phone,
      topic: 'Recovery quiz — qualified lead',
      details: 'Goal ' + q.goal + ' · Method ' + q.method,
      source: 'recovery quiz'
    });
    S.mode = 'idle'; S.step = 0; S.recoveryquiz = {};
    return sayMany([
      { html: '<b>&#9989; Quiz complete!</b> &#129496;<br><br>Here&rsquo;s your recovery profile:' },
      {
        dash: [
          ['Goal', q.goal],
          ['Method', q.method]
        ]
      },
      {
        html: 'The coach will put together your <b>personalized recovery plan</b> built around your goal and method and send it to your number &mdash; and on the free discovery call the coach confirms the details with you, so your recovery supports your training instead of slowing it down. ' +
          'No invented promises here &mdash; no slot is held until the coach confirms it with you. ' +
          'That&rsquo;s the whole point &mdash; <b>every visitor becomes a coaching conversation</b>, not a lead lost to the next coach. Anything else I can help with?',
        chips: defaultChips()
      }
    ]);
  }

  /* ---------- 60-sec trial-class quiz (fleet sixth-quiz port, 2026-11-17, restaurant dessert / real-estate downsizing / hotel weekend pattern) ----------
     HONESTY (hard rule): Kai NEVER invents availability, slots held, prices
     beyond the demo prices already labelled on this page, results, or guarantees
     — the quiz promises a personalized first-class plan built around the visitor's
     class type + experience, and the coach confirms the details on the free
     discovery call — no slot is held until the coach confirms it.
     ROUTER AUDIT 2026-11-17: 'trial'/'class' appears NOWHERE in this file or
     index.html as a router keyword, so no earlier branch matches
     'trial-class quiz' — except the training quiz's word-start 'quiz' match, which
     would hijack the chip value (real-estate 'buy'/'buyer' bug class, 2026-10-20)
     — hence the trial-class trigger sits FIRST, before the recovery-quiz trigger.
     Bare 'trial' / 'trial class' / 'first class' trigger nothing and reach the
     graceful fallback; bare 'quiz' still starts the training quiz; 'prep quiz' /
     'schedule quiz' / 'nutrition quiz' / 'recovery quiz' still start theirs.
     Q1 chip 'HIIT & conditioning' contains 'condition' and Q1 chip 'Small-group
     coaching' contains 'group' — both are safe because the mode dispatch above
     the router sends quiz-mode input to trialClassQuizStep before any branch
     is checked. */
  var TRIAL_CLASSES = ['Strength training', 'HIIT & conditioning', 'Yoga & mobility', 'Small-group coaching'];
  var TRIAL_EXPERIENCES = ['First time training', 'Some experience', 'Train regularly', 'Coming back after a break'];

  function startTrialClassQuiz() {
    S.mode = 'trialquiz'; S.step = 0; S.trialquiz = {};
    return say('<b>&#127915; The 60-second trial-class quiz!</b><br><br>' +
      'Two quick questions and I&rsquo;ll build your <b>trial-class profile</b> &mdash; then the coach puts together a <b>personalized first-class plan</b> built around the class type and the experience that fit you, so your first class feels like it was made for you. No spam, no guesswork.<br><br>' +
      '<b>First: which class type are you trying?</b>',
      TRIAL_CLASSES.map(function (c) { return { label: c }; }));
  }

  function trialClassQuizStep(text) {
    var t = text.trim();
    if (S.step === 0) {
      S.trialquiz.cls = canonChoice(t, TRIAL_CLASSES); S.step = 1;
      return say('Got it &mdash; <b>' + escapeHtml(S.trialquiz.cls) + '</b>. &#127915;<br><br><b>How much training experience do you have?</b>',
        TRIAL_EXPERIENCES.map(function (x) { return { label: x }; }));
    }
    if (S.step === 1) {
      S.trialquiz.exp = canonChoice(t, TRIAL_EXPERIENCES); S.step = 2;
      return say('Noted &mdash; <b>' + escapeHtml(S.trialquiz.exp) + '</b> it is. &#127915;<br><br><b>What&rsquo;s your name</b> for the trial-class profile?');
    }
    if (S.step === 2) {
      if (t.length < 2 || t.length > 40) {
        return say('And your <b>name</b> for the trial-class profile?');
      }
      S.trialquiz.name = t; S.step = 3;
      return say('Thanks, ' + escapeHtml(cap(t.split(' ')[0])) + '! And the best <b>number</b> to send your first-class plan to?');
    }
    if (S.step === 3) {
      var digits = t.replace(/\D/g, '');
      if (digits.length < 7) {
        return say('Hmm, that doesn\'t look like a complete number &mdash; mind double-checking it? <i>(digits only is fine)</i>');
      }
      S.trialquiz.phone = t;
      return finishTrialClassQuiz();
    }
  }

  function finishTrialClassQuiz() {
    var q = S.trialquiz;
    saveLead({
      name: q.name,
      phone: q.phone,
      topic: 'Trial-class quiz — qualified lead',
      details: 'Class ' + q.cls + ' · Experience ' + q.exp,
      source: 'trial-class quiz'
    });
    S.mode = 'idle'; S.step = 0; S.trialquiz = {};
    return sayMany([
      { html: '<b>&#9989; Quiz complete!</b> &#127915;<br><br>Here&rsquo;s your trial-class profile:' },
      {
        dash: [
          ['Class', q.cls],
          ['Experience', q.exp]
        ]
      },
      {
        html: 'The coach will put together your <b>personalized first-class plan</b> built around your class type and experience and send it to your number &mdash; and on the free discovery call the coach confirms the details with you, so your first class starts on the right foot. ' +
          'No invented promises here &mdash; no slot is held until the coach confirms it with you. ' +
          'That&rsquo;s the whole point &mdash; <b>every visitor becomes a coaching conversation</b>, not a lead lost to the next coach. Anything else I can help with?',
        chips: defaultChips()
      }
    ]);
  }

  /* ---------- 60-sec fitness-goal quiz (fleet seventh-quiz port, 2026-11-23, restaurant dessert / real-estate downsizing / hotel weekend pattern) ----------
     HONESTY (hard rule): Kai NEVER invents availability, slots held, prices
     beyond the demo prices already labelled on this page, results, or guarantees
     — the quiz promises a personalized goal plan built around the visitor's
     fitness goal + timeline, and the coach confirms the details on the free
     discovery call — no slot is held until the coach confirms it.
     ROUTER AUDIT 2026-11-23 (node simulation of has() over every router branch,
     in router order, before the trigger was written): 'goal quiz' matches NO
     branch before the training quiz — 'goal' is not a router keyword anywhere
     (grep: only flow-internal uses in bookingStep / quiz copy / page copy), and
     none of the trial / recovery / nutrition / prep / schedule / booking
     ('book'/'consult'/'schedul'/'join'/'get started') / after-hours / review
     keywords word-start-match it — EXCEPT the training quiz's word-start 'quiz'
     match, which would hijack the chip value (real-estate 'buy'/'buyer' bug
     class, 2026-10-20) — hence the goal trigger sits FIRST, before the
     trial-class trigger. Bare 'goal' / 'my goal is to lose weight' match
     nothing and reach the graceful fallback; bare 'quiz' still starts the
     training quiz; 'prep quiz' / 'schedule quiz' / 'nutrition quiz' /
     'recovery quiz' / 'trial-class quiz' still start theirs; 'quiz about my
     goal' (reversed phrase) starts the training quiz — only the exact phrase
     'goal quiz' starts this quiz. Q2 chip 'No rush — just getting started'
     contains 'getting started', not the booking keyword 'get started', and is
     safe either way because the mode dispatch above the router sends quiz-mode
     input to goalQuizStep before any branch is checked. */
  var GOAL_GOALS = ['Lose weight', 'Build muscle', 'Get stronger', 'Stay consistent & healthy'];
  var GOAL_TIMELINES = ['This month', 'In the next 3 months', 'In the next 6 months', 'No rush — just getting started'];

  function startGoalQuiz() {
    S.mode = 'goalquiz'; S.step = 0; S.goalquiz = {};
    return say('<b>&#127919; The 60-second fitness-goal quiz!</b><br><br>' +
      'Two quick questions and I&rsquo;ll build your <b>goal profile</b> &mdash; then the coach puts together a <b>personalized goal plan</b> built around your fitness goal and the timeline that fits your life, so your training has a clear target from day one. No spam, no guesswork.<br><br>' +
      '<b>First: what&rsquo;s your fitness goal?</b>',
      GOAL_GOALS.map(function (c) { return { label: c }; }));
  }

  function goalQuizStep(text) {
    var t = text.trim();
    if (S.step === 0) {
      S.goalquiz.goal = canonChoice(t, GOAL_GOALS); S.step = 1;
      return say('Got it &mdash; <b>' + escapeHtml(S.goalquiz.goal) + '</b>. &#127919;<br><br><b>When</b> do you want to get there?',
        GOAL_TIMELINES.map(function (x) { return { label: x }; }));
    }
    if (S.step === 1) {
      S.goalquiz.timeline = canonChoice(t, GOAL_TIMELINES); S.step = 2;
      return say('Noted &mdash; <b>' + escapeHtml(S.goalquiz.timeline) + '</b> it is. &#127919;<br><br><b>What&rsquo;s your name</b> for the goal profile?');
    }
    if (S.step === 2) {
      if (t.length < 2 || t.length > 40) {
        return say('And your <b>name</b> for the goal profile?');
      }
      S.goalquiz.name = t; S.step = 3;
      return say('Thanks, ' + escapeHtml(cap(t.split(' ')[0])) + '! And the best <b>number</b> to send your goal plan to?');
    }
    if (S.step === 3) {
      var digits = t.replace(/\D/g, '');
      if (digits.length < 7) {
        return say('Hmm, that doesn\'t look like a complete number &mdash; mind double-checking it? <i>(digits only is fine)</i>');
      }
      S.goalquiz.phone = t;
      return finishGoalQuiz();
    }
  }

  function finishGoalQuiz() {
    var q = S.goalquiz;
    saveLead({
      name: q.name,
      phone: q.phone,
      topic: 'Fitness-goal quiz — qualified lead',
      details: 'Goal ' + q.goal + ' · Timeline ' + q.timeline,
      source: 'goal quiz'
    });
    S.mode = 'idle'; S.step = 0; S.goalquiz = {};
    return sayMany([
      { html: '<b>&#9989; Quiz complete!</b> &#127919;<br><br>Here&rsquo;s your goal profile:' },
      {
        dash: [
          ['Goal', q.goal],
          ['Timeline', q.timeline]
        ]
      },
      {
        html: 'The coach will put together your <b>personalized goal plan</b> built around your goal and timeline and send it to your number &mdash; and on the free discovery call the coach confirms the details with you, so your plan fits your life instead of fighting it. ' +
          'No invented promises here &mdash; no slot is held until the coach confirms it with you. ' +
          'That&rsquo;s the whole point &mdash; <b>every visitor becomes a coaching conversation</b>, not a lead lost to the next coach. Anything else I can help with?',
        chips: defaultChips()
      }
    ]);
  }

  /* ---------- 60-sec strength quiz (fleet eighth-quiz port, 2026-12-05, restaurant / real-estate / hotel pattern) ----------
     HONESTY (hard rule): Kai NEVER invents availability, slots held, prices
     beyond the demo prices already labelled on this page, results, or guarantees
     — the quiz promises a personalized strength plan built around the visitor's
     strength level + focus, and the coach confirms the details on the free
     discovery call — no slot is held until the coach confirms it.
     ROUTER AUDIT 2026-12-05 (node simulation of has() over every router branch,
     in router order, before the trigger was written): 'strength quiz' matches NO
     branch before the training quiz — 'strength' is not a router keyword anywhere
     (grep: only flow-internal uses in bookingStep, TRIAL_CLASSES 'Strength
     training', GOAL_GOALS 'Get stronger'), and none of the goal / trial /
     recovery / nutrition / prep / schedule / booking ('book'/'consult'/
     'schedul'/'join'/'get started') / after-hours / review keywords
     word-start-match it — EXCEPT the training quiz's word-start 'quiz'
     match, which would hijack the chip value (real-estate 'buy'/'buyer' bug
     class, 2026-10-20) — hence the strength trigger sits FIRST, before the
     goal-quiz trigger. Bare 'strength' / 'strength training' / 'i want to get
     stronger' match nothing and reach the graceful fallback; bare 'quiz' still
     starts the training quiz; 'goal quiz' / 'trial-class quiz' / 'prep quiz' /
     'schedule quiz' / 'nutrition quiz' / 'recovery quiz' still start theirs;
     'quiz about strength' (reversed phrase) starts the training quiz — only the
     exact phrase 'strength quiz' starts this quiz. Q1 chip 'Just starting out'
     contains 'starting', not the booking keyword 'get started', and is safe
     either way because the mode dispatch above the router sends quiz-mode
     input to strengthQuizStep before any branch is checked. */
  var STRENGTH_LEVELS = ['Just starting out', 'Some experience', 'Training regularly', 'Advanced lifter'];
  var STRENGTH_FOCUS = ['Barbell lifts', 'Bodyweight strength', 'Power & speed', 'All-round strength'];

  function startStrengthQuiz() {
    S.mode = 'strengthquiz'; S.step = 0; S.strengthquiz = {};
    return say('<b>&#127947; The 60-second strength quiz!</b><br><br>' +
      'Two quick questions and I&rsquo;ll build your <b>strength profile</b> &mdash; then the coach puts together a <b>personalized strength plan</b> built around your strength level and the training style that fits you, so your lifting has a clear target from day one. No spam, no guesswork.<br><br>' +
      '<b>First: what&rsquo;s your strength level right now?</b>',
      STRENGTH_LEVELS.map(function (c) { return { label: c }; }));
  }

  function strengthQuizStep(text) {
    var t = text.trim();
    if (S.step === 0) {
      S.strengthquiz.level = canonChoice(t, STRENGTH_LEVELS); S.step = 1;
      return say('Got it &mdash; <b>' + escapeHtml(S.strengthquiz.level) + '</b>. &#127947;<br><br><b>What kind of strength training</b> interests you most?',
        STRENGTH_FOCUS.map(function (x) { return { label: x }; }));
    }
    if (S.step === 1) {
      S.strengthquiz.focus = canonChoice(t, STRENGTH_FOCUS); S.step = 2;
      return say('Noted &mdash; <b>' + escapeHtml(S.strengthquiz.focus) + '</b> it is. &#127947;<br><br><b>What&rsquo;s your name</b> for the strength profile?');
    }
    if (S.step === 2) {
      if (t.length < 2 || t.length > 40) {
        return say('And your <b>name</b> for the strength profile?');
      }
      S.strengthquiz.name = t; S.step = 3;
      return say('Thanks, ' + escapeHtml(cap(t.split(' ')[0])) + '! And the best <b>number</b> to send your strength plan to?');
    }
    if (S.step === 3) {
      var digits = t.replace(/\D/g, '');
      if (digits.length < 7) {
        return say('Hmm, that doesn\'t look like a complete number &mdash; mind double-checking it? <i>(digits only is fine)</i>');
      }
      S.strengthquiz.phone = t;
      return finishStrengthQuiz();
    }
  }

  function finishStrengthQuiz() {
    var q = S.strengthquiz;
    saveLead({
      name: q.name,
      phone: q.phone,
      topic: 'Strength quiz — qualified lead',
      details: 'Level ' + q.level + ' · Focus ' + q.focus,
      source: 'strength quiz'
    });
    S.mode = 'idle'; S.step = 0; S.strengthquiz = {};
    return sayMany([
      { html: '<b>&#9989; Quiz complete!</b> &#127947;<br><br>Here&rsquo;s your strength profile:' },
      {
        dash: [
          ['Level', q.level],
          ['Focus', q.focus]
        ]
      },
      {
        html: 'The coach will put together your <b>personalized strength plan</b> built around your level and focus and send it to your number &mdash; and on the free discovery call the coach confirms the details with you, so your plan fits your life instead of fighting it. ' +
          'No invented promises here &mdash; no slot is held until the coach confirms it with you. ' +
          'That&rsquo;s the whole point &mdash; <b>every visitor becomes a coaching conversation</b>, not a lead lost to the next coach. Anything else I can help with?',
        chips: defaultChips()
      }
    ]);
  }

  /* ---------- 60-sec competition quiz (ninth-quiz port, 2026-12-10, strength-quiz pattern) ----------
     Grounded in this page's real "Competition Prep" programme card (advanced
     track: peak-week planning, posing check-ins, show-day support).
     HONESTY (hard rule): Kai NEVER invents prices, placings, outcomes, show
     dates, availability, slots held, results, or guarantees — the quiz
     promises a personalized competition-prep plan built around the visitor's
     stage experience + show timeline, and the coach confirms the details on
     the free discovery call — no slot is held until the coach confirms it.
     ROUTER AUDIT 2026-12-10 (has() word-start semantics checked over every
     router branch, in router order, before the trigger was written):
     'competition quiz' matches NO branch before the training quiz — bare
     'competition' is not a router keyword anywhere (the compHtml branch keys
     on 'competition prep' / 'comp prep' / 'show prep' / 'bodybuilding show' /
     'peak week', none of which word-start-matches 'competition quiz'; the
     only other 'competition' use is flow-internal in bookingStep's goal
     mapping, unreachable from the idle router), and none of the strength /
     goal / trial / recovery / nutrition / prep / schedule / booking ('book'/
     'consult'/'schedul'/'join'/'get started') / after-hours / review keywords
     word-start-match it — EXCEPT the training quiz's word-start 'quiz' match,
     which would hijack the chip value — hence the competition trigger sits
     FIRST, before the strength-quiz trigger. No aliases: bare 'competition'
     still reaches the graceful fallback; 'competition prep' / 'comp prep' /
     'peak week' still reach the compHtml info branch (they contain no 'quiz',
     so the new trigger cannot capture them); bare 'quiz' still starts the
     training quiz; 'strength quiz' / 'goal quiz' / 'trial-class quiz' /
     'prep quiz' / 'schedule quiz' / 'nutrition quiz' / 'recovery quiz' still
     start theirs; 'quiz about competition' (reversed phrase) starts the
     training quiz — only the exact phrase 'competition quiz' starts this
     quiz. Q1/Q2 chips ('First show ever', 'Show in under 12 weeks', ...) are
     safe either way because the mode dispatch above the router sends
     quiz-mode input to competitionQuizStep before any branch is checked. */
  var COMPETITION_EXPERIENCE = ['First show ever', 'Competed before', 'Off-season now', 'Just exploring'];
  var COMPETITION_TIMELINE = ['Show in under 12 weeks', 'Show in 3-6 months', 'No show picked yet', 'Just planning ahead'];

  function startCompetitionQuiz() {
    S.mode = 'competitionquiz'; S.step = 0; S.competitionquiz = {};
    return say('<b>&#127942; The 60-second competition quiz!</b><br><br>' +
      'Two quick questions and I&rsquo;ll build your <b>competition profile</b> &mdash; then the coach puts together a <b>personalized competition-prep plan</b> built around your stage experience and your timeline to show day, so your prep has a clear target from day one. No spam, no guesswork.<br><br>' +
      '<b>First: what&rsquo;s your competition experience so far?</b>',
      COMPETITION_EXPERIENCE.map(function (c) { return { label: c }; }));
  }

  function competitionQuizStep(text) {
    var t = text.trim();
    if (S.step === 0) {
      S.competitionquiz.experience = canonChoice(t, COMPETITION_EXPERIENCE); S.step = 1;
      return say('Got it &mdash; <b>' + escapeHtml(S.competitionquiz.experience) + '</b>. &#127942;<br><br><b>What&rsquo;s your show timeline</b> looking like?',
        COMPETITION_TIMELINE.map(function (x) { return { label: x }; }));
    }
    if (S.step === 1) {
      S.competitionquiz.timeline = canonChoice(t, COMPETITION_TIMELINE); S.step = 2;
      return say('Noted &mdash; <b>' + escapeHtml(S.competitionquiz.timeline) + '</b> it is. &#127942;<br><br><b>What&rsquo;s your name</b> for the competition profile?');
    }
    if (S.step === 2) {
      if (t.length < 2 || t.length > 40) {
        return say('And your <b>name</b> for the competition profile?');
      }
      S.competitionquiz.name = t; S.step = 3;
      return say('Thanks, ' + escapeHtml(cap(t.split(' ')[0])) + '! And the best <b>number</b> to send your competition-prep plan to?');
    }
    if (S.step === 3) {
      var digits = t.replace(/\D/g, '');
      if (digits.length < 7) {
        return say('Hmm, that doesn\'t look like a complete number &mdash; mind double-checking it? <i>(digits only is fine)</i>');
      }
      S.competitionquiz.phone = t;
      return finishCompetitionQuiz();
    }
  }

  function finishCompetitionQuiz() {
    var q = S.competitionquiz;
    saveLead({
      name: q.name,
      phone: q.phone,
      topic: 'Competition quiz — qualified lead',
      details: 'Experience ' + q.experience + ' · Timeline ' + q.timeline,
      source: 'competition quiz'
    });
    S.mode = 'idle'; S.step = 0; S.competitionquiz = {};
    return sayMany([
      { html: '<b>&#9989; Quiz complete!</b> &#127942;<br><br>Here&rsquo;s your competition profile:' },
      {
        dash: [
          ['Experience', q.experience],
          ['Timeline', q.timeline]
        ]
      },
      {
        html: 'The coach will put together your <b>personalized competition-prep plan</b> built around your experience and timeline and send it to your number &mdash; and on the free discovery call the coach confirms the details with you, so your prep fits your life instead of fighting it. ' +
          'No invented promises here &mdash; no slot is held until the coach confirms it with you. ' +
          'That&rsquo;s the whole point &mdash; <b>every visitor becomes a coaching conversation</b>, not a lead lost to the next coach. Anything else I can help with?',
        chips: defaultChips()
      }
    ]);
  }


  /* ---------- 60-sec signature quiz (tenth-quiz port, 2026-12-15, competition-quiz pattern) ----------
     Grounded in this page's real "12-Week Signature Programme" flagship card
     (full training block, nutrition targets from week 1, weekly check-ins).
     HONESTY (hard rule): Kai NEVER invents prices (the $599 demo price is NOT
     quoted in this quiz), outcomes, weight-loss numbers, guarantees,
     availability, slots held, or start dates — the quiz promises a
     personalized signature-programme plan built around the visitor's focus
     + readiness, and the coach confirms the details on the free discovery
     call — no slot is held until the coach confirms it.
     ROUTER AUDIT 2026-12-15 (has() word-start semantics checked over every
     router branch, in router order, before the trigger was written):
     'signature quiz' contains TWO hijack risks — the training quiz's
     word-start 'quiz' match AND the existing signatureHtml info branch keyed
     on 'signature' / '12 week' / '12-week' / 'flagship' — hence the
     signature trigger sits FIRST among quiz triggers, before the competition
     trigger and before every other branch. No aliases: bare 'signature',
     '12-week', '12 week' and 'flagship' still reach the signatureHtml info
     answer (they contain no 'quiz', so the new trigger cannot capture them);
     bare 'quiz' still starts the training quiz; 'competition quiz' /
     'strength quiz' / 'goal quiz' / 'trial-class quiz' / 'prep quiz' /
     'schedule quiz' / 'nutrition quiz' / 'recovery quiz' still start theirs;
     'quiz about signature' (reversed phrase) starts the training quiz —
     only the exact phrase 'signature quiz' starts this quiz. Q1/Q2 chips
     ('Build a routine', 'Push performance', 'Ready now', ...) contain zero
     router keywords and are safe either way because the mode dispatch above
     the router sends quiz-mode input to signatureQuizStep before any branch
     is checked. */
  var SIGNATURE_FOCUS = ['Build a routine', 'Push performance', 'Change body composition', 'Just exploring'];
  var SIGNATURE_READINESS = ['Ready now', 'In a few weeks', 'Next month', 'Just planning ahead'];

  function startSignatureQuiz() {
    S.mode = 'signaturequiz'; S.step = 0; S.signaturequiz = {};
    return say('<b>&#128293; The 60-second signature quiz!</b><br><br>' +
      'Two quick questions and I&rsquo;ll build your <b>signature profile</b> &mdash; then the coach puts together a <b>personalized signature-programme plan</b> built around what you want the 12 weeks to focus on and how ready you are to start, so the block fits your life from day one. No spam, no guesswork.<br><br>' +
      '<b>First: what would you want the 12 weeks to focus on?</b>',
      SIGNATURE_FOCUS.map(function (c) { return { label: c }; }));
  }

  function signatureQuizStep(text) {
    var t = text.trim();
    if (S.step === 0) {
      S.signaturequiz.focus = canonChoice(t, SIGNATURE_FOCUS); S.step = 1;
      return say('Got it &mdash; <b>' + escapeHtml(S.signaturequiz.focus) + '</b>. &#128293;<br><br><b>How ready are you</b> to start a focused block?',
        SIGNATURE_READINESS.map(function (x) { return { label: x }; }));
    }
    if (S.step === 1) {
      S.signaturequiz.readiness = canonChoice(t, SIGNATURE_READINESS); S.step = 2;
      return say('Noted &mdash; <b>' + escapeHtml(S.signaturequiz.readiness) + '</b> it is. &#128293;<br><br><b>What&rsquo;s your name</b> for the signature profile?');
    }
    if (S.step === 2) {
      if (t.length < 2 || t.length > 40) {
        return say('And your <b>name</b> for the signature profile?');
      }
      S.signaturequiz.name = t; S.step = 3;
      return say('Thanks, ' + escapeHtml(cap(t.split(' ')[0])) + '! And the best <b>number</b> to send your signature-programme plan to?');
    }
    if (S.step === 3) {
      var digits = t.replace(/\D/g, '');
      if (digits.length < 7) {
        return say('Hmm, that doesn\'t look like a complete number &mdash; mind double-checking it? <i>(digits only is fine)</i>');
      }
      S.signaturequiz.phone = t;
      return finishSignatureQuiz();
    }
  }

  function finishSignatureQuiz() {
    var q = S.signaturequiz;
    saveLead({
      name: q.name,
      phone: q.phone,
      topic: 'Signature quiz — qualified lead',
      details: 'Focus ' + q.focus + ' · Readiness ' + q.readiness,
      source: 'signature quiz'
    });
    S.mode = 'idle'; S.step = 0; S.signaturequiz = {};
    return sayMany([
      { html: '<b>&#9989; Quiz complete!</b> &#128293;<br><br>Here&rsquo;s your signature profile:' },
      {
        dash: [
          ['Focus', q.focus],
          ['Readiness', q.readiness]
        ]
      },
      {
        html: 'The coach will put together your <b>personalized signature-programme plan</b> built around your focus and readiness and send it to your number &mdash; and on the free discovery call the coach confirms the details with you, so your plan fits your life instead of fighting it. ' +
          'No invented promises here &mdash; no slot is held until the coach confirms it with you. ' +
          'That&rsquo;s the whole point &mdash; <b>every visitor becomes a coaching conversation</b>, not a lead lost to the next coach. Anything else I can help with?',
        chips: defaultChips()
      }
    ]);
  }

  /* ---------- 60-sec hybrid quiz (eleventh-quiz port, 2026-12-20, signature-quiz pattern) ----------
     Grounded in this page's real "Hybrid Coaching" programme card
     (everything in 1:1 online coaching, plus one in-person session a month
     at the HQ studio; the onlineHtml answer describes the same split).
     HONESTY (hard rule): Kai NEVER invents prices (the $349/mo demo price is
     NOT quoted in this quiz), outcomes, weight-loss numbers, guarantees,
     availability, in-person slots held, session dates, or travel claims —
     the quiz promises a personalized hybrid-coaching plan built around the
     visitor's in-person focus + current training setup, and the coach
     confirms the details (including how the monthly in-person session is
     scheduled) on the free discovery call — no slot is held until the coach
     confirms it.
     ROUTER AUDIT 2026-12-20 (has() word-start semantics checked over every
     router branch, in router order, before the trigger was written):
     'hybrid' matches NO router keyword anywhere (it appears only in
     pricingHtml/onlineHtml copy, the training quiz's QUIZ_PROGRAMMES list
     and the schedule quiz's SCHED_FORMATS list — both chip lists are only
     reachable inside their own quiz modes, whose dispatch above the router
     sends input to quizStep/schedQuizStep before any branch is checked, so
     those chips can never reach this trigger). The one hijack risk is the
     training quiz's word-start 'quiz' match inside the chip value
     'hybrid quiz' — hence the hybrid trigger sits FIRST among quiz
     triggers, before the signature trigger and before every other branch.
     Alias 'hybrid coaching quiz' is safe for the same reason (trigger runs
     before the services branch's 'coaching' keyword). Bare 'hybrid',
     'hybrid coaching' and 'in-person session' contain no 'quiz', so they
     still reach exactly what they reached before (services branch via
     'coaching' for 'hybrid coaching'; the human branch via word-start
     'person' inside 'in-person'; graceful fallback for bare 'hybrid');
     bare 'quiz' still starts the training quiz; every prior quiz phrase
     still starts its own quiz; 'quiz about hybrid' (reversed phrase)
     starts the training quiz — only the exact phrases 'hybrid quiz' /
     'hybrid coaching quiz' start this quiz. Q1/Q2 chips contain zero
     router keywords and are safe either way because the mode dispatch
     above the router sends quiz-mode input to hybridQuizStep before any
     branch is checked. Rejected candidates: small-group/group quiz
     ('group' info branch + 'Small group'/'Small-group coaching' Q1 chips
     in schedule/trial quizzes + max-6 availability implication), online /
     1:1 quiz ('online'/'1:1' info branches + '1:1 online' schedule Q1 chip
     + overlaps the training quiz's programme pick), check-in quiz
     ('Weekly check-ins' nutrition Q2 chip + 'App-only check-ins' schedule
     Q1 chip + overlaps nutrition quiz), discovery-call quiz ('discovery'
     booking keyword + overlaps consult-prep quiz), form-check/app quiz
     (single copy lines, no programme card; 'app based'/'appointment'
     word-start neighbours). */
  var HYBRID_FOCUS = ['Form & technique checks', 'Heavy lift sessions', 'Progress check & plan update', 'Meeting my coach face to face'];
  var HYBRID_SETUP = ['Mostly solo at a gym', 'Home workouts', 'Classes with others', 'Not training yet'];

  function startHybridQuiz() {
    S.mode = 'hybridquiz'; S.step = 0; S.hybridquiz = {};
    return say('<b>&#9889; The 60-second hybrid quiz!</b><br><br>' +
      'Two quick questions and I&rsquo;ll build your <b>hybrid profile</b> &mdash; then the coach puts together a <b>personalized hybrid-coaching plan</b> built around what you want your monthly in-person session to focus on and how you train the rest of the time, so the online coaching and the in-person session work as one plan. No spam, no guesswork.<br><br>' +
      '<b>First: what would you want the in-person session each month to focus on?</b>',
      HYBRID_FOCUS.map(function (c) { return { label: c }; }));
  }

  function hybridQuizStep(text) {
    var t = text.trim();
    if (S.step === 0) {
      S.hybridquiz.focus = canonChoice(t, HYBRID_FOCUS); S.step = 1;
      return say('Got it &mdash; <b>' + escapeHtml(S.hybridquiz.focus) + '</b>. &#9889;<br><br><b>And how does training mostly look for you</b> right now?',
        HYBRID_SETUP.map(function (x) { return { label: x }; }));
    }
    if (S.step === 1) {
      S.hybridquiz.setup = canonChoice(t, HYBRID_SETUP); S.step = 2;
      return say('Noted &mdash; <b>' + escapeHtml(S.hybridquiz.setup) + '</b> it is. &#9889;<br><br><b>What&rsquo;s your name</b> for the hybrid profile?');
    }
    if (S.step === 2) {
      if (t.length < 2 || t.length > 40) {
        return say('And your <b>name</b> for the hybrid profile?');
      }
      S.hybridquiz.name = t; S.step = 3;
      return say('Thanks, ' + escapeHtml(cap(t.split(' ')[0])) + '! And the best <b>number</b> to send your hybrid-coaching plan to?');
    }
    if (S.step === 3) {
      var digits = t.replace(/\D/g, '');
      if (digits.length < 7) {
        return say('Hmm, that doesn\'t look like a complete number &mdash; mind double-checking it? <i>(digits only is fine)</i>');
      }
      S.hybridquiz.phone = t;
      return finishHybridQuiz();
    }
  }

  function finishHybridQuiz() {
    var q = S.hybridquiz;
    saveLead({
      name: q.name,
      phone: q.phone,
      topic: 'Hybrid quiz — qualified lead',
      details: 'In-person focus ' + q.focus + ' · Current setup ' + q.setup,
      source: 'hybrid quiz'
    });
    S.mode = 'idle'; S.step = 0; S.hybridquiz = {};
    return sayMany([
      { html: '<b>&#9989; Quiz complete!</b> &#9889;<br><br>Here&rsquo;s your hybrid profile:' },
      {
        dash: [
          ['In-person focus', q.focus],
          ['Current setup', q.setup]
        ]
      },
      {
        html: 'The coach will put together your <b>personalized hybrid-coaching plan</b> built around your in-person focus and current setup and send it to your number &mdash; and on the free discovery call the coach confirms the details with you, including how the monthly in-person session is scheduled, so the plan fits your life instead of fighting it. ' +
          'No invented promises here &mdash; no slot is held until the coach confirms it with you. ' +
          'That&rsquo;s the whole point &mdash; <b>every visitor becomes a coaching conversation</b>, not a lead lost to the next coach. Anything else I can help with?',
        chips: defaultChips()
      }
    ]);
  }

  /* ---------- 60-sec accountability quiz (fleet twelfth-quiz port, 2026-12-25) ----------
     Grounded in the page's real coaching promise: weekly check-ins, plan
     adjustments, direct coach access, "a plan you'll actually follow".
     No invented prices, outcomes, weight-loss numbers, guarantees,
     availability, or start dates — the quiz quotes no demo price at all.
     ROUTER AUDIT 2026-12-25: 'accountability' appears ZERO times in
     widget.js/index.html pre-port (grep-verified) and matches no router
     keyword; the chip value 'accountability quiz' contains 'quiz', so the
     training quiz's word-start 'quiz' match would hijack it (the
     2026-10-20 'buy' bug class) — hence the trigger sits FIRST among quiz
     triggers, before the hybrid trigger and every other branch. Bare
     'accountability' reaches the graceful fallback; bare 'quiz' still
     starts the training quiz; reversed 'quiz about accountability' starts
     the training quiz; every prior quiz phrase still starts its own quiz.
     Q1/Q2 chip labels contain zero router keywords (checked against the
     full keyword list) and are safe either way because the mode dispatch
     sends quiz-mode input to accountabilityQuizStep before any branch.
     Rejected candidates: small-group/group/crew quiz ('group'/'crew' info
     branch + Small-group Q1 chips + max-6 availability implication),
     online/1:1 quiz (info branches + schedule Q1 chip + overlaps
     training), check-in quiz (nutrition/schedule chips + overlaps
     nutrition), morning/evening/weekend quiz (schedule Q2 time chips),
     beginner quiz (booking goal keyword + prep/trial experience chips),
     home/travel quiz (online branch neighbours, no programme card),
     habit/mindset quiz (router-clean but vaguer lead intent than
     accountability, which maps straight onto weekly check-ins),
     cardio/endurance/mobility quiz (no programme card; mobility already
     in recovery/trial chips). */
  var ACCOUNT_DERAILS = ['Motivation fades fast', 'Busy weeks take over', 'Nobody checking in', 'Not sure what to do next'];
  var ACCOUNT_SUPPORT = ['Weekly coach check-ins', 'A plan that adjusts', 'Someone to message', 'Clear weekly targets'];

  function startAccountabilityQuiz() {
    S.mode = 'accountabilityquiz'; S.step = 0; S.accountabilityquiz = {};
    return say('<b>&#129517; The 60-second accountability quiz!</b><br><br>' +
      'Two quick questions and I&rsquo;ll build your <b>accountability profile</b> &mdash; then the coach puts together a <b>personalized accountability plan</b> built around what usually derails you and the support that would actually keep you on track, so the plan fits your life instead of fighting it. No spam, no guesswork.<br><br>' +
      '<b>First: what usually derails your training?</b>',
      ACCOUNT_DERAILS.map(function (c) { return { label: c }; }));
  }

  function accountabilityQuizStep(text) {
    var t = text.trim();
    if (S.step === 0) {
      S.accountabilityquiz.derail = canonChoice(t, ACCOUNT_DERAILS); S.step = 1;
      return say('Got it &mdash; <b>' + escapeHtml(S.accountabilityquiz.derail) + '</b>. &#129517;<br><br><b>And what support</b> would keep you on track best?',
        ACCOUNT_SUPPORT.map(function (x) { return { label: x }; }));
    }
    if (S.step === 1) {
      S.accountabilityquiz.support = canonChoice(t, ACCOUNT_SUPPORT); S.step = 2;
      return say('Noted &mdash; <b>' + escapeHtml(S.accountabilityquiz.support) + '</b> it is. &#129517;<br><br><b>What&rsquo;s your name</b> for the accountability profile?');
    }
    if (S.step === 2) {
      if (t.length < 2 || t.length > 40) {
        return say('And your <b>name</b> for the accountability profile?');
      }
      S.accountabilityquiz.name = t; S.step = 3;
      return say('Thanks, ' + escapeHtml(cap(t.split(' ')[0])) + '! And the best <b>number</b> to send your accountability plan to?');
    }
    if (S.step === 3) {
      var digits = t.replace(/\D/g, '');
      if (digits.length < 7) {
        return say('Hmm, that doesn\'t look like a complete number &mdash; mind double-checking it? <i>(digits only is fine)</i>');
      }
      S.accountabilityquiz.phone = t;
      return finishAccountabilityQuiz();
    }
  }

  function finishAccountabilityQuiz() {
    var q = S.accountabilityquiz;
    saveLead({
      name: q.name,
      phone: q.phone,
      topic: 'Accountability quiz — qualified lead',
      details: 'Derails ' + q.derail + ' · Support ' + q.support,
      source: 'accountability quiz'
    });
    S.mode = 'idle'; S.step = 0; S.accountabilityquiz = {};
    return sayMany([
      { html: '<b>&#9989; Quiz complete!</b> &#129517;<br><br>Here&rsquo;s your accountability profile:' },
      {
        dash: [
          ['Derails', q.derail],
          ['Support', q.support]
        ]
      },
      {
        html: 'The coach will put together your <b>personalized accountability plan</b> built around what derails you and the support you picked, and send it to your number &mdash; and on the free discovery call the coach confirms the details with you, so the check-ins and plan adjustments fit your week instead of fighting it. ' +
          'No invented promises here &mdash; no slot is held until the coach confirms it with you. ' +
          'That&rsquo;s the whole point &mdash; <b>every visitor becomes a coaching conversation</b>, not a lead lost to the next coach. Anything else I can help with?',
        chips: defaultChips()
      }
    ]);
  }

  /* ---------- 60-sec consistency quiz (fleet thirteenth-quiz port, 2026-12-30) ----------
     Grounded in the page's real coaching promise: weekly check-ins, plan
     adjustments, direct coach access, "a plan you'll actually follow".
     No invented prices, outcomes, weight-loss numbers, guarantees,
     availability, or start dates — the quiz quotes no demo price at all.
     ROUTER AUDIT 2026-12-30: 'consistency' appears ZERO times in
     widget.js/index.html pre-port (grep-verified) and matches no router
     keyword; the chip value 'consistency quiz' contains 'quiz', so the
     training quiz's word-start 'quiz' match would hijack it (the
     2026-10-20 'buy' bug class) — hence the trigger sits FIRST among quiz
     triggers, before the accountability trigger and every other branch.
     Bare 'consistency' reaches the graceful fallback; 'consistency
     coaching' reaches the services branch ('coaching' keyword); bare
     'quiz' still starts the training quiz; reversed 'quiz about
     consistency' starts the training quiz; every prior quiz phrase still
     starts its own quiz. Q1/Q2 chip labels contain zero router keywords
     (checked against the full keyword list) and are safe either way
     because the mode dispatch sends quiz-mode input to
     consistencyQuizStep before any branch. Q1 'Returning after a break'
     (not 'Back after a break', an exact substring of the trial-class Q1
     chip 'Coming back after a break').
     Rejected candidates: plateau quiz (stall-diagnosis implication),
     confidence/energy quiz (vague / recovery blur), flexibility/posture/
     balance quiz (no programme card, injury blur), comeback/restart quiz
     ('start' booking keyword), lifestyle/stress quiz (vague / medical
     blur), habit/mindset quiz (previously rejected, in comments). */
  var CONSIST_RHYTHMS = ['Train most weeks', 'On and off', 'Returning after a break', 'Just getting going'];
  var CONSIST_HELPS = ['A simple weekly target', 'Sessions that fit busy days', 'A plan for missed days', 'Someone expecting me'];

  function startConsistencyQuiz() {
    S.mode = 'consistencyquiz'; S.step = 0; S.consistencyquiz = {};
    return say('<b>&#128257; The 60-second consistency quiz!</b><br><br>' +
      'Two quick questions and I&rsquo;ll build your <b>consistency profile</b> &mdash; then the coach puts together a <b>personalized consistency plan</b> built around your current rhythm and what would actually help you keep showing up, so the plan fits your life instead of fighting it. No spam, no guesswork.<br><br>' +
      '<b>First: how does your training rhythm look right now?</b>',
      CONSIST_RHYTHMS.map(function (c) { return { label: c }; }));
  }

  function consistencyQuizStep(text) {
    var t = text.trim();
    if (S.step === 0) {
      S.consistencyquiz.rhythm = canonChoice(t, CONSIST_RHYTHMS); S.step = 1;
      return say('Got it &mdash; <b>' + escapeHtml(S.consistencyquiz.rhythm) + '</b>. &#128257;<br><br><b>And what would help</b> you stay consistent best?',
        CONSIST_HELPS.map(function (x) { return { label: x }; }));
    }
    if (S.step === 1) {
      S.consistencyquiz.helps = canonChoice(t, CONSIST_HELPS); S.step = 2;
      return say('Noted &mdash; <b>' + escapeHtml(S.consistencyquiz.helps) + '</b> it is. &#128257;<br><br><b>What&rsquo;s your name</b> for the consistency profile?');
    }
    if (S.step === 2) {
      if (t.length < 2 || t.length > 40) {
        return say('And your <b>name</b> for the consistency profile?');
      }
      S.consistencyquiz.name = t; S.step = 3;
      return say('Thanks, ' + escapeHtml(cap(t.split(' ')[0])) + '! And the best <b>number</b> to send your consistency plan to?');
    }
    if (S.step === 3) {
      var digits = t.replace(/\D/g, '');
      if (digits.length < 7) {
        return say('Hmm, that doesn\'t look like a complete number &mdash; mind double-checking it? <i>(digits only is fine)</i>');
      }
      S.consistencyquiz.phone = t;
      return finishConsistencyQuiz();
    }
  }

  function finishConsistencyQuiz() {
    var q = S.consistencyquiz;
    saveLead({
      name: q.name,
      phone: q.phone,
      topic: 'Consistency quiz — qualified lead',
      details: 'Rhythm ' + q.rhythm + ' · Helps ' + q.helps,
      source: 'consistency quiz'
    });
    S.mode = 'idle'; S.step = 0; S.consistencyquiz = {};
    return sayMany([
      { html: '<b>&#9989; Quiz complete!</b> &#128257;<br><br>Here&rsquo;s your consistency profile:' },
      {
        dash: [
          ['Rhythm', q.rhythm],
          ['Helps', q.helps]
        ]
      },
      {
        html: 'The coach will put together your <b>personalized consistency plan</b> built around your rhythm and what helps you keep showing up, and send it to your number &mdash; and on the free discovery call the coach confirms the details with you, so the weekly targets and check-ins fit your week instead of fighting it. ' +
          'No invented promises here &mdash; no slot is held until the coach confirms it with you. ' +
          'That&rsquo;s the whole point &mdash; <b>every visitor becomes a coaching conversation</b>, not a lead lost to the next coach. Anything else I can help with?',
        chips: defaultChips()
      }
    ]);
  }

  /* ---------- main router ---------- */
  function route(text) {
    var t = text.toLowerCase().trim();

    if (S.mode === 'booking') return bookingStep(text);
    if (S.mode === 'afterhours') return afterHoursStep(text);
    if (S.mode === 'quiz') return quizStep(text);
    if (S.mode === 'prepquiz') return prepQuizStep(text);
    if (S.mode === 'schedquiz') return schedQuizStep(text);
    if (S.mode === 'nutriquiz') return nutriQuizStep(text);
    if (S.mode === 'recoveryquiz') return recoveryQuizStep(text);
    if (S.mode === 'trialquiz') return trialClassQuizStep(text);
    if (S.mode === 'goalquiz') return goalQuizStep(text);
    if (S.mode === 'strengthquiz') return strengthQuizStep(text);
    if (S.mode === 'competitionquiz') return competitionQuizStep(text);
    if (S.mode === 'signaturequiz') return signatureQuizStep(text);
    if (S.mode === 'hybridquiz') return hybridQuizStep(text);
    if (S.mode === 'accountabilityquiz') return accountabilityQuizStep(text);
    if (S.mode === 'consistencyquiz') return consistencyQuizStep(text);
    if (S.mode === 'review' && S.step === 1) return reviewStep(text);

    /* 60-sec hybrid quiz: trigger FIRST among quiz triggers, before the
       signature-quiz trigger (word-start 'quiz' would hijack the
       'hybrid quiz' chip value) and before every other branch — 'hybrid'
       matches no router keyword, so bare 'hybrid' still reaches the
       graceful fallback, 'hybrid coaching' still reaches the services
       branch and 'in-person session' still reaches the human branch
       (word-start 'person'); only the full phrases 'hybrid quiz' /
       'hybrid coaching quiz' start the quiz. See the ROUTER AUDIT in the
       hybrid-quiz section above. */
    /* 60-sec accountability quiz: trigger FIRST among quiz triggers, before
       the hybrid-quiz trigger (word-start 'quiz' would hijack the
       'accountability quiz' chip value) and before every other branch —
       'accountability' matches no router keyword, so bare 'accountability'
       still reaches the graceful fallback; only the full phrase
       'accountability quiz' starts the quiz. See the ROUTER AUDIT in the
       accountability-quiz section above. */
    /* 60-sec consistency quiz: trigger FIRST among quiz triggers, before
       the accountability-quiz trigger (word-start 'quiz' would hijack the
       'consistency quiz' chip value) and before every other branch —
       'consistency' matches no router keyword, so bare 'consistency'
       still reaches the graceful fallback and 'consistency coaching'
       still reaches the services branch; only the full phrase
       'consistency quiz' starts the quiz. See the ROUTER AUDIT in the
       consistency-quiz section above. */
    if (has(t, 'consistency quiz')) return startConsistencyQuiz();
    if (has(t, 'accountability quiz')) return startAccountabilityQuiz();
    if (has(t, 'hybrid quiz', 'hybrid coaching quiz')) return startHybridQuiz();
    /* 60-sec signature quiz: trigger FIRST among quiz triggers, before the
       competition-quiz trigger (word-start 'quiz' would hijack the
       'signature quiz' chip value) and before the signatureHtml info branch
       ('signature' keyword) — bare 'signature' / '12-week' / '12 week' /
       'flagship' still reach signatureHtml; only the full phrase
       'signature quiz' starts the quiz. See the ROUTER AUDIT in the
       signature-quiz section above. */
    if (has(t, 'signature quiz')) return startSignatureQuiz();
    /* 60-sec competition quiz: trigger before the strength-quiz trigger
       (word-start 'quiz' would hijack the 'competition quiz' chip value) and
       before every other branch — bare 'competition' matches no router keyword
       and still reaches the graceful fallback, while 'competition prep' /
       'comp prep' / 'peak week' still reach compHtml; only the full phrase
       'competition quiz' starts the quiz. See the ROUTER AUDIT in the
       competition-quiz section above. */
    if (has(t, 'competition quiz')) return startCompetitionQuiz();
    /* 60-sec strength quiz: trigger FIRST, before the goal-quiz trigger
       (word-start 'quiz' would hijack the 'strength quiz' chip value) and before
       every other branch — 'strength' matches no router keyword, so bare 'strength'
       still reaches the graceful fallback; only the full phrase 'strength quiz'
       starts the quiz. See the ROUTER AUDIT in the strength-quiz section above. */
    if (has(t, 'strength quiz')) return startStrengthQuiz();
    /* 60-sec fitness-goal quiz: trigger FIRST, before the trial-class trigger
       (word-start 'quiz' would hijack the 'goal quiz' chip value) and before
       every other branch — 'goal' matches no router keyword, so bare 'goal'
       still reaches the graceful fallback; only the full phrase 'goal quiz'
       starts the quiz. See the ROUTER AUDIT in the goal-quiz section above. */
    if (has(t, 'goal quiz')) return startGoalQuiz();
    /* 60-sec trial-class quiz: trigger FIRST, before the recovery-quiz trigger
       (word-start 'quiz' would hijack the 'trial-class quiz' chip value) and
       before every other branch — 'trial'/'class' matches no router keyword, so
       bare 'trial' / 'trial class' / 'first class' still reach the graceful
       fallback; only the full phrase 'trial-class quiz' (or 'trial class quiz')
       starts the quiz. */
    if (has(t, 'trial-class quiz', 'trial class quiz')) return startTrialClassQuiz();
    /* 60-sec recovery quiz: trigger FIRST, before the nutrition-quiz trigger
       (word-start 'quiz' would hijack the 'recovery quiz' chip value) and
       before every other branch — 'recovery' matches no router keyword, so
       bare 'recovery' still reaches the graceful fallback; only the full
       phrase 'recovery quiz' starts the quiz. */
    if (has(t, 'recovery quiz')) return startRecoveryQuiz();
    /* 60-sec nutrition quiz: trigger FIRST, before the prep-quiz trigger
       (word-start 'quiz' would hijack the 'nutrition quiz' chip value) and
       before the nutrition service branch ('nutrition'/'nutrit' keyword).
       Bare 'nutrition' still reaches nutritionHtml; only the full phrase
       'nutrition quiz' starts the quiz. */
    if (has(t, 'nutrition quiz')) return startNutriQuiz();
    /* 60-sec consult-prep quiz: trigger BEFORE booking (gym 'consult' keyword
       would hijack 'consult prep quiz') and BEFORE the training-quiz trigger
       (word-start 'quiz' would hijack the 'prep quiz' chip value). Bare 'prep'
       alone triggers nothing. */
    if (has(t, 'prep quiz', 'consult prep quiz', 'consultation prep quiz')) return startPrepQuiz();
    /* 60-sec schedule-fit quiz: trigger BEFORE booking (booking's 'schedul'
       keyword would hijack 'schedule quiz') and BEFORE the training-quiz trigger
       (word-start 'quiz' would hijack the chip value). Bare 'schedule' alone
       still falls through to booking; bare 'fit' triggers nothing. */
    if (has(t, 'schedule quiz', 'schedule fit quiz')) return startSchedQuiz();
    if (has(t, 'book', 'consult', 'discovery', 'schedul', 'sign up', 'join', 'get started', 'free call', 'appointment', 'call back')) return startBooking();
    if (has(t, 'after hour', 'after-hour', 'closed', 'late night', 'midnight', '11:42')) return startAfterHours();
    if (has(t, 'review', 'rate your', 'stars', 'feedback')) return startReview();
    /* 60-sec training quiz (see audit comment above) */
    if (has(t, 'quiz', 'training quiz', 'gym quiz', 'fitness quiz')) return startQuiz();
    if (has(t, 'injur', 'hurt', 'sore', 'pain', 'knee', 'back prob', 'doctor', 'medical', 'rehab', 'condition')) return say(injuryHtml(), [{ label: '&#128197; Book a free discovery call' }]);
    if (has(t, 'price', 'pricing', 'cost', 'how much', 'fee', '$$', 'expensive', 'cheap', 'prices')) return say(pricingHtml(), [{ label: '&#128197; Book a free discovery call' }]);
    if (has(t, 'signature', '12 week', '12-week', 'flagship')) return say(signatureHtml(), [{ label: '&#128197; Book a free discovery call' }]);
    if (has(t, 'nutrition', 'nutrit', 'food', 'diet', 'meal', 'macro', 'eating', 'eat', 'calorie')) return say(nutritionHtml(), [{ label: '&#128197; Book a free discovery call' }]);
    if (has(t, 'group', 'small group', 'crew', 'buddy', 'partner training')) return say(groupHtml(), [{ label: '&#128197; Book a free discovery call' }]);
    if (has(t, 'competition prep', 'comp prep', 'show prep', 'bodybuilding show', 'peak week')) return say(compHtml(), [{ label: '&#128197; Book a free discovery call' }]);
    if (has(t, '1:1', 'one-on-one', 'one on one', 'personal train', 'private coach')) return say(oneOnOneHtml(), [{ label: '&#128197; Book a free discovery call' }]);
    if (has(t, 'online', 'remote', 'virtual', 'from home', 'app based')) return say(onlineHtml(), [{ label: '&#128197; Book a free discovery call' }]);
    if (has(t, 'result', 'guarantee', 'transform', 'how long', 'will i lose', 'does it work', 'work for me')) return say(resultsHtml(), [{ label: '&#128197; Book a free discovery call' }]);
    if (has(t, 'service', 'programme', 'program', 'offer', 'do you do', 'plans', 'options', 'coaching')) return say(servicesHtml(), [{ label: '&#128197; Book a free discovery call' }]);
    /* location branch runs before hours (house standard) */
    if (has(t, 'where', 'address', 'location', 'direction', 'find you', 'based')) {
      return say('We coach <b>online everywhere</b> &mdash; and hybrid clients meet us at our HQ studio: <b>' + escapeHtml(BIZ.address) + '</b>. &#128205;<br><br>' + callLinkHtml() + ' &mdash; we\'re happy to help anytime.',
        [{ label: '&#128197; Book a free discovery call' }]);
    }
    if (has(t, 'hour', 'open', 'close', 'when do you', 'what time')) return say(hoursHtml(), [{ label: '&#128197; Book a free discovery call' }]);
    if (has(t, 'human', 'real person', 'person', 'call you', 'phone number', 'speak to', 'talk to the coach', 'real coach')) return say('Of course &mdash; ' + callLinkHtml() + ' during coaching hours and a real human picks up. But honestly? I can handle <b>programmes, prices, and bookings</b> right here, even at 2 AM. &#128521;', defaultChips());
    if (has(t, 'thank', 'thanks', 'thx', 'great', 'awesome', 'perfect')) return say('Anytime! That\'s what I\'m here for. &#128170;', defaultChips());
    if (has(t, 'bye', 'goodbye', 'see you', 'later')) { S.mode = 'idle'; return say('Stay strong &mdash; see you soon at ' + escapeHtml(BIZ.name) + '! &#128170;'); }
    if (/\b(hi+|hello|hey+|hola|yo)\b/.test(t) || has(t, 'good morning', 'good evening')) return say('Hey hey! &#128075; What are you working towards &mdash; <b>fat loss</b>, <b>muscle</b>, <b>performance</b>? Or shall I book your <b>free discovery call</b>?', defaultChips());
    if (has(t, 'no thanks', 'not now', 'nope', "i'm good", 'im good')) { S.mode = 'idle'; return say('No worries at all! I\'m here whenever you need me. &#128170;', defaultChips()); }

    /* graceful fallback — never dead-ends */
    S.lastTopic = text;
    return say('Great question &mdash; let me have the coach confirm that for you. &#128172;<br><br>Meanwhile, can I help with a <b>free discovery call</b>, our <b>programmes</b>, or <b>prices</b>?',
      [{ label: '&#128197; Book a free discovery call' }, { label: '&#128170; Programmes & prices' }, { label: '&#128336; Hours & HQ' }]);
  }

  function userSays(text, silent) {
    if (!text || !text.trim()) return Promise.resolve();
    text = text.trim();
    setChips([]);
    if (!silent) addUser(text);
    return route(text);
  }

  /* ---------- open / close ---------- */
  function openPanel(silent) {
    opened = true;
    panel.classList.add('open');
    bubble.classList.add('hidden');
    unread.classList.add('hidden');
    if (!greeted && !silent) greet();
  }
  function closePanel() {
    opened = false;
    panel.classList.remove('open');
    bubble.classList.remove('hidden');
  }

  function init() {
    panel = $('maya-panel'); msgs = $('maya-msgs'); chipsBox = $('maya-chips');
    input = $('maya-input'); bubble = $('maya-bubble'); unread = $('maya-unread'); closeBtn = $('maya-close');
    personalize();
    deepPersonalize();

    /* bubble click greets normally; hero CTA passes silent=true to skip straight to booking */
    bubble.addEventListener('click', function () { openPanel(); });
    closeBtn.addEventListener('click', closePanel);
    $('maya-send').addEventListener('click', function () { userSays(input.value); input.value = ''; input.focus(); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { userSays(input.value); input.value = ''; }
    });

    /* hero CTA opens widget straight into booking */
    document.querySelectorAll('[data-action="book"]').forEach(function (b) {
      b.addEventListener('click', function (e) {
        e.preventDefault();
        openPanel(true); /* silent: goes straight to booking, no greeting */
        setTimeout(function () { if (S.mode === 'idle') startBooking(); }, FAST ? 50 : 600);
      });
    });

    /* proactive nudge — once, ~8s in */
    setTimeout(function () {
      if (!opened && !autoOpened) {
        autoOpened = true;
        unread.classList.remove('hidden');
        bubble.classList.add('hidden');
        panel.classList.add('open');
        opened = true;
        if (!greeted) greet();
      }
    }, FAST ? 600 : 8000);

    /* captured-leads inbox toggle (prospect-visible "Saved to your dashboard") */
    var idom = inboxDom();
    if (idom) {
      renderInbox();
      idom.toggle.addEventListener('click', function () {
        var isHidden = idom.panel.hasAttribute('hidden');
        if (isHidden) { idom.panel.removeAttribute('hidden'); renderInbox(); }
        else { idom.panel.setAttribute('hidden', ''); }
        idom.toggle.setAttribute('aria-expanded', isHidden ? 'true' : 'false');
      });
    }

    /* test hooks */
    window.__maya = {
      BIZ: BIZ, S: S,
      send: function (t) { openPanel(); return userSays(t); },
      open: openPanel, close: closePanel,
      pickStars: pickStars,
      saveLead: saveLead, renderInbox: renderInbox,
      getLeads: function () { return leads; },
      clearLeads: function () { leads = []; try { localStorage.removeItem(LEAD_KEY); } catch (e) {} renderInbox(); }
    };
    window.__getLeads = function () { return leads; };
    window.__clearLeads = function () { leads = []; try { localStorage.removeItem(LEAD_KEY); } catch (e) {} renderInbox(); };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
