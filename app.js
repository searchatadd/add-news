/* ── ADD 기사 모니터링 ───────────────────────────────────────
   데이터: data.js 의 window.ADD_NEWS = { last_checked, articles[] }
   각 기사: { date: "YYYY-MM-DD", important, outlet, title, url[, host] }
   ─────────────────────────────────────────────────────────── */
(function () {
  "use strict";

  var KO_WEEK = ["일", "월", "화", "수", "목", "금", "토"];
  var DATA = window.ADD_NEWS || { last_checked: null, articles: [] };

  var feed = document.getElementById("feed");
  var empty = document.getElementById("empty");
  var status = document.getElementById("status");
  var input = document.getElementById("search");
  var clearBtn = document.getElementById("searchClear");
  var searchbar = document.getElementById("searchbar");
  var lastCheckedEl = document.getElementById("lastChecked");
  var totalCountEl = document.getElementById("totalCount");
  var impCountEl = document.getElementById("impCount");
  var chipAll = document.getElementById("chipAll");
  var chipImp = document.getElementById("chipImp");
  var chipTopic = document.getElementById("chipTopic");
  var chipAllNum = document.getElementById("chipAllNum");
  var chipImpNum = document.getElementById("chipImpNum");
  var emptyHint = document.getElementById("emptyHint");

  /* ── 날짜 도우미 (시간대 영향 없이 UTC로 계산) ── */
  function parts(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    var w = new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
    return { y: y, mo: mo, d: d, w: w, key: m[1] + "-" + m[2] + "-" + m[3] };
  }

  function dayLabel(p) {
    return (p.mo) + "월 " + (p.d) + "일";
  }

  /* ── 마지막 확인 시각 ── */
  function formatChecked(iso) {
    if (!iso) return "—";
    var m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(iso);
    if (!m) return iso;
    var p = parts(iso);
    var hh = +m[4], mm = m[5];
    var ampm = hh < 12 ? "오전" : "오후";
    var h12 = hh % 12 === 0 ? 12 : hh % 12;
    return p.y + ". " + p.mo + ". " + p.d + ". (" + KO_WEEK[p.w] + ") " +
      ampm + " " + h12 + ":" + mm;
  }

  /* ── 언론사 배지 색 (이름에서 고정된 색상값) ── */
  function hueOf(str) {
    var h = 0;
    for (var i = 0; i < str.length; i++) {
      h = (h * 31 + str.charCodeAt(i)) % 360;
    }
    return h;
  }

  function hostOf(url) {
    try {
      return new URL(url).hostname.replace(/^www\./, "");
    } catch (e) {
      return "";
    }
  }

  /* ── 검색어 → 토큰 ── */
  function tokenize(q) {
    return q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  }

  function matches(article, tokens) {
    if (!tokens.length) return true;
    var hay = (article.title + " " + article.outlet + " " + (article.topic || "") + " " + (article.host || "")).toLowerCase();
    for (var i = 0; i < tokens.length; i++) {
      if (hay.indexOf(tokens[i]) === -1) return false;
    }
    return true;
  }

  /* ── 검색어 강조 (HTML 이스케이프 후 안전하게 삽입) ── */
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function highlight(text, tokens) {
    if (!tokens.length) return escapeHtml(text);
    var lower = text.toLowerCase();
    var ranges = [];
    tokens.forEach(function (t) {
      var from = 0, idx;
      while ((idx = lower.indexOf(t, from)) !== -1) {
        ranges.push([idx, idx + t.length]);
        from = idx + t.length;
      }
    });
    if (!ranges.length) return escapeHtml(text);

    ranges.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    var merged = [ranges[0].slice()];
    for (var i = 1; i < ranges.length; i++) {
      var last = merged[merged.length - 1];
      if (ranges[i][0] <= last[1]) last[1] = Math.max(last[1], ranges[i][1]);
      else merged.push(ranges[i].slice());
    }

    var out = "", pos = 0;
    merged.forEach(function (r) {
      out += escapeHtml(text.slice(pos, r[0]));
      out += "<mark>" + escapeHtml(text.slice(r[0], r[1])) + "</mark>";
      pos = r[1];
    });
    out += escapeHtml(text.slice(pos));
    return out;
  }

  /* ── 정렬: 최신 날짜 → 같은 날은 원본 순서 ── */
  var articles = (DATA.articles || []).slice().map(function (a, i) {
    var p = parts(a.date) || { key: "0000-00-00", y: 0, mo: 0, d: 0, w: 0 };
    return {
      date: p.key,
      p: p,
      outlet: a.outlet || "",
      title: a.title || "",
      important: a.important === true,
      topic: a.topic || "",
      url: a.url || "#",
      host: a.host || hostOf(a.url),
      order: i
    };
  }).sort(function (a, b) {
    return a.date < b.date ? 1 : a.date > b.date ? -1 : a.order - b.order;
  });

  var total = articles.length;
  var totalImp = articles.filter(function (a) { return a.important; }).length;

  /* ── 머리말 값 ── */
  if (lastCheckedEl) lastCheckedEl.textContent = formatChecked(DATA.last_checked);
  if (totalCountEl) totalCountEl.textContent = total;
  if (impCountEl) impCountEl.textContent = totalImp;
  if (chipAllNum) chipAllNum.textContent = total;
  if (chipImpNum) chipImpNum.textContent = totalImp;
  document.title = "📰 ADD 기사 모니터링 · " + total + "건";

  /* ── 렌더링 ── */
  var onlyImportant = false;   // '주요만 보기' 필터
  var groupByTopic = false;    // '이슈별 보기' 모드

  function cardHtml(a, tokens) {
    var hue = hueOf(a.outlet);
    var p = a.p;
    return '<li class="card' + (a.important ? " is-important" : "") + '">' +
      '<a class="card-link" href="' + escapeHtml(a.url) + '" target="_blank" rel="noopener noreferrer">' +
        '<div class="card-top">' +
          (a.important ? '<span class="imp-badge">🔴 주요</span>' : "") +
          (a.topic ? '<span class="topic-badge">#' + highlight(a.topic, tokens) + '</span>' : "") +
          '<span class="badge" style="--h:' + hue + '" title="' + escapeHtml(a.outlet) + '">' +
            highlight(a.outlet, tokens) + '</span>' +
          '<span class="card-date">' + p.y + "." + p.mo + "." + p.d + ".</span>" +
        "</div>" +
        '<h3 class="card-title">' + highlight(a.title, tokens) + "</h3>" +
        '<span class="card-host">' + highlight(a.host, tokens) + "</span>" +
      "</a>" +
    "</li>";
  }

  function render(tokens) {
    var html = "";
    var shown = 0;

    if (groupByTopic) {
      var tGroups = [];
      var byTopic = Object.create(null);
      var misc = [];
      articles.forEach(function (a) {
        if (onlyImportant && !a.important) return;
        if (!matches(a, tokens)) return;
        shown++;
        if (a.topic) {
          if (!byTopic[a.topic]) {
            byTopic[a.topic] = { name: a.topic, items: [], latest: a.date, hasImportant: a.important, firstOrder: shown };
            tGroups.push(byTopic[a.topic]);
          }
          byTopic[a.topic].items.push(a);
          if (a.date > byTopic[a.topic].latest) byTopic[a.topic].latest = a.date;
          if (a.important) byTopic[a.topic].hasImportant = true;
        } else {
          misc.push(a);
        }
      });
      tGroups.sort(function (a, b) {
        if (a.latest !== b.latest) return a.latest < b.latest ? 1 : -1;
        if (a.hasImportant !== b.hasImportant) return a.hasImportant ? -1 : 1;
        return a.firstOrder - b.firstOrder;
      });
      if (misc.length) tGroups.push({ name: "단독 · 기타", items: misc, isMisc: true });

      html = tGroups.map(function (g) {
        var cards = g.items.map(function (a) { return cardHtml(a, tokens); }).join("");
        return '<section class="day">' +
          '<h2 class="day-head">' +
            '<span class="day-num">' + (g.isMisc ? "" : "📌 ") + escapeHtml(g.name) + "</span>" +
            '<span class="day-count">' + g.items.length + "건</span>" +
          "</h2>" +
          '<ol class="cards">' + cards + "</ol>" +
        "</section>";
      }).join("");
    } else {
      var groups = [];
      var byDate = Object.create(null);

      articles.forEach(function (a) {
        if (onlyImportant && !a.important) return;
        if (!matches(a, tokens)) return;
        shown++;
        if (!byDate[a.date]) {
          byDate[a.date] = { p: a.p, items: [] };
          groups.push(byDate[a.date]);
        }
        byDate[a.date].items.push(a);
      });

      html = groups.map(function (g) {
        var cards = g.items.map(function (a) { return cardHtml(a, tokens); }).join("");

        return '<section class="day">' +
          '<h2 class="day-head">' +
            '<span class="day-num">' + dayLabel(g.p) + "</span>" +
            '<span class="day-week">' + KO_WEEK[g.p.w] + "요일</span>" +
            (onlyImportant ? '<span class="day-count">주요 ' + g.items.length + "건</span>"
                           : '<span class="day-count">' + g.items.length + "건</span>") +
          "</h2>" +
          '<ol class="cards">' + cards + "</ol>" +
        "</section>";
      }).join("");
    }

    feed.innerHTML = html;
    empty.hidden = shown !== 0;
    feed.hidden = shown === 0;
    if (emptyHint) {
      emptyHint.textContent = onlyImportant
        ? "‘전체’로 바꾸거나 다른 검색어를 입력해 보세요."
        : "다른 검색어를 입력해 보세요.";
    }

    if (tokens.length) {
      status.innerHTML = "검색 결과 <b>" + shown + "</b>건 / " +
        (onlyImportant ? "주요 " + totalImp + "건 중" : "전체 " + total + "건");
    } else if (onlyImportant) {
      status.innerHTML = "🔴 주요 기사 <b>" + shown + "</b>건 / 전체 " + total + "건";
    } else {
      status.textContent = "";
    }
  }

  /* ── 중요도 필터 ── */
  function setFilter(importantOnly) {
    onlyImportant = importantOnly;
    if (chipAll) chipAll.setAttribute("aria-pressed", importantOnly ? "false" : "true");
    if (chipImp) chipImp.setAttribute("aria-pressed", importantOnly ? "true" : "false");
    render(tokenize(input.value));
  }

  if (chipAll) chipAll.addEventListener("click", function () { setFilter(false); });
  if (chipImp) chipImp.addEventListener("click", function () { setFilter(true); });
  if (chipTopic) {
    chipTopic.addEventListener("click", function () {
      groupByTopic = !groupByTopic;
      chipTopic.setAttribute("aria-pressed", groupByTopic ? "true" : "false");
      render(tokenize(input.value));
    });
  }

  /* ── 검색 동작 ── */
  var timer = null;

  function update() {
    var q = input.value;
    var tokens = tokenize(q);
    clearBtn.hidden = q.length === 0;
    render(tokens);
  }

  input.addEventListener("input", function () {
    clearTimeout(timer);
    timer = setTimeout(update, 90);
  });

  input.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      input.value = "";
      update();
    }
  });

  clearBtn.addEventListener("click", function () {
    input.value = "";
    update();
    input.focus();
  });

  /* "/" 나 Ctrl/Cmd+K 로 검색창 포커스 */
  document.addEventListener("keydown", function (e) {
    var typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
    if (!typing && (e.key === "/" || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k"))) {
      e.preventDefault();
      input.focus();
      input.select();
    }
  });

  /* 검색바 고정 상태 표시 */
  if ("IntersectionObserver" in window) {
    var sentinel = document.createElement("div");
    sentinel.style.cssText = "position:absolute;top:0;height:1px;width:1px;";
    document.body.insertBefore(sentinel, document.body.firstChild);
    new IntersectionObserver(function (entries) {
      searchbar.classList.toggle("stuck", !entries[0].isIntersecting);
    }, { threshold: 0 }).observe(sentinel);
  }

  /* ── 테마 전환 ── */
  var root = document.documentElement;
  var THEME_KEY = "add-news-theme";
  var toggle = document.getElementById("themeToggle");

  function systemDark() {
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  }

  function applyTheme(mode) {
    if (mode === "light" || mode === "dark") root.setAttribute("data-theme", mode);
    else root.removeAttribute("data-theme");
  }

  var saved = null;
  try { saved = localStorage.getItem(THEME_KEY); } catch (e) {}
  applyTheme(saved);

  if (toggle) {
    toggle.addEventListener("click", function () {
      var current = root.getAttribute("data-theme");
      var isDark = current ? current === "dark" : systemDark();
      var next = isDark ? "light" : "dark";
      applyTheme(next);
      try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
    });
  }

  /* ── 시작 ── */
  render([]);
})();
