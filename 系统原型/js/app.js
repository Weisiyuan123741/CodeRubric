/* ==========================================================================
   码尺 CodeRubric · 前端应用（液态玻璃 · 顶部导航产品版）
   路由：#/{role}/{module}/...
   角色：student / teacher / admin
   ========================================================================== */

(function () {
  'use strict';

  // 优先经由 js/api.js 适配层访问数据，后续切换真实后端时调用方无需改动
  var Store = window.Api || window.Store;

  var app = document.getElementById('app');
  var modalRoot = document.getElementById('modal-root');
  var spotlightRoot = document.getElementById('spotlight-root');
  var toastRoot = document.getElementById('toast-root');
  var printReportRoot = document.getElementById('print-report-root');
  var svgUid = 0;

  // 在途判题登记表与当前答题页挂载令牌（防止慢判题切页串题、重进重复提交覆盖成绩）
  var pendingSubmits = {};
  var pendingEpoch = 0;
  var workMountSeq = 0;
  var activeWorkMount = null;
  var activeFullscreenCleanup = null;

  function exitActiveFullscreen() {
    if (typeof activeFullscreenCleanup === 'function') {
      var fn = activeFullscreenCleanup;
      activeFullscreenCleanup = null;
      fn();
    }
  }

  function clearPendingSubmits() {
    pendingEpoch++;
    pendingSubmits = {};
  }

  function clearPrintReport() {
    document.body.classList.remove('is-printing-report');
    if (printReportRoot) printReportRoot.innerHTML = '';
  }

  var CHEVRON_SVG = '<svg class="dropdown-chevron" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4.2 6.2L8 10l3.8-3.8"/></svg>';

  /* ================================================================
     现代前端交互引擎
     液态聚光灯 / 3D 倾斜卡片 / 磁吸按钮 / 滚动渐显 /
     导航吸顶与进度条 / 平滑滚动 / 回到顶部进度环 / 下拉菜单 / 悬停反馈
     ================================================================ */
  var fxState = {
    initialized: false,
    isFinePointer: false,
    reduceMotion: false,
    observer: null,
    scrollTicking: false
  };

  function initGlobalFX() {
    if (fxState.initialized) return;
    fxState.initialized = true;

    fxState.isFinePointer = !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
    fxState.reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    if (window.StudioFX && StudioFX.initWallpaper) StudioFX.initWallpaper();

    window.addEventListener('scroll', scheduleScrollUI, { passive: true });
    window.addEventListener('resize', scheduleScrollUI, { passive: true });
    window.addEventListener('afterprint', clearPrintReport);
    window.addEventListener('hashchange', clearPrintReport);

    var backBtn = document.getElementById('back-to-top');
    if (backBtn) {
      backBtn.onclick = function () {
        window.scrollTo({ top: 0, behavior: fxState.reduceMotion ? 'auto' : 'smooth' });
      };
      bindMagnetic(backBtn);
      if (window.LiquidGlass) {
        LiquidGlass.attach(backBtn, {
          radius: 'pill',
          refraction: 0.82,
          magnification: 1.08,
          thickness: 14,
          curvature: 1.9,
          blur: 6,
          opacity: 0.84,
          specular: 0.90,
          dispersion: 0.24
        });
      }
    }

    document.addEventListener('click', function (e) {
      document.querySelectorAll('.dropdown.is-open').forEach(function (dd) {
        if (!dd.contains(e.target)) dd.classList.remove('is-open');
      });
    });
    document.addEventListener('keydown', function (e) {
      if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
        if (Store.currentUser()) {
          e.preventDefault();
          toggleSpotlight();
        }
        return;
      }
      if (e.key === 'Escape') closeAllDropdowns();
    });

    updateScrollUI();
  }

  function closeAllDropdowns() {
    document.querySelectorAll('.dropdown.is-open').forEach(function (dd) {
      dd.classList.remove('is-open');
    });
  }

  function scheduleScrollUI() {
    if (fxState.scrollTicking) return;
    fxState.scrollTicking = true;
    requestAnimationFrame(function () {
      fxState.scrollTicking = false;
      updateScrollUI();
    });
  }

  function updateScrollUI() {
    var scrollY = window.scrollY || window.pageYOffset || 0;
    var docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    var ratio = Math.min(1, Math.max(0, scrollY / docH));

    var topbarWrap = app.querySelector('.topbar-wrap');
    var topbar = app.querySelector('.topbar');
    var isScrolled = scrollY > 8;
    if (topbarWrap) topbarWrap.classList.toggle('is-scrolled', isScrolled);
    if (topbar) {
      topbar.classList.toggle('is-scrolled', isScrolled);
      var bar = topbar.querySelector('#scroll-progress');
      if (bar) bar.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';
    }

    var backBtn = document.getElementById('back-to-top');
    if (backBtn) {
      backBtn.classList.toggle('show', scrollY > 150);
      var fill = backBtn.querySelector('.ring-fill');
      if (fill) {
        var circ = 128.8;
        fill.style.strokeDashoffset = (circ * (1 - ratio)).toFixed(2);
      }
    }
  }

  function bindSpotlight(el) {
    if (!el || el.dataset.fxSpot) return;
    el.dataset.fxSpot = '1';
    el.addEventListener('mousemove', function (e) {
      var rect = el.getBoundingClientRect();
      el.style.setProperty('--mx', (e.clientX - rect.left) + 'px');
      el.style.setProperty('--my', (e.clientY - rect.top) + 'px');
    }, { passive: true });
    el.addEventListener('mouseleave', function () {
      el.style.setProperty('--mx', '-400px');
      el.style.setProperty('--my', '-400px');
    });
  }

  function bindTilt(el) {
    if (!el || el.dataset.fxTilt || fxState.reduceMotion || !fxState.isFinePointer) return;
    el.dataset.fxTilt = '1';
    var maxTilt = 6.5;
    el.addEventListener('mouseenter', function () {
      el.classList.add('is-tilting');
    });
    el.addEventListener('mousemove', function (e) {
      var rect = el.getBoundingClientRect();
      var px = (e.clientX - rect.left) / rect.width;
      var py = (e.clientY - rect.top) / rect.height;
      var rx = (0.5 - py) * maxTilt * 2;
      var ry = (px - 0.5) * maxTilt * 2;
      el.style.transform = 'perspective(900px) rotateX(' + rx.toFixed(2) + 'deg) rotateY(' + ry.toFixed(2) + 'deg) translateY(-4px)';
    }, { passive: true });
    el.addEventListener('mouseleave', function () {
      el.classList.remove('is-tilting');
      el.style.transform = '';
    });
  }

  function bindMagnetic(el) {
    if (!el || el.dataset.fxMag || fxState.reduceMotion || !fxState.isFinePointer) return;
    el.dataset.fxMag = '1';
    var strength = 8;
    el.addEventListener('mouseenter', function () {
      if (el.disabled) return;
      el.classList.add('is-magnetizing');
    });
    el.addEventListener('mousemove', function (e) {
      if (el.disabled) return;
      var rect = el.getBoundingClientRect();
      var dx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      var dy = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      el.style.transform = 'translate3d(' + (dx * strength).toFixed(1) + 'px,' + (dy * strength).toFixed(1) + 'px,0)';
    }, { passive: true });
    el.addEventListener('mouseleave', function () {
      el.classList.remove('is-magnetizing');
      el.style.transform = '';
    });
  }

  function bindReveal(root) {
    var nodes = root.querySelectorAll('.reveal:not(.is-visible)');
    if (!nodes.length) return;

    if (fxState.reduceMotion || !window.IntersectionObserver) {
      nodes.forEach(function (n) { n.classList.add('is-visible'); });
      return;
    }

    if (fxState.observer) fxState.observer.disconnect();
    fxState.observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          fxState.observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.05, rootMargin: '0px 0px -12px 0px' });

    nodes.forEach(function (n, idx) {
      n.style.transitionDelay = Math.min(idx * 50, 240) + 'ms';
      fxState.observer.observe(n);
    });
  }

  function refreshFX(root) {
    var scope = root || app;
    if (window.LiquidGlass) {
      LiquidGlass.cleanupDetached();

      // 1. 悬浮顶部导航栏同级高透明玻璃底层（圆角自动跟随响应式 CSS，避免窄屏切边）
      var topbarBg = scope.querySelector('#topbar-glass-bg');
      if (topbarBg) {
        LiquidGlass.attach(topbarBg, {
          radius: 'auto',
          refraction: 0.96,
          magnification: 1.07,
          thickness: 20,
          curvature: 1.95,
          blur: 0.25,
          opacity: 0.06,
          specular: 0.90,
          dispersion: 0.36,
          interactive: false
        });
      }

      // 2. 指标卡 / 作业卡 / 登录预览卡：对齐验收台高透明水滴透镜参数（opacity 0.08 + 明显折射与微色散）
      scope.querySelectorAll('.stat, .work-card, .preview-card').forEach(function (el) {
        LiquidGlass.attach(el, {
          radius: 24,
          refraction: 1.02,
          magnification: 1.08,
          thickness: 24,
          curvature: 1.9,
          blur: 0.25,
          opacity: 0.08,
          specular: 0.90,
          dispersion: 0.42
        });
      });

      // 3. 主内容玻璃卡片（时间线 / 五维雷达 / 表格 / 表单 / 登录卡）：高透明清澈折射玻璃
      scope.querySelectorAll('.card, .login-card').forEach(function (el) {
        LiquidGlass.attach(el, {
          radius: 26,
          refraction: 0.98,
          magnification: 1.04,
          thickness: 26,
          curvature: 1.9,
          blur: 0.35,
          opacity: 0.09,
          specular: 0.88,
          dispersion: 0.38,
          interactive: true
        });
      });

      // 4. 编辑器顶栏内嵌 AI 助教按钮：深空晶蓝液态玻璃药丸
      scope.querySelectorAll('.chat-trigger').forEach(function (btn) {
        LiquidGlass.attach(btn, {
          radius: 'pill',
          refraction: 0.72,
          magnification: 1.06,
          thickness: 10,
          curvature: 2.0,
          blur: 0,
          opacity: 0.16,
          specular: 0.88,
          dispersion: 0.24
        });
      });

      // 5. 下拉菜单：兼具真实边缘折射与清晰对比度
      scope.querySelectorAll('.dropdown-menu').forEach(function (menu) {
        LiquidGlass.attach(menu, {
          radius: 18,
          refraction: 0.68,
          magnification: 1.04,
          thickness: 18,
          curvature: 1.75,
          blur: 3.4,
          opacity: 0.68,
          specular: 0.76,
          dispersion: 0.24,
          interactive: false
        });
      });
    }

    scope.querySelectorAll('.stat, .work-card, .preview-card').forEach(function (el) {
      el.classList.add('tilt-card');
      bindTilt(el);
    });
    scope.querySelectorAll('.btn-primary, .chat-trigger, .magnetic').forEach(function (el) {
      el.classList.add('magnetic');
      bindMagnetic(el);
    });
    scope.querySelectorAll('.stat, .card, .work-card, .preview-card, .tl-item').forEach(function (el) {
      el.classList.add('reveal');
    });
    bindReveal(scope);
    if (window.StudioFX && StudioFX.animateMetrics) StudioFX.animateMetrics(scope);
    updateScrollUI();
  }

  /* ================================================================
     品牌矢量徽标：精密卡尺括号（Code Caliper）
     ================================================================ */
  function brandLogoSVG() {
    svgUid++;
    var bgId = 'crLogoBg' + svgUid;
    var glId = 'crLogoGl' + svgUid;
    return ''
      + '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="100%" height="100%" aria-hidden="true">'
      + '  <defs>'
      + '    <linearGradient id="' + bgId + '" x1="12%" y1="6%" x2="88%" y2="96%">'
      + '      <stop offset="0%" stop-color="#18243E"/>'
      + '      <stop offset="100%" stop-color="#0B1221"/>'
      + '    </linearGradient>'
      + '    <linearGradient id="' + glId + '" x1="0%" y1="0%" x2="0%" y2="100%">'
      + '      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.22"/>'
      + '      <stop offset="48%" stop-color="#FFFFFF" stop-opacity="0"/>'
      + '    </linearGradient>'
      + '  </defs>'
      + '  <rect x="4" y="4" width="120" height="120" rx="30" fill="url(#' + bgId + ')" stroke="rgba(255,255,255,0.20)" stroke-width="2"/>'
      + '  <rect x="6" y="6" width="116" height="58" rx="28" fill="url(#' + glId + ')"/>'
      + '  <path d="M44 40 L24 64 L44 88" fill="none" stroke="#FFFFFF" stroke-width="9.5" stroke-linecap="round" stroke-linejoin="round"/>'
      + '  <path d="M84 40 L104 64 L84 88" fill="none" stroke="#FFFFFF" stroke-width="9.5" stroke-linecap="round" stroke-linejoin="round"/>'
      + '  <line x1="64" y1="30" x2="64" y2="98" stroke="#38BDF8" stroke-width="8.5" stroke-linecap="round"/>'
      + '  <line x1="53" y1="46" x2="75" y2="46" stroke="#38BDF8" stroke-width="6.5" stroke-linecap="round"/>'
      + '  <line x1="56" y1="64" x2="72" y2="64" stroke="#FFFFFF" stroke-width="6.5" stroke-linecap="round"/>'
      + '  <line x1="53" y1="82" x2="75" y2="82" stroke="#38BDF8" stroke-width="6.5" stroke-linecap="round"/>'
      + '</svg>';
  }

  /* ================================================================
     原生 SVG 数据可视化：五维能力雷达图 & 环形分数仪表盘
     ================================================================ */
  function radarSVG(list, compact, baselineList) {
    svgUid++;
    var gid = 'radarGrad' + svgUid;
    var size = compact ? 240 : 300;
    var cx = size / 2;
    var cy = size / 2 + 4;
    var rMax = compact ? 74 : 96;
    var count = list.length || 5;
    var rings = [0.25, 0.5, 0.75, 1];
    var hasBase = !!(baselineList && baselineList.length === count);

    function pt(i, ratio) {
      var ang = -Math.PI / 2 + (Math.PI * 2 * i / count);
      return {
        x: cx + Math.cos(ang) * rMax * ratio,
        y: cy + Math.sin(ang) * rMax * ratio
      };
    }

    var gridHTML = rings.map(function (ratio) {
      var pts = [];
      for (var i = 0; i < count; i++) {
        var p = pt(i, ratio);
        pts.push(p.x.toFixed(1) + ',' + p.y.toFixed(1));
      }
      return '<polygon points="' + pts.join(' ') + '" fill="' + (ratio === 1 ? 'rgba(255,255,255,0.28)' : 'none')
        + '" stroke="rgba(37,99,235,' + (ratio === 1 ? '0.24' : '0.14') + ')" stroke-width="1"/>';
    }).join('');

    var axisHTML = '';
    var dataPts = [];
    var basePts = [];
    var dotsHTML = '';
    var labelsHTML = '';

    for (var i = 0; i < count; i++) {
      var item = list[i];
      var val = Math.max(0, Math.min(100, Number(item.value || 0)));
      var outer = pt(i, 1);
      axisHTML += '<line x1="' + cx + '" y1="' + cy + '" x2="' + outer.x.toFixed(1) + '" y2="' + outer.y.toFixed(1)
        + '" stroke="rgba(37,99,235,0.16)" stroke-width="1"/>';

      var dp = pt(i, Math.max(0.08, val / 100));
      dataPts.push(dp.x.toFixed(1) + ',' + dp.y.toFixed(1));
      dotsHTML += '<circle cx="' + dp.x.toFixed(1) + '" cy="' + dp.y.toFixed(1)
        + '" r="4.6" fill="#FFFFFF" stroke="#2563EB" stroke-width="2.4"/>';

      if (hasBase) {
        var bv = Math.max(0, Math.min(100, Number(baselineList[i].value || 0)));
        var bp = pt(i, Math.max(0.08, bv / 100));
        basePts.push(bp.x.toFixed(1) + ',' + bp.y.toFixed(1));
      }

      var lp = pt(i, compact ? 1.28 : 1.25);
      var anchor = Math.abs(lp.x - cx) < 12 ? 'middle' : (lp.x > cx ? 'start' : 'end');
      var dy = lp.y < cy - rMax * 0.6 ? -4 : (lp.y > cy + rMax * 0.6 ? 12 : 4);
      labelsHTML += '<text x="' + lp.x.toFixed(1) + '" y="' + (lp.y + dy).toFixed(1) + '" text-anchor="' + anchor + '">'
        + esc(item.label) + '</text>';
      if (!compact) {
        labelsHTML += '<text class="radar-score-txt" x="' + lp.x.toFixed(1) + '" y="' + (lp.y + dy + 15).toFixed(1) + '" text-anchor="' + anchor + '">'
          + val + '分</text>';
      }
    }

    var basePolyHTML = hasBase
      ? '<polygon class="radar-poly-base" points="' + basePts.join(' ') + '" fill="rgba(100,116,139,0.10)" stroke="#64748B" stroke-width="1.7" stroke-dasharray="4 3" stroke-linejoin="round"/>'
      : '';
    var legendHTML = hasBase
      ? '<div class="radar-legend"><span><i class="lg-main"></i>该生能力</span><span><i class="lg-base"></i>班级均值</span></div>'
      : '';

    return '<div class="radar-wrap">'
      + '<svg class="radar-svg" viewBox="0 0 ' + size + ' ' + size + '" aria-label="五维能力雷达图">'
      + '<defs><linearGradient id="' + gid + '" x1="0%" y1="0%" x2="100%" y2="100%">'
      + '<stop offset="0%" stop-color="#0071E3" stop-opacity="0.22"/>'
      + '<stop offset="100%" stop-color="#0F172A" stop-opacity="0.10"/>'
      + '</linearGradient></defs>'
      + gridHTML + axisHTML + basePolyHTML
      + '<polygon class="radar-poly" points="' + dataPts.join(' ') + '" fill="url(#' + gid + ')" stroke="#0071E3" stroke-width="2.2" stroke-linejoin="round"/>'
      + dotsHTML + labelsHTML
      + '</svg>' + legendHTML + '</div>';
  }

  function scoreGaugeSVG(score, max) {
    svgUid++;
    var gid = 'scoreGrad' + svgUid;
    var s = Number(score || 0);
    var m = Number(max || 100) || 100;
    var pct = Math.max(0, Math.min(1, s / m));
    var pass = s >= m;
    var low = s < 60;
    var r = 50;
    var circ = 2 * Math.PI * r;
    var offset = circ * (1 - pct);
    var c1 = pass ? '#15803D' : low ? '#BE123C' : '#0071E3';
    var c2 = pass ? '#16A34A' : low ? '#E11D48' : '#005FCC';

    return '<div class="score-gauge">'
      + '<svg viewBox="0 0 120 120" aria-hidden="true">'
      + '<defs><linearGradient id="' + gid + '" x1="0%" y1="0%" x2="100%" y2="100%">'
      + '<stop offset="0%" stop-color="' + c1 + '"/><stop offset="100%" stop-color="' + c2 + '"/>'
      + '</linearGradient></defs>'
      + '<circle cx="60" cy="60" r="' + r + '" fill="none" stroke="rgba(15,23,42,0.10)" stroke-width="10"/>'
      + '<circle class="score-gauge-ring" cx="60" cy="60" r="' + r + '" fill="none" stroke="url(#' + gid + ')" stroke-width="10" stroke-linecap="round"'
      + ' style="transition:stroke-dashoffset .72s cubic-bezier(.22,1,.36,1)"'
      + ' stroke-dasharray="' + circ.toFixed(1) + '" stroke-dashoffset="' + (fxState.reduceMotion ? offset.toFixed(1) : circ.toFixed(1)) + '" data-target-offset="' + offset.toFixed(1) + '"/>'
      + '</svg>'
      + '<div class="score-gauge-center">'
      + '<span class="score-gauge-num ' + (pass ? 'pass' : low ? 'fail' : '') + '">' + s + '</span>'
      + '<span class="score-gauge-max">/ ' + m + '</span>'
      + '</div></div>';
  }

  function statCardHTML(label, valueHTML, iconKey, isAccent) {
    return '<div class="stat' + (isAccent ? ' accent' : '') + '">'
      + '<div class="stat-top"><span class="k">' + esc(label) + '</span>'
      + '<span class="stat-ic">' + (ICONS[iconKey] || '') + '</span></div>'
      + '<div class="v">' + valueHTML + '</div>'
      + '</div>';
  }

  function pageHeadHTML(eyebrow, title, desc, actionsHTML) {
    return '<div class="page-head">'
      + '  <div>'
      + '    <div class="page-eyebrow">' + esc(eyebrow) + '</div>'
      + '    <h2>' + esc(title) + '</h2>'
      + (desc ? '    <p>' + esc(desc) + '</p>' : '')
      + '  </div>'
      + (actionsHTML ? '  <div class="actions">' + actionsHTML + '</div>' : '')
      + '</div>';
  }

  /* ================================================================
     下拉菜单构建器
     ================================================================ */
  function dropdownHTML(opts) {
    var align = opts.align === 'right' ? ' align-right' : '';
    var itemsHTML = opts.items.map(function (it) {
      if (it.divider) return '<div class="dropdown-divider"></div>';
      var cls = 'dropdown-item' + (it.selected ? ' is-selected' : '') + (it.danger ? ' is-danger' : '');
      var right = it.badge ? '<span class="dropdown-badge">' + esc(it.badge) + '</span>'
        : it.selected ? '<span class="check">&#10003;</span>' : '';
      return '<button type="button" class="' + cls + '" data-dd-val="' + esc(it.value) + '">'
        + '<span>' + esc(it.label) + '</span>' + right + '</button>';
    }).join('');

    return '<div class="dropdown' + align + '" id="' + esc(opts.id) + '">'
      + '<button type="button" class="dropdown-trigger ' + esc(opts.triggerClass || '') + '" data-dd-trigger>'
      + '<span data-dd-label>' + opts.triggerHTML + '</span>'
      + CHEVRON_SVG
      + '</button>'
      + '<div class="dropdown-menu">'
      + (opts.headerHTML ? '<div class="dropdown-header">' + opts.headerHTML + '</div>' : '')
      + itemsHTML
      + '</div></div>';
  }

  function bindDropdown(container, id, onSelect) {
    var dd = container.querySelector('#' + id);
    if (!dd) return null;
    var trigger = dd.querySelector('[data-dd-trigger]');
    trigger.onclick = function (e) {
      e.stopPropagation();
      var wasOpen = dd.classList.contains('is-open');
      closeAllDropdowns();
      if (!wasOpen) dd.classList.add('is-open');
    };
    dd.querySelectorAll('[data-dd-val]').forEach(function (btn) {
      btn.onclick = function (e) {
        e.stopPropagation();
        var val = btn.dataset.ddVal;
        dd.classList.remove('is-open');
        if (onSelect) onSelect(val, btn, dd);
      };
    });
    return dd;
  }

  /* ================================================================
     通用工具
     ================================================================ */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  function fmtTime(ts) {
    if (!ts) return '—';
    var d = new Date(ts);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
      + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function toLocalInput(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
      + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function relTime(ts) {
    var diff = Date.now() - ts;
    if (diff < 60000) return '刚刚';
    if (diff < 3600000) return Math.floor(diff / 60000) + ' 分钟前';
    if (diff < 86400000) return Math.floor(diff / 3600000) + ' 小时前';
    return Math.floor(diff / 86400000) + ' 天前';
  }

  function fmtClock(ts) {
    var d = new Date(ts || Date.now());
    return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }

  /* 草稿与上次语言偏好（C2：localStorage 安全读写，带内存兜底） */
  var memPref = {};
  function prefRead(key) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return memPref[key] || null;
    }
  }
  function prefWrite(key, val) {
    memPref[key] = val;
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }
  function prefRemove(key) {
    delete memPref[key];
    try { localStorage.removeItem(key); } catch (e) {}
  }

  function draftKey(userId, assignmentId) {
    return 'cr_draft_' + userId + '_' + assignmentId;
  }
  function loadDraft(userId, assignmentId) {
    if (Store && Store.drafts) return Store.drafts.load(userId, assignmentId);
    return prefRead(draftKey(userId, assignmentId));
  }
  function saveDraft(userId, assignmentId, data) {
    if (Store && Store.drafts) return Store.drafts.save(userId, assignmentId, data);
    var payload = {
      code: data.code || '',
      language: data.language || 'c',
      savedAt: Date.now()
    };
    prefWrite(draftKey(userId, assignmentId), payload);
    return payload;
  }
  function clearDraft(userId, assignmentId) {
    if (Store && Store.drafts) { Store.drafts.clear(userId, assignmentId); return; }
    prefRemove(draftKey(userId, assignmentId));
  }
  function getLastLang(userId) {
    if (Store && Store.prefs) return Store.prefs.getLastLang(userId);
    var v = prefRead('cr_last_lang_' + userId);
    return (v === 'c' || v === 'cpp' || v === 'java' || v === 'python') ? v : '';
  }
  function setLastLang(userId, lang) {
    if (Store && Store.prefs) { Store.prefs.setLastLang(userId, lang); return; }
    if (lang === 'c' || lang === 'cpp' || lang === 'java' || lang === 'python') {
      prefWrite('cr_last_lang_' + userId, lang);
    }
  }
  function examStartKey(userId, assignmentId) {
    return 'cr_exam_start_' + userId + '_' + assignmentId;
  }
  function getExamStartAt(userId, assignmentId) {
    var raw = prefRead(examStartKey(userId, assignmentId));
    var n = parseInt(raw, 10);
    return (n && isFinite(n) && n > 0) ? n : 0;
  }
  function setExamStartAt(userId, assignmentId, ts) {
    prefWrite(examStartKey(userId, assignmentId), String(ts));
  }
  function clearExamStartAt(userId, assignmentId) {
    prefRemove(examStartKey(userId, assignmentId));
  }

  var PERM_OVERRIDE_KEY = 'cr_perm_override_v1';
  function savePermOverrides(map) {
    try { prefWrite(PERM_OVERRIDE_KEY, JSON.stringify(map)); } catch (e) {}
  }
  function clearPermOverrides() {
    prefRemove(PERM_OVERRIDE_KEY);
  }
  function reconcileSavedPerms() {
    var raw = prefRead(PERM_OVERRIDE_KEY);
    if (!raw) return;
    try {
      var map = JSON.parse(raw);
      if (!map || typeof map !== 'object') return;
      ['teacher', 'student', 'admin'].forEach(function (r) {
        if (Array.isArray(map[r])) {
          var list = map[r].slice();
          if (r === 'admin' && list.indexOf('a.perms') === -1) list.push('a.perms');
          Store.setPerms(r, list);
        }
      });
    } catch (e) {}
  }

  function clearAllLocalPrefs() {
    if (Store && Store.drafts && Store.drafts.clearAll) Store.drafts.clearAll();
    if (Store && Store.prefs && Store.prefs.clearAll) Store.prefs.clearAll();
    Object.keys(memPref).forEach(function (k) {
      if (k.indexOf('cr_draft_') === 0 || k.indexOf('cr_last_lang_') === 0
          || k.indexOf('cr_exam_start_') === 0 || k === PERM_OVERRIDE_KEY) {
        delete memPref[k];
      }
    });
    try {
      for (var i = localStorage.length - 1; i >= 0; i--) {
        var k = localStorage.key(i);
        if (k && (k.indexOf('cr_draft_') === 0 || k.indexOf('cr_last_lang_') === 0
            || k.indexOf('cr_exam_start_') === 0 || k === PERM_OVERRIDE_KEY)) {
          localStorage.removeItem(k);
        }
      }
    } catch (e) {}
  }

  function fmtDuration(sec) {
    if (!sec) return '—';
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ' 分 ' + pad(s) + ' 秒';
  }

  function csvCell(v) {
    if (v == null) return '';
    if (typeof v === 'number' && isFinite(v)) return String(v);
    var s = String(v);
    // 防止电子表格把以 = + - @ 或前导制表/回车开头的可编辑文本解析为公式
    if (/^[\t\r]/.test(s) || /^[\t\r\n ]*[=+\-@]/.test(s)) {
      s = "'" + s;
    }
    if (/[",\r\n]/.test(s) || s.charAt(0) === "'") {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  function csvDateTag() {
    var d = new Date();
    return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes());
  }

  function downloadCSV(filename, headers, rows) {
    var lines = [headers.map(csvCell).join(',')];
    rows.forEach(function (r) {
      lines.push(r.map(csvCell).join(','));
    });
    var csv = '\uFEFF' + lines.join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function toast(msg, type) {
    var el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    el.textContent = msg;
    toastRoot.appendChild(el);
    setTimeout(function () {
      el.style.opacity = '0';
      el.style.transform = 'translateX(16px)';
      el.style.transition = 'all .25s';
      setTimeout(function () { el.remove(); }, 260);
    }, 2600);
  }

  function openModal(opts) {
    var mask = document.createElement('div');
    mask.className = 'modal-mask';
    mask.innerHTML = ''
      + '<div class="modal ' + (opts.wide ? 'wide' : '') + '">'
      + '  <div class="modal-head"><h3>' + esc(opts.title || '') + '</h3><div class="x" data-x>&times;</div></div>'
      + '  <div class="modal-body">' + (opts.body || '') + '</div>'
      + (opts.footer ? '<div class="modal-foot">' + opts.footer + '</div>' : '')
      + '</div>';
    modalRoot.appendChild(mask);
    var modalEl = mask.querySelector('.modal');
    if (window.LiquidGlass && modalEl) {
      LiquidGlass.attach(modalEl, {
        radius: 24,
        refraction: 0.55,
        magnification: 1.03,
        thickness: 20,
        curvature: 1.7,
        blur: 4.5,
        opacity: 0.80,
        specular: 0.72,
        dispersion: 0.18,
        interactive: false
      });
    }
    function close() {
      if (window.LiquidGlass && modalEl) LiquidGlass.destroy(modalEl);
      mask.remove();
      document.removeEventListener('keydown', onKey);
    }
    function onKey(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', onKey);
    mask.addEventListener('click', function (e) {
      if (e.target === mask || e.target.hasAttribute('data-x')) close();
    });
    return { root: mask, close: close };
  }

  function confirmBox(text, okText) {
    return new Promise(function (resolve) {
      var m = openModal({
        title: '操作确认',
        body: '<p style="font-size:15px;line-height:1.8">' + esc(text) + '</p>',
        footer: '<button class="btn btn-ghost" data-no>取消</button>'
              + '<button class="btn btn-danger" data-yes>' + esc(okText || '确认') + '</button>'
      });
      m.root.querySelector('[data-no]').onclick = function () { m.close(); resolve(false); };
      m.root.querySelector('[data-yes]').onclick = function () { m.close(); resolve(true); };
    });
  }

  /* ================================================================
     全局 Cmd/Ctrl + K 液态玻璃 Spotlight 命令面板
     ================================================================ */
  var activeSpotlightClose = null;

  function closeSpotlight() {
    if (activeSpotlightClose) {
      var fn = activeSpotlightClose;
      activeSpotlightClose = null;
      fn();
    }
  }

  function toggleSpotlight() {
    if (activeSpotlightClose) closeSpotlight();
    else openSpotlight();
  }

  function computeClassAvgAbilities(className) {
    if (!className) return null;
    var students = Store.classStudents(className);
    var dims = ['问题定义', '方案设计', '实现与调试', '实验与验证', '表达与反思'];
    var sums = [0, 0, 0, 0, 0];
    var cnt = 0;
    students.forEach(function (st) {
      if (!Store.listSubmissions({ studentId: st.id }).length) return;
      var a = Store.abilities(st.id);
      a.forEach(function (x, i) { sums[i] += x.value; });
      cnt++;
    });
    if (!cnt) return null;
    return dims.map(function (d, i) { return { label: d, value: Math.round(sums[i] / cnt) }; });
  }

  function openStudentTrackModal(studentId) {
    var curUser = Store.currentUser();
    if (curUser && curUser.role === 'teacher' && !Store.can('teacher', 't.insight')) {
      toast('当前账号无「学情分析」权限，无法查看学生轨迹', 'err');
      return;
    }
    var s = Store.userById(studentId);
    if (!s) return;
    var abs = Store.abilities(s.id);
    var baseDims = computeClassAvgAbilities(s.className);
    var m = openModal({
      title: '学习轨迹与班均对比 · ' + s.name + (s.className ? '（' + s.className + '）' : ''),
      wide: true,
      body: '<div class="insight-visual-grid" style="margin-bottom:22px">'
        + radarSVG(abs, true, baseDims)
        + abilitiesHTML(abs, baseDims)
        + '</div>'
        + '<div class="form-section-title">过程时间线</div>'
        + timelineHTML(s.id, 12),
      footer: '<button class="btn btn-ghost" data-x>关闭</button>'
    });
    if (window.StudioFX && StudioFX.animateMetrics) StudioFX.animateMetrics(m.root);
  }

  function buildSpotlightItems(user) {
    var items = [];
    var nav = NAV[user.role] || [];
    nav.forEach(function (group) {
      group.items.forEach(function (it) {
        if (!Store.can(user.role, it.id)) return;
        items.push({
          group: '功能导航',
          title: it.label,
          sub: group.group + ' · #' + it.path,
          tag: '页面',
          icon: it.icon,
          keywords: (it.label + ' ' + group.group + ' ' + it.path).toLowerCase(),
          run: function () { location.hash = '#' + it.path; }
        });
      });
    });

    // 题目快捷跳转
    var assigns = user.role === 'student'
      ? Store.listAssignments({ className: user.className })
      : user.role === 'teacher'
        ? Store.listAssignments({ teacherId: user.id })
        : Store.listAssignments({});

    assigns.forEach(function (a) {
      var canOpen = user.role === 'student'
        ? Store.can('student', a.type === 'exam' ? 's.exam' : 's.homework')
        : user.role === 'teacher'
          ? Store.can('teacher', a.type === 'exam' ? 't.exam.view' : 't.homework.view')
          : false;
      if (!canOpen) return;
      var expiredTag = '';
      if (user.role === 'student') {
        var stuSub = Store.findSubmission(a.id, user.id);
        if (!stuSub && a.deadline < Date.now()) expiredTag = '已截止';
      }
      var targetHash = user.role === 'student'
        ? '#/student/work/' + a.id
        : '#/' + (a.type === 'exam' ? 'teacher/exam/' : 'teacher/homework/') + a.id;
      items.push({
        group: '题目与实验',
        title: a.title,
        sub: a.className + ' · ' + langName(a.language) + ' · ' + (a.type === 'exam' ? '考试' : '作业') + (expiredTag ? '（已截止）' : ''),
        tag: expiredTag || langName(a.language),
        icon: a.type === 'exam' ? 'clock' : 'edit',
        keywords: (a.title + ' ' + a.className + ' ' + langName(a.language) + ' ' + a.id).toLowerCase(),
        run: function () { location.hash = targetHash; }
      });
    });

    // 教师（仅具备学情分析权限）与管理员快速直查学生成长轨迹
    var canViewTrack = (user.role === 'teacher' && Store.can('teacher', 't.insight'))
      || (user.role === 'admin' && Store.can('admin', 'a.users'));
    if (canViewTrack) {
      Store.listUsers({ role: 'student' }).forEach(function (stu) {
        items.push({
          group: '学生档案',
          title: stu.name,
          sub: (stu.className || '未分班') + ' · 学号 ' + (stu.no || '—'),
          tag: '成长轨迹',
          icon: 'route',
          keywords: (stu.name + ' ' + stu.no + ' ' + stu.className + ' ' + stu.username).toLowerCase(),
          run: function () { openStudentTrackModal(stu.id); }
        });
      });
    }

    // 快捷操作
    items.push({
      group: '快捷操作',
      title: '回到页面顶部',
      sub: '平滑滚动返回当前页面顶端',
      tag: '操作',
      icon: 'bolt',
      keywords: '回到顶部 top scroll',
      run: function () { window.scrollTo({ top: 0, behavior: fxState.reduceMotion ? 'auto' : 'smooth' }); }
    });
    items.push({
      group: '快捷操作',
      title: '退出当前登录',
      sub: '切换演示身份或重新登录',
      tag: '账号',
      icon: 'lock',
      keywords: '退出登录 logout 切换账号',
      run: function () {
        clearPendingSubmits();
        Store.logout();
        location.hash = '';
        render();
      }
    });

    return items;
  }

  function openSpotlight() {
    var user = Store.currentUser();
    if (!user || !spotlightRoot) return;
    closeSpotlight();
    closeAllDropdowns();

    var allItems = buildSpotlightItems(user);
    var filtered = allItems.slice();
    var activeIdx = 0;

    var mask = document.createElement('div');
    mask.className = 'spot-mask';
    mask.innerHTML = ''
      + '<div class="spot-modal" role="dialog" aria-modal="true" aria-label="全局快捷命令面板">'
      + '  <div class="spot-input-row">'
      + '    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></svg>'
      + '    <input class="spot-input" id="spot-input" type="text" placeholder="搜索页面、题目、学生姓名或快捷操作…" autocomplete="off">'
      + '    <span class="spot-esc">ESC</span>'
      + '  </div>'
      + '  <div class="spot-list" id="spot-list"></div>'
      + '  <div class="spot-foot">'
      + '    <span><kbd>↑</kbd><kbd>↓</kbd> 选择</span>'
      + '    <span><kbd>Enter</kbd> 执行</span>'
      + '    <span><kbd>ESC</kbd> 关闭</span>'
      + '  </div>'
      + '</div>';
    spotlightRoot.appendChild(mask);

    var modalEl = mask.querySelector('.spot-modal');
    var input = mask.querySelector('#spot-input');
    var listEl = mask.querySelector('#spot-list');

    if (window.LiquidGlass && modalEl) {
      LiquidGlass.attach(modalEl, {
        radius: 22,
        refraction: 0.56,
        magnification: 1.03,
        thickness: 20,
        curvature: 1.8,
        blur: 12,
        opacity: 0.86,
        specular: 0.80,
        dispersion: 0.20,
        interactive: false
      });
    }

    function renderList() {
      if (!filtered.length) {
        listEl.innerHTML = '<div class="spot-empty">没有找到匹配项，试试换个关键词</div>';
        return;
      }
      if (activeIdx >= filtered.length) activeIdx = 0;
      if (activeIdx < 0) activeIdx = filtered.length - 1;

      var html = '';
      var lastGroup = '';
      filtered.forEach(function (it, idx) {
        if (it.group !== lastGroup) {
          lastGroup = it.group;
          html += '<div class="spot-group">' + esc(it.group) + '</div>';
        }
        html += '<button type="button" class="spot-item' + (idx === activeIdx ? ' is-active' : '') + '" data-spot-idx="' + idx + '">'
          + '<span class="spot-item-ic">' + (ICONS[it.icon] || ICONS.bolt) + '</span>'
          + '<span class="spot-item-main"><div class="spot-item-title">' + esc(it.title) + '</div>'
          + '<div class="spot-item-sub">' + esc(it.sub) + '</div></span>'
          + '<span class="spot-item-tag">' + esc(it.tag) + '</span>'
          + '</button>';
      });
      listEl.innerHTML = html;

      listEl.querySelectorAll('[data-spot-idx]').forEach(function (btn) {
        btn.onmouseenter = function () {
          activeIdx = Number(btn.dataset.spotIdx);
          listEl.querySelectorAll('.spot-item').forEach(function (el, i) {
            el.classList.toggle('is-active', i === activeIdx);
          });
        };
        btn.onclick = function () {
          var chosen = filtered[Number(btn.dataset.spotIdx)];
          close();
          if (chosen && chosen.run) chosen.run();
        };
      });
    }

    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        activeIdx = filtered.length ? (activeIdx + 1) % filtered.length : 0;
        renderList();
        var act = listEl.querySelector('.spot-item.is-active');
        if (act && act.scrollIntoView) act.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        activeIdx = filtered.length ? (activeIdx - 1 + filtered.length) % filtered.length : 0;
        renderList();
        var act2 = listEl.querySelector('.spot-item.is-active');
        if (act2 && act2.scrollIntoView) act2.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter') {
        e.preventDefault();
        var chosen = filtered[activeIdx];
        if (chosen) {
          close();
          if (chosen.run) chosen.run();
        }
      }
    }

    function close() {
      if (window.LiquidGlass && modalEl) LiquidGlass.destroy(modalEl);
      mask.remove();
      document.removeEventListener('keydown', onKey);
      if (activeSpotlightClose === close) activeSpotlightClose = null;
    }

    activeSpotlightClose = close;
    document.addEventListener('keydown', onKey);
    mask.addEventListener('click', function (e) { if (e.target === mask) close(); });

    input.addEventListener('input', function () {
      var q = input.value.trim().toLowerCase();
      filtered = !q ? allItems.slice() : allItems.filter(function (it) {
        return it.keywords.indexOf(q) > -1;
      });
      activeIdx = 0;
      renderList();
    });

    renderList();
    setTimeout(function () { input.focus(); }, 20);
  }

  function scoreBadge(score, max) {
    if (score >= max) return '<span class="badge ok dot">满分</span>';
    if (score >= 60) return '<span class="badge warn dot">已判分</span>';
    return '<span class="badge bad dot">未达标</span>';
  }

  function langName(lang) {
    var map = { c: 'C', cpp: 'C++', java: 'Java', python: 'Python' };
    return map[lang] || lang;
  }

  function langFile(lang) {
    var map = { c: 'main.c', cpp: 'main.cpp', java: 'Main.java', python: 'main.py' };
    return map[lang] || 'main.txt';
  }

  function starterFor(lang) {
    if (lang === 'python') return '# 读取输入\ns = input().strip()\n\n# 请在此处编写代码\n\n';
    if (lang === 'java') return 'import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        // 请在此处编写代码\n    }\n}\n';
    if (lang === 'cpp') return '#include <iostream>\nusing namespace std;\n\nint main() {\n    // 请在此处编写代码\n    return 0;\n}\n';
    return '#include <stdio.h>\n\nint main() {\n    // 请在此处编写代码\n    return 0;\n}\n';
  }

  /* ================================================================
     导航配置
     ================================================================ */
  var ICONS = {
    edit: '<svg viewBox="0 0 16 16" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.65"><path d="M11.3 2.3l2.4 2.4-8 8H3.3v-2.4l8-8z"/><path d="M9.7 3.9l2.4 2.4"/></svg>',
    clock: '<svg viewBox="0 0 16 16" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.65"><circle cx="8" cy="8" r="6"/><path d="M8 4.6V8l2.4 1.6"/></svg>',
    list: '<svg viewBox="0 0 16 16" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.65"><path d="M5 4h8M5 8h8M5 12h8M2.6 4h.01M2.6 8h.01M2.6 12h.01"/></svg>',
    file: '<svg viewBox="0 0 16 16" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.65"><path d="M9 2.5H4.5v11h7v-8L9 2.5z"/><path d="M9 2.5v3h2.5"/></svg>',
    star: '<svg viewBox="0 0 16 16" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.65"><path d="M8 2.2l1.8 3.7 4 .5-2.9 2.8.8 4-3.7-2-3.7 2 .8-4L2.2 6.4l4-.5L8 2.2z"/></svg>',
    users: '<svg viewBox="0 0 16 16" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.65"><circle cx="6" cy="6" r="2.4"/><path d="M1.8 13.2c.5-2.2 2.2-3.4 4.2-3.4s3.7 1.2 4.2 3.4"/><path d="M11 4.2a2 2 0 010 3.8M12.2 13.2c-.2-.9-.6-1.6-1.1-2.2"/></svg>',
    lock: '<svg viewBox="0 0 16 16" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.65"><rect x="3.2" y="7" width="9.6" height="6.4" rx="1.4"/><path d="M5.4 7V5.2a2.6 2.6 0 015.2 0V7"/></svg>',
    gear: '<svg viewBox="0 0 16 16" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.65"><circle cx="8" cy="8" r="2.2"/><path d="M8 1.6v1.6M8 12.8v1.6M1.6 8h1.6M12.8 8h1.6M3.5 3.5l1.1 1.1M11.4 11.4l1.1 1.1M12.5 3.5l-1.1 1.1M4.6 11.4l-1.1 1.1"/></svg>',
    chart: '<svg viewBox="0 0 16 16" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.65"><path d="M2.5 13.5h11"/><rect x="3.6" y="8" width="2.2" height="5.5"/><rect x="7" y="5" width="2.2" height="8.5"/><rect x="10.4" y="9.5" width="2.2" height="4"/></svg>',
    route: '<svg viewBox="0 0 16 16" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.65"><circle cx="4" cy="4" r="1.6"/><circle cx="12" cy="12" r="1.6"/><path d="M5.6 4h4.2a2.2 2.2 0 010 4.4H6.2a2.2 2.2 0 000 4.4h4.2"/></svg>',
    bolt: '<svg viewBox="0 0 16 16" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.65"><path d="M9 1.8L3.4 9.2H8L7 14.2L12.6 6.8H8L9 1.8z"/></svg>'
  };

  var NAV = {
    teacher: [
      { group: '教学任务', items: [
        { id: 't.homework.new', label: '作业布置', icon: 'edit', path: '/teacher/homework/new' },
        { id: 't.exam.new', label: '考试布置', icon: 'clock', path: '/teacher/exam/new' }
      ] },
      { group: '批阅与统计', items: [
        { id: 't.homework.view', label: '作业查看', icon: 'list', path: '/teacher/homework' },
        { id: 't.exam.view', label: '试卷查看', icon: 'file', path: '/teacher/exam' },
        { id: 't.insight', label: '学情分析', icon: 'chart', path: '/teacher/insight' }
      ] }
    ],
    student: [
      { group: '我的学习', items: [
        { id: 's.homework', label: '作业查看', icon: 'edit', path: '/student/homework' },
        { id: 's.exam', label: '考试查看', icon: 'clock', path: '/student/exam' },
        { id: 's.scores', label: '分数查询', icon: 'star', path: '/student/scores' },
        { id: 's.track', label: '学习轨迹', icon: 'route', path: '/student/track' }
      ] }
    ],
    admin: [
      { group: '系统管理', items: [
        { id: 'a.users', label: '用户管理', icon: 'users', path: '/admin/users' },
        { id: 'a.perms', label: '权限管理', icon: 'lock', path: '/admin/perms' },
        { id: 'a.settings', label: '系统设置', icon: 'gear', path: '/admin/settings' }
      ] }
    ]
  };

  var ROLE_LABEL = { teacher: '教师端', student: '学生端', admin: '管理员端' };

  var MODULE_LABEL = {
    't.homework.new': '作业布置', 't.exam.new': '考试布置',
    't.homework.view': '作业查看', 't.exam.view': '试卷查看', 't.insight': '学情分析',
    's.homework': '作业查看', 's.exam': '考试查看', 's.scores': '分数查询', 's.track': '学习轨迹',
    'a.users': '用户管理', 'a.perms': '权限管理', 'a.settings': '系统设置'
  };

  function homePath(role) {
    return role === 'teacher' ? '/teacher/homework/new'
      : role === 'student' ? '/student/homework'
      : '/admin/users';
  }

  function firstAllowedPath(role) {
    var nav = NAV[role] || [];
    for (var i = 0; i < nav.length; i++) {
      for (var j = 0; j < nav[i].items.length; j++) {
        if (Store.can(role, nav[i].items[j].id)) return nav[i].items[j].path;
      }
    }
    return null;
  }

  /* ================================================================
     启动
     ================================================================ */
  function boot() {
    reconcileSavedPerms();
    initGlobalFX();
    var params = new URLSearchParams(location.search);
    var as = params.get('as');
    if (as && !Store.currentUser()) {
      var map = { teacher: 'teacher1', student: 'student1', admin: 'admin' };
      var pwd = as === 'admin' ? 'admin123' : '123456';
      if (map[as]) {
        Store.login(map[as], pwd);
        if (!location.hash) location.hash = '';
      }
    }
    window.addEventListener('hashchange', function () {
      exitActiveFullscreen();
      window.scrollTo({ top: 0, behavior: 'auto' });
      var useVT = !!(window.StudioFX && StudioFX.transition && Store.currentUser() && app.querySelector('#view'));
      if (useVT) StudioFX.transition(render);
      else render();
    });
    render();
  }

  function render() {
    exitActiveFullscreen();
    // 任何路由切换或重绘前立刻使旧答题页挂载句柄失效，杜绝异步回调误写新页面 DOM
    activeWorkMount = null;
    workMountSeq++;

    var user = Store.currentUser();
    if (!user) {
      lastShellKey = '';
      if (navSliderCtrl) { navSliderCtrl.destroy(); navSliderCtrl = null; }
      renderLogin();
      return;
    }
    var rebuilt = renderShell(user);
    route(user);
    refreshFX(rebuilt ? app : app.querySelector('#view'));
  }

  /* ================================================================
     登录页（液态玻璃产品官网风 + 实时 SVG 雷达与环形评分展示卡）
     ================================================================ */
  var loginRole = 'student';

  function renderLogin() {
    var presetMap = {
      student: { label: '学生演示', user: 'student1', pass: '123456' },
      teacher: { label: '教师演示', user: 'teacher1', pass: '123456' },
      admin: { label: '管理员演示', user: 'admin', pass: 'admin123' }
    };
    var cur = presetMap[loginRole] || presetMap.student;

    var demoDropdown = dropdownHTML({
      id: 'demo-role-dd',
      align: 'right',
      triggerHTML: esc(cur.label),
      items: [
        { value: 'student', label: '学生端 · 张浩', badge: 'student1', selected: loginRole === 'student' },
        { value: 'teacher', label: '教师端 · 李明远', badge: 'teacher1', selected: loginRole === 'teacher' },
        { value: 'admin', label: '管理员 · 王建国', badge: 'admin', selected: loginRole === 'admin' }
      ]
    });

    var previewDims = [
      { label: '问题定义', value: 84 },
      { label: '方案设计', value: 88 },
      { label: '实现调试', value: 92 },
      { label: '实验验证', value: 86 },
      { label: '表达反思', value: 78 }
    ];

    app.innerHTML = ''
      + '<div class="login">'
      + '  <header class="login-nav">'
      + '    <div class="brand-mark">'
      + '      <div class="brand-logo">' + brandLogoSVG() + '</div>'
      + '      <div class="brand-name">码尺 CodeRubric</div>'
      + '    </div>'
      + '    <span class="login-nav-badge">北京城市学院信息学部</span>'
      + '  </header>'
      + '  <main class="login-main">'
      + '    <section class="login-hero">'
      + '      <div class="page-eyebrow">AI 实践课程实验与过程评价平台</div>'
      + '      <h1>提交即出分<br><span>每一分都有据可查</span></h1>'
      + '      <p>将自动判分、全过程轨迹采集与五维能力雷达融为一体，让编程实验评价更透明、更立体。</p>'
      + '      <div class="preview-bento">'
      + '        <div class="preview-card">'
      + '          <div class="preview-head"><b>五维能力画像</b><span>过程驱动</span></div>'
      + radarSVG(previewDims, true)
      + '        </div>'
      + '        <div class="preview-card preview-stack">'
      + '          <div class="preview-head"><b>实时自动判分</b><span>18 ms</span></div>'
      + '          <div style="display:flex;justify-content:center;padding:4px 0">' + scoreGaugeSVG(100, 100) + '</div>'
      + '          <div class="preview-mini-list">'
      + '            <div class="preview-mini-row"><span>语法与结构</span><strong>通过</strong></div>'
      + '            <div class="preview-mini-row"><span>输出逐行比对</span><strong>100%</strong></div>'
      + '          </div>'
      + '        </div>'
      + '      </div>'
      + '    </section>'
      + '    <section class="login-card">'
      + '      <div class="login-card-top">'
      + '        <h2>登录</h2>'
      + demoDropdown
      + '      </div>'
      + '      <form id="login-form" autocomplete="off">'
      + '        <div class="field"><label>账号</label><input class="input" name="username" placeholder="请输入账号" value="' + esc(cur.user) + '"></div>'
      + '        <div class="field"><label>密码</label><input class="input" type="password" name="password" placeholder="请输入密码" value="' + esc(cur.pass) + '"></div>'
      + '        <button class="btn btn-primary btn-block magnetic" type="submit">进入系统 →</button>'
      + '      </form>'
      + '    </section>'
      + '  </main>'
      + '  <footer class="login-footer">码尺 CodeRubric · 高校实践类课程智能评分与能力画像平台</footer>'
      + '</div>';

    var form = app.querySelector('#login-form');
    bindDropdown(app, 'demo-role-dd', function (val) {
      loginRole = val;
      var p = presetMap[val];
      if (!p) return;
      form.username.value = p.user;
      form.password.value = p.pass;
      var lbl = app.querySelector('#demo-role-dd [data-dd-label]');
      if (lbl) lbl.textContent = p.label;
      app.querySelectorAll('#demo-role-dd .dropdown-item').forEach(function (it) {
        it.classList.toggle('is-selected', it.dataset.ddVal === val);
      });
    });

    form.onsubmit = function (e) {
      e.preventDefault();
      var u = this.username.value, p = this.password.value;
      var res = Store.login(u, p);
      if (!res.ok) { toast(res.msg, 'err'); return; }
      var role = res.user.role;
      location.hash = '#' + (firstAllowedPath(role) || homePath(role));
      render();
    };

    refreshFX(app);
  }

  /* ================================================================
     顶部悬浮液态玻璃导航框架 + 物理弹簧液态玻璃滑块（常驻复用不闪烁）
     ================================================================ */
  var lastShellKey = '';
  var navSliderCtrl = null;

  function initNavSlider(topnav) {
    if (navSliderCtrl) { navSliderCtrl.destroy(); navSliderCtrl = null; }
    if (!topnav) return null;

    var slider = document.createElement('div');
    slider.className = 'topnav-slider';
    slider.id = 'topnav-slider';
    slider.setAttribute('aria-hidden', 'true');
    topnav.appendChild(slider);

    if (window.LiquidGlass) {
      LiquidGlass.attach(slider, {
        radius: 'pill',
        refraction: 0.88,
        magnification: 1.08,
        thickness: 10,
        curvature: 2.15,
        blur: 0,
        opacity: 0.04,
        specular: 0.94,
        dispersion: 0.30,
        interactive: false
      });
    }

    var sx = { val: 4, target: 4, vel: 0, k: 340, d: 26 };
    var sw = { val: 96, target: 96, vel: 0, k: 340, d: 26 };
    var sc = { val: 1, target: 1, vel: 0, k: 380, d: 22 };
    var rafId = null;
    var lastTime = 0;
    var ready = false;
    var scrubbing = false;
    var moved = false;
    var suppressClick = false;
    var downX = 0;
    var grabOffset = 0;
    var previewLink = null;

    function step(s, dt) {
      var a = -s.k * (s.val - s.target) - s.d * s.vel;
      s.vel += a * dt;
      s.val += s.vel * dt;
      if (Math.abs(s.val - s.target) < 0.05 && Math.abs(s.vel) < 0.05) {
        s.val = s.target;
        s.vel = 0;
        return false;
      }
      return true;
    }

    function applySliderStyle() {
      var stretchX = Math.min(0.06, Math.abs(sx.vel) * 0.00007);
      var squashY = Math.min(0.025, Math.abs(sx.vel) * 0.00003);
      var scaleX = sc.val * (1 + stretchX);
      var scaleY = sc.val * (1 - squashY);
      slider.style.width = Math.max(44, sw.val).toFixed(1) + 'px';
      slider.style.transform = 'translate3d(' + sx.val.toFixed(2) + 'px,0,0) scale(' + scaleX.toFixed(4) + ',' + scaleY.toFixed(4) + ')';
    }

    function ensureLoop() {
      if (rafId) return;
      lastTime = performance.now();
      function frame(now) {
        var dt = Math.min(0.032, Math.max(0.004, (now - lastTime) / 1000));
        lastTime = now;
        var a1 = step(sx, dt);
        var a2 = step(sw, dt);
        var a3 = step(sc, dt);
        applySliderStyle();
        if (a1 || a2 || a3) {
          rafId = requestAnimationFrame(frame);
        } else {
          rafId = null;
        }
      }
      rafId = requestAnimationFrame(frame);
    }

    function moveTo(linkEl, immediate) {
      if (!linkEl) return;
      var targetX = linkEl.offsetLeft;
      var targetW = linkEl.offsetWidth;
      if (targetW < 10) return;

      sx.target = targetX;
      sw.target = targetW;
      if (immediate || !ready) {
        sx.val = targetX; sx.vel = 0;
        sw.val = targetW; sw.vel = 0;
        sc.val = 1; sc.target = 1; sc.vel = 0;
        applySliderStyle();
        ready = true;
        slider.classList.add('is-ready');
        if (window.LiquidGlass && slider.__lgInstance) {
          requestAnimationFrame(function () {
            if (slider.__lgInstance) slider.__lgInstance.rebuild(true);
          });
        }
      } else {
        ensureLoop();
      }
    }

    function findLinkAtCenter(centerX) {
      var links = topnav.querySelectorAll('.topnav-link');
      var best = null;
      var bestDist = Infinity;
      links.forEach(function (lk) {
        var mid = lk.offsetLeft + lk.offsetWidth * 0.5;
        var dist = Math.abs(centerX - mid);
        if (dist < bestDist) { bestDist = dist; best = lk; }
      });
      return best;
    }

    // 悬停高光随鼠标在滑块区域流动
    function onNavHover(e) {
      var sheen = slider.querySelector('.lg-sheen-layer');
      if (!sheen) return;
      var rect = slider.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var hx = ((e.clientX - rect.left) / rect.width) * 100;
      var hy = ((e.clientY - rect.top) / rect.height) * 100;
      sheen.style.setProperty('--lg-hx', Math.max(0, Math.min(100, hx)).toFixed(1) + '%');
      sheen.style.setProperty('--lg-hy', Math.max(0, Math.min(100, hy)).toFixed(1) + '%');
      slider.classList.add('lg-hover');
    }
    function onNavLeave() {
      slider.classList.remove('lg-hover');
    }

    // 按住并拖动液态玻璃滑块：实时折射沿途图标与文字，松手弹簧吸附并切换页面
    function onMouseDown(e) {
      if (e.button !== 0) return;
      var rect = topnav.getBoundingClientRect();
      var localX = e.clientX - rect.left;
      downX = e.clientX;
      moved = false;
      scrubbing = true;
      if (localX >= sx.val && localX <= sx.val + sw.val) {
        grabOffset = localX - sx.val;
      } else {
        grabOffset = sw.val * 0.5;
      }
    }

    function onMouseMove(e) {
      if (!scrubbing) return;
      if (!moved && Math.abs(e.clientX - downX) > 5) {
        moved = true;
        topnav.classList.add('is-scrubbing');
        slider.classList.add('is-active-drag');
        sc.target = 1.08;
      }
      if (!moved) return;
      var rect = topnav.getBoundingClientRect();
      var pad = 4;
      var maxX = Math.max(pad, topnav.clientWidth - sw.val - pad);
      var desiredX = Math.max(pad, Math.min(maxX, (e.clientX - rect.left) - grabOffset));
      sx.target = desiredX;
      var hovered = findLinkAtCenter(desiredX + sw.val * 0.5);
      if (hovered) {
        previewLink = hovered;
        sw.target = hovered.offsetWidth;
        topnav.querySelectorAll('.topnav-link').forEach(function (lk) {
          lk.classList.toggle('active', lk === hovered);
        });
      }
      ensureLoop();
    }

    function onMouseUp() {
      if (!scrubbing) return;
      scrubbing = false;
      topnav.classList.remove('is-scrubbing');
      slider.classList.remove('is-active-drag');
      sc.target = 1.0;
      if (moved) {
        suppressClick = true;
        setTimeout(function () { suppressClick = false; }, 60);
        if (previewLink) {
          moveTo(previewLink, false);
          if (location.hash !== '#' + previewLink.dataset.path) {
            location.hash = '#' + previewLink.dataset.path;
          }
        }
        previewLink = null;
      }
      ensureLoop();
    }

    function onResize() {
      var active = topnav.querySelector('.topnav-link.active');
      if (active) moveTo(active, true);
    }

    topnav.addEventListener('mousemove', onNavHover, { passive: true });
    topnav.addEventListener('mouseleave', onNavLeave);
    topnav.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('resize', onResize, { passive: true });

    return {
      moveTo: moveTo,
      shouldSuppressClick: function () { return suppressClick; },
      destroy: function () {
        if (rafId) cancelAnimationFrame(rafId);
        topnav.removeEventListener('mousemove', onNavHover);
        topnav.removeEventListener('mouseleave', onNavLeave);
        topnav.removeEventListener('mousedown', onMouseDown);
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
        window.removeEventListener('resize', onResize);
        if (window.LiquidGlass) LiquidGlass.destroy(slider);
      }
    };
  }

  /* ================================================================
     全局通知中心与演示角色速切
     ================================================================ */
  var notifReadMem = {};
  function readNotifSet(userId) {
    var key = 'cr_notif_read_' + userId;
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : (notifReadMem[key] || {});
    } catch (e) {
      return notifReadMem[key] || {};
    }
  }
  function saveNotifSet(userId, map) {
    var key = 'cr_notif_read_' + userId;
    notifReadMem[key] = map;
    try { localStorage.setItem(key, JSON.stringify(map)); } catch (e) {}
  }

  function fmtCountdown(deadlineTs) {
    var diff = deadlineTs - Date.now();
    if (diff <= 0) return { text: '已截止', urgent: true, expired: true };
    var mins = Math.floor(diff / 60000);
    var days = Math.floor(mins / 1440);
    var hrs = Math.floor((mins % 1440) / 60);
    var remM = mins % 60;
    if (days >= 1) return { text: '距截止 ' + days + ' 天 ' + hrs + ' 小时', urgent: days < 2, expired: false };
    if (hrs >= 1) return { text: '距截止 ' + hrs + ' 小时 ' + remM + ' 分', urgent: true, expired: false };
    return { text: '距截止 ' + Math.max(1, remM) + ' 分钟', urgent: true, expired: false };
  }

  function buildNotifications(user) {
    var items = [];
    var now = Date.now();
    if (user.role === 'student') {
      var assigns = Store.listAssignments({ className: user.className });
      assigns.forEach(function (a) {
        if (!Store.can('student', a.type === 'exam' ? 's.exam' : 's.homework')) return;
        var sub = Store.findSubmission(a.id, user.id);
        if (!sub && a.deadline > now) {
          var cd = fmtCountdown(a.deadline);
          items.push({
            id: 'stu_todo_' + a.id,
            tone: cd.urgent ? 'warn' : 'info',
            title: (a.type === 'exam' ? '待参加考试：' : '待完成作业：') + a.title,
            desc: cd.text + ' · ' + langName(a.language) + ' · 满分 ' + a.totalScore + ' 分',
            time: fmtTime(a.deadline).slice(5),
            sortAt: a.deadline,
            path: '/student/work/' + a.id
          });
        }
      });
      var subs = Store.listSubmissions({ studentId: user.id }).slice().sort(function (x, y) { return y.submittedAt - x.submittedAt; });
      subs.slice(0, 4).forEach(function (s) {
        var a = Store.getAssignment(s.assignmentId);
        if (!a || !Store.can('student', a.type === 'exam' ? 's.exam' : 's.homework')) return;
        var full = s.score >= s.max;
        items.push({
          id: 'stu_sub_' + s.id,
          tone: full ? 'ok' : 'info',
          title: '自动评分已出炉：《' + a.title + '》',
          desc: '得分 ' + s.score + ' / ' + s.max + ' 分 · ' + (full ? '全部通过，表现优秀' : '点击查看字符级 Diff 与扣分复盘'),
          time: relTime(s.submittedAt),
          sortAt: s.submittedAt,
          path: '/student/work/' + a.id
        });
      });
    } else if (user.role === 'teacher') {
      var allSubs = Store.listSubmissions({}).slice().sort(function (x, y) { return y.submittedAt - x.submittedAt; });
      allSubs.slice(0, 4).forEach(function (s) {
        var stu = Store.userById(s.studentId);
        var a = Store.getAssignment(s.assignmentId);
        if (!stu || !a) return;
        if (!Store.can('teacher', a.type === 'exam' ? 't.exam.view' : 't.homework.view')) return;
        items.push({
          id: 'tch_sub_' + s.id,
          tone: s.score < 70 ? 'warn' : 'ok',
          title: '新代码提交：' + stu.name + ' · 《' + a.title + '》',
          desc: (stu.className || '未分班') + ' · 得分 ' + s.score + ' / ' + s.max + ' 分',
          time: relTime(s.submittedAt),
          sortAt: s.submittedAt,
          path: '/teacher/' + (a.type === 'exam' ? 'exam/' : 'homework/') + a.id
        });
      });
      if (Store.can('teacher', 't.insight')) {
        var riskCnt = 0;
        Store.listUsers().forEach(function (u) {
          if (u.role !== 'student' || u.status === 'disabled') return;
          var ss = Store.listSubmissions({ studentId: u.id });
          if (!ss.length) { riskCnt++; return; }
          var avg = Math.round(ss.reduce(function (n, x) { return n + x.score; }, 0) / ss.length);
          if (avg < 70) riskCnt++;
        });
        if (riskCnt > 0) {
          items.unshift({
            id: 'tch_risk_' + riskCnt,
            tone: 'bad',
            title: '学情风险预警：' + riskCnt + ' 名学生需重点关注',
            desc: '存在未提交作业或平均分低于 70 分的情况，点击前往学情分析查看',
            time: '实时',
            sortAt: now,
            path: '/teacher/insight'
          });
        }
      }
    } else {
      var cnts = Store.counts();
      items.push({
        id: 'adm_stat_' + cnts.users + '_' + cnts.submissions,
        tone: 'info',
        title: '平台过程数据概览',
        desc: '当前共 ' + cnts.users + ' 位用户、' + cnts.assignments + ' 份题目、' + cnts.submissions + ' 条判分记录',
        time: '实时',
        sortAt: now,
        path: Store.can('admin', 'a.users') ? '/admin/users' : ''
      });
    }
    return items;
  }

  function renderShell(user) {
    var nav = NAV[user.role] || [];
    var allItems = [];
    nav.forEach(function (group) {
      group.items.forEach(function (it) {
        if (Store.can(user.role, it.id)) allItems.push(it);
      });
    });

    var shellKey = user.id + '|' + allItems.map(function (i) { return i.id; }).join(',');
    if (shellKey === lastShellKey && app.querySelector('.topbar') && app.querySelector('#view')) {
      return false;
    }
    lastShellKey = shellKey;

    var navHTML = allItems.map(function (it) {
      return '<button type="button" class="topnav-link" data-path="' + it.path + '" data-module="' + it.id + '">'
        + '<span class="ic">' + (ICONS[it.icon] || '') + '</span>'
        + '<span>' + esc(it.label) + '</span></button>';
    }).join('');

    var switchItems = [];
    var allUsers = Store.listUsers();
    ['student', 'teacher', 'admin'].forEach(function (rk) {
      if (rk === user.role) return;
      var target = allUsers.find(function (u) { return u.role === rk && u.status !== 'disabled'; });
      if (target) {
        switchItems.push({
          value: 'switch:' + target.id,
          label: '切至 ' + ROLE_LABEL[rk] + '（' + target.name + '）',
          badge: '速切'
        });
      }
    });
    var menuItems = switchItems.length
      ? switchItems.concat([{ divider: true }, { value: 'logout', label: '退出登录', danger: true }])
      : [{ value: 'logout', label: '退出登录', danger: true }];

    var subInfo = user.title || (user.role === 'student' ? user.className : ROLE_LABEL[user.role]);
    var userMenuHTML = dropdownHTML({
      id: 'user-menu-dd',
      align: 'right',
      triggerClass: 'user-trigger',
      triggerHTML: '<span class="row" style="gap:9px">'
        + '<span class="avatar">' + esc(user.name.slice(0, 1)) + '</span>'
        + '<span class="who"><strong>' + esc(user.name) + '</strong><span>' + esc(subInfo) + '</span></span>'
        + '</span>',
      headerHTML: '<strong>' + esc(user.name) + '</strong><span>' + esc(ROLE_LABEL[user.role] + ' · ' + user.username) + '</span>',
      items: menuItems
    });

    var bellSVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';
    var notifHTML = '<div class="dropdown align-right notif-dd" id="notif-dd">'
      + '<button type="button" class="notif-btn" id="notif-btn" title="消息通知中心" aria-label="打开消息通知中心">'
      + bellSVG
      + '<span class="notif-badge" id="notif-badge" hidden>0</span>'
      + '</button>'
      + '<div class="dropdown-menu">'
      + '  <div class="notif-head"><strong>消息通知</strong><button type="button" class="notif-read-all" id="notif-read-all">全部已读</button></div>'
      + '  <div class="notif-list" id="notif-list"></div>'
      + '</div></div>';

    app.innerHTML = ''
      + '<div class="app-shell">'
      + '  <div class="topbar-wrap">'
      + '    <header class="topbar">'
      + '      <div class="topbar-glass-bg" id="topbar-glass-bg" aria-hidden="true"></div>'
      + '      <button type="button" class="brand-mark" id="brand-home" aria-label="返回码尺工作台">'
      + '        <div class="brand-logo">' + brandLogoSVG() + '</div>'
      + '        <div class="brand-name">码尺</div>'
      + '        <span class="brand-role-pill">' + ROLE_LABEL[user.role] + '</span>'
      + '      </button>'
      + '      <nav class="topnav" id="topnav">' + navHTML + '</nav>'
      + '      <div class="topbar-right">'
      + '        <button type="button" class="topbar-cmd-btn" id="open-spotlight" title="全局快捷命令（Cmd/Ctrl + K）" aria-label="打开全局快捷搜索">'
      + '          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></svg>'
      + '          <span>搜索</span><kbd>⌘K</kbd>'
      + '        </button>'
      + notifHTML
      + userMenuHTML
      + '      </div>'
      + '      <div class="scroll-progress" id="scroll-progress"></div>'
      + '    </header>'
      + '  </div>'
      + '  <main class="content" id="view"></main>'
      + '  <footer class="site-footer">'
      + '    <span>北京城市学院信息学部 · 码尺 CodeRubric</span>'
      + '    <span>智能评分 · 过程评价 · 五维能力画像</span>'
      + '  </footer>'
      + '</div>';

    var brandHome = app.querySelector('#brand-home');
    if (brandHome) {
      brandHome.onclick = function () {
        location.hash = '#' + (firstAllowedPath(user.role) || homePath(user.role));
      };
    }

    var spotBtn = app.querySelector('#open-spotlight');
    if (spotBtn) {
      spotBtn.onclick = function () { openSpotlight(); };
    }

    var notifDD = app.querySelector('#notif-dd');
    var notifBtn = app.querySelector('#notif-btn');
    var notifBadge = app.querySelector('#notif-badge');
    var notifListEl = app.querySelector('#notif-list');
    var notifReadAllBtn = app.querySelector('#notif-read-all');

    function syncNotifUI() {
      var list = buildNotifications(user);
      var readMap = readNotifSet(user.id);
      var unread = 0;
      list.forEach(function (it) { if (!readMap[it.id]) unread++; });
      if (notifBadge) {
        notifBadge.hidden = unread === 0;
        notifBadge.textContent = unread > 9 ? '9+' : String(unread);
      }
      if (!notifListEl) return;
      if (!list.length) {
        notifListEl.innerHTML = '<div class="notif-empty">暂时没有新的提醒消息</div>';
        return;
      }
      notifListEl.innerHTML = list.map(function (it) {
        var isUnread = !readMap[it.id];
        return '<button type="button" class="notif-item tone-' + it.tone + (isUnread ? ' is-unread' : '') + '" data-nid="' + esc(it.id) + '" data-npath="' + esc(it.path) + '">'
          + '<span class="notif-dot"></span>'
          + '<div class="notif-item-body">'
          + '  <div class="notif-item-top"><span class="notif-item-title">' + esc(it.title) + '</span><span class="notif-item-time">' + esc(it.time) + '</span></div>'
          + '  <div class="notif-item-desc">' + esc(it.desc) + '</div>'
          + '</div></button>';
      }).join('');
      notifListEl.querySelectorAll('.notif-item').forEach(function (btn) {
        btn.onclick = function () {
          var rm = readNotifSet(user.id);
          rm[btn.dataset.nid] = 1;
          saveNotifSet(user.id, rm);
          if (notifDD) notifDD.classList.remove('is-open');
          syncNotifUI();
          if (btn.dataset.npath) location.hash = '#' + btn.dataset.npath;
        };
      });
    }
    syncNotifUI();

    if (notifBtn && notifDD) {
      notifBtn.onclick = function (e) {
        e.stopPropagation();
        var wasOpen = notifDD.classList.contains('is-open');
        closeAllDropdowns();
        if (!wasOpen) {
          syncNotifUI();
          notifDD.classList.add('is-open');
        }
      };
    }
    if (notifReadAllBtn) {
      notifReadAllBtn.onclick = function (e) {
        e.stopPropagation();
        var list = buildNotifications(user);
        var rm = readNotifSet(user.id);
        list.forEach(function (it) { rm[it.id] = 1; });
        saveNotifSet(user.id, rm);
        syncNotifUI();
        toast('已将全部消息标为已读', 'ok');
      };
    }

    bindDropdown(app, 'user-menu-dd', function (val) {
      if (val === 'logout') {
        clearPrintReport();
        clearPendingSubmits();
        Store.logout();
        location.hash = '';
        render();
        return;
      }
      if (val && val.indexOf('switch:') === 0) {
        var uid = val.slice(7);
        var target = Store.userById(uid);
        if (!target) return;
        clearPrintReport();
        clearPendingSubmits();
        var res = Store.login(target.username, target.password);
        if (res && res.ok) {
          lastShellKey = '';
          location.hash = '#' + (firstAllowedPath(target.role) || homePath(target.role));
          render();
          toast('已一键切换至 ' + ROLE_LABEL[target.role] + '（' + target.name + '）', 'ok');
        }
      }
    });

    navSliderCtrl = initNavSlider(app.querySelector('#topnav'));

    app.querySelectorAll('.topnav-link').forEach(function (el) {
      el.onclick = function () {
        if (navSliderCtrl && navSliderCtrl.shouldSuppressClick()) return;
        if (navSliderCtrl) navSliderCtrl.moveTo(el, false);
        location.hash = '#' + el.dataset.path;
      };
    });

    return true;
  }

  function setActiveNav(moduleId) {
    var activeEl = null;
    app.querySelectorAll('.topnav-link').forEach(function (el) {
      var isAct = el.dataset.module === moduleId;
      el.classList.toggle('active', isAct);
      if (isAct) activeEl = el;
    });
    if (activeEl && navSliderCtrl) {
      navSliderCtrl.moveTo(activeEl, false);
    }
  }

  /* ================================================================
     路由
     ================================================================ */
  function currentPath() {
    var h = location.hash.replace(/^#/, '');
    return h || '';
  }

  function loadingHTML(title, desc) {
    return '<div class="card"><div class="card-body"><div class="lg-loading" role="status" aria-live="polite">'
      + '<div class="lg-spinner" aria-hidden="true"></div>'
      + '<h4>' + esc(title || '正在加载') + '</h4>'
      + '<p>' + esc(desc || '请稍候，正在准备页面数据…') + '</p>'
      + '<div class="lg-skeleton-group" aria-hidden="true">'
      + '  <div class="lg-skeleton-line"></div>'
      + '  <div class="lg-skeleton-line short"></div>'
      + '</div></div></div></div>';
  }

  function renderStatePage(opts) {
    var user = Store.currentUser();
    var view = app.querySelector('#view');
    if (!view) return;
    var icTone = opts.tone === 'bad' ? ' is-bad' : (opts.tone === 'warn' ? ' is-warn' : '');
    var homeTarget = user ? ('#' + (firstAllowedPath(user.role) || homePath(user.role))) : '#';
    view.innerHTML = ''
      + '<div class="card state-card"><div class="card-body"><div class="state-wrap">'
      + '  <div class="state-badge-row">'
      + '    <div class="state-ic' + icTone + '">' + (opts.iconSVG || ICONS.lock) + '</div>'
      + '  </div>'
      + '  <div><span class="state-code">' + esc(opts.code || 'INFO') + '</span></div>'
      + '  <h3 style="margin-top:14px">' + esc(opts.title || '页面状态提示') + '</h3>'
      + '  <p>' + esc(opts.desc || '') + '</p>'
      + (opts.path ? '<div class="state-path">#' + esc(opts.path) + '</div>' : '')
      + '  <div class="state-actions">'
      + '    <button class="btn btn-primary" id="state-home" type="button">' + esc(opts.homeLabel || '返回工作台') + '</button>'
      + (opts.showBack ? '<button class="btn btn-ghost" id="state-back" type="button">返回上一页</button>' : '')
      + '  </div>'
      + '</div></div></div>';
    var hBtn = view.querySelector('#state-home');
    if (hBtn) hBtn.onclick = function () { location.hash = homeTarget; };
    var bBtn = view.querySelector('#state-back');
    if (bBtn) bBtn.onclick = function () {
      if (window.history.length > 1) window.history.back();
      else location.hash = homeTarget;
    };
  }

  function route(user) {
    var path = currentPath();
    var seg = path.split('?')[0].split('/').filter(Boolean);

    if (!path || !seg.length) {
      location.hash = '#' + (firstAllowedPath(user.role) || homePath(user.role));
      return;
    }

    var isKnownRole = seg[0] === 'teacher' || seg[0] === 'student' || seg[0] === 'admin';
    if (!isKnownRole) {
      setActiveNav('');
      renderNotFound(path);
      return;
    }

    if (seg[0] !== user.role) {
      setActiveNav('');
      renderForbidden(null, '当前登录身份为「' + ROLE_LABEL[user.role] + '」，无权访问「' + ROLE_LABEL[seg[0]] + '」页面。', path);
      return;
    }

    var moduleId = routeModule(seg);
    if (moduleId && !Store.can(user.role, moduleId)) {
      setActiveNav('');
      renderForbidden(moduleId, null, path);
      return;
    }

    var view = app.querySelector('#view');
    setActiveNav(moduleId);

    try {
      if (seg[0] === 'teacher') routeTeacher(seg, view, user, path);
      else if (seg[0] === 'student') routeStudent(seg, view, user, path);
      else routeAdmin(seg, view, user, path);
    } catch (err) {
      console.error(err);
      renderStatePage({
        code: '500 · RENDER ERROR',
        tone: 'bad',
        title: '页面渲染出现异常',
        desc: err && err.message ? err.message : '请返回工作台重试。',
        path: path,
        showBack: true
      });
    }
  }

  function routeModule(seg) {
    if (seg[0] === 'teacher') {
      if (seg.length === 3 && seg[1] === 'homework' && seg[2] === 'new') return 't.homework.new';
      if (seg.length === 3 && seg[1] === 'exam' && seg[2] === 'new') return 't.exam.new';
      if ((seg.length === 2 || seg.length === 3) && seg[1] === 'homework') return 't.homework.view';
      if ((seg.length === 2 || seg.length === 3) && seg[1] === 'exam') return 't.exam.view';
      if (seg.length === 2 && seg[1] === 'insight') return 't.insight';
    }
    if (seg[0] === 'student') {
      if (seg.length === 2 && seg[1] === 'homework') return 's.homework';
      if (seg.length === 2 && seg[1] === 'exam') return 's.exam';
      if (seg.length === 3 && seg[1] === 'work') {
        var wa = Store.getAssignment(seg[2]);
        return (wa && wa.type === 'exam') ? 's.exam' : 's.homework';
      }
      if (seg.length === 2 && seg[1] === 'scores') return 's.scores';
      if (seg.length === 2 && seg[1] === 'track') return 's.track';
    }
    if (seg[0] === 'admin') {
      if (seg.length === 2 && seg[1] === 'users') return 'a.users';
      if (seg.length === 2 && seg[1] === 'perms') return 'a.perms';
      if (seg.length === 2 && seg[1] === 'settings') return 'a.settings';
    }
    return null;
  }

  function renderForbidden(moduleId, customDesc, path) {
    renderStatePage({
      code: '403 · FORBIDDEN',
      tone: 'warn',
      iconSVG: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="9" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/></svg>',
      title: '暂无访问权限',
      desc: customDesc || ('当前角色无权访问「' + (MODULE_LABEL[moduleId] || '该模块') + '」，如需开通请联系管理员在权限矩阵中调整。'),
      path: path || '',
      homeLabel: '返回可用工作台',
      showBack: true
    });
  }

  function renderNotFound(path, customTitle, customDesc) {
    renderStatePage({
      code: '404 · NOT FOUND',
      tone: 'primary',
      iconSVG: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.6-3.6"/><path d="M9 9l4 4M13 9l-4 4"/></svg>',
      title: customTitle || '页面不存在',
      desc: customDesc || '你访问的链接无效或内容已被移除，请检查地址或返回工作台继续使用。',
      path: path || '',
      homeLabel: '返回工作台',
      showBack: true
    });
  }

  /* ================================================================
     教师端
     ================================================================ */
  function routeTeacher(seg, view, user, path) {
    if (seg.length === 3 && seg[1] === 'homework' && seg[2] === 'new') return pageAssignForm(view, user, 'homework');
    if (seg.length === 3 && seg[1] === 'exam' && seg[2] === 'new') return pageAssignForm(view, user, 'exam');
    if (seg.length === 3 && seg[1] === 'homework') return pageAssignDetail(view, user, seg[2], 'homework');
    if (seg.length === 3 && seg[1] === 'exam') return pageAssignDetail(view, user, seg[2], 'exam');
    if (seg.length === 2 && seg[1] === 'insight') return pageInsight(view, user);
    if (seg.length === 2 && seg[1] === 'homework') return pageAssignList(view, user, 'homework');
    if (seg.length === 2 && seg[1] === 'exam') return pageAssignList(view, user, 'exam');
    renderNotFound(path);
  }

  /* -------------------------------------------------- 布置作业 / 考试 */
  function pageAssignForm(view, user, type) {
    var isExam = type === 'exam';
    var list = Store.listAssignments({ type: type, teacherId: user.id });

    view.innerHTML = ''
      + pageHeadHTML('教师工作台 · 教学任务', isExam ? '考试布置' : '作业布置',
          isExam ? '发布限时编程考试，交卷后自动判分与统计' : '发布实践作业，学生提交即触发自动判分')
      + '<div class="card">'
      + '  <div class="card-head"><h3>新建' + (isExam ? '考试' : '作业') + '</h3></div>'
      + '  <div class="card-body">'
      + '    <form id="assign-form">'
      + '      <div class="form-grid">'
      + '        <div class="field full"><label>题目名称 *</label>'
      + '          <input class="input" name="title" placeholder="例如：求三个整数的最大值" required></div>'
      + '        <div class="field"><label>编程语言 *</label>'
      + '          <select class="select" name="language">'
      + '            <option value="c">C</option><option value="cpp">C++</option>'
      + '            <option value="java">Java</option><option value="python">Python</option>'
      + '          </select></div>'
      + '        <div class="field"><label>面向班级 *</label>'
      + '          <select class="select" name="className">'
      + Store.classes().map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + '</option>'; }).join('')
      + '          </select></div>'
      + (isExam ? '          <div class="field"><label>考试时长（分钟）*</label>'
                + '          <input class="input" name="duration" type="number" min="10" max="180" value="45"></div>'
                + '        <div class="field"><label>考试截止时间 *</label>'
                + '          <input class="input" name="deadline" type="datetime-local" value="' + toLocalInput(Date.now() + 2 * 86400000) + '"></div>'
                : '        <div class="field"><label>截止时间 *</label>'
                + '          <input class="input" name="deadline" type="datetime-local" value="' + toLocalInput(Date.now() + 7 * 86400000) + '"></div>'
                + '        <div class="field"><label>满分</label>'
                + '          <input class="input" name="totalScore" type="number" value="100" min="10" max="100"></div>')
      + '        <div class="field full"><label>题目描述 *</label>'
      + '          <textarea class="textarea" name="description" rows="4" placeholder="描述题目要求与输入输出示例" required></textarea></div>'
      + '        <div class="field full"><label>标准答案输出 *</label>'
      + '          <textarea class="code" name="expectedOutput" rows="4" placeholder="填写程序正确运行后的完整输出"></textarea></div>'
      + '        <div class="field full"><label>初始代码（可选）</label>'
      + '          <textarea class="code" name="starterCode" rows="5" placeholder="学生打开题目时看到的代码框架"></textarea></div>'
      + '      </div>'
      + '      <div class="row" style="margin-top:20px">'
      + '        <button class="btn btn-primary" type="submit">' + (isExam ? '发布考试 →' : '发布作业 →') + '</button>'
      + '        <button class="btn btn-ghost" type="reset">清空</button>'
      + '      </div>'
      + '    </form>'
      + '  </div>'
      + '</div>'
      + '<div class="card">'
      + '  <div class="card-head"><h3>已发布的' + (isExam ? '考试' : '作业') + '</h3><span class="sub">共 ' + list.length + ' 项</span></div>'
      + '  <div class="card-body tight">' + assignTable(list, type) + '</div>'
      + '</div>';

    var form = view.querySelector('#assign-form');
    var langSel = form.language;
    var starter = form.starterCode;
    var savedTeacherLang = getLastLang(user.id);
    if (savedTeacherLang) langSel.value = savedTeacherLang;
    starter.value = starterFor(langSel.value);
    var lastAuto = starter.value;

    langSel.onchange = function () {
      setLastLang(user.id, langSel.value);
      if (!starter.value.trim() || starter.value === lastAuto) {
        starter.value = starterFor(langSel.value);
        lastAuto = starter.value;
      }
    };

    form.onsubmit = function (e) {
      e.preventDefault();
      var fd = new FormData(form);
      var title = (fd.get('title') || '').trim();
      var desc = (fd.get('description') || '').trim();
      var expected = (fd.get('expectedOutput') || '').replace(/\r\n/g, '\n').replace(/\s+$/, '');
      if (!title || !desc) { toast('请填写题目名称与题目描述', 'err'); return; }
      if (!expected) { toast('请填写标准答案输出，系统需要它来判分', 'err'); return; }
      setLastLang(user.id, fd.get('language'));

      var deadlineStr = fd.get('deadline');
      var item = Store.addAssignment({
        type: type,
        title: title,
        language: fd.get('language'),
        className: fd.get('className'),
        description: desc,
        expectedOutput: expected,
        starterCode: (fd.get('starterCode') || ''),
        totalScore: isExam ? 100 : Number(fd.get('totalScore') || 100),
        deadline: deadlineStr ? new Date(deadlineStr).getTime() : Date.now() + 7 * 86400000,
        duration: isExam ? Number(fd.get('duration') || 45) : 0,
        teacherId: user.id
      });
      toast((isExam ? '考试' : '作业') + '《' + item.title + '》已发布', 'ok');
      pageAssignForm(view, user, type);
      refreshFX(view);
    };

    bindAssignTable(view, type);
  }

  /**
   * 统一计算某道作业/考试的当前班级应交名单与统计（过滤已转班学生的历史答卷，保证列表筛选、已收齐徽章、详情统计口径 100% 一致）
   */
  function getAssignmentRoster(a) {
    var students = Store.classStudents(a.className);
    var subs = Store.listSubmissions({ assignmentId: a.id });
    var subMap = {};
    subs.forEach(function (s) { subMap[s.studentId] = s; });
    var inClassMap = {};
    var roster = students.map(function (stu) {
      inClassMap[stu.id] = true;
      return { student: stu, sub: subMap[stu.id] || null };
    });
    var submittedItems = roster.filter(function (r) { return !!r.sub; });
    var missingItems = roster.filter(function (r) { return !r.sub; });
    var extraSubs = subs.filter(function (s) { return !inClassMap[s.studentId]; });
    var sum = submittedItems.reduce(function (acc, r) { return acc + (r.sub.score || 0); }, 0);
    var fullCnt = submittedItems.filter(function (r) { return r.sub.score >= r.sub.max; }).length;
    return {
      total: roster.length,
      submitted: submittedItems.length,
      missingCount: missingItems.length,
      avg: submittedItems.length ? Math.round(sum / submittedItems.length) : 0,
      full: fullCnt,
      complete: roster.length > 0 && missingItems.length === 0,
      incomplete: roster.length > 0 && missingItems.length > 0,
      roster: roster,
      submittedItems: submittedItems,
      missingItems: missingItems,
      extraSubs: extraSubs
    };
  }

  function assignTable(list, type) {
    if (!list.length) {
      return '<div class="empty"><div class="ic">空</div><h4>还没有发布' + (type === 'exam' ? '考试' : '作业') + '</h4>'
        + '<p>在上方填写题目信息并发布</p></div>';
    }
    return '<div class="table-wrap"><table class="tb"><thead><tr>'
      + '<th>题目</th><th>班级</th><th>语言</th><th>截止与状态</th><th>提交进度</th><th>平均分</th><th style="text-align:right">操作</th>'
      + '</tr></thead><tbody>'
      + list.map(function (a) {
          var st = getAssignmentRoster(a);
          var pct = st.total ? Math.round(st.submitted / st.total * 100) : 0;
          var expired = a.deadline < Date.now();
          var statusBadge = st.complete
            ? '<span class="badge ok dot">已收齐</span>'
            : expired
              ? '<span class="badge">已截止</span>'
              : '<span class="badge info dot">进行中</span>';
          return '<tr>'
            + '<td><div class="cell-strong">' + esc(a.title) + '</div>'
            + '<div class="cell-sub">' + relTime(a.createdAt) + (a.duration ? ' · 限时 ' + a.duration + ' 分钟' : '') + '</div></td>'
            + '<td>' + esc(a.className) + '</td>'
            + '<td><span class="tag-lang">' + langName(a.language) + '</span></td>'
            + '<td><div>' + fmtTime(a.deadline) + '</div><div style="margin-top:4px">' + statusBadge + '</div></td>'
            + '<td style="min-width:155px"><div class="row"><span class="mono">' + st.submitted + '/' + st.total + '</span>'
            + '<div class="bar" style="flex:1;min-width:64px"><i style="width:' + pct + '%"></i></div></div></td>'
            + '<td class="mono">' + (st.submitted ? st.avg : '—') + '</td>'
            + '<td><div class="td-actions">'
            + '<button class="btn btn-ghost btn-sm" data-open="' + a.id + '">查看提交</button>'
            + '<button class="btn btn-ghost btn-sm" data-edit="' + a.id + '">编辑</button>'
            + '<button class="btn btn-danger btn-sm" data-del="' + a.id + '">删除</button>'
            + '</div></td></tr>';
        }).join('')
      + '</tbody></table></div>';
  }

  function openEditAssignmentModal(a) {
    var isExam = a.type === 'exam';
    var m = openModal({
      title: '编辑' + (isExam ? '考试' : '作业') + ' · ' + a.title,
      wide: true,
      body: '<form id="edit-assign-form" class="form-grid">'
        + '<div class="field full"><label>题目名称 *</label><input class="input" name="title" value="' + esc(a.title) + '" required></div>'
        + '<div class="field"><label>编程语言 *</label><select class="select" name="language">'
        + ['c', 'cpp', 'java', 'python'].map(function (k) {
            return '<option value="' + k + '"' + (k === a.language ? ' selected' : '') + '>' + langName(k) + '</option>';
          }).join('')
        + '</select></div>'
        + '<div class="field"><label>面向班级 *</label><select class="select" name="className">'
        + Store.classes().map(function (c) {
            return '<option value="' + esc(c) + '"' + (c === a.className ? ' selected' : '') + '>' + esc(c) + '</option>';
          }).join('')
        + '</select></div>'
        + '<div class="field"><label>截止时间 *</label><input class="input" name="deadline" type="datetime-local" value="' + toLocalInput(a.deadline) + '"></div>'
        + (isExam
            ? '<div class="field"><label>考试时长（分钟）</label><input class="input" name="duration" type="number" min="10" max="180" value="' + esc(a.duration || 45) + '"></div>'
            : '<div class="field"><label>满分</label><input class="input" name="totalScore" type="number" min="10" max="100" value="' + esc(a.totalScore || 100) + '"></div>')
        + '<div class="field full"><label>题目描述 *</label><textarea class="textarea" name="description" rows="4" required>' + esc(a.description || '') + '</textarea></div>'
        + '<div class="field full"><label>标准答案输出 *</label><textarea class="code" name="expectedOutput" rows="3" required>' + esc(a.expectedOutput || '') + '</textarea></div>'
        + '</form>',
      footer: '<button class="btn btn-ghost" data-x type="button">取消</button>'
            + '<button class="btn btn-primary" id="save-edit-assign" type="button">保存修改</button>'
    });
    m.root.querySelector('#save-edit-assign').onclick = function () {
      var form = m.root.querySelector('#edit-assign-form');
      var fd = new FormData(form);
      var title = (fd.get('title') || '').trim();
      var desc = (fd.get('description') || '').trim();
      var expected = (fd.get('expectedOutput') || '').replace(/\r\n/g, '\n').replace(/\s+$/, '');
      if (!title || !desc || !expected) { toast('请填写完整的题目名称、描述与标准答案输出', 'err'); return; }
      var dl = fd.get('deadline');
      Store.updateAssignment(a.id, {
        title: title,
        language: fd.get('language'),
        className: fd.get('className'),
        deadline: dl ? new Date(dl).getTime() : a.deadline,
        duration: isExam ? Number(fd.get('duration') || a.duration || 45) : 0,
        totalScore: isExam ? a.totalScore : Number(fd.get('totalScore') || a.totalScore || 100),
        description: desc,
        expectedOutput: expected
      });
      m.close();
      toast('已更新《' + title + '》', 'ok');
      render();
    };
  }

  function bindAssignTable(view, type) {
    view.querySelectorAll('[data-open]').forEach(function (btn) {
      btn.onclick = function () {
        location.hash = '#/' + (type === 'exam' ? 'teacher/exam/' : 'teacher/homework/') + btn.dataset.open;
      };
    });
    view.querySelectorAll('[data-edit]').forEach(function (btn) {
      btn.onclick = function () {
        var a = Store.getAssignment(btn.dataset.edit);
        if (a) openEditAssignmentModal(a);
      };
    });
    view.querySelectorAll('[data-del]').forEach(function (btn) {
      btn.onclick = function () {
        var a = Store.getAssignment(btn.dataset.del);
        if (!a) return;
        confirmBox('确定删除《' + a.title + '》吗？该题目下已提交的答卷也会一并删除。', '删除')
          .then(function (ok) {
            if (!ok) return;
            Store.deleteAssignment(a.id);
            toast('已删除', 'ok');
            render();
          });
      };
    });
  }

  /* -------------------------------------------------- 作业查看 / 试卷查看 */
  function pageAssignList(view, user, type) {
    var isExam = type === 'exam';
    var allList = Store.listAssignments({ type: type, teacherId: user.id });

    var classSet = {};
    var classes = [];
    Store.classes().forEach(function (c) {
      if (c && !classSet[c]) { classSet[c] = true; classes.push(c); }
    });
    allList.forEach(function (a) {
      if (a.className && !classSet[a.className]) { classSet[a.className] = true; classes.push(a.className); }
    });

    var selectedClass = 'all';
    var selectedStatus = 'all';

    var ddItems = [{ value: 'all', label: '全部班级', selected: true }].concat(classes.map(function (c) {
      return { value: c, label: c, selected: false };
    }));
    var classDD = dropdownHTML({
      id: 'assign-class-dd',
      align: 'right',
      triggerHTML: '全部班级',
      items: ddItems
    });
    var exportSVG = '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
      + '<path d="M8 2.5v7.5"/><path d="M5 7.2L8 10.2l3-3"/><path d="M2.5 12.5h11"/></svg>';
    var headActions = classDD
      + '<button class="btn btn-ghost" id="export-assign-csv" type="button">' + exportSVG + '<span>导出 CSV</span></button>';

    view.innerHTML = ''
      + pageHeadHTML('教师工作台 · 批阅概览', isExam ? '试卷查看' : '作业查看',
          isExam ? '掌握考试作答进度与自动判分分布，支持按班级状态筛选与导出成绩单' : '查看各班级作业提交情况与评分结果，支持按班级状态筛选与导出成绩单',
          headActions)
      + '<div class="stats" id="assign-stats"></div>'
      + '<div class="card">'
      + '  <div class="card-head">'
      + '    <h3>题目列表</h3>'
      + '    <span class="sub" id="assign-count"></span>'
      + '    <div class="filter-toolbar">'
      + '      <div class="chips" id="assign-status-chips">'
      + '        <button type="button" class="chip active" data-st="all">全部</button>'
      + '        <button type="button" class="chip" data-st="active">进行中</button>'
      + '        <button type="button" class="chip" data-st="expired">已截止</button>'
      + '        <button type="button" class="chip" data-st="incomplete">未收齐</button>'
      + '        <button type="button" class="chip" data-st="complete">已收齐</button>'
      + '      </div>'
      + '    </div>'
      + '  </div>'
      + '  <div class="card-body tight" id="assign-table-box"></div>'
      + '</div>';

    function getFiltered() {
      var now = Date.now();
      return allList.filter(function (a) {
        if (selectedClass !== 'all' && a.className !== selectedClass) return false;
        if (selectedStatus === 'all') return true;
        var st = getAssignmentRoster(a);
        var expired = a.deadline < now;
        if (selectedStatus === 'active') return !expired;
        if (selectedStatus === 'expired') return expired;
        if (selectedStatus === 'complete') return st.complete;
        if (selectedStatus === 'incomplete') return st.incomplete;
        return true;
      });
    }

    function renderListView() {
      var list = getFiltered();
      var totalSub = 0;
      var allScores = [];
      list.forEach(function (a) {
        var st = getAssignmentRoster(a);
        totalSub += st.submitted;
        st.submittedItems.forEach(function (item) { allScores.push(item.sub.score); });
      });
      var avg = allScores.length ? Math.round(allScores.reduce(function (x, y) { return x + y; }, 0) / allScores.length) : 0;

      var statsEl = view.querySelector('#assign-stats');
      statsEl.innerHTML = ''
        + statCardHTML('筛选题目', list.length + '<small>个</small>', 'list', false)
        + statCardHTML('累计提交', totalSub + '<small>份</small>', 'file', false)
        + statCardHTML('平均得分', (allScores.length ? avg : '—') + '<small>分</small>', 'star', false)
        + statCardHTML('自动判分率', '100<small>%</small>', 'bolt', true);

      var cntEl = view.querySelector('#assign-count');
      if (cntEl) {
        cntEl.textContent = (selectedClass === 'all' && selectedStatus === 'all')
          ? '共 ' + allList.length + ' 个题目'
          : '显示 ' + list.length + ' / ' + allList.length + ' 个题目';
      }

      var box = view.querySelector('#assign-table-box');
      if (!list.length && allList.length) {
        box.innerHTML = '<div class="empty"><div class="ic">筛</div><h4>当前筛选条件下没有匹配的' + (isExam ? '试卷' : '作业') + '</h4>'
          + '<p>可以切换班级或状态筛选条件查看其他题目</p></div>';
      } else {
        box.innerHTML = assignTable(list, type);
        bindAssignTable(box, type);
      }

      refreshFX(statsEl);
    }

    bindDropdown(view, 'assign-class-dd', function (val, btn, dd) {
      selectedClass = val;
      var lbl = dd.querySelector('[data-dd-label]');
      if (lbl) lbl.textContent = val === 'all' ? '全部班级' : val;
      dd.querySelectorAll('.dropdown-item').forEach(function (it) {
        var sel = it.dataset.ddVal === val;
        it.classList.toggle('is-selected', sel);
        var ck = it.querySelector('.check');
        if (sel && !ck) it.insertAdjacentHTML('beforeend', '<span class="check">&#10003;</span>');
        else if (!sel && ck) ck.remove();
      });
      renderListView();
    });

    view.querySelectorAll('#assign-status-chips .chip').forEach(function (ch) {
      ch.onclick = function () {
        selectedStatus = ch.dataset.st;
        view.querySelectorAll('#assign-status-chips .chip').forEach(function (x) {
          x.classList.toggle('active', x === ch);
        });
        renderListView();
      };
    });

    view.querySelector('#export-assign-csv').onclick = function () {
      var list = getFiltered();
      if (!list.length) {
        toast('当前筛选条件下暂无可导出的记录', 'err');
        return;
      }
      var headers = ['题目', '班级', '语言', '学生', '学号', '提交状态', '提交时间', '用时', '得分', '满分'];
      var rows = [];
      list.forEach(function (a) {
        var st = getAssignmentRoster(a);
        st.roster.forEach(function (item) {
          var stu = item.student;
          var s = item.sub;
          rows.push([
            a.title,
            a.className,
            langName(a.language),
            stu.name,
            stu.no || '—',
            s ? '已提交' : '未提交',
            s ? fmtTime(s.submittedAt) : '—',
            s ? fmtDuration(s.elapsed) : '—',
            s ? s.score : '—',
            a.totalScore
          ]);
        });
        st.extraSubs.forEach(function (s) {
          var stu = Store.userById(s.studentId) || { name: '已移出学生', no: '—', className: '' };
          var statusText = stu.className ? ('已提交（已转班至' + stu.className + '）') : '已提交（已转班）';
          rows.push([
            a.title,
            a.className,
            langName(a.language),
            stu.name,
            stu.no || '—',
            statusText,
            fmtTime(s.submittedAt),
            fmtDuration(s.elapsed),
            s.score,
            a.totalScore
          ]);
        });
      });
      if (!rows.length) {
        toast('所选题目对应班级暂无学生数据', 'err');
        return;
      }
      var scopeTag = selectedClass === 'all' ? '全部班级' : selectedClass;
      var fname = '码尺-' + (isExam ? '试卷成绩' : '作业成绩') + '-' + scopeTag + '-' + csvDateTag() + '.csv';
      downloadCSV(fname, headers, rows);
      toast('已导出 CSV（共 ' + rows.length + ' 条学生记录）', 'ok');
    };

    renderListView();
  }

  function pageAssignDetail(view, user, assignmentId, type) {
    var a = Store.getAssignment(assignmentId);
    if (!a) {
      renderNotFound(currentPath(), '题目不存在或已被删除', '请返回题目列表查看其他作业或试卷。');
      return;
    }
    var isExam = a.type === 'exam';
    var st = getAssignmentRoster(a);
    var roster = st.roster;
    var missing = st.missingItems;
    var extraSubs = st.extraSubs;
    var detailFilter = 'all';

    var exportSVG = '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
      + '<path d="M8 2.5v7.5"/><path d="M5 7.2L8 10.2l3-3"/><path d="M2.5 12.5h11"/></svg>';

    view.innerHTML = ''
      + pageHeadHTML((isExam ? '试卷详情' : '作业详情') + ' · ' + a.className, a.title,
          langName(a.language) + ' · 满分 ' + a.totalScore + ' 分 · 截止 ' + fmtTime(a.deadline),
          '<button class="btn btn-ghost" id="export-detail-csv" type="button">' + exportSVG + '<span>导出 CSV</span></button>'
          + '<button class="btn btn-ghost" id="back" type="button">← 返回列表</button>')
      + '<div class="stats">'
      + statCardHTML('应交人数', st.total + '<small>人</small>', 'users', false)
      + statCardHTML('已提交', st.submitted + '<small>份</small>', 'file', false)
      + statCardHTML('平均分', (st.submitted ? st.avg : '—'), 'chart', false)
      + statCardHTML('满分人数', st.full + '<small>人</small>', 'star', true)
      + '</div>'
      + '<div class="card">'
      + '  <div class="card-head"><h3>题目要求</h3></div>'
      + '  <div class="card-body"><div class="problem">' + esc(a.description) + '</div>'
      + '    <div style="margin-top:18px"><div class="form-section-title">标准答案输出</div>'
      + '    <pre style="margin:0;background:#0F172A;color:#E2E8F0;padding:15px 18px;border-radius:14px;font-family:var(--mono);font-size:13.5px;white-space:pre-wrap">' + esc(a.expectedOutput) + '</pre></div>'
      + '  </div>'
      + '</div>'
      + '<div class="card">'
      + '  <div class="card-head"><h3>提交记录</h3><span class="sub" id="detail-sub-count">共 ' + st.submitted + ' / ' + st.total + ' 份</span>'
      + '    <div class="filter-toolbar">'
      + '      <div class="chips" id="detail-status-chips">'
      + '        <button type="button" class="chip active" data-df="all">全部学生</button>'
      + '        <button type="button" class="chip" data-df="submitted">已提交</button>'
      + '        <button type="button" class="chip" data-df="missing">未提交</button>'
      + '        <button type="button" class="chip" data-df="full">满分</button>'
      + '        <button type="button" class="chip" data-df="deducted">有扣分</button>'
      + '      </div>'
      + '    </div>'
      + '  </div>'
      + '  <div class="card-body tight" id="detail-sub-box"></div>'
      + '</div>'
      + (missing.length
          ? '<div class="card"><div class="card-head"><h3>未提交名单</h3><span class="sub">' + missing.length + ' 人</span></div>'
            + '<div class="card-body"><div class="row wrap">'
            + missing.map(function (r) { return '<span class="badge">' + esc(r.student.name) + ' · ' + esc(r.student.no) + '</span>'; }).join(' ')
            + '</div></div></div>'
          : '')
      + (extraSubs.length
          ? '<div class="card"><div class="card-head"><h3>历史转班提交</h3><span class="sub">共 ' + extraSubs.length + ' 份（不计入本班应交统计，导出 CSV 时已标注）</span>'
            + '<div class="actions"><button type="button" class="btn btn-ghost btn-sm" id="export-extra-csv">' + exportSVG + '<span>导出转班记录 CSV</span></button></div></div>'
            + '<div class="card-body"><div class="row wrap">'
            + extraSubs.map(function (s) {
                var stu = Store.userById(s.studentId) || { name: '已移出学生', no: '—' };
                return '<button type="button" class="btn btn-ghost btn-sm" data-file="' + s.id + '">' + esc(stu.name) + '（' + s.score + ' 分）</button>';
              }).join(' ')
            + '</div></div></div>'
          : '');

    function getDetailRows() {
      return roster.filter(function (r) {
        if (detailFilter === 'all') return true;
        if (detailFilter === 'submitted') return !!r.sub;
        if (detailFilter === 'missing') return !r.sub;
        if (detailFilter === 'full') return !!r.sub && r.sub.score >= r.sub.max;
        if (detailFilter === 'deducted') return !!r.sub && r.sub.score < r.sub.max;
        return true;
      });
    }

    function renderDetailTable() {
      var list = getDetailRows();
      var cntEl = view.querySelector('#detail-sub-count');
      if (cntEl) cntEl.textContent = '显示 ' + list.length + ' / ' + roster.length + ' 名学生';
      var box = view.querySelector('#detail-sub-box');
      if (!list.length) {
        box.innerHTML = '<div class="empty"><div class="ic">空</div><h4>当前筛选条件下暂无记录</h4><p>切换状态胶囊可查看其他学生情况</p></div>';
        return;
      }
      var rowsHTML = list.map(function (item) {
        var stu = item.student;
        var s = item.sub;
        if (!s) {
          return '<tr>'
            + '<td><div class="cell-strong">' + esc(stu.name) + '</div><div class="cell-sub mono">' + esc(stu.no || '—') + '</div></td>'
            + '<td class="muted">未提交</td>'
            + '<td class="mono muted">—</td>'
            + '<td><span class="badge">未提交</span></td>'
            + '<td><div class="td-actions"><span class="muted" style="font-size:13px">等待提交</span></div></td>'
            + '</tr>';
        }
        return '<tr>'
          + '<td><div class="cell-strong">' + esc(stu.name) + '</div><div class="cell-sub mono">' + esc(stu.no || '—') + '</div></td>'
          + '<td>' + fmtTime(s.submittedAt) + '<div class="cell-sub">用时 ' + fmtDuration(s.elapsed) + '</div></td>'
          + '<td><div class="row" style="gap:10px"><span class="mono" style="font-weight:700;color:' + (s.score >= s.max ? 'var(--ok)' : 'var(--ink)') + '">' + s.score + '</span>'
          + '<div class="bar' + (s.score >= s.max ? ' ok' : '') + '" style="flex:1;min-width:72px"><i style="width:' + Math.round(s.score / Math.max(1, s.max) * 100) + '%"></i></div></div></td>'
          + '<td>' + scoreBadge(s.score, s.max) + '</td>'
          + '<td><div class="td-actions"><button class="btn btn-ghost btn-sm" data-file="' + s.id + '">查看代码</button></div></td>'
          + '</tr>';
      }).join('');

      box.innerHTML = '<div class="table-wrap"><table class="tb"><thead><tr>'
        + '<th>学生</th><th>提交时间</th><th>得分</th><th>状态</th><th style="text-align:right">操作</th>'
        + '</tr></thead><tbody>' + rowsHTML + '</tbody></table></div>';

      box.querySelectorAll('[data-file]').forEach(function (btn) {
        btn.onclick = function () { showSubmission(btn.dataset.file); };
      });
    }

    view.querySelectorAll('#detail-status-chips .chip').forEach(function (ch) {
      ch.onclick = function () {
        detailFilter = ch.dataset.df;
        view.querySelectorAll('#detail-status-chips .chip').forEach(function (x) {
          x.classList.toggle('active', x === ch);
        });
        renderDetailTable();
      };
    });

    function buildExtraDetailRow(s) {
      var stu = Store.userById(s.studentId) || { name: '已移出学生', no: '—', className: '' };
      var j = s.judge || {};
      var deduct = (j.items || []).filter(function (i) { return i.deduction < 0; }).map(function (i) { return i.label; }).join('；');
      var statusText = stu.className ? ('已提交（已转班至' + stu.className + '）') : '已提交（已转班）';
      return [
        stu.name,
        stu.no || '—',
        a.className,
        statusText,
        fmtTime(s.submittedAt),
        fmtDuration(s.elapsed),
        s.score,
        s.max,
        deduct || '无扣分'
      ];
    }

    function getFilteredExtraSubs() {
      if (detailFilter === 'missing') return [];
      return extraSubs.filter(function (s) {
        if (detailFilter === 'full') return s.score >= s.max;
        if (detailFilter === 'deducted') return s.score < s.max;
        return true;
      });
    }

    view.querySelector('#export-detail-csv').onclick = function () {
      var list = getDetailRows();
      var extras = getFilteredExtraSubs();
      if (!list.length && !extras.length) {
        toast('当前筛选条件下暂无可导出的学生记录', 'err');
        return;
      }
      var headers = ['学生', '学号', '班级', '提交状态', '提交时间', '用时', '得分', '满分', '主要扣分'];
      var rows = list.map(function (item) {
        var stu = item.student;
        var s = item.sub;
        if (!s) {
          return [stu.name, stu.no || '—', a.className, '未提交', '—', '—', '—', a.totalScore, '—'];
        }
        var j = s.judge || {};
        var deduct = (j.items || []).filter(function (i) { return i.deduction < 0; }).map(function (i) { return i.label; }).join('；');
        return [
          stu.name,
          stu.no || '—',
          a.className,
          '已提交',
          fmtTime(s.submittedAt),
          fmtDuration(s.elapsed),
          s.score,
          s.max,
          deduct || '无扣分'
        ];
      });
      extras.forEach(function (s) { rows.push(buildExtraDetailRow(s)); });
      var safeTitle = String(a.title || '作业').replace(/[\\/:*?"<>|]/g, '_');
      downloadCSV('码尺-' + safeTitle + '-' + a.className + '-' + csvDateTag() + '.csv', headers, rows);
      toast('已导出《' + a.title + '》CSV（共 ' + rows.length + ' 条记录' + (extras.length ? '，含 ' + extras.length + ' 条历史转班' : '') + '）', 'ok');
    };

    var exportExtraBtn = view.querySelector('#export-extra-csv');
    if (exportExtraBtn) {
      exportExtraBtn.onclick = function () {
        var headers = ['学生', '学号', '原布置班级', '提交状态', '提交时间', '用时', '得分', '满分', '主要扣分'];
        var rows = extraSubs.map(buildExtraDetailRow);
        var safeTitle = String(a.title || '作业').replace(/[\\/:*?"<>|]/g, '_');
        downloadCSV('码尺-' + safeTitle + '-历史转班-' + csvDateTag() + '.csv', headers, rows);
        toast('已导出历史转班 CSV（共 ' + rows.length + ' 条记录）', 'ok');
      };
    }

    view.querySelector('#back').onclick = function () {
      location.hash = '#/' + (isExam ? 'teacher/exam' : 'teacher/homework');
    };
    view.querySelectorAll('[data-file]').forEach(function (btn) {
      btn.onclick = function () { showSubmission(btn.dataset.file); };
    });

    renderDetailTable();
  }

  function showSubmission(subId) {
    var s = Store.getSubmission(subId);
    if (!s) return;
    var a = Store.getAssignment(s.assignmentId);
    var stu = Store.userById(s.studentId) || {};
    var j = s.judge || { items: [], expected: a.expectedOutput, actual: '' };

    return openModal({
      title: '答卷详情 · ' + (stu.name || '') + ' · ' + s.score + ' / ' + s.max + ' 分',
      wide: true,
      body: ''
        + '<div class="row wrap" style="margin-bottom:14px;gap:8px">'
        + '<span class="badge info">' + esc(a.title) + '</span>'
        + '<span class="tag-lang">' + langName(s.language) + '</span>'
        + '<span class="badge">' + fmtTime(s.submittedAt) + '</span>'
        + '<span class="badge">用时 ' + fmtDuration(s.elapsed) + '</span>'
        + '</div>'
        + '<pre style="margin:0 0 18px;background:#0F172A;color:#E2E8F0;padding:16px 18px;border-radius:14px;font-family:var(--mono);font-size:13.5px;line-height:1.75;white-space:pre-wrap;max-height:300px;overflow:auto">' + esc(s.code) + '</pre>'
        + renderJudgeDetail(j),
      footer: '<button class="btn btn-ghost" data-x>关闭</button>'
    });
  }

  /* ================================================================
     判分结果渲染
     ================================================================ */
  function renderJudgeDetail(j, opts) {
    var allowAsk = !!(opts && opts.allowAsk);
    var rawItems = Array.isArray(j.items) ? j.items : [];
    var items = rawItems.map(function (it) {
      var d = it.deduction || 0;
      var askQ = '我的判分扣了 ' + Math.abs(d) + ' 分，扣分项是「' + it.label + '」' + (it.reason ? '（' + it.reason + '）' : '') + '，请问该如何排查修改？';
      return '<div class="deduct">'
        + '<div class="v ' + (d === 0 ? 'ok' : '') + '">' + (d === 0 ? '通过' : d) + '</div>'
        + '<div class="t">' + esc(it.label) + (it.reason ? '<small>' + esc(it.reason) + '</small>' : '') + '</div>'
        + (allowAsk && d < 0 ? '<button type="button" class="deduct-ask" data-ask-deduct="' + esc(askQ) + '">✦ 问助教</button>' : '')
        + '</div>';
    }).join('');

    var expectedLines = String(j.expected || '');
    var actualLines = String(j.actual || '');
    var hasPatternPass = rawItems.some(function (it) { return it.id === 'pattern'; });
    var hasUndetermined = rawItems.some(function (it) { return it.id === 'undetermined'; });
    var hasOutputFail = rawItems.some(function (it) {
      return (it.deduction || 0) < 0 && (it.id === 'outputMismatch' || it.id === 'noOutput' || it.id === 'emptyCode');
    });
    // 若判题已按格式串或表达式推断判通过（未扣输出分），不再误将格式占位符标红为差异
    var showDiff = expectedLines !== actualLines && (hasOutputFail || (!hasPatternPass && !hasUndetermined));
    var diffView = (showDiff && window.StudioFX && StudioFX.buildCharDiff)
      ? StudioFX.buildCharDiff(expectedLines, actualLines)
      : {
          expHTML: esc(expectedLines || '（未设置）'),
          actHTML: esc(actualLines || (hasUndetermined ? '（输出由变量或表达式动态产生）' : '（无输出）'))
        };

    var actHeadNote = showDiff
      ? ' · 标红为差异字符'
      : hasPatternPass
        ? ' · 按格式串推断通过'
        : hasUndetermined
          ? ' · 表达式动态输出通过'
          : ' · 一致';

    return ''
      + '<div class="form-section-title">评分明细</div>'
      + '<div class="deduct-list">' + (items || '<div class="muted">无扣分项</div>') + '</div>'
      + '<div class="diff">'
      + '  <div class="diff-box"><div class="h">标准输出' + (showDiff ? ' · 绿色为期望字符' : '') + '</div><pre>' + diffView.expHTML + '</pre></div>'
      + '  <div class="diff-box ' + (showDiff ? 'bad' : '') + '"><div class="h">实际输出' + actHeadNote + '</div><pre>' + diffView.actHTML + '</pre></div>'
      + '</div>';
  }

  /* ================================================================
     学生端
     ================================================================ */
  function routeStudent(seg, view, user, path) {
    if (seg.length === 2 && seg[1] === 'homework') return pageStudentList(view, user, 'homework');
    if (seg.length === 2 && seg[1] === 'exam') return pageStudentList(view, user, 'exam');
    if (seg.length === 3 && seg[1] === 'work' && seg[2]) return pageWork(view, user, seg[2]);
    if (seg.length === 2 && seg[1] === 'scores') return pageScores(view, user);
    if (seg.length === 2 && seg[1] === 'track') return pageTrack(view, user);
    renderNotFound(path);
  }

  function pageStudentList(view, user, type) {
    var isExam = type === 'exam';
    var allList = Store.listAssignments({ type: type, className: user.className });
    var stFilter = 'all';
    var now0 = Date.now();
    var doneCnt = 0, scoreSum = 0;
    var pendingList = [];
    allList.forEach(function (a) {
      var s = Store.findSubmission(a.id, user.id);
      if (s) { doneCnt++; scoreSum += s.score; }
      else if (a.deadline > now0) { pendingList.push(a); }
    });
    pendingList.sort(function (x, y) { return x.deadline - y.deadline; });
    var pct = allList.length ? Math.round(doneCnt / allList.length * 100) : 0;
    var avgDone = doneCnt ? Math.round(scoreSum / doneCnt) : null;
    var nextTask = pendingList[0] || null;

    var heroBannerHTML = '';
    if (allList.length) {
      var nextRightHTML = '';
      if (nextTask) {
        var cd = fmtCountdown(nextTask.deadline);
        nextRightHTML = '<div class="stu-next-box">'
          + '  <div class="stu-next-info">'
          + '    <div class="countdown-pill' + (cd.urgent ? ' is-urgent' : '') + '">⏱ ' + esc(cd.text) + '</div>'
          + '    <div class="stu-next-title">' + esc(nextTask.title) + '</div>'
          + '    <div class="stu-next-sub">' + langName(nextTask.language) + ' · 满分 ' + nextTask.totalScore + ' 分</div>'
          + '  </div>'
          + '  <button type="button" class="btn btn-primary btn-sm" id="hero-go-next">' + (isExam ? '进入考试 →' : '立即作答 →') + '</button>'
          + '</div>';
      } else {
        nextRightHTML = '<div class="stu-next-box">'
          + '  <div class="stu-next-info">'
          + '    <div class="countdown-pill is-done">✓ 已全部完成</div>'
          + '    <div class="stu-next-title">当前' + (isExam ? '考试' : '作业') + '任务已清零</div>'
          + '    <div class="stu-next-sub">可进入「学习轨迹」复盘五维能力成长曲线</div>'
          + '  </div>'
          + '  <button type="button" class="btn btn-ghost btn-sm" id="hero-go-track">看轨迹 →</button>'
          + '</div>';
      }
      heroBannerHTML = '<section class="stu-hero-banner">'
        + '  <div>'
        + '    <div class="stu-prog-top">'
        + '      <span class="stu-prog-title">' + (isExam ? '本学期考试完成进度' : '本学期实验完成进度') + '</span>'
        + '      <span class="stu-prog-pct">' + pct + '%</span>'
        + '    </div>'
        + '    <div class="stu-prog-track"><div class="stu-prog-fill" style="width:' + pct + '%"></div></div>'
        + '    <div class="stu-mini-kpis">'
        + '      <span>已完成<strong>' + doneCnt + ' / ' + allList.length + '</strong></span>'
        + '      <span>待完成<strong>' + pendingList.length + '</strong></span>'
        + '      <span>已交均分<strong>' + (avgDone !== null ? avgDone + ' 分' : '—') + '</strong></span>'
        + '    </div>'
        + '  </div>'
        + nextRightHTML
        + '</section>';
    }

    view.innerHTML = ''
      + pageHeadHTML('学生空间 · ' + (user.className || '信息学部'),
          isExam ? '考试中心' : '编程作业',
          isExam ? '限时作答，交卷即时出分并沉淀过程记录' : '在线完成编程实验任务，提交即得详细评分与反馈')
      + heroBannerHTML
      + (allList.length
          ? '<div class="chips" id="stu-status-chips">'
            + '<button type="button" class="chip active" data-sf="all">全部</button>'
            + '<button type="button" class="chip" data-sf="todo">待完成</button>'
            + '<button type="button" class="chip" data-sf="done">已完成</button>'
            + '<button type="button" class="chip" data-sf="expired">已截止</button>'
            + '</div>'
          : '')
      + '<div id="stu-work-box"></div>';

    var goNextBtn = view.querySelector('#hero-go-next');
    if (goNextBtn && nextTask) {
      goNextBtn.onclick = function () { location.hash = '#/student/work/' + nextTask.id; };
    }
    var goTrackBtn = view.querySelector('#hero-go-track');
    if (goTrackBtn) {
      goTrackBtn.onclick = function () { location.hash = '#/student/track'; };
    }

    function renderCards() {
      var now = Date.now();
      var list = allList.filter(function (a) {
        if (stFilter === 'all') return true;
        var sub = Store.findSubmission(a.id, user.id);
        var expired = a.deadline < now;
        if (stFilter === 'done') return !!sub;
        if (stFilter === 'todo') return !sub && !expired;
        if (stFilter === 'expired') return !sub && expired;
        return true;
      });

      var box = view.querySelector('#stu-work-box');
      if (!list.length) {
        box.innerHTML = '<div class="card"><div class="card-body"><div class="empty"><div class="ic">空</div>'
          + '<h4>' + (allList.length ? '当前状态下暂无' : '暂无') + (isExam ? '考试' : '作业') + '</h4>'
          + '<p>' + (allList.length ? '可切换上方状态胶囊查看全部题目' : '老师发布后会显示在这里') + '</p></div></div></div>';
        refreshFX(box);
        return;
      }

      var cards = list.map(function (a) {
        var sub = Store.findSubmission(a.id, user.id);
        var expired = a.deadline < now;
        var badge = sub ? scoreBadge(sub.score, sub.max)
          : expired ? '<span class="badge">已截止</span>'
          : '<span class="badge info dot">待完成</span>';
        var action = sub
          ? '<button class="btn btn-ghost btn-sm" data-view="' + a.id + '">查看结果</button>'
          : expired
            ? '<button class="btn btn-ghost btn-sm" disabled>已截止</button>'
            : '<button class="btn btn-primary btn-sm" data-do="' + a.id + '">' + (isExam ? '开始考试 →' : '开始作答 →') + '</button>';

        return '<div class="work-card">'
          + '<div class="row"><span class="tag-lang">' + langName(a.language) + '</span>' + badge
          + '<span class="spacer"></span>'
          + (a.duration ? '<span class="meta-time">限时 ' + a.duration + ' 分钟</span>' : '') + '</div>'
          + '<h4>' + esc(a.title) + '</h4>'
          + '<div class="desc">' + esc(a.description) + '</div>'
          + '<div class="foot"><span class="meta-time">截止 ' + fmtTime(a.deadline) + '</span>'
          + '<span class="spacer"></span>' + action + '</div>'
          + '</div>';
      }).join('');

      box.innerHTML = '<div class="sub-grid">' + cards + '</div>';
      box.querySelectorAll('[data-do]').forEach(function (btn) {
        btn.onclick = function () { location.hash = '#/student/work/' + btn.dataset.do; };
      });
      box.querySelectorAll('[data-view]').forEach(function (btn) {
        btn.onclick = function () { location.hash = '#/student/work/' + btn.dataset.view; };
      });
      refreshFX(box);
    }

    view.querySelectorAll('#stu-status-chips .chip').forEach(function (ch) {
      ch.onclick = function () {
        stFilter = ch.dataset.sf;
        view.querySelectorAll('#stu-status-chips .chip').forEach(function (x) {
          x.classList.toggle('active', x === ch);
        });
        renderCards();
      };
    });

    renderCards();
  }

  function rubricCardHTML(a, lang, sub) {
    var rules = (window.Judge && Judge.rules) || {};
    var keys = (lang === 'python')
      ? ['bracket', 'colon', 'noOutput', 'riskyLoop', 'outputMismatch']
      : ['noEntry', 'bracket', 'semicolon', 'noOutput', 'riskyLoop', 'outputMismatch'];
    var hints = {
      noEntry: '包含完整主函数入口（如 int main / public static void main）',
      bracket: '花括号、圆括号、方括号与引号成对闭合',
      semicolon: '每条执行语句末尾规范添加英文分号',
      colon: '条件与循环控制语句行尾规范添加英文冒号',
      noOutput: '调用对应语言的标准输出语句输出结果',
      riskyLoop: '循环具备明确终止条件，避免死循环风险',
      outputMismatch: '程序输出与题目标准答案逐行精确一致'
    };
    var judgeItems = (sub && sub.judge && Array.isArray(sub.judge.items)) ? sub.judge.items : [];
    var isEmptyFail = !!(sub && judgeItems.some(function (it) {
      return it.id === 'emptyCode' || (rules.emptyCode && it.label === rules.emptyCode.label);
    }));

    var rowsHTML = keys.map(function (k) {
      var r = rules[k];
      if (!r) return '';
      var hit = null;
      if (sub) {
        if (isEmptyFail) {
          hit = { deduction: -r.deduction, label: rules.emptyCode.label };
        } else {
          var totalDed = 0;
          for (var i = 0; i < judgeItems.length; i++) {
            var it = judgeItems[i];
            var d = Number(it.deduction || 0);
            if (d < 0 && (it.id === k || (it.label && it.label.indexOf(r.label) !== -1))) {
              totalDed += d;
            }
          }
          if (totalDed < 0) hit = { deduction: totalDed };
        }
      }
      var cls = !sub ? '' : (hit ? ' is-fail' : ' is-pass');
      var icon = !sub ? '·' : (hit ? '✕' : '✓');
      var stateTxt = !sub ? '待评测' : (hit ? (hit.deduction + ' 分') : '已通过');
      var weightTxt = k === 'outputMismatch' ? ('最高 -' + r.deduction + ' 分') : ('-' + r.deduction + ' 分');
      return '<div class="rubric-row' + cls + '">'
        + '  <div class="rubric-left">'
        + '    <span class="rubric-ic">' + icon + '</span>'
        + '    <div><div class="rubric-name">' + esc(r.label) + '</div>'
        + '    <div class="rubric-hint">' + esc(hints[k] || '') + '</div></div>'
        + '  </div>'
        + '  <div class="rubric-right">'
        + '    <span class="rubric-weight">' + esc(weightTxt) + '</span>'
        + '    <span class="rubric-state">' + esc(stateTxt) + '</span>'
        + '  </div>'
        + '</div>';
    }).join('');

    return '<div class="card"><div class="card-head"><h3>码尺 Rubric 评分细则</h3>'
      + '<span class="sub">' + langName(lang) + ' · 满分 ' + (a.totalScore || 100) + ' 分</span></div>'
      + '<div class="card-body">'
      + '  <div class="rubric-ruler-bar">'
      + '    <span>' + (sub ? '已对照判题规则自动核验以下刻度项' : '提交后系统将按以下评分刻度自动逐项核验') + '</span>'
      + '    <span class="rubric-ticks" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>'
      + '  </div>'
      + '  <div class="rubric-list">' + rowsHTML + '</div>'
      + '</div></div>';
  }

  /* -------------------------------------------------- 答题页 */
  function pageWork(view, user, assignmentId) {
    var a = Store.getAssignment(assignmentId);
    if (!a) {
      renderNotFound(currentPath(), '题目不存在或已被移除', '请返回作业列表选择有效题目。');
      return;
    }
    if (a.className !== user.className) {
      renderForbidden(null, '该题目面向「' + a.className + '」开放，当前账号所属班级为「' + (user.className || '未分配') + '」。', currentPath());
      return;
    }

    var isExam = a.type === 'exam';
    var submitKey = user.id + ':' + a.id;
    var myMountToken = ++workMountSeq;
    var sub = Store.findSubmission(a.id, user.id);
    var pending = !sub ? (pendingSubmits[submitKey] || null) : null;
    var savedDraft = (!sub && !pending) ? loadDraft(user.id, a.id) : null;
    var rememberedLang = (!sub && !pending) ? getLastLang(user.id) : '';
    var defaultCode = a.starterCode || starterFor(a.language);
    var currentLang = sub
      ? (sub.language || a.language)
      : pending
        ? pending.language
        : (savedDraft && savedDraft.language)
          ? savedDraft.language
          : (rememberedLang || a.language || 'c');
    var initialCode = sub
      ? sub.code
      : pending
        ? pending.code
        : (savedDraft && typeof savedDraft.code === 'string')
          ? savedDraft.code
          : (currentLang === a.language ? defaultCode : starterFor(currentLang));
    var lastAutoStarter = (currentLang === a.language) ? defaultCode : starterFor(currentLang);

    var nowTs = Date.now();
    var isDeadlinePassed = !sub && !pending && (a.deadline < nowTs);
    var savedExamStart = (isExam && a.duration && !sub) ? getExamStartAt(user.id, a.id) : 0;
    if (isExam && a.duration && !sub && !pending && !isDeadlinePassed && !savedExamStart) {
      savedExamStart = nowTs;
      setExamStartAt(user.id, a.id, savedExamStart);
    }
    var startAt = sub
      ? (sub.submittedAt - (sub.elapsed || 0) * 1000)
      : pending
        ? pending.startAt
        : (savedExamStart || nowTs);
    var examEffectiveEnd = (isExam && a.duration && startAt)
      ? Math.min(a.deadline, startAt + a.duration * 60000)
      : a.deadline;
    var remain = (isExam && a.duration && !sub)
      ? Math.max(0, Math.round((examEffectiveEnd - nowTs) / 1000))
      : 0;
    var isExamTimedOut = !!(isExam && a.duration && !sub && !pending && savedExamStart && remain <= 0);
    var isExpired = isDeadlinePassed || isExamTimedOut;

    function buildLangTipText() {
      if (!savedDraft && !pending && rememberedLang && currentLang === rememberedLang && currentLang !== a.language) {
        return '已沿用上次语言：' + langName(currentLang) + '（题目推荐：' + langName(a.language) + '）';
      }
      if (currentLang !== a.language) {
        return '当前语言：' + langName(currentLang) + '（题目推荐：' + langName(a.language) + '）';
      }
      return '题目推荐语言：' + langName(a.language);
    }

    function expiredResultHTML() {
      return '<div class="card"><div class="card-head"><h3>评分结果</h3></div>'
        + '<div class="card-body"><div class="empty"><div class="ic">止</div>'
        + '<h4>' + (isExamTimedOut ? '考试时间已耗尽' : '题目已截止') + '</h4>'
        + '<p>' + (isExamTimedOut
            ? '本场限时考试计时已结束（开始于 ' + fmtTime(savedExamStart) + '，限时 ' + a.duration + ' 分钟），已自动锁定为只读，无法继续提交。'
            : '该题目已超过截止时间（' + fmtTime(a.deadline) + '），已自动锁定为只读，无法继续提交。') + '</p>'
        + '</div></div></div>';
    }

    var isLocked = !!sub || !!pending || isExpired;
    view.innerHTML = ''
      + pageHeadHTML((isExam ? '限时考试' : '编程实验') + ' · ' + langName(a.language), a.title,
          a.className + ' · 满分 ' + a.totalScore + ' 分 · 截止 ' + fmtTime(a.deadline),
          (isExam && !sub && !isExpired && a.duration ? '<span class="timer" id="timer">--:--</span>' : '')
          + '<button class="btn btn-ghost" id="back" type="button">← 返回列表</button>')
      + '<div class="work-grid has-split" id="work-split-grid">'
      + '  <div>'
      + '    <div class="card"><div class="card-head"><h3>题目要求</h3></div>'
      + '      <div class="card-body"><div class="problem">' + esc(a.description) + '</div></div></div>'
      + '    <div id="rubric-card-slot">' + rubricCardHTML(a, currentLang, sub) + '</div>'
      + '    <div class="card"><div class="card-head"><h3>代码编辑</h3>'
      + (sub ? '<span class="badge ok dot">已提交</span>'
          : isExpired ? '<span class="badge">' + (isExamTimedOut ? '考试已结束' : '已截止') + '</span>'
          : pending ? '<span class="badge info dot" id="work-lang-tip">判题进行中，已锁定作答</span>'
          : '<span class="sub" id="work-lang-tip">' + esc(buildLangTipText()) + '</span>')
      + '      </div><div class="card-body">'
      + editorHTML(initialCode, currentLang, !!sub || isExpired, sub ? '已提交' : (isExamTimedOut ? '考试已结束' : '已截止'))
      + '      </div>'
      + '      <div class="card-body" style="padding-top:0"><div class="row wrap">'
      + '        <button class="btn btn-primary" id="submit" type="button"' + (isLocked ? ' disabled' : '') + '>'
      + (sub ? '已提交' : isExpired ? (isExamTimedOut ? '已超时结束' : '已截止') : pending ? '判题中…' : '提交并评分 →') + '</button>'
      + (!sub && !isExpired ? '<button class="btn btn-ghost" id="precheck-btn" type="button"' + (pending ? ' disabled' : '') + '>静态预检</button>' : '')
      + (!sub && !isExpired ? '<button class="btn btn-ghost" id="save-draft" type="button"' + (pending ? ' disabled' : '') + '>保存草稿</button>' : '')
      + (!isExpired ? '        <span class="sub">Ctrl + S 存草稿 · Ctrl + Enter 快捷提交</span>' : '        <span class="sub">当前题目已锁定，仅支持查阅与复制代码</span>')
      + '      </div>'
      + '      <div class="precheck-box" id="precheck-box" hidden></div>'
      + '      </div>'
      + '    </div>'
      + '  </div>'
      + '  <div class="split-resizer" id="work-resizer" title="左右拖动调整编辑区与评分面板比例" aria-hidden="true"></div>'
      + '  <div id="result-panel">'
      + (sub ? resultPanelHTML(sub, a)
          : isExpired ? expiredResultHTML()
          : pending ? loadingHTML('正在编译与判分', '系统正在运行测试并逐行比对标准输出，请稍候…')
          : emptyResultHTML())
      + '  </div>'
      + '</div>';

    var ta = view.querySelector('#code');
    var syncGutter = setupEditor(view, ta, function () { return currentLang; });
    var chatCtrl = mountChat(view, user, a);

    // 可拖拽分屏滑条（桌面双栏自由调宽）
    var splitGrid = view.querySelector('#work-split-grid');
    var resizer = view.querySelector('#work-resizer');
    if (splitGrid && resizer) {
      var draggingSplit = false;
      function onSplitMove(e) {
        if (!draggingSplit) return;
        var rect = splitGrid.getBoundingClientRect();
        if (!rect.width) return;
        var ratio = ((e.clientX - rect.left) / rect.width) * 100;
        ratio = Math.max(38, Math.min(72, ratio));
        splitGrid.style.setProperty('--split-left', ratio.toFixed(1) + 'fr');
        splitGrid.style.setProperty('--split-right', (100 - ratio).toFixed(1) + 'fr');
      }
      function onSplitUp() {
        if (!draggingSplit) return;
        draggingSplit = false;
        resizer.classList.remove('is-dragging');
        document.body.style.userSelect = '';
      }
      resizer.addEventListener('mousedown', function (e) {
        e.preventDefault();
        draggingSplit = true;
        resizer.classList.add('is-dragging');
        document.body.style.userSelect = 'none';
      });
      window.addEventListener('mousemove', onSplitMove);
      window.addEventListener('mouseup', onSplitUp);
      window.addEventListener('hashchange', function cleanSplit() {
        window.removeEventListener('mousemove', onSplitMove);
        window.removeEventListener('mouseup', onSplitUp);
        window.removeEventListener('hashchange', cleanSplit);
      });
    }

    var rubricSlot = view.querySelector('#rubric-card-slot');
    function updateRubric(subRec) {
      if (rubricSlot) {
        rubricSlot.innerHTML = rubricCardHTML(a, currentLang, subRec || null);
      }
    }

    var precheckBtn = view.querySelector('#precheck-btn');
    var precheckBox = view.querySelector('#precheck-box');
    if (precheckBtn && precheckBox) {
      precheckBtn.onclick = function () {
        if (submittedDone || submitting || isExpired) return;
        var res = (window.Judge && Judge._local)
          ? Judge._local({ language: currentLang, code: ta.value, expectedOutput: '', totalScore: a.totalScore || 100 })
          : { items: [] };
        var issues = (res.items || []).filter(function (it) { return Number(it.deduction || 0) < 0; });
        precheckBox.hidden = false;
        if (!issues.length) {
          precheckBox.className = 'precheck-box is-ok';
          precheckBox.innerHTML = '<div class="precheck-head"><span>✓ 静态语法与结构预检通过</span><span class="mono">' + langName(currentLang) + '</span></div>'
            + '<div>未检测到空代码、括号/引号失配、缺少入口、漏分号/冒号或死循环风险，可以放心提交判分（不消耗提交次数）。</div>';
        } else {
          precheckBox.className = 'precheck-box is-warn';
          precheckBox.innerHTML = '<div class="precheck-head"><span>⚠ 发现 ' + issues.length + ' 处建议修复项（尚未提交）</span><span class="mono">' + langName(currentLang) + '</span></div>'
            + '<ul class="precheck-list">' + issues.map(function (it) {
                return '<li><strong>' + esc(it.label) + '</strong>' + (it.reason ? '：' + esc(it.reason) : '') + '</li>';
              }).join('') + '</ul>';
        }
      };
    }

    function bindResultAskButtons(container) {
      if (!container || !chatCtrl) return;
      container.querySelectorAll('[data-ask-deduct]').forEach(function (btn) {
        btn.onclick = function () {
          chatCtrl.openWithQuestion(btn.dataset.askDeduct);
        };
      });
    }
    bindResultAskButtons(view.querySelector('#result-panel'));

    var draftStatusEl = view.querySelector('#draft-status');
    var resetDraftBtn = view.querySelector('#reset-draft');
    var langSelect = view.querySelector('#editor-lang');
    var langTipEl = view.querySelector('#work-lang-tip');
    var fileLabel = view.querySelector('.editor-bar .file');
    var saveBtn = view.querySelector('#save-draft');
    var submitBtn = view.querySelector('#submit');
    var saveDraftTimer = null;
    var draftDirty = false;
    var submitting = !!pending;
    var submittedDone = !!sub;

    function isStillMounted() {
      return activeWorkMount && activeWorkMount.token === myMountToken && activeWorkMount.key === submitKey;
    }

    function updateDraftUI(text, saved) {
      if (!draftStatusEl) return;
      draftStatusEl.textContent = text || '';
      draftStatusEl.classList.toggle('is-saved', !!saved);
    }

    function updateLangTip() {
      if (langTipEl) langTipEl.textContent = buildLangTipText();
    }

    function applyPendingLockUI(codeText, langCode) {
      exitActiveFullscreen();
      submitting = true;
      currentLang = langCode;
      ta.value = codeText;
      ta.readOnly = true;
      syncGutter();
      if (langSelect) { langSelect.value = langCode; langSelect.disabled = true; }
      if (fileLabel) fileLabel.textContent = langFile(langCode);
      if (saveBtn) saveBtn.disabled = true;
      if (precheckBtn) precheckBtn.disabled = true;
      if (resetDraftBtn) resetDraftBtn.disabled = true;
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = '判题中…'; }
      if (langTipEl) { langTipEl.className = 'badge info dot'; langTipEl.textContent = '判题进行中，已锁定作答'; }
      updateDraftUI('正在判题（已锁定）', false);
    }

    function applySubmittedUI(rec) {
      exitActiveFullscreen();
      submittedDone = true;
      submitting = false;
      ta.readOnly = true;
      if (langSelect) langSelect.disabled = true;
      var rp = view.querySelector('#result-panel');
      if (rp) {
        rp.innerHTML = resultPanelHTML(rec, a);
        refreshFX(rp);
        bindResultAskButtons(rp);
        if (rec.score >= rec.max && window.StudioFX && StudioFX.celebrate) {
          StudioFX.celebrate(rp.querySelector('.score-gauge') || rp);
        }
      }
      if (saveBtn && saveBtn.parentNode) saveBtn.remove();
      if (precheckBtn && precheckBtn.parentNode) precheckBtn.remove();
      if (precheckBox) precheckBox.hidden = true;
      updateRubric(rec);
      if (resetDraftBtn) resetDraftBtn.hidden = true;
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = '已提交'; }
      if (langTipEl) { langTipEl.className = 'badge ok dot'; langTipEl.textContent = '已提交'; }
      updateDraftUI('已提交并锁定', true);
      var t = view.querySelector('#timer');
      if (t) t.remove();
    }

    function applySubmitFailedUI(savedSnap) {
      submitting = false;
      ta.readOnly = false;
      if (langSelect) langSelect.disabled = false;
      if (saveBtn) saveBtn.disabled = false;
      if (precheckBtn) precheckBtn.disabled = false;
      if (resetDraftBtn) { resetDraftBtn.disabled = false; resetDraftBtn.hidden = false; }
      if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = '提交并评分 →'; }
      if (langTipEl) {
        langTipEl.className = 'sub';
        langTipEl.textContent = buildLangTipText();
      }
      updateDraftUI('判题失败，草稿已保留 · ' + fmtClock(savedSnap && savedSnap.savedAt), true);
      var rp = view.querySelector('#result-panel');
      if (rp) { rp.innerHTML = emptyResultHTML(); refreshFX(rp); }
    }

    activeWorkMount = {
      key: submitKey,
      token: myMountToken,
      onSubmitted: applySubmittedUI,
      onFailed: applySubmitFailedUI
    };

    function persistDraft(manual) {
      if (submittedDone || submitting) return;
      if (saveDraftTimer) { clearTimeout(saveDraftTimer); saveDraftTimer = null; }
      var rec = saveDraft(user.id, a.id, { code: ta.value, language: currentLang });
      draftDirty = false;
      updateDraftUI((manual ? '草稿已保存 · ' : '草稿已自动保存 · ') + fmtClock(rec.savedAt), true);
      if (resetDraftBtn) resetDraftBtn.hidden = false;
      if (manual) toast('草稿已保存到本地（' + fmtClock(rec.savedAt) + '）', 'ok');
    }

    function flushPendingDraft() {
      if (submittedDone || submitting || !draftDirty) return;
      if (saveDraftTimer) { clearTimeout(saveDraftTimer); saveDraftTimer = null; }
      saveDraft(user.id, a.id, { code: ta.value, language: currentLang });
      draftDirty = false;
    }

    view.querySelector('#back').onclick = function () {
      flushPendingDraft();
      location.hash = '#/' + (isExam ? 'student/exam' : 'student/homework');
    };

    if (!sub && !isExpired) {
      if (pending) {
        applyPendingLockUI(pending.code, pending.language);
      } else if (savedDraft) {
        updateDraftUI('已恢复本地草稿 · ' + fmtClock(savedDraft.savedAt), true);
        if (resetDraftBtn) resetDraftBtn.hidden = false;
      } else {
        updateDraftUI('自动保存已开启', false);
      }

      ta.addEventListener('input', function () {
        if (submittedDone || submitting) return;
        draftDirty = true;
        updateDraftUI('正在编辑…', false);
        if (saveDraftTimer) clearTimeout(saveDraftTimer);
        saveDraftTimer = setTimeout(function () { persistDraft(false); }, 800);
      });

      if (saveBtn) saveBtn.onclick = function () { persistDraft(true); };

      if (langSelect) {
        langSelect.onchange = function () {
          if (submittedDone || submitting) return;
          var nextLang = langSelect.value;
          var prevStarter = lastAutoStarter;
          currentLang = nextLang;
          setLastLang(user.id, currentLang);
          if (fileLabel) fileLabel.textContent = langFile(currentLang);
          var nextStarter = (currentLang === a.language) ? defaultCode : starterFor(currentLang);
          if (!ta.value.trim() || ta.value === prevStarter) {
            ta.value = nextStarter;
          }
          syncGutter();
          lastAutoStarter = nextStarter;
          updateLangTip();
          updateRubric(null);
          if (precheckBox) precheckBox.hidden = true;
          persistDraft(false);
          toast('已切换并记住语言：' + langName(currentLang), 'ok');
        };
      }

      if (resetDraftBtn) {
        resetDraftBtn.onclick = function () {
          if (submittedDone || submitting) return;
          confirmBox('确定清空本地草稿并恢复题目初始代码模板吗？', '恢复模板').then(function (ok) {
            if (!ok || !isStillMounted() || submittedDone || submitting) return;
            if (saveDraftTimer) { clearTimeout(saveDraftTimer); saveDraftTimer = null; }
            draftDirty = false;
            clearDraft(user.id, a.id);
            savedDraft = null;
            currentLang = a.language;
            if (langSelect) langSelect.value = currentLang;
            if (fileLabel) fileLabel.textContent = langFile(currentLang);
            ta.value = defaultCode;
            lastAutoStarter = defaultCode;
            syncGutter();
            updateLangTip();
            updateRubric(null);
            if (precheckBox) precheckBox.hidden = true;
            resetDraftBtn.hidden = true;
            updateDraftUI('已恢复初始模板', false);
            toast('已清除本地草稿并恢复模板', 'ok');
          });
        };
      }

      if (submitBtn) submitBtn.onclick = requestSubmit;
      ta.addEventListener('keydown', function (e) {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); requestSubmit(); }
      });

      function onDocKey(e) {
        if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) {
          e.preventDefault();
          persistDraft(true);
        }
      }
      function onBeforeLeave() { flushPendingDraft(); }
      document.addEventListener('keydown', onDocKey);
      window.addEventListener('pagehide', onBeforeLeave);
      window.addEventListener('beforeunload', onBeforeLeave);
      window.addEventListener('hashchange', function cleanKey() {
        flushPendingDraft();
        if (activeWorkMount && activeWorkMount.token === myMountToken) activeWorkMount = null;
        document.removeEventListener('keydown', onDocKey);
        window.removeEventListener('pagehide', onBeforeLeave);
        window.removeEventListener('beforeunload', onBeforeLeave);
        if (saveDraftTimer) { clearTimeout(saveDraftTimer); saveDraftTimer = null; }
        window.removeEventListener('hashchange', cleanKey);
      });

      if (isExam && a.duration && !pending) startTimer(remain);
    }

    function applyExpiredLockUI() {
      isExpired = true;
      ta.readOnly = true;
      if (langSelect) langSelect.disabled = true;
      if (saveBtn && saveBtn.parentNode) saveBtn.remove();
      if (precheckBtn && precheckBtn.parentNode) precheckBtn.remove();
      if (precheckBox) precheckBox.hidden = true;
      if (resetDraftBtn) resetDraftBtn.hidden = true;
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = isExamTimedOut ? '已超时结束' : '已截止'; }
      if (langTipEl) { langTipEl.className = 'badge'; langTipEl.textContent = isExamTimedOut ? '考试已结束' : '已截止'; }
      updateDraftUI('题目已截止并锁定', false);
      var rp = view.querySelector('#result-panel');
      if (rp) { rp.innerHTML = expiredResultHTML(); }
    }

    function requestSubmit() {
      if (submittedDone || submitting || pendingSubmits[submitKey]) return;
      if (isExpired || Date.now() > a.deadline || (isExam && a.duration && Date.now() > examEffectiveEnd)) {
        if (isExam && a.duration && Date.now() > examEffectiveEnd) isExamTimedOut = true;
        applyExpiredLockUI();
        toast('该题目已过截止时间，无法继续提交', 'err');
        return;
      }
      var snapCode = ta.value;
      var snapLang = currentLang;
      if (!snapCode.trim()) { toast('请先编写代码再提交', 'err'); return; }
      var lineCnt = snapCode.split('\n').length;
      var charCnt = snapCode.length;
      var langWarn = snapLang !== a.language
        ? '注意：题目推荐语言为 ' + langName(a.language) + '，当前编辑器选择为 ' + langName(snapLang) + '。'
        : '';
      var msg = langWarn + '确定提交《' + a.title + '》（' + langName(snapLang) + '，共 ' + lineCnt + ' 行 / ' + charCnt + ' 字符）并立即评分吗？提交后将锁定作答并写入学习轨迹。';
      confirmBox(msg, '确认提交').then(function (ok) {
        if (ok && isStillMounted()) doSubmit(snapCode, snapLang, false);
      });
    }

    function doSubmit(forcedCode, forcedLang, isAutoTimeout) {
      if (submittedDone || submitting || pendingSubmits[submitKey] || Store.findSubmission(a.id, user.id)) return;
      if (!isAutoTimeout && (isExpired || Date.now() > a.deadline || (isExam && a.duration && Date.now() > examEffectiveEnd))) {
        if (isExam && a.duration && Date.now() > examEffectiveEnd) isExamTimedOut = true;
        applyExpiredLockUI();
        toast('该题目已过截止时间，无法继续提交', 'err');
        return;
      }
      var submitCode = (typeof forcedCode === 'string') ? forcedCode : ta.value;
      var submitLang = forcedLang || currentLang;
      if (!submitCode.trim()) {
        if (isAutoTimeout) {
          isExamTimedOut = true;
          applyExpiredLockUI();
        } else {
          toast('请先编写代码再提交', 'err');
        }
        return;
      }

      // 先落盘草稿快照再锁定界面：判题成功会清除草稿；判题失败或中途刷新，最后一段代码 100% 不丢失
      if (saveDraftTimer) { clearTimeout(saveDraftTimer); saveDraftTimer = null; }
      draftDirty = false;
      var preSnap = saveDraft(user.id, a.id, { code: submitCode, language: submitLang });

      applyPendingLockUI(submitCode, submitLang);
      var panel = view.querySelector('#result-panel');
      if (panel) {
        panel.innerHTML = loadingHTML('正在编译与判分', '系统正在运行测试并逐行比对标准输出，请稍候…');
        refreshFX(panel);
      }

      var elapsed = Math.round((Date.now() - startAt) / 1000);
      var entry = {
        key: submitKey,
        epoch: pendingEpoch,
        userId: user.id,
        assignmentId: a.id,
        code: submitCode,
        language: submitLang,
        startAt: startAt
      };
      pendingSubmits[submitKey] = entry;

      Judge.run({
        code: submitCode, language: submitLang,
        expectedOutput: a.expectedOutput, totalScore: a.totalScore
      }).then(function (res) {
        // 若期间已重置数据、退出登录或请求已过期，直接丢弃，防止污染数据
        if (entry.epoch !== pendingEpoch || pendingSubmits[submitKey] !== entry) return;
        delete pendingSubmits[submitKey];

        // 幂等保护：同一学生同一题目仅记录一次提交事件与答卷
        var existing = Store.findSubmission(a.id, user.id);
        var rec = existing;
        if (!existing) {
          Store.addEvent({ type: 'submit', studentId: user.id, assignmentId: a.id, payload: { score: res.score } });
          rec = Store.addSubmission({
            assignmentId: a.id, studentId: user.id, language: submitLang,
            code: submitCode, submittedAt: Date.now(), elapsed: elapsed,
            score: res.score, max: res.max, status: res.status, judge: res
          });
        }
        clearDraft(user.id, a.id);
        clearExamStartAt(user.id, a.id);
        if (timerId) { clearInterval(timerId); timerId = null; }

        // 仅当当前挂载页面正好是本题（支持中途切走后又切回本题），才更新 DOM；绝不串写到其他题目页面
        if (activeWorkMount && activeWorkMount.key === submitKey) {
          activeWorkMount.onSubmitted(rec);
          toast('提交成功，得分 ' + rec.score + ' 分', rec.score >= rec.max ? 'ok' : '');
        } else {
          toast('《' + a.title + '》判分完成，得分 ' + rec.score + ' 分', rec.score >= rec.max ? 'ok' : '');
        }
      }, function (err) {
        if (entry.epoch !== pendingEpoch || pendingSubmits[submitKey] !== entry) return;
        delete pendingSubmits[submitKey];

        // 判题失败时确保最终编辑代码保留在本地草稿，刷新后可完整恢复
        var failSnap = saveDraft(user.id, a.id, { code: submitCode, language: submitLang }) || preSnap;
        if (activeWorkMount && activeWorkMount.key === submitKey) {
          activeWorkMount.onFailed(failSnap);
        }
        toast('《' + a.title + '》判题失败：' + (err && err.message ? err.message : '请稍后重试（代码已保留在本地草稿）'), 'err');
      });
    }

    var timerId = null;
    function startTimer() {
      var el = view.querySelector('#timer');
      if (!el) return;
      function tick() {
        var leftSec = Math.max(0, Math.round((examEffectiveEnd - Date.now()) / 1000));
        if (leftSec <= 0) {
          clearInterval(timerId);
          timerId = null;
          el.textContent = '已结束';
          if (!Store.findSubmission(a.id, user.id)) {
            toast('考试时间到，系统已自动交卷', 'err');
            if (!submitting && !submittedDone) doSubmit(ta.value, currentLang, true);
          }
          return;
        }
        el.textContent = '剩余 ' + pad(Math.floor(leftSec / 60)) + ':' + pad(leftSec % 60);
        el.classList.toggle('safe', leftSec > 300);
      }
      tick();
      timerId = setInterval(tick, 1000);
    }
    window.addEventListener('hashchange', function once() {
      if (timerId) { clearInterval(timerId); timerId = null; }
      window.removeEventListener('hashchange', once);
    });
  }

  function getEditorPrefs() {
    var fs = 14, theme = 'dark';
    try {
      var sfs = parseInt(localStorage.getItem('cr_ed_fs'), 10);
      if (sfs >= 12 && sfs <= 18) fs = sfs;
      var sth = localStorage.getItem('cr_ed_theme');
      if (sth === 'light' || sth === 'dark') theme = sth;
    } catch (e) {}
    return { fs: fs, theme: theme };
  }

  function editorHTML(value, lang, readonly, readonlyLabel) {
    var prefs = getEditorPrefs();
    var isLight = prefs.theme === 'light';
    var langCtrl = readonly
      ? '<span class="lang-chip">' + langName(lang) + '</span>'
      : '<select class="editor-lang-select" id="editor-lang" aria-label="编程语言">'
        + ['c', 'cpp', 'java', 'python'].map(function (k) {
            return '<option value="' + k + '"' + (k === lang ? ' selected' : '') + '>' + langName(k) + '</option>';
          }).join('')
        + '</select>';
    var copySVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>';
    var fullSVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 00-2 2v3m18 0V5a2 2 0 00-2-2h-3m0 18h3a2 2 0 002-2v-3M3 16v3a2 2 0 002 2h3"/></svg>';
    var themeSVG = isLight
      ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/></svg>'
      : '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>';
    var hlInit = (window.StudioFX && StudioFX.highlightCode) ? StudioFX.highlightCode(value, lang) : (esc(value) + '\n');
    return '<div class="editor' + (isLight ? ' is-light' : '') + '" id="code-editor-box" style="--ed-fs:' + prefs.fs + 'px">'
      + '  <div class="editor-bar">'
      + '    <div class="dot3"><i></i><i></i><i></i></div>'
      + '    <span class="file">' + langFile(lang) + '</span>'
      + '    <div class="right">'
      + '      <div class="editor-size-group">'
      + '        <button type="button" class="editor-size-btn" id="ed-fs-dec" title="缩小代码字号" aria-label="缩小代码字号">A-</button>'
      + '        <button type="button" class="editor-size-btn" id="ed-fs-inc" title="放大代码字号" aria-label="放大代码字号">A+</button>'
      + '      </div>'
      + '      <button type="button" class="editor-icon-btn" id="toggle-ed-theme" title="' + (isLight ? '切换深色代码框' : '切换浅色代码框') + '" aria-label="切换代码编辑器主题">' + themeSVG + '</button>'
      + '      <button type="button" class="editor-icon-btn" id="copy-code" title="复制代码" aria-label="复制代码">' + copySVG + '</button>'
      + '      <button type="button" class="editor-icon-btn" id="toggle-fullscreen" title="全屏沉浸编码（Esc 退出）" aria-label="全屏编辑">' + fullSVG + '</button>'
      + langCtrl
      + '    </div>'
      + '  </div>'
      + '  <div class="editor-body">'
      + '    <div class="gutter" id="gutter"></div>'
      + '    <div class="editor-code-wrap">'
      + '      <pre class="editor-highlight" id="code-hl" aria-hidden="true">' + hlInit + '</pre>'
      + '      <textarea id="code" spellcheck="false"' + (readonly ? ' readonly' : '') + '>' + esc(value) + '</textarea>'
      + '    </div>'
      + '  </div>'
      + '  <div class="editor-foot">'
      + '    <span class="hint">' + (readonly ? ('只读模式 · ' + esc(readonlyLabel || '已锁定')) : 'Tab 缩进 4 空格 · Ctrl + S 存草稿 · Ctrl + Enter 提交') + '</span>'
      + '    <span class="draft-status" id="draft-status"></span>'
      + (!readonly ? '<button type="button" class="editor-foot-btn" id="reset-draft" hidden>恢复模板</button>' : '')
      + '  </div>'
      + '</div>';
  }

  function setupEditor(view, ta, getLang) {
    var gutter = view.querySelector('#gutter');
    var hl = view.querySelector('#code-hl');
    var editorBox = view.querySelector('#code-editor-box');
    var copyBtn = view.querySelector('#copy-code');
    var fullBtn = view.querySelector('#toggle-fullscreen');
    var fsDecBtn = view.querySelector('#ed-fs-dec');
    var fsIncBtn = view.querySelector('#ed-fs-inc');
    var themeBtn = view.querySelector('#toggle-ed-theme');
    var edPrefs = getEditorPrefs();

    function applyFontSize(nextFs) {
      edPrefs.fs = Math.max(12, Math.min(18, nextFs));
      if (editorBox) editorBox.style.setProperty('--ed-fs', edPrefs.fs + 'px');
      try { localStorage.setItem('cr_ed_fs', String(edPrefs.fs)); } catch (e) {}
      sync();
    }
    if (fsDecBtn) fsDecBtn.onclick = function () { applyFontSize(edPrefs.fs - 1); };
    if (fsIncBtn) fsIncBtn.onclick = function () { applyFontSize(edPrefs.fs + 1); };
    if (themeBtn && editorBox) {
      themeBtn.onclick = function () {
        var nowLight = !editorBox.classList.contains('is-light');
        editorBox.classList.toggle('is-light', nowLight);
        edPrefs.theme = nowLight ? 'light' : 'dark';
        try { localStorage.setItem('cr_ed_theme', edPrefs.theme); } catch (e) {}
        themeBtn.title = nowLight ? '切换深色代码框' : '切换浅色代码框';
        themeBtn.innerHTML = nowLight
          ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/></svg>'
          : '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>';
      };
    }

    function sync() {
      var lines = ta.value.split('\n').length;
      var html = '';
      for (var i = 1; i <= Math.max(lines, 1); i++) html += i + '<br>';
      gutter.innerHTML = html;
      if (hl) {
        var lang = typeof getLang === 'function' ? getLang() : 'c';
        hl.innerHTML = (window.StudioFX && StudioFX.highlightCode)
          ? StudioFX.highlightCode(ta.value, lang)
          : (esc(ta.value) + '\n');
        hl.scrollTop = ta.scrollTop;
        hl.scrollLeft = ta.scrollLeft;
      }
    }
    sync();
    ta.addEventListener('input', sync);
    ta.addEventListener('scroll', function () {
      gutter.scrollTop = ta.scrollTop;
      if (hl) {
        hl.scrollTop = ta.scrollTop;
        hl.scrollLeft = ta.scrollLeft;
      }
    });
    ta.addEventListener('keydown', function (e) {
      if (e.key === 'Tab') {
        if (ta.readOnly || ta.disabled) return;
        e.preventDefault();
        var s = ta.selectionStart, en = ta.selectionEnd;
        ta.value = ta.value.slice(0, s) + '    ' + ta.value.slice(en);
        ta.selectionStart = ta.selectionEnd = s + 4;
        sync();
      }
    });

    if (copyBtn) {
      copyBtn.onclick = function () {
        var txt = ta.value || '';
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(txt).then(function () {
            toast('已复制代码到剪贴板', 'ok');
          }, function () {
            toast('复制失败，请手动全选复制', 'err');
          });
        } else {
          ta.select();
          try { document.execCommand('copy'); toast('已复制代码到剪贴板', 'ok'); } catch (e) {}
        }
      };
    }

    if (fullBtn && editorBox) {
      var enterFullSVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 00-2 2v3m18 0V5a2 2 0 00-2-2h-3m0 18h3a2 2 0 002-2v-3M3 16v3a2 2 0 002 2h3"/></svg>';
      var exitFullSVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3v3a2 2 0 01-2 2H3m18 0h-3a2 2 0 01-2-2V3m0 18v-3a2 2 0 012-2h3M3 16h3a2 2 0 012 2v3"/></svg>';
      var fsBackdrop = null;
      var fsPlaceholder = null;
      var fsChatWrap = null;
      var fsChatParent = null;
      var savedScrollY = 0;

      function setFull(on) {
        var isOn = editorBox.classList.contains('is-fullscreen');
        if (!!on === isOn) return;
        if (on) {
          savedScrollY = window.scrollY || window.pageYOffset || 0;
          // 移出含 backdrop-filter/transform 的卡片容器，挂载到 body 顶层以实现真正视口全屏
          fsPlaceholder = document.createElement('div');
          fsPlaceholder.className = 'editor-fs-placeholder';
          fsPlaceholder.style.height = editorBox.offsetHeight + 'px';
          if (editorBox.parentNode) {
            editorBox.parentNode.insertBefore(fsPlaceholder, editorBox);
          }
          fsBackdrop = document.createElement('div');
          fsBackdrop.className = 'editor-fs-backdrop';
          fsBackdrop.onclick = function () { setFull(false); };
          document.body.appendChild(fsBackdrop);
          document.body.appendChild(editorBox);

          fsChatWrap = view.querySelector('.chat-wrap');
          if (fsChatWrap && fsChatWrap.parentNode) {
            fsChatParent = fsChatWrap.parentNode;
            document.body.appendChild(fsChatWrap);
          }

          editorBox.classList.add('is-fullscreen');
          document.documentElement.classList.add('editor-is-fullscreen');
          document.body.classList.add('editor-is-fullscreen');
          fullBtn.innerHTML = exitFullSVG + '<span>退出全屏</span>';
          fullBtn.title = '退出全屏（Esc）';
          fullBtn.setAttribute('aria-label', '退出全屏编辑');
          activeFullscreenCleanup = function () { setFull(false); };
          sync();
          window.dispatchEvent(new Event('resize'));
          try { ta.focus({ preventScroll: true }); } catch (e) { ta.focus(); }
        } else {
          activeFullscreenCleanup = null;
          editorBox.classList.remove('is-fullscreen');
          document.documentElement.classList.remove('editor-is-fullscreen');
          document.body.classList.remove('editor-is-fullscreen');
          if (fsBackdrop && fsBackdrop.parentNode) fsBackdrop.parentNode.removeChild(fsBackdrop);
          fsBackdrop = null;
          if (fsPlaceholder && fsPlaceholder.parentNode) {
            fsPlaceholder.parentNode.insertBefore(editorBox, fsPlaceholder);
            fsPlaceholder.parentNode.removeChild(fsPlaceholder);
          } else if (editorBox.parentNode === document.body) {
            document.body.removeChild(editorBox);
          }
          fsPlaceholder = null;

          if (fsChatWrap) {
            if (fsChatParent && document.body.contains(fsChatParent)) {
              fsChatParent.appendChild(fsChatWrap);
            } else if (fsChatWrap.parentNode === document.body) {
              document.body.removeChild(fsChatWrap);
            }
            fsChatWrap = null;
            fsChatParent = null;
          }

          fullBtn.innerHTML = enterFullSVG;
          fullBtn.title = '全屏沉浸编码（Esc 退出）';
          fullBtn.setAttribute('aria-label', '全屏编辑');
          sync();
          window.scrollTo({ top: savedScrollY, behavior: 'auto' });
          window.dispatchEvent(new Event('resize'));
        }
      }
      fullBtn.onclick = function () {
        setFull(!editorBox.classList.contains('is-fullscreen'));
      };
      function onFullEsc(e) {
        if (e.key === 'Escape' && editorBox.classList.contains('is-fullscreen')) {
          var openChat = document.getElementById('chat-panel');
          if ((openChat && !openChat.hidden) || document.querySelector('.modal-mask, .spot-mask')) return;
          setFull(false);
        }
      }
      document.addEventListener('keydown', onFullEsc);
      window.addEventListener('hashchange', function cleanFull() {
        if (editorBox.classList.contains('is-fullscreen')) setFull(false);
        document.removeEventListener('keydown', onFullEsc);
        window.removeEventListener('hashchange', cleanFull);
      });
    }

    return sync;
  }

  function emptyResultHTML() {
    return '<div class="card"><div class="card-head"><h3>评分结果</h3></div>'
      + '<div class="card-body"><div class="empty"><div class="ic">分</div>'
      + '<h4>等待提交</h4><p>提交代码后自动展示环形评分、扣分明细与输出对比</p></div></div></div>';
  }

  function resultPanelHTML(sub, a) {
    var j = sub.judge || { items: [], expected: a.expectedOutput, actual: '' };
    var pass = sub.score >= sub.max;
    var jItems = Array.isArray(j.items) ? j.items : [];
    var hasPatternPass = jItems.some(function (it) { return it.id === 'pattern'; });
    var hasUndetermined = jItems.some(function (it) { return it.id === 'undetermined'; });
    var summaryMsg = !pass
      ? '已定位字符级差异与扣分项，可点右侧「问助教」针对性复盘。'
      : hasPatternPass
        ? '判分通过：输出按格式串与标准答案匹配，表现优秀。'
        : hasUndetermined
          ? '判分通过：输出由表达式动态生成，未检测到语法扣分。'
          : '输出与标准答案完全一致，表现优秀。';
    return '<div class="card"><div class="card-head"><h3>评分结果</h3>'
      + '<span class="sub mono">' + (j.durationMs ? '耗时 ' + j.durationMs + ' ms' : '') + '</span></div>'
      + '<div class="card-body">'
      + '  <div class="row" style="gap:20px;margin-bottom:20px">'
      + scoreGaugeSVG(sub.score, sub.max)
      + '    <div>'
      + '      <div style="margin-bottom:8px">' + (pass ? '<span class="badge ok dot">全部通过</span>' : '<span class="badge bad dot">存在扣分</span>') + '</div>'
      + '      <div style="font-size:15px;color:var(--text-2);line-height:1.6">'
      + summaryMsg + '</div>'
      + '    </div>'
      + '  </div>'
      + renderJudgeDetail(j, { allowAsk: true })
      + '</div></div>';
  }

  /* -------------------------------------------------- 分数查询 */
  function pageScores(view, user) {
    var subs = Store.listSubmissions({ studentId: user.id });
    var filter = 'all';

    function renderList() {
      var list = subs.filter(function (s) {
        if (filter === 'all') return true;
        var a = Store.getAssignment(s.assignmentId);
        return a && a.type === filter;
      });

      var rows = list.map(function (s) {
        var a = Store.getAssignment(s.assignmentId) || { title: '（题目已删除）', type: 'homework' };
        var j = s.judge || {};
        var firstDeduct = (j.items || []).filter(function (i) { return i.deduction < 0; })[0];
        return '<tr>'
          + '<td><div class="cell-strong">' + esc(a.title) + '</div>'
          + '<div class="cell-sub">' + (a.type === 'exam' ? '考试' : '作业') + ' · ' + langName(s.language) + '</div></td>'
          + '<td>' + fmtTime(s.submittedAt) + '</td>'
          + '<td><span class="mono" style="font-weight:700;color:' + (s.score >= s.max ? 'var(--ok)' : 'var(--ink)') + '">' + s.score + '</span>'
          + '<span class="muted"> / ' + s.max + '</span></td>'
          + '<td>' + (firstDeduct ? '<span class="badge bad">' + esc(firstDeduct.label) + '</span>'
                  : '<span class="badge ok dot">无扣分</span>') + '</td>'
          + '<td><div class="td-actions"><button class="btn btn-ghost btn-sm" data-detail="' + s.id + '">查看详情</button></div></td>'
          + '</tr>';
      }).join('');

      view.querySelector('#score-list').innerHTML = list.length
        ? '<div class="table-wrap"><table class="tb"><thead><tr><th>题目</th><th>提交时间</th><th>得分</th><th>主要扣分</th><th style="text-align:right">操作</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
        : '<div class="empty"><div class="ic">分</div><h4>暂无成绩</h4><p>完成作业或考试后，成绩会显示在这里</p></div>';

      view.querySelectorAll('[data-detail]').forEach(function (btn) {
        btn.onclick = function () { showScoreDetail(btn.dataset.detail); };
      });
    }

    var total = subs.length;
    var avg = total ? Math.round(subs.reduce(function (n, s) { return n + s.score; }, 0) / total) : 0;
    var full = subs.filter(function (s) { return s.score >= s.max; }).length;

    function scoreTrendCardHTML(allSubs) {
      if (!allSubs.length) return '';
      var ordered = allSubs.slice().sort(function (a, b) { return a.submittedAt - b.submittedAt; });
      var W = 540, H = 164, padL = 36, padR = 26, padT = 22, padB = 34;
      var plotW = W - padL - padR;
      var plotH = H - padT - padB;
      svgUid++;
      var gradId = 'trendArea' + svgUid;

      var pts = ordered.map(function (s, idx) {
        var x = ordered.length === 1 ? (padL + plotW * 0.5) : (padL + plotW * idx / (ordered.length - 1));
        var maxVal = Math.max(1, Number(s.max || 100));
        var pct = Math.max(0, Math.min(1, (s.score || 0) / maxVal));
        var y = padT + plotH * (1 - pct);
        var a = Store.getAssignment(s.assignmentId);
        var title = a ? a.title : '题目';
        var shortLabel = title.length > 7 ? (title.slice(0, 6) + '…') : title;
        return { x: x, y: y, score: s.score, max: maxVal, pct: pct, title: title, shortLabel: shortLabel, pass: s.score >= maxVal };
      });

      var gridLines = [0, 50, 100].map(function (v) {
        var gy = (padT + plotH * (1 - v / 100)).toFixed(1);
        return '<line x1="' + padL + '" y1="' + gy + '" x2="' + (W - padR) + '" y2="' + gy + '" stroke="rgba(15,23,42,0.08)" stroke-dasharray="3 4"/>'
          + '<text x="' + (padL - 8) + '" y="' + (Number(gy) + 4) + '" text-anchor="end">' + v + '%</text>';
      }).join('');

      var polyLine = pts.map(function (p) { return p.x.toFixed(1) + ',' + p.y.toFixed(1); }).join(' ');
      var areaPts = pts.length > 1
        ? (pts[0].x.toFixed(1) + ',' + (padT + plotH) + ' ' + polyLine + ' ' + pts[pts.length - 1].x.toFixed(1) + ',' + (padT + plotH))
        : '';

      var dots = pts.map(function (p) {
        var col = p.pass ? '#15803D' : '#0071E3';
        var valLabel = p.max === 100 ? String(p.score) : (p.score + '/' + p.max);
        return '<g><circle class="trend-dot" cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="5" fill="#fff" stroke="' + col + '" stroke-width="2.5">'
          + '<title>' + esc(p.title + '：' + p.score + ' / ' + p.max + ' 分') + '</title></circle>'
          + '<text class="trend-val" x="' + p.x.toFixed(1) + '" y="' + (p.y - 10).toFixed(1) + '" text-anchor="middle">' + esc(valLabel) + '</text>'
          + '<text x="' + p.x.toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(p.shortLabel) + '</text></g>';
      }).join('');

      // 统计高频扣分原因
      var reasonMap = {};
      allSubs.forEach(function (s) {
        ((s.judge && s.judge.items) || []).forEach(function (it) {
          if (it.deduction < 0) reasonMap[it.label] = (reasonMap[it.label] || 0) + 1;
        });
      });
      var topReason = '暂无扣分，保持优秀';
      var topCnt = 0;
      Object.keys(reasonMap).forEach(function (k) {
        if (reasonMap[k] > topCnt) { topCnt = reasonMap[k]; topReason = k + '（' + topCnt + ' 次）'; }
      });
      var bestSub = ordered.reduce(function (best, s) {
        var bMax = Math.max(1, Number(best.max || 100));
        var sMax = Math.max(1, Number(s.max || 100));
        var bRatio = (best.score || 0) / bMax;
        var sRatio = (s.score || 0) / sMax;
        if (sRatio > bRatio || (sRatio === bRatio && (s.score || 0) > (best.score || 0))) return s;
        return best;
      }, ordered[0]);
      var latest = ordered[ordered.length - 1];

      return '<div class="card" style="margin-bottom:22px"><div class="card-head"><h3>得分趋势与扣分归因</h3>'
        + '<span class="sub">按提交时间排列 · 共 ' + ordered.length + ' 次记录</span></div>'
        + '<div class="card-body"><div class="trend-grid">'
        + '  <svg class="trend-svg" viewBox="0 0 ' + W + ' ' + H + '">'
        + '    <defs><linearGradient id="' + gradId + '" x1="0" y1="0" x2="0" y2="1">'
        + '      <stop offset="0%" stop-color="#0071E3" stop-opacity="0.22"/><stop offset="100%" stop-color="#0071E3" stop-opacity="0.01"/>'
        + '    </linearGradient></defs>'
        + gridLines
        + (areaPts ? '<polygon points="' + areaPts + '" fill="url(#' + gradId + ')"/>' : '')
        + (pts.length > 1 ? '<polyline points="' + polyLine + '" fill="none" stroke="#0071E3" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>' : '')
        + dots
        + '  </svg>'
        + '  <div class="trend-summary">'
        + '    <div class="trend-pill"><small>历史最高得分</small><strong class="mono">' + bestSub.score + ' / ' + (bestSub.max || 100) + '</strong></div>'
        + '    <div class="trend-pill"><small>最近一次提交</small><strong class="mono">' + latest.score + ' / ' + (latest.max || 100) + ' 分</strong></div>'
        + '    <div class="trend-pill"><small>高频扣分归因</small><strong>' + esc(topReason) + '</strong></div>'
        + '  </div>'
        + '</div></div></div>';
    }

    view.innerHTML = ''
      + pageHeadHTML('学生空间 · 成绩汇总', '分数查询', '查看每次提交的得分、趋势变化、扣分明细与字符级输出对比')
      + '<div class="stats">'
      + statCardHTML('提交次数', total + '<small>次</small>', 'file', false)
      + statCardHTML('平均得分', (total ? avg : '—'), 'chart', false)
      + statCardHTML('满分次数', full + '<small>次</small>', 'star', false)
      + statCardHTML('自动判分', '100<small>%</small>', 'bolt', true)
      + '</div>'
      + scoreTrendCardHTML(subs)
      + '<div class="chips">'
      + '  <button class="chip active" data-f="all">全部</button>'
      + '  <button class="chip" data-f="homework">作业</button>'
      + '  <button class="chip" data-f="exam">考试</button>'
      + '</div>'
      + '<div class="card"><div class="card-body tight" id="score-list"></div></div>';

    view.querySelectorAll('.chip').forEach(function (c) {
      c.onclick = function () {
        filter = c.dataset.f;
        view.querySelectorAll('.chip').forEach(function (x) { x.classList.toggle('active', x === c); });
        renderList();
      };
    });
    renderList();
  }

  function showScoreDetail(subId) {
    var s = Store.getSubmission(subId);
    if (!s) return;
    var a = Store.getAssignment(s.assignmentId);
    var j = s.judge || { items: [], expected: a ? a.expectedOutput : '', actual: '' };
    openModal({
      title: '成绩详情 · ' + s.score + ' / ' + s.max + ' 分',
      wide: true,
      body: ''
        + '<div class="row wrap" style="margin-bottom:14px;gap:8px">'
        + '<span class="badge info">' + esc(a ? a.title : '') + '</span>'
        + '<span class="tag-lang">' + langName(s.language) + '</span>'
        + '<span class="badge">' + fmtTime(s.submittedAt) + '</span>'
        + '<span class="badge">用时 ' + fmtDuration(s.elapsed) + '</span>'
        + '</div>'
        + '<pre style="margin:0 0 18px;background:#0F172A;color:#E2E8F0;padding:16px 18px;border-radius:14px;font-family:var(--mono);font-size:13.5px;line-height:1.75;white-space:pre-wrap;max-height:260px;overflow:auto">' + esc(s.code) + '</pre>'
        + renderJudgeDetail(j),
      footer: '<button class="btn btn-ghost" data-x>关闭</button>'
    });
  }

  /* ================================================================
     学习过程：学生轨迹（含 SVG 雷达图） / 教师学情（含 SVG 雷达图）
     ================================================================ */
  var EVENT_META = {
    submit: { label: '提交作品', color: 'var(--primary)' },
    rework: { label: '重新修改', color: 'var(--warn)' },
    chat: { label: '向智能助教提问', color: '#8B5CF6' },
    view: { label: '查看反馈', color: 'var(--muted)' }
  };

  function abilitiesHTML(list, baselineList) {
    var hasBase = !!(baselineList && baselineList.length === list.length);
    return '<div class="ability-list">' + list.map(function (a, i) {
      var lv = Store.abilityLevel(a.value);
      var deltaHTML = '';
      if (hasBase) {
        var diff = Math.round(a.value - Number(baselineList[i].value || 0));
        var dCls = diff > 0 ? 'pos' : diff < 0 ? 'neg' : 'flat';
        var dTxt = diff > 0 ? ('+' + diff) : diff < 0 ? String(diff) : '±0';
        deltaHTML = '<div class="ability-delta ' + dCls + '" title="较班级均值差值">' + dTxt + '</div>';
      }
      return '<div class="ability-row">'
        + '<div class="ability-label">' + esc(a.label) + '</div>'
        + '<div class="bar"><i style="width:' + a.value + '%"></i></div>'
        + '<div class="ability-val mono">' + a.value + '</div>'
        + deltaHTML
        + '<div class="ability-lv lv-' + lv + '">' + lv + '</div>'
        + '</div>';
    }).join('') + '</div>';
  }

  function timelineHTML(studentId, limit) {
    var items = [];

    Store.listSubmissions({ studentId: studentId }).forEach(function (s) {
      var a = Store.getAssignment(s.assignmentId) || { title: '题目' };
      items.push({
        at: s.submittedAt, type: 'submit',
        title: '提交《' + a.title + '》',
        desc: '得分 ' + s.score + ' / ' + s.max + '，用时 ' + fmtDuration(s.elapsed)
      });
    });

    Store.listChats({ studentId: studentId }).forEach(function (c) {
      if (c.role !== 'student') return;
      items.push({
        at: c.at, type: 'chat',
        title: '向智能助教提问',
        desc: c.text
      });
    });

    Store.listEvents({ studentId: studentId }).forEach(function (e) {
      if (e.type !== 'rework') return;
      items.push({ at: e.at, type: 'rework', title: '修改后重新提交', desc: '进入下一轮迭代' });
    });

    items.sort(function (a, b) { return b.at - a.at; });
    if (limit) items = items.slice(0, limit);

    if (!items.length) {
      return '<div class="empty"><div class="ic">路</div><h4>还没有学习记录</h4><p>提交作业或向助教提问后，这里会形成学习轨迹</p></div>';
    }

    return '<div class="timeline">' + items.map(function (it) {
      var m = EVENT_META[it.type] || EVENT_META.submit;
      return '<div class="tl-item">'
        + '<span class="tl-dot" style="background:' + m.color + '"></span>'
        + '<div class="tl-body"><div class="tl-head"><b>' + esc(it.title) + '</b>'
        + '<span class="tl-time">' + fmtTime(it.at) + '</span></div>'
        + '<div class="tl-desc">' + esc(it.desc) + '</div></div>'
        + '</div>';
    }).join('') + '</div>';
  }

  function activityHeatmapHTML(studentId) {
    var byDay = {};
    function dateKey(ts) {
      var d = new Date(ts);
      return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    }
    function bump(ts, kind) {
      if (!ts) return;
      var k = dateKey(ts);
      if (!byDay[k]) byDay[k] = { total: 0, sub: 0, chat: 0, evt: 0 };
      byDay[k].total++;
      if (kind === 'sub') byDay[k].sub++;
      else if (kind === 'chat') byDay[k].chat++;
      else byDay[k].evt++;
    }
    Store.listSubmissions({ studentId: studentId }).forEach(function (s) { bump(s.submittedAt, 'sub'); });
    Store.listChats({ studentId: studentId }).forEach(function (c) { if (c.role === 'student') bump(c.at, 'chat'); });
    Store.listEvents({ studentId: studentId }).forEach(function (e) { bump(e.at, 'evt'); });

    var today = new Date();
    today.setHours(0, 0, 0, 0);
    var todayDow = (today.getDay() + 6) % 7; // 0 = 周一 .. 6 = 周日
    var weeks = 52;
    var endWeekStart = new Date(today.getTime() - todayDow * 86400000);
    var start = new Date(endWeekStart.getTime() - (weeks - 1) * 7 * 86400000);
    var activeDays = 0, totalActs = 0;
    var colsHTML = '';
    var monthsHTML = '';
    var lastMonth = -1, lastLabelW = -4;
    for (var w = 0; w < weeks; w++) {
      var weekDate = new Date(start.getTime() + w * 7 * 86400000);
      var mNum = weekDate.getMonth() + 1;
      if (mNum !== lastMonth && (w - lastLabelW >= 3) && (w <= weeks - 2)) {
        var span = Math.min(3, weeks - w);
        monthsHTML += '<span style="grid-column:' + (w + 1) + ' / span ' + span + '">' + mNum + '月</span>';
        lastMonth = mNum;
        lastLabelW = w;
      }
      var cells = '';
      for (var d = 0; d < 7; d++) {
        var cur = new Date(start.getTime() + (w * 7 + d) * 86400000);
        if (cur.getTime() > today.getTime()) {
          cells += '<span class="hm-cell" style="opacity:.25;pointer-events:none" aria-hidden="true"></span>';
          continue;
        }
        var key = cur.getFullYear() + '-' + pad(cur.getMonth() + 1) + '-' + pad(cur.getDate());
        var info = byDay[key] || { total: 0, sub: 0, chat: 0, evt: 0 };
        if (info.total > 0) { activeDays++; totalActs += info.total; }
        var lv = info.total === 0 ? 0 : info.total === 1 ? 1 : info.total === 2 ? 2 : info.total <= 4 ? 3 : 4;
        var tip = key + ' · ' + (info.total
          ? (info.total + ' 次过程活动（提交 ' + info.sub + ' / 提问 ' + info.chat + ' / 其他 ' + info.evt + '）')
          : '无过程记录');
        cells += '<span class="hm-cell hm-lv-' + lv + '" data-hm-tip="' + esc(tip) + '" title="' + esc(tip) + '"></span>';
      }
      colsHTML += '<div class="hm-col">' + cells + '</div>';
    }

    return '<div class="card"><div class="card-head"><h3>近一年过程学习活跃热力图</h3>'
      + '<span class="heatmap-readout" id="hm-readout">悬停方块查看当日明细</span></div>'
      + '<div class="card-body"><div class="heatmap-wrap">'
      + '  <div class="heatmap-top"><div class="heatmap-stats">'
      + '    <span>近一年活跃天数<strong>' + activeDays + ' 天</strong></span>'
      + '    <span>累计采集过程事件<strong>' + totalActs + ' 次</strong></span>'
      + '  </div></div>'
      + '  <div class="heatmap-scroll"><div class="heatmap-board">'
      + '    <div aria-hidden="true"></div>'
      + '    <div class="hm-months">' + monthsHTML + '</div>'
      + '    <div class="hm-weekdays"><span>一</span><span></span><span>三</span><span></span><span>五</span><span></span><span>日</span></div>'
      + '    <div class="hm-cols">' + colsHTML + '</div>'
      + '  </div></div>'
      + '  <div class="heatmap-foot"><span>每格代表一天（共 52 周），综合统计代码提交、助教提问与编辑迭代记录</span>'
      + '    <span class="heatmap-legend">少 <i class="hm-lv-0" style="background:rgba(15,23,42,.06)"></i><i class="hm-lv-1"></i><i class="hm-lv-2"></i><i class="hm-lv-3"></i><i class="hm-lv-4"></i> 多</span>'
      + '  </div>'
      + '</div></div></div>';
  }

  function pageTrack(view, user) {
    var subs = Store.listSubmissions({ studentId: user.id });
    var chats = Store.listChats({ studentId: user.id }).filter(function (c) { return c.role === 'student'; });
    var abs = Store.abilities(user.id);
    var avg = subs.length ? Math.round(subs.reduce(function (n, s) { return n + s.score; }, 0) / subs.length) : 0;
    var level = Store.abilityLevel(Math.round(abs.reduce(function (n, a) { return n + a.value; }, 0) / abs.length));

    view.innerHTML = ''
      + pageHeadHTML('过程成长档案 · ' + (user.className || '信息学部'), '学习轨迹', '记录提交、迭代与提问，实时生成五维能力画像')
      + '<div class="stats">'
      + statCardHTML('提交次数', subs.length + '<small>次</small>', 'file', false)
      + statCardHTML('提问次数', chats.length + '<small>次</small>', 'route', false)
      + statCardHTML('平均得分', (subs.length ? avg : '—'), 'star', false)
      + statCardHTML('综合能力档位', (subs.length || chats.length ? level : '—'), 'bolt', true)
      + '</div>'
      + activityHeatmapHTML(user.id)
      + '<div class="work-grid">'
      + '  <div class="card"><div class="card-head"><h3>学习时间线</h3></div>'
      + '    <div class="card-body">' + timelineHTML(user.id, 20) + '</div></div>'
      + '  <div class="card"><div class="card-head"><h3>五维能力画像</h3></div>'
      + '    <div class="card-body">'
      + radarSVG(abs, false)
      + '      <div style="margin-top:20px">' + abilitiesHTML(abs) + '</div>'
      + '    </div></div>'
      + '</div>'
      + '<div class="card"><div class="card-head"><h3>最近提问</h3></div>'
      + '  <div class="card-body">' + (chats.length
            ? Store.listChats({ studentId: user.id }).slice(-6).map(function (c) {
                return '<div class="qa ' + (c.role === 'assistant' ? 'assistant' : '') + '">'
                  + '<div class="qa-role">' + (c.role === 'assistant' ? '智能助教' : '我') + '</div>'
                  + '<div class="qa-text">' + esc(c.text) + '</div></div>';
              }).join('')
            : '<div class="muted">还没有提问记录</div>') + '</div></div>';

    var hmReadout = view.querySelector('#hm-readout');
    var hmCols = view.querySelector('.hm-cols');
    if (hmReadout && hmCols) {
      hmCols.addEventListener('mouseover', function (e) {
        var cell = e.target.closest('.hm-cell[data-hm-tip]');
        if (cell) hmReadout.textContent = cell.dataset.hmTip || '';
      });
    }
  }

  function pageInsight(view, user) {
    var classes = Store.classes();
    var current = classes[0];
    var riskFilter = 'all';

    function renderBody() {
      var students = Store.classStudents(current);
      var enriched = students.map(function (s) {
        var subs = Store.listSubmissions({ studentId: s.id });
        var chats = Store.listChats({ studentId: s.id }).filter(function (c) { return c.role === 'student'; });
        var abs = Store.abilities(s.id);
        var avg = subs.length ? Math.round(subs.reduce(function (n, x) { return n + x.score; }, 0) / subs.length) : null;
        var lv = Store.abilityLevel(Math.round(abs.reduce(function (n, a) { return n + a.value; }, 0) / abs.length));
        var flags = [];
        if (!subs.length) flags.push({ key: 'unsubmitted', label: '未交作业', tone: 'bad' });
        else if (avg < 70) flags.push({ key: 'low', label: '均分偏低', tone: 'bad' });
        if (!chats.length) flags.push({ key: 'nochat', label: '零助教互动', tone: 'warn' });
        return { stu: s, subs: subs, chats: chats, abs: abs, avg: avg, lv: lv, flags: flags };
      });

      var tiers = [
        { label: '90–100', name: '优秀', cls: 'tier-a', count: 0 },
        { label: '75–89',  name: '良好', cls: 'tier-b', count: 0 },
        { label: '60–74',  name: '及格', cls: 'tier-c', count: 0 },
        { label: '<60',    name: '待提升', cls: 'tier-d', count: 0 }
      ];
      var scoredCnt = 0;
      var cntUnsub = 0, cntLow = 0, cntNoChat = 0;
      enriched.forEach(function (it) {
        if (it.avg !== null) {
          scoredCnt++;
          if (it.avg >= 90) tiers[0].count++;
          else if (it.avg >= 75) tiers[1].count++;
          else if (it.avg >= 60) tiers[2].count++;
          else tiers[3].count++;
        }
        if (!it.subs.length) cntUnsub++;
        else if (it.avg < 70) cntLow++;
        if (!it.chats.length) cntNoChat++;
      });

      var maxTier = Math.max(1, tiers.reduce(function (m, t) { return Math.max(m, t.count); }, 0));
      var distHTML = '<div class="dist-bars">' + tiers.map(function (t) {
        var hPct = t.count ? Math.max(14, Math.round(t.count / maxTier * 100)) : 6;
        var share = scoredCnt ? Math.round(t.count / scoredCnt * 100) + '%' : '0%';
        return '<div class="dist-col">'
          + '  <div class="dist-val">' + t.count + '人</div>'
          + '  <div class="dist-track"><div class="dist-fill ' + t.cls + '" data-target-h="' + hPct + '%" style="height:' + hPct + '%"></div></div>'
          + '  <div class="dist-lbl">' + t.name + '</div>'
          + '  <div class="dist-sub">' + t.label + ' · ' + share + '</div>'
          + '</div>';
      }).join('') + '</div>';

      var flaggedTop = enriched.filter(function (it) { return it.flags.length > 0; }).slice(0, 3);
      var riskListHTML = flaggedTop.length
        ? '<div class="risk-items">' + flaggedTop.map(function (it) {
            return '<div class="risk-item">'
              + '  <div><div class="cell-strong">' + esc(it.stu.name) + ' <span class="cell-sub mono" style="display:inline">' + esc(it.stu.no) + '</span></div>'
              + '  <div class="risk-tags">' + it.flags.map(function (f) {
                  return '<span class="risk-tag' + (f.tone === 'warn' ? ' warn' : '') + '">' + esc(f.label) + '</span>';
                }).join('') + '</div></div>'
              + '  <button type="button" class="btn btn-ghost btn-sm" data-stu="' + it.stu.id + '">对比画像</button>'
              + '</div>';
          }).join('') + '</div>'
        : '<div class="muted" style="padding:12px 0">本班暂未检测到学情预警学生，整体状态良好。</div>';

      var filtered = enriched.filter(function (it) {
        if (riskFilter === 'unsubmitted') return !it.subs.length;
        if (riskFilter === 'low') return it.subs.length > 0 && it.avg < 70;
        if (riskFilter === 'nochat') return !it.chats.length;
        return true;
      });
      var filterLabelMap = { all: '全部学生', unsubmitted: '仅看未交作业', low: '仅看低分预警（<70）', nochat: '仅看零助教互动' };

      var rows = filtered.map(function (it) {
        var s = it.stu;
        return '<tr>'
          + '<td><div class="cell-strong">' + esc(s.name) + '</div><div class="cell-sub mono">' + esc(s.no) + '</div></td>'
          + '<td class="mono">' + it.subs.length + '</td>'
          + '<td class="mono">' + it.chats.length + '</td>'
          + '<td class="mono">' + (it.avg !== null ? it.avg : '—') + '</td>'
          + '<td><span class="budget lv-' + it.lv + '">' + (it.subs.length || it.chats.length ? it.lv : '—') + '</span></td>'
          + '<td><div class="td-actions"><button class="btn btn-ghost btn-sm" data-stu="' + s.id + '">班均对比轨迹</button></div></td>'
          + '</tr>';
      }).join('');

      var dims = ['问题定义', '方案设计', '实现与调试', '实验与验证', '表达与反思'];
      var sums = [0, 0, 0, 0, 0], cnt = 0;
      students.forEach(function (s) {
        var a = Store.abilities(s.id);
        if (!Store.listSubmissions({ studentId: s.id }).length) return;
        a.forEach(function (x, i) { sums[i] += x.value; });
        cnt++;
      });
      var avgDims = dims.map(function (d, i) {
        return { label: d, value: cnt ? Math.round(sums[i] / cnt) : 0 };
      });

      var bodyEl = view.querySelector('#insight-body');
      bodyEl.innerHTML = ''
        + '<div class="insight-top-grid">'
        + '  <div class="card"><div class="card-head"><h3>班级成绩分段分布</h3>'
        + '    <span class="sub">' + scoredCnt + ' 人已出分</span></div>'
        + '    <div class="card-body">' + distHTML + '</div></div>'
        + '  <div class="card"><div class="card-head"><h3>学情风险预警看板</h3>'
        + '    <span class="sub">点击指标卡筛选下方名单</span></div>'
        + '    <div class="card-body">'
        + '      <div class="risk-summary-row">'
        + '        <button type="button" class="risk-kpi tone-bad' + (riskFilter === 'unsubmitted' ? ' is-active' : '') + '" data-rf="unsubmitted"><small>未交作业</small><strong>' + cntUnsub + '</strong></button>'
        + '        <button type="button" class="risk-kpi tone-bad' + (riskFilter === 'low' ? ' is-active' : '') + '" data-rf="low"><small>低分预警</small><strong>' + cntLow + '</strong></button>'
        + '        <button type="button" class="risk-kpi tone-warn' + (riskFilter === 'nochat' ? ' is-active' : '') + '" data-rf="nochat"><small>零助教互动</small><strong>' + cntNoChat + '</strong></button>'
        + '      </div>'
        + riskListHTML
        + '    </div></div>'
        + '</div>'
        + '<div class="card"><div class="card-head"><h3>班级五维能力画像</h3>'
        + '<span class="sub">' + esc(current) + ' · ' + cnt + ' 名学生有过程数据</span></div>'
        + '<div class="card-body"><div class="insight-visual-grid">'
        + radarSVG(avgDims, false)
        + abilitiesHTML(avgDims)
        + '</div></div></div>'
        + '<div class="card"><div class="card-head"><h3>学生过程数据</h3>'
        + '<div class="row" style="gap:8px"><span class="badge info">' + esc(filterLabelMap[riskFilter]) + '（' + filtered.length + '）</span>'
        + (riskFilter !== 'all' ? '<button type="button" class="btn btn-ghost btn-sm" id="reset-risk-filter">显示全部</button>' : '')
        + '</div></div>'
        + '<div class="card-body tight">' + (filtered.length
            ? '<div class="table-wrap"><table class="tb"><thead><tr><th>学生</th><th>提交</th><th>提问</th><th>平均分</th><th>能力档位</th><th style="text-align:right">操作</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
            : '<div class="empty"><h4>当前筛选条件下暂无学生</h4><p>点击「显示全部」可恢复完整班级名单</p></div>') + '</div></div>';

      bodyEl.querySelectorAll('[data-rf]').forEach(function (btn) {
        btn.onclick = function () {
          var next = btn.dataset.rf;
          riskFilter = (riskFilter === next) ? 'all' : next;
          renderBody();
        };
      });
      var resetRf = bodyEl.querySelector('#reset-risk-filter');
      if (resetRf) {
        resetRf.onclick = function () { riskFilter = 'all'; renderBody(); };
      }
      bodyEl.querySelectorAll('[data-stu]').forEach(function (btn) {
        btn.onclick = function () { openStudentTrackModal(btn.dataset.stu); };
      });

      refreshFX(bodyEl);
    }

    function exportAttainmentReport() {
      if (!printReportRoot) { window.print(); return; }
      var students = Store.classStudents(current);
      var dims = ['问题定义', '方案设计', '实现与调试', '实验与验证', '表达与反思'];
      var sums = [0, 0, 0, 0, 0], cnt = 0, totalSubs = 0, totalChats = 0, scoreSum = 0, scoreCnt = 0;
      var stuRows = students.map(function (s) {
        var subs = Store.listSubmissions({ studentId: s.id });
        var chats = Store.listChats({ studentId: s.id }).filter(function (c) { return c.role === 'student'; });
        var abs = Store.abilities(s.id);
        var avg = subs.length ? Math.round(subs.reduce(function (n, x) { return n + x.score; }, 0) / subs.length) : 0;
        var lv = Store.abilityLevel(Math.round(abs.reduce(function (n, a) { return n + a.value; }, 0) / abs.length));
        totalSubs += subs.length;
        totalChats += chats.length;
        if (subs.length) {
          abs.forEach(function (x, i) { sums[i] += x.value; });
          cnt++;
          scoreSum += avg;
          scoreCnt++;
        }
        return '<tr><td>' + esc(s.name) + '</td><td>' + esc(s.no || '—') + '</td><td>' + subs.length + '</td>'
          + '<td>' + chats.length + '</td><td>' + (subs.length ? avg + ' 分' : '—') + '</td><td>' + (subs.length || chats.length ? lv : '—') + '</td></tr>';
      }).join('');

      var avgDims = dims.map(function (d, i) {
        return { label: d, value: cnt ? Math.round(sums[i] / cnt) : 0 };
      });
      var weakest = avgDims.slice().sort(function (a, b) { return a.value - b.value; })[0];
      var classAvg = scoreCnt ? Math.round(scoreSum / scoreCnt) : 0;
      var diagText = cnt
        ? ('本班共有 ' + students.length + ' 名学生，其中 ' + cnt + ' 人已形成过程评价样本，平均得分 ' + classAvg + ' 分。五维能力中相对薄弱项为「' + weakest.label + '」（' + weakest.value + ' 分），建议在下一次实验课针对该维度增加分步引导与边界样例训练。')
        : '该班级尚未产生过程评价样本，请先发布编程作业并收集学生提交数据。';

      printReportRoot.innerHTML = ''
        + '<div class="pr-head">'
        + '  <div class="pr-brand"><div class="pr-logo">' + brandLogoSVG() + '</div><div><h1>码尺 CodeRubric · 班级课程达成度分析报告</h1><p>北京城市学院信息学部 · 实践类课程过程评价平台</p></div></div>'
        + '  <div class="pr-meta"><div>班级：' + esc(current) + '</div><div>导出教师：' + esc(user.name) + '</div><div>生成时间：' + fmtTime(Date.now()) + '</div></div>'
        + '</div>'
        + '<div class="pr-kpi">'
        + '  <div class="pr-kpi-box"><small>班级学生数</small><strong>' + students.length + ' 人</strong></div>'
        + '  <div class="pr-kpi-box"><small>累计代码提交</small><strong>' + totalSubs + ' 份</strong></div>'
        + '  <div class="pr-kpi-box"><small>累计助教提问</small><strong>' + totalChats + ' 次</strong></div>'
        + '  <div class="pr-kpi-box"><small>班级平均得分</small><strong>' + (scoreCnt ? classAvg + ' 分' : '—') + '</strong></div>'
        + '</div>'
        + '<div class="pr-sec-title">一、班级五维能力达成度画像</div>'
        + '<div class="pr-two">' + radarSVG(avgDims, true) + abilitiesHTML(avgDims) + '</div>'
        + '<div class="pr-diag"><strong>教学诊断建议：</strong>' + esc(diagText) + '</div>'
        + '<div class="pr-sec-title">二、学生过程评价明细</div>'
        + '<table class="pr-tb"><thead><tr><th>姓名</th><th>学号</th><th>提交次数</th><th>提问次数</th><th>平均分</th><th>综合档位</th></tr></thead>'
        + '<tbody>' + (stuRows || '<tr><td colspan="6">暂无学生记录</td></tr>') + '</tbody></table>'
        + '<div class="pr-foot"><span>码尺 CodeRubric 自动生成</span><span>支持浏览器打印或「另存为 PDF」归档</span></div>';

      document.body.classList.add('is-printing-report');
      setTimeout(function () {
        window.print();
        setTimeout(clearPrintReport, 260);
      }, 60);
    }

    var classDD = dropdownHTML({
      id: 'insight-class-dd',
      align: 'right',
      triggerHTML: esc(current || '选择班级'),
      items: classes.map(function (c) {
        return { value: c, label: c, selected: c === current };
      })
    });
    var printSVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>';
    var headActions = classDD
      + '<button class="btn btn-ghost" id="print-report" type="button">' + printSVG + '<span>导出达成度报告</span></button>';

    view.innerHTML = ''
      + pageHeadHTML('教师工作台 · 过程洞察', '学情分析', '以过程数据可视化呈现班级与个人五维能力成长，支持一键导出达成度报告', headActions)
      + '<div id="insight-body"></div>';

    view.querySelector('#print-report').onclick = exportAttainmentReport;

    bindDropdown(view, 'insight-class-dd', function (val, btn, dd) {
      current = val;
      riskFilter = 'all';
      var lbl = dd.querySelector('[data-dd-label]');
      if (lbl) lbl.textContent = val;
      dd.querySelectorAll('.dropdown-item').forEach(function (it) {
        var sel = it.dataset.ddVal === val;
        it.classList.toggle('is-selected', sel);
        var ck = it.querySelector('.check');
        if (sel && !ck) it.insertAdjacentHTML('beforeend', '<span class="check">&#10003;</span>');
        else if (!sel && ck) ck.remove();
      });
      renderBody();
    });

    renderBody();
  }

  /* ================================================================
     AI 助教（学生端浮窗）
     ================================================================ */
  var CHAT_REPLIES = [
    '先把题目要求拆成「输入 / 处理 / 输出」三步，再检查每一步是否覆盖边界情况。',
    '可以先写一个最小可运行版本，跑通后再补边界处理；每次迭代都会记入学习过程。',
    '报错信息通常在最后一行，先定位具体行号，再判断是语法问题还是逻辑问题。',
    '如果不确定某个写法是否等价，可以先用小数据手算一遍，再和程序输出对照。',
    '这个问题属于「方案设计」维度：试着比较两种思路的复杂度与可读性。'
  ];

  function buildChatReply(text, assignment) {
    var lang = langName(assignment && assignment.language);
    if (text.indexOf('分号') !== -1) {
      return '在 ' + lang + ' 中每条执行语句（赋值、return、printf/println 等）末尾必须以英文半角分号 `;` 结尾，请重点核对扣分提示标注的那一行及上一行末尾。';
    }
    if (text.indexOf('括号') !== -1 || text.indexOf('引号') !== -1) {
      return '括号或引号未闭合通常发生在多行嵌套或误输入了中文全角引号/括号。建议从报错行向上逐对检查 `{}`、`()` 和英文引号 `""`。';
    }
    if (text.indexOf('冒号') !== -1) {
      return 'Python 的 `if`、`elif`、`else`、`for`、`while`、`def` 行尾必须加英文冒号 `:`，且下一行统一缩进 4 个空格。';
    }
    if (text.indexOf('main') !== -1 || text.indexOf('入口') !== -1) {
      return lang + ' 程序需要完整的入口函数（如 C/C++ 的 `int main()` 或 Java 的 `public static void main(String[] args)`），请确认方法名和参数签名拼写无误。';
    }
    if (text.indexOf('死循环') !== -1) {
      return '检测到 `while(true)` / `while(1)` 循环缺少 `break;` 退出条件，请确认循环终止逻辑是否可达。';
    }
    if (text.indexOf('思路') !== -1 || text.indexOf('怎么写') !== -1) {
      return '建议按三步推进：1）对照题目确认 ' + lang + ' 的输入与精确输出格式；2）先写出最小可运行主干逻辑；3）再用样例核对结果与标点换行。';
    }
    if (text.indexOf('报错') !== -1 || text.indexOf('不一致') !== -1 || text.indexOf('输出') !== -1 || text.indexOf('格式') !== -1) {
      return '排查 ' + lang + ' 输出差异时可对照右侧标红字符重点看三处：1）大小写与中英文标点空格；2）末尾是否多了空行或缺少换行；3）变量初值与循环边界是否多算/漏算一次。';
    }
    if (text.indexOf('边界') !== -1 || text.indexOf('特殊') !== -1) {
      return '检查边界条件可以优先构造三类小样例：极小值/空输入、重复或全相等数据、以及临界最大值，手算预期输出再和程序结果逐行比对。';
    }
    return CHAT_REPLIES[Math.floor(Math.random() * CHAT_REPLIES.length)];
  }

  function mountChat(view, user, assignment) {
    var sparkleSVG = '<svg class="chat-trigger-ic" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
      + '<path d="M12 3l1.7 4.3L18 9l-4.3 1.7L12 15l-1.7-4.3L6 9l4.3-1.7L12 3z"/>'
      + '<path d="M19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2z"/>'
      + '</svg>';

    var editorRight = view.querySelector('.editor-bar .right');
    var trigger = document.createElement('button');
    trigger.className = 'chat-trigger magnetic';
    trigger.id = 'chat-fab';
    trigger.type = 'button';
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-controls', 'chat-panel');
    trigger.innerHTML = sparkleSVG + '<span>AI 助教</span><span class="chat-trigger-count" id="chat-count" hidden></span>';

    if (editorRight) {
      editorRight.appendChild(trigger);
    }

    var wrap = document.createElement('div');
    wrap.className = 'chat-wrap';
    wrap.innerHTML = ''
      + '<div class="chat-panel" id="chat-panel" hidden>'
      + '  <div class="chat-head">'
      + '    <div class="chat-head-ic">' + sparkleSVG + '</div>'
      + '    <div class="chat-head-meta"><b>智能助教</b><span>提问自动计入学习过程</span></div>'
      + '    <div class="x" id="chat-close" title="关闭">&times;</div>'
      + '  </div>'
      + '  <div class="chat-body" id="chat-body"></div>'
      + '  <div class="chat-chips" id="chat-chips">'
      + '    <button class="chat-chip" type="button" data-q="这道题该怎么理清解题思路？">理清解题思路</button>'
      + '    <button class="chat-chip" type="button" data-q="我的代码输出和预期不一致，怎么排查报错原因？">排查报错原因</button>'
      + '    <button class="chat-chip" type="button" data-q="这道题需要重点检查哪些边界条件？">检查边界条件</button>'
      + '  </div>'
      + '  <div class="chat-input">'
      + '    <input class="input" id="chat-text" placeholder="描述你遇到的问题…">'
      + '    <button class="btn btn-primary btn-sm" id="chat-send" type="button">发送</button>'
      + '  </div>'
      + '</div>';
    view.appendChild(wrap);

    var panel = wrap.querySelector('#chat-panel');
    var body = wrap.querySelector('#chat-body');
    var input = wrap.querySelector('#chat-text');
    var countBadge = trigger.querySelector('#chat-count');
    var panelGlassAttached = false;
    var isOpen = false;

    function syncCount(msgs) {
      if (!countBadge) return;
      var qCnt = msgs.filter(function (m) { return m.role === 'student'; }).length;
      countBadge.textContent = String(qCnt);
      countBadge.hidden = qCnt <= 0;
    }

    function renderChat() {
      var msgs = Store.listChats({ studentId: user.id, assignmentId: assignment.id });
      syncCount(msgs);
      body.innerHTML = msgs.length
        ? msgs.map(function (m) {
            return '<div class="msg ' + (m.role === 'assistant' ? 'ai' : 'me') + '">' + esc(m.text) + '</div>';
          }).join('')
        : '<div class="chat-empty">卡壳了可以直接点下方快捷问题，或输入报错与思路疑问，我会引导你一步步定位问题。</div>';
      body.scrollTop = body.scrollHeight;
    }

    function positionPanel() {
      if (!isOpen) return;
      var pw = Math.min(382, window.innerWidth - 32);
      if (window.innerWidth >= 1060) {
        // 宽屏停靠在代码编辑器右侧（不遮挡代码与顶栏「AI 助教」按钮，也不与右下角回到顶部重叠）
        panel.style.top = 'auto';
        panel.style.bottom = '86px';
        panel.style.right = '28px';
        panel.style.height = Math.min(480, Math.max(340, window.innerHeight - 190)) + 'px';
        return;
      }
      var rect = trigger.getBoundingClientRect();
      var availBelow = window.innerHeight - rect.bottom - 26;
      var ph = Math.min(460, Math.max(300, availBelow));
      var right = Math.max(16, Math.min(window.innerWidth - pw - 16, window.innerWidth - rect.right));
      var top = rect.bottom + 10;
      if (top + ph > window.innerHeight - 16) {
        top = Math.max(92, window.innerHeight - ph - 16);
      }
      panel.style.bottom = 'auto';
      panel.style.top = Math.round(top) + 'px';
      panel.style.right = Math.round(right) + 'px';
      panel.style.height = Math.round(ph) + 'px';
    }

    function sendText(raw) {
      var text = (raw || '').trim();
      if (!text) return;
      Store.addChat({ text: text, role: 'student', assignmentId: assignment.id });
      Store.addEvent({ type: 'chat', assignmentId: assignment.id, payload: { q: text } });
      renderChat();
      setTimeout(function () {
        var reply = buildChatReply(text, assignment);
        Store.addChat({ text: reply, role: 'assistant', assignmentId: assignment.id });
        renderChat();
      }, 480);
    }

    function send() {
      var text = input.value.trim();
      if (!text) return;
      input.value = '';
      sendText(text);
    }

    function setOpen(open) {
      isOpen = !!open;
      panel.hidden = !isOpen;
      panel.style.display = isOpen ? 'flex' : 'none';
      trigger.classList.toggle('is-open', isOpen);
      trigger.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      if (isOpen) {
        renderChat();
        positionPanel();
        if (window.LiquidGlass && !panelGlassAttached) {
          panelGlassAttached = true;
          LiquidGlass.attach(panel, {
            radius: 22,
            refraction: 0.56,
            magnification: 1.03,
            thickness: 20,
            curvature: 1.8,
            blur: 10,
            opacity: 0.84,
            specular: 0.78,
            dispersion: 0.20,
            interactive: false
          });
        }
        setTimeout(function () { if (isOpen && input) input.focus(); }, 60);
      }
    }

    function onViewportChange() { positionPanel(); }
    function onKeyDown(e) { if (e.key === 'Escape' && isOpen) setOpen(false); }

    window.addEventListener('scroll', onViewportChange, { passive: true });
    window.addEventListener('resize', onViewportChange, { passive: true });
    document.addEventListener('keydown', onKeyDown);

    window.addEventListener('hashchange', function cleanupChat() {
      window.removeEventListener('scroll', onViewportChange);
      window.removeEventListener('resize', onViewportChange);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('hashchange', cleanupChat);
      if (window.LiquidGlass && panelGlassAttached) LiquidGlass.destroy(panel);
    });

    trigger.onclick = function () { setOpen(!isOpen); };
    wrap.querySelector('#chat-close').onclick = function (e) {
      e.stopPropagation();
      setOpen(false);
    };
    wrap.querySelector('#chat-chips').addEventListener('click', function (e) {
      var chip = e.target.closest('.chat-chip');
      if (!chip) return;
      sendText(chip.dataset.q);
    });
    wrap.querySelector('#chat-send').onclick = send;
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') send(); });

    syncCount(Store.listChats({ studentId: user.id, assignmentId: assignment.id }));

    return {
      openWithQuestion: function (q) {
        setOpen(true);
        if (q) sendText(q);
      }
    };
  }

  /* ================================================================
     管理员端
     ================================================================ */
  function routeAdmin(seg, view, user, path) {
    if (seg.length === 2 && seg[1] === 'users') return pageUsers(view, user);
    if (seg.length === 2 && seg[1] === 'perms') return pagePerms(view, user);
    if (seg.length === 2 && seg[1] === 'settings') return pageSettings(view, user);
    renderNotFound(path);
  }

  function pageUsers(view, user) {
    var keyword = '';
    var roleFilter = '';
    var roleLabels = { '': '全部角色', student: '学生', teacher: '教师', admin: '管理员' };

    function renderTable() {
      var list = Store.listUsers({ keyword: keyword, role: roleFilter });
      var rows = list.map(function (u) {
        var roleBadge = u.role === 'teacher' ? '<span class="badge info">教师</span>'
          : u.role === 'admin' ? '<span class="badge warn">管理员</span>'
          : '<span class="badge">学生</span>';
        return '<tr>'
          + '<td><div class="cell-strong">' + esc(u.name) + '</div><div class="cell-sub mono">' + esc(u.username) + '</div></td>'
          + '<td class="mono">' + esc(u.no || '—') + '</td>'
          + '<td>' + roleBadge + '</td>'
          + '<td>' + esc(u.role === 'student' ? (u.className || '—') : (u.title || '—')) + '</td>'
          + '<td>' + (u.status === 'active' ? '<span class="badge ok dot">正常</span>' : '<span class="badge bad dot">已停用</span>') + '</td>'
          + '<td><div class="td-actions">'
          + '<button class="btn btn-ghost btn-sm" data-edit="' + u.id + '">编辑</button>'
          + '<button class="btn btn-ghost btn-sm" data-toggle="' + u.id + '">' + (u.status === 'active' ? '停用' : '启用') + '</button>'
          + '<button class="btn btn-ghost btn-sm" data-reset="' + u.id + '">重置密码</button>'
          + (u.id === user.id ? '' : '<button class="btn btn-danger btn-sm" data-del="' + u.id + '">删除</button>')
          + '</div></td></tr>';
      }).join('');

      view.querySelector('#user-table').innerHTML = list.length
        ? '<div class="table-wrap"><table class="tb"><thead><tr><th>姓名 / 账号</th><th>学号 / 工号</th><th>角色</th><th>班级 / 单位</th><th>状态</th><th style="text-align:right">操作</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
        : '<div class="empty"><div class="ic">空</div><h4>没有匹配的账号</h4><p>请调整关键词或角色筛选</p></div>';

      bindRows();
    }

    function bindRows() {
      view.querySelectorAll('[data-edit]').forEach(function (b) {
        b.onclick = function () { editUser(Store.userById(b.dataset.edit)); };
      });
      view.querySelectorAll('[data-toggle]').forEach(function (b) {
        b.onclick = function () {
          var u = Store.userById(b.dataset.toggle);
          if (u.id === user.id) { toast('不能停用当前登录账号', 'err'); return; }
          Store.updateUser(u.id, { status: u.status === 'active' ? 'disabled' : 'active' });
          toast(u.status === 'active' ? '账号已启用' : '账号已停用', 'ok');
          renderTable();
        };
      });
      view.querySelectorAll('[data-reset]').forEach(function (b) {
        b.onclick = function () {
          var u = Store.userById(b.dataset.reset);
          confirmBox('将「' + u.name + '」的密码重置为 123456？', '重置').then(function (ok) {
            if (!ok) return;
            Store.updateUser(u.id, { password: '123456' });
            toast('密码已重置为 123456', 'ok');
          });
        };
      });
      view.querySelectorAll('[data-del]').forEach(function (b) {
        b.onclick = function () {
          var u = Store.userById(b.dataset.del);
          confirmBox('删除账号「' + u.name + '（' + u.username + '）」？其提交记录会一并删除。', '删除').then(function (ok) {
            if (!ok) return;
            var r = Store.deleteUser(u.id);
            toast(r.ok ? '账号已删除' : r.msg, r.ok ? 'ok' : 'err');
            renderTable();
          });
        };
      });
    }

    function editUser(u) {
      var isNew = !u;
      u = u || { role: 'student', status: 'active' };
      var m = openModal({
        title: isNew ? '新增账号' : '编辑账号',
        body: ''
          + '<div class="form-grid">'
          + '  <div class="field"><label>姓名 *</label><input class="input" name="name" value="' + esc(u.name || '') + '"></div>'
          + '  <div class="field"><label>登录账号 *</label><input class="input" name="username" value="' + esc(u.username || '') + '"></div>'
          + '  <div class="field"><label>角色 *</label><select class="select" name="role">'
          + '    <option value="student"' + (u.role === 'student' ? ' selected' : '') + '>学生</option>'
          + '    <option value="teacher"' + (u.role === 'teacher' ? ' selected' : '') + '>教师</option>'
          + '    <option value="admin"' + (u.role === 'admin' ? ' selected' : '') + '>管理员</option></select></div>'
          + '  <div class="field"><label>学号 / 工号</label><input class="input" name="no" value="' + esc(u.no || '') + '"></div>'
          + '  <div class="field"><label>班级（学生）</label><select class="select" name="className">'
          + '<option value="">（不设置）</option>'
          + Store.classes().map(function (c) { return '<option value="' + esc(c) + '"' + (u.className === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('')
          + '</select></div>'
          + '  <div class="field"><label>职称 / 单位（教师）</label><input class="input" name="title" value="' + esc(u.title || '') + '"></div>'
          + (isNew ? '  <div class="field full"><label>初始密码</label><input class="input" name="password" value="123456"></div>' : '')
          + '</div>',
        footer: '<button class="btn btn-ghost" data-x>取消</button><button class="btn btn-primary" id="save-user">保存</button>'
      });

      m.root.querySelector('#save-user').onclick = function () {
        var root = m.root;
        var data = {
          name: root.querySelector('[name=name]').value.trim(),
          username: root.querySelector('[name=username]').value.trim(),
          role: root.querySelector('[name=role]').value,
          no: root.querySelector('[name=no]').value.trim(),
          className: root.querySelector('[name=className]').value,
          title: root.querySelector('[name=title]').value.trim()
        };
        if (!data.name || !data.username) { toast('姓名与账号不能为空', 'err'); return; }
        var r;
        if (isNew) {
          data.password = root.querySelector('[name=password]').value || '123456';
          r = Store.addUser(data);
        } else {
          r = Store.updateUser(u.id, data);
        }
        if (!r.ok) { toast(r.msg, 'err'); return; }
        m.close();
        toast(isNew ? '账号已创建' : '账号已更新', 'ok');
        renderTable();
      };
    }

    var roleDD = dropdownHTML({
      id: 'role-filter-dd',
      triggerHTML: '全部角色',
      items: [
        { value: '', label: '全部角色', selected: true },
        { value: 'student', label: '学生' },
        { value: 'teacher', label: '教师' },
        { value: 'admin', label: '管理员' }
      ]
    });

    view.innerHTML = ''
      + pageHeadHTML('系统治理 · 成员目录', '用户管理', '统一管理教师与学生账号、角色及启用状态',
          '<button class="btn btn-primary" id="add-user">+ 新增账号</button>')
      + '<div class="card"><div class="card-head">'
      + '  <input class="input" id="kw" placeholder="搜索姓名 / 账号 / 学号" style="max-width:280px">'
      + roleDD
      + '  <span class="spacer"></span><span class="sub" id="count"></span>'
      + '</div><div class="card-body tight" id="user-table"></div></div>';

    view.querySelector('#add-user').onclick = function () { editUser(null); };
    view.querySelector('#kw').oninput = function () { keyword = this.value; renderTable(); };
    bindDropdown(view, 'role-filter-dd', function (val, btn, dd) {
      roleFilter = val;
      var lbl = dd.querySelector('[data-dd-label]');
      if (lbl) lbl.textContent = roleLabels[val] || '全部角色';
      dd.querySelectorAll('.dropdown-item').forEach(function (it) {
        var sel = it.dataset.ddVal === val;
        it.classList.toggle('is-selected', sel);
        var ck = it.querySelector('.check');
        if (sel && !ck) it.insertAdjacentHTML('beforeend', '<span class="check">&#10003;</span>');
        else if (!sel && ck) ck.remove();
      });
      renderTable();
    });

    renderTable();
    var c = Store.counts();
    view.querySelector('#count').textContent = '共 ' + c.users + ' 个账号（教师 ' + c.teachers + ' · 学生 ' + c.students + '）';
  }

  function pagePerms() {
    var view = app.querySelector('#view');
    var roles = ['teacher', 'student', 'admin'];

    var rows = [];
    ['t.homework.new', 't.exam.new', 't.homework.view', 't.exam.view', 't.insight'].forEach(function (id) {
      rows.push(permRow(id, roles));
    });
    rows.push('<tr><td colspan="4" style="background:rgba(255,255,255,.32);font-size:13.5px;font-weight:700;color:var(--text-2)">学生端</td></tr>');
    ['s.homework', 's.exam', 's.scores', 's.track'].forEach(function (id) { rows.push(permRow(id, roles)); });
    rows.push('<tr><td colspan="4" style="background:rgba(255,255,255,.32);font-size:13.5px;font-weight:700;color:var(--text-2)">管理员端</td></tr>');
    ['a.users', 'a.perms', 'a.settings'].forEach(function (id) { rows.push(permRow(id, roles)); });

    function permRow(id, roles) {
      return '<tr><td><div class="cell-strong">' + MODULE_LABEL[id] + '</div><div class="cell-sub mono">' + id + '</div></td>'
        + roles.map(function (r) {
            var checked = Store.can(r, id) ? ' checked' : '';
            var disabled = (r === 'admin' && id === 'a.perms') ? ' disabled' : '';
            return '<td style="text-align:center"><input type="checkbox" style="width:17px;height:17px;accent-color:var(--primary)" data-role="' + r + '" data-mod="' + id + '"' + checked + disabled + '></td>';
          }).join('')
        + '</tr>';
    }

    view.innerHTML = ''
      + pageHeadHTML('系统治理 · 访问控制', '权限管理', '按角色精细配置各功能模块的访问权限')
      + '<div class="note warn" style="margin-bottom:20px"><div><b>提示：</b>「权限管理」自身不允许取消，避免管理员失去访问权限。</div></div>'
      + '<div class="card"><div class="card-head"><h3>模块权限矩阵</h3><span class="sub">保存后立即生效</span></div>'
      + '<div class="card-body tight"><div class="table-wrap"><table class="tb"><thead><tr>'
      + '<th>功能模块</th><th style="text-align:center">教师</th><th style="text-align:center">学生</th><th style="text-align:center">管理员</th>'
      + '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div></div></div>'
      + '<div class="row" style="margin-top:20px"><button class="btn btn-primary" id="save-perms">保存权限</button>'
      + '<button class="btn btn-ghost" id="reset-perms">恢复默认</button></div>';

    view.querySelector('#save-perms').onclick = function () {
      var next = { teacher: [], student: [], admin: [] };
      view.querySelectorAll('input[type=checkbox][data-mod]').forEach(function (cb) {
        if (cb.checked) next[cb.dataset.role].push(cb.dataset.mod);
      });
      if (next.admin.indexOf('a.perms') === -1) next.admin.push('a.perms');
      ['teacher', 'student', 'admin'].forEach(function (r) { Store.setPerms(r, next[r]); });
      savePermOverrides(next);
      toast('权限已保存', 'ok');
      render();
    };
    view.querySelector('#reset-perms').onclick = function () {
      var def = {
        teacher: ['t.homework.new', 't.exam.new', 't.homework.view', 't.exam.view', 't.insight'],
        student: ['s.homework', 's.exam', 's.scores', 's.track'],
        admin: ['a.users', 'a.perms', 'a.settings']
      };
      ['teacher', 'student', 'admin'].forEach(function (r) { Store.setPerms(r, def[r]); });
      savePermOverrides(def);
      toast('已恢复默认权限', 'ok');
      render();
    };
  }

  function pageSettings() {
    var view = app.querySelector('#view');
    var st = Store.settings();
    var c = Store.counts();

    view.innerHTML = ''
      + pageHeadHTML('系统治理 · 平台参数', '系统设置', '配置远程判题服务接口与演示数据维护')
      + '<div class="stats">'
      + statCardHTML('账号总数', c.users, 'users', false)
      + statCardHTML('题目总数', c.assignments, 'list', false)
      + statCardHTML('提交记录', c.submissions, 'file', false)
      + statCardHTML('存储方式', '<span style="font-size:22px">' + (Store.persistent ? '浏览器本地' : '内存') + '</span>', 'gear', true)
      + '</div>'
      + '<div class="card"><div class="card-head"><h3>判题服务</h3></div>'
      + '  <div class="card-body">'
      + '    <div class="field"><label>判题接口地址</label>'
      + '      <input class="input" id="judge-api" placeholder="例如 http://localhost:8000/api/judge（留空使用内置判题）" value="' + esc(st.judgeApi || '') + '"></div>'
      + '    <div class="switch-row" style="margin-bottom:20px">'
      + '      <input type="checkbox" id="demo-mode"' + (st.demoMode ? ' checked' : '') + '>'
      + '      <label for="demo-mode" style="margin:0">演示模式（不调用远程判题接口）</label></div>'
      + '    <button class="btn btn-primary" id="save-settings">保存设置</button>'
      + '  </div></div>'
      + '<div class="card"><div class="card-head"><h3>数据维护</h3></div><div class="card-body">'
      + '  <div class="row wrap">'
      + '    <button class="btn btn-ghost" id="export-data">导出全部数据（JSON）</button>'
      + '    <button class="btn btn-danger" id="reset-data">重置演示数据</button>'
      + '  </div>'
      + '</div></div>';

    view.querySelector('#save-settings').onclick = function () {
      Store.saveSettings({
        judgeApi: view.querySelector('#judge-api').value.trim(),
        demoMode: view.querySelector('#demo-mode').checked
      });
      toast('设置已保存', 'ok');
    };
    view.querySelector('#export-data').onclick = function () {
      var blob = new Blob([Store.exportData()], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'coderubric-data.json';
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    };
    view.querySelector('#reset-data').onclick = function () {
      confirmBox('将清空当前所有账号、题目、提交记录与本地草稿，恢复到演示初始状态。确定继续？', '重置').then(function (ok) {
        if (!ok) return;
        clearPrintReport();
        clearPendingSubmits();
        clearAllLocalPrefs();
        Store.resetAll();
        toast('已重置全部演示数据与本地草稿', 'ok');
        location.hash = '';
        render();
      });
    };
  }

  /* ================================================================ */
  boot();
})();
