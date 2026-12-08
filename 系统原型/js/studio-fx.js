/* ==========================================================================
   码尺 CodeRubric · 现代视觉与微交互增强引擎（StudioFX）
   - 零常驻 GPU 轮询：背景采用静态雕塑丝绸 SVG，省电低负载
   - View Transitions API 原生平滑跨页转场封装
   - 指标卡数字弹簧计数 + 五维雷达与环形评分进场微动效
   - Canvas 2D 满分 100 分物理微粒子庆祝特效
   - 零依赖轻量原生代码语法高亮器（C / C++ / Java / Python）
   - 行级 LCS 对齐 + 字符级 LCS Diff 精准标红引擎
   - 严格原生 ES5（var + function），零第三方依赖
   ========================================================================== */

(function (global) {
  'use strict';

  var reduceMotion = !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ========================================================================
     1. 静态低功耗壁纸占位接口（已关闭常驻 WebGL 流体循环以降低电脑功耗）
     ======================================================================== */
  function initWallpaper() {
    // 静态 SVG 雕塑丝绸壁纸由 index.html 直接渲染，零后台 rAF 消耗
  }

  /* ========================================================================
     2. View Transitions API 原生页面平滑转场（安全降级）
     ======================================================================== */
  var isTransitioning = false;
  function transition(updateFn) {
    if (reduceMotion || isTransitioning || typeof document.startViewTransition !== 'function') {
      updateFn();
      return;
    }
    try {
      isTransitioning = true;
      var vt = document.startViewTransition(function () {
        updateFn();
      });
      if (vt && vt.finished) {
        vt.finished.then(function () { isTransitioning = false; }, function () { isTransitioning = false; });
      } else {
        isTransitioning = false;
      }
    } catch (e) {
      isTransitioning = false;
      updateFn();
    }
  }

  /* ========================================================================
     3. 指标卡数字弹性滚动计数 + 环形评分进场动画
     ======================================================================== */
  function animateMetrics(root) {
    if (!root || reduceMotion) return;

    root.querySelectorAll('.stat .v').forEach(function (el) {
      if (el.dataset.fxCounted) return;
      // 仅对纯整数首文本节点做计数动效，保留后续 <small> 单位
      var first = el.firstChild;
      if (!first || first.nodeType !== 3) return;
      var raw = first.nodeValue.trim();
      if (!/^\d+$/.test(raw)) return;
      var target = parseInt(raw, 10);
      if (target <= 0 || target > 100000) return;
      el.dataset.fxCounted = '1';

      var dur = Math.min(620, Math.max(280, 260 + target * 2.2));
      var t0 = performance.now();
      first.nodeValue = '0';
      function step(now) {
        var p = Math.min(1, (now - t0) / dur);
        var eased = 1 - Math.pow(1 - p, 3);
        first.nodeValue = String(Math.round(target * eased));
        if (p < 1) requestAnimationFrame(step);
        else first.nodeValue = String(target);
      }
      requestAnimationFrame(step);
    });

    root.querySelectorAll('.score-gauge-ring[data-target-offset]').forEach(function (circle) {
      if (circle.dataset.fxAnimated) return;
      circle.dataset.fxAnimated = '1';
      var targetOffset = circle.getAttribute('data-target-offset');
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          circle.style.strokeDashoffset = targetOffset;
        });
      });
    });

    root.querySelectorAll('.radar-poly').forEach(function (poly) {
      if (poly.dataset.fxAnimated) return;
      poly.dataset.fxAnimated = '1';
      poly.style.transformOrigin = 'center';
      poly.style.transformBox = 'fill-box';
      poly.style.transform = 'scale(0.18)';
      poly.style.opacity = '0.2';
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          poly.style.transform = 'scale(1)';
          poly.style.opacity = '1';
        });
      });
    });

    root.querySelectorAll('.dist-fill[data-target-h]').forEach(function (bar) {
      if (bar.dataset.fxAnimated) return;
      bar.dataset.fxAnimated = '1';
      var th = bar.getAttribute('data-target-h');
      bar.style.height = '6px';
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          bar.style.height = th;
        });
      });
    });

    root.querySelectorAll('.work-card, .stat').forEach(function (card) {
      if (card.dataset.fxSpot) return;
      card.dataset.fxSpot = '1';
      card.addEventListener('mousemove', function (e) {
        var r = card.getBoundingClientRect();
        if (!r.width || !r.height) return;
        card.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
        card.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
      }, { passive: true });
    });
  }

  /* ========================================================================
     4. Canvas 2D 满分 100 分物理微粒子庆祝（克制晶蓝 + 翠绿，1.6s 自动消散）
     ======================================================================== */
  function celebrate(anchorEl) {
    if (reduceMotion) return;
    var canvas = document.createElement('canvas');
    canvas.className = 'fx-confetti-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    var dpr = Math.min(2, global.devicePixelRatio || 1);
    var W = global.innerWidth;
    var H = global.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    document.body.appendChild(canvas);

    var ctx = canvas.getContext('2d');
    if (!ctx) { canvas.remove(); return; }
    ctx.scale(dpr, dpr);

    var ox = W * 0.65;
    var oy = H * 0.36;
    if (anchorEl && anchorEl.getBoundingClientRect) {
      var r = anchorEl.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        ox = r.left + r.width * 0.5;
        oy = r.top + r.height * 0.45;
      }
    }

    var palette = ['#0071E3', '#38BDF8', '#059669', '#34D399', '#60A5FA', '#93C5FD'];
    var parts = [];
    for (var i = 0; i < 42; i++) {
      var angle = (Math.PI * 2 * i / 42) + (Math.random() - 0.5) * 0.35;
      var speed = 2.6 + Math.random() * 5.8;
      parts.push({
        x: ox,
        y: oy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2.6,
        size: 3.5 + Math.random() * 4.5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.22,
        color: palette[i % palette.length],
        shape: i % 3, // 0: pill, 1: dot, 2: diamond
        life: 1,
        decay: 0.011 + Math.random() * 0.008
      });
    }

    function loop() {
      ctx.clearRect(0, 0, W, H);
      var alive = false;
      for (var k = 0; k < parts.length; k++) {
        var p = parts[k];
        if (p.life <= 0) continue;
        alive = true;
        p.vx *= 0.975;
        p.vy = p.vy * 0.975 + 0.16;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vrot;
        p.life -= p.decay;

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.15));
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.shape === 0) {
          ctx.fillRect(-p.size, -p.size * 0.42, p.size * 2, p.size * 0.84);
        } else if (p.shape === 1) {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.58, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.moveTo(0, -p.size * 0.9);
          ctx.lineTo(p.size * 0.7, 0);
          ctx.lineTo(0, p.size * 0.9);
          ctx.lineTo(-p.size * 0.7, 0);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
      if (alive) requestAnimationFrame(loop);
      else canvas.remove();
    }
    requestAnimationFrame(loop);
  }

  /* ========================================================================
     5. 轻量原生代码语法高亮器（C / C++ / Java / Python，安全转义无 XSS）
     ======================================================================== */
  function escHTML(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  var KW_SETS = {
    c: 'auto|break|case|char|const|continue|default|do|double|else|enum|extern|float|for|goto|if|int|long|register|return|short|signed|sizeof|static|struct|switch|typedef|union|unsigned|void|volatile|while',
    cpp: 'auto|bool|break|case|catch|char|class|const|continue|default|delete|do|double|else|enum|explicit|extern|false|float|for|friend|if|inline|int|long|namespace|new|nullptr|operator|private|protected|public|return|short|signed|sizeof|static|struct|switch|template|this|throw|true|try|typedef|typename|unsigned|using|virtual|void|while|std|cout|cin|endl|string|vector',
    java: 'abstract|assert|boolean|break|byte|case|catch|char|class|continue|default|do|double|else|enum|extends|false|final|finally|float|for|if|implements|import|instanceof|int|interface|long|native|new|null|package|private|protected|public|return|short|static|super|switch|synchronized|this|throw|throws|true|try|void|while|String|System|Scanner|Integer|Math',
    python: 'False|None|True|and|as|assert|async|await|break|class|continue|def|del|elif|else|except|finally|for|from|global|if|import|in|is|lambda|nonlocal|not|or|pass|raise|return|try|while|with|yield|print|input|len|range|int|str|float|list|dict|set|sum|max|min'
  };

  function highlightCode(code, lang) {
    var src = String(code == null ? '' : code);
    var key = (lang && KW_SETS[lang]) ? lang : 'c';
    var isPy = key === 'python';
    var tokenRe = isPy
      ? /(#[^\n]*)|("""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|\b(\d+(?:\.\d+)?)\b|\b([A-Za-z_][A-Za-z0-9_]*)\b/g
      : /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(^[\t ]*#\s*[a-zA-Z]+(?:[^\n]*))|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|\b(\d+(?:\.\d+)?)\b|\b([A-Za-z_][A-Za-z0-9_]*)\b/gm;

    var kwRe = new RegExp('^(?:' + KW_SETS[key] + ')$');
    var out = '';
    var last = 0;
    var m;

    while ((m = tokenRe.exec(src)) !== null) {
      if (m.index > last) out += escHTML(src.slice(last, m.index));
      if (isPy) {
        if (m[1]) out += '<span class="hl-cm">' + escHTML(m[1]) + '</span>';
        else if (m[2]) out += '<span class="hl-str">' + escHTML(m[2]) + '</span>';
        else if (m[3]) out += '<span class="hl-num">' + escHTML(m[3]) + '</span>';
        else if (m[4]) {
          out += kwRe.test(m[4])
            ? '<span class="hl-kw">' + escHTML(m[4]) + '</span>'
            : escHTML(m[4]);
        }
      } else {
        if (m[1]) out += '<span class="hl-cm">' + escHTML(m[1]) + '</span>';
        else if (m[2]) out += '<span class="hl-pre">' + escHTML(m[2]) + '</span>';
        else if (m[3]) out += '<span class="hl-str">' + escHTML(m[3]) + '</span>';
        else if (m[4]) out += '<span class="hl-num">' + escHTML(m[4]) + '</span>';
        else if (m[5]) {
          if (kwRe.test(m[5])) out += '<span class="hl-kw">' + escHTML(m[5]) + '</span>';
          else if (/^[A-Z][A-Za-z0-9_]*$/.test(m[5])) out += '<span class="hl-ty">' + escHTML(m[5]) + '</span>';
          else out += escHTML(m[5]);
        }
      }
      last = tokenRe.lastIndex;
    }
    if (last < src.length) out += escHTML(src.slice(last));
    // 末尾补换行占位，确保与 textarea 最后空行滚动高度严格一致
    return out + '\n';
  }

  /* ========================================================================
     6. 字符级 LCS Diff 高亮（精准定位多/少字符、空格与中英文标点差异）
     ======================================================================== */
  function formatDiffChar(ch) {
    if (ch === ' ') return '<span class="diff-ws" title="空格">·</span>';
    if (ch === '\t') return '<span class="diff-ws" title="制表符">→</span>';
    return escHTML(ch);
  }

  function diffLineChars(expLine, actLine) {
    var a = String(expLine || '');
    var b = String(actLine || '');
    if (a === b) return { expHTML: escHTML(a), actHTML: escHTML(b), equal: true };
    // 超长行退化为整行标记，避免 O(n*m) 卡顿
    if (a.length * b.length > 60000) {
      return {
        expHTML: '<mark class="diff-exp-hl">' + escHTML(a) + '</mark>',
        actHTML: '<mark class="diff-act-hl">' + escHTML(b) + '</mark>',
        equal: false
      };
    }

    var n = a.length, m = b.length;
    var dp = new Array(n + 1);
    for (var i = 0; i <= n; i++) {
      dp[i] = new Uint16Array(m + 1);
    }
    for (var i1 = n - 1; i1 >= 0; i1--) {
      for (var j1 = m - 1; j1 >= 0; j1--) {
        if (a.charCodeAt(i1) === b.charCodeAt(j1)) dp[i1][j1] = dp[i1 + 1][j1 + 1] + 1;
        else dp[i1][j1] = dp[i1 + 1][j1] >= dp[i1][j1 + 1] ? dp[i1 + 1][j1] : dp[i1][j1 + 1];
      }
    }

    var expParts = [], actParts = [];
    var x = 0, y = 0;
    while (x < n && y < m) {
      if (a.charCodeAt(x) === b.charCodeAt(y)) {
        expParts.push(escHTML(a.charAt(x)));
        actParts.push(escHTML(b.charAt(y)));
        x++; y++;
      } else if (dp[x + 1][y] >= dp[x][y + 1]) {
        expParts.push('<mark class="diff-exp-hl">' + formatDiffChar(a.charAt(x)) + '</mark>');
        x++;
      } else {
        actParts.push('<mark class="diff-act-hl">' + formatDiffChar(b.charAt(y)) + '</mark>');
        y++;
      }
    }
    while (x < n) { expParts.push('<mark class="diff-exp-hl">' + formatDiffChar(a.charAt(x++)) + '</mark>'); }
    while (y < m) { actParts.push('<mark class="diff-act-hl">' + formatDiffChar(b.charAt(y++)) + '</mark>'); }

    return { expHTML: expParts.join(''), actHTML: actParts.join(''), equal: false };
  }

  function buildCharDiff(expectedStr, actualStr) {
    var expRaw = String(expectedStr || '');
    var actRaw = String(actualStr || '');
    if (!expRaw && !actRaw) {
      return { expHTML: '（未设置）', actHTML: '（无输出）' };
    }
    var expLines = expRaw ? expRaw.split('\n') : [];
    var actLines = actRaw ? actRaw.split('\n') : [];
    var n = expLines.length, m = actLines.length;
    var expOut = [], actOut = [];

    function flushGap(eg, ag) {
      var pair = Math.min(eg.length, ag.length);
      for (var k = 0; k < pair; k++) {
        var r = diffLineChars(eg[k], ag[k]);
        expOut.push(r.expHTML);
        actOut.push(r.actHTML);
      }
      for (var k1 = pair; k1 < eg.length; k1++) {
        var le = eg[k1];
        expOut.push('<mark class="diff-exp-hl">' + (le ? escHTML(le) : '<span class="diff-ws" title="缺失空行">↵</span>') + '</mark>');
      }
      for (var k2 = pair; k2 < ag.length; k2++) {
        var la = ag[k2];
        actOut.push('<mark class="diff-act-hl">' + (la ? escHTML(la) : '<span class="diff-ws" title="多余空行">↵</span>') + '</mark>');
      }
    }

    // 先做行级 LCS 对齐，避免中间插入或删除一行导致后续一致行被连锁标红
    if (n * m <= 20000) {
      var ldp = new Array(n + 1);
      for (var r0 = 0; r0 <= n; r0++) ldp[r0] = new Uint16Array(m + 1);
      for (var i1 = n - 1; i1 >= 0; i1--) {
        for (var j1 = m - 1; j1 >= 0; j1--) {
          if (expLines[i1] === actLines[j1]) ldp[i1][j1] = ldp[i1 + 1][j1 + 1] + 1;
          else ldp[i1][j1] = ldp[i1 + 1][j1] >= ldp[i1][j1 + 1] ? ldp[i1 + 1][j1] : ldp[i1][j1 + 1];
        }
      }
      var i = 0, j = 0;
      var eg = [], ag = [];
      while (i < n && j < m) {
        if (expLines[i] === actLines[j]) {
          if (eg.length || ag.length) { flushGap(eg, ag); eg = []; ag = []; }
          expOut.push(escHTML(expLines[i]));
          actOut.push(escHTML(actLines[j]));
          i++; j++;
        } else if (ldp[i + 1][j] >= ldp[i][j + 1]) {
          eg.push(expLines[i++]);
        } else {
          ag.push(actLines[j++]);
        }
      }
      while (i < n) eg.push(expLines[i++]);
      while (j < m) ag.push(actLines[j++]);
      if (eg.length || ag.length) flushGap(eg, ag);
    } else {
      flushGap(expLines, actLines);
    }

    return {
      expHTML: expRaw ? expOut.join('\n') : '（未设置）',
      actHTML: actRaw ? actOut.join('\n') : '（无输出）'
    };
  }

  global.StudioFX = {
    initWallpaper: initWallpaper,
    transition: transition,
    animateMetrics: animateMetrics,
    celebrate: celebrate,
    highlightCode: highlightCode,
    buildCharDiff: buildCharDiff
  };
})(window);
