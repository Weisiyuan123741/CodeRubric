/* ==========================================================================
   码尺 CodeRubric · 现代视觉与微交互增强引擎（StudioFX）
   - WebGL GLSL 极轻冰蓝珍珠丝绸流体壁纸（支持 prefers-reduced-motion 与后台暂停）
   - View Transitions API 原生平滑跨页转场封装
   - 指标卡数字弹簧计数 + 五维雷达与环形评分进场微动效
   - Canvas 2D 满分 100 分物理微粒子庆祝特效
   - 零依赖轻量原生代码语法高亮器（C / C++ / Java / Python）
   - 字符级 LCS Diff 精准标红引擎
   - 严格原生 ES5（var + function），零第三方依赖
   ========================================================================== */

(function (global) {
  'use strict';

  var reduceMotion = !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ========================================================================
     1. WebGL GLSL 冰蓝珍珠丝绸流体壁纸（GPU 加速，极低功耗，支持无缝降级 SVG）
     ======================================================================== */
  var glState = { started: false, raf: 0, mx: 0.5, my: 0.35, tmx: 0.5, tmy: 0.35, scroll: 0 };

  function initWallpaper() {
    if (glState.started || reduceMotion) return;
    var canvas = document.getElementById('studio-gl');
    if (!canvas) return;
    var gl = null;
    try {
      gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
    } catch (e) { gl = null; }
    if (!gl) return;

    var vertSrc = [
      'attribute vec2 a_pos;',
      'varying vec2 v_uv;',
      'void main() {',
      '  v_uv = a_pos * 0.5 + 0.5;',
      '  gl_Position = vec4(a_pos, 0.0, 1.0);',
      '}'
    ].join('\n');

    var fragSrc = [
      'precision mediump float;',
      'varying vec2 v_uv;',
      'uniform float u_time;',
      'uniform vec2 u_mouse;',
      'uniform vec2 u_res;',
      'uniform float u_scroll;',
      '',
      'float hash(vec2 p) {',
      '  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);',
      '}',
      'float noise(vec2 p) {',
      '  vec2 i = floor(p);',
      '  vec2 f = fract(p);',
      '  vec2 u = f * f * (3.0 - 2.0 * f);',
      '  return mix(',
      '    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),',
      '    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),',
      '    u.y',
      '  );',
      '}',
      'float fbm(vec2 p) {',
      '  float v = 0.0;',
      '  float a = 0.5;',
      '  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);',
      '  for (int i = 0; i < 4; i++) {',
      '    v += a * noise(p);',
      '    p = rot * p * 1.92;',
      '    a *= 0.5;',
      '  }',
      '  return v;',
      '}',
      'void main() {',
      '  vec2 uv = v_uv;',
      '  float aspect = u_res.x / max(u_res.y, 1.0);',
      '  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);',
      '  float t = u_time * 0.22;',
      '  p.y -= u_scroll * 0.20;',
      '',
      '  // 双层丝绸流场（清透冰蓝与珍珠银白，肉眼可见柔和流光与指针微光）',
      '  vec2 q = vec2(fbm(p * 1.45 + vec2(t, t * 0.55)), fbm(p * 1.45 + vec2(-t * 0.6, t * 0.85) + 4.2));',
      '  vec2 mShift = (u_mouse - 0.5) * 0.26;',
      '  float f = fbm(p * 1.35 + q * 1.42 + mShift + vec2(t * 0.45, -t * 0.35));',
      '  float ridge = smoothstep(0.28, 0.78, sin((p.x * 2.2 + p.y * 1.4 + f * 3.3) * 1.38) * 0.5 + 0.5);',
      '',
      '  vec3 cBase = vec3(0.952, 0.969, 0.992);',
      '  vec3 cIce  = vec3(0.710, 0.845, 0.992);',
      '  vec3 cSky  = vec3(0.515, 0.765, 0.988);',
      '  vec3 cSilk = vec3(0.996, 0.999, 1.000);',
      '',
      '  vec3 col = mix(cBase, cIce, smoothstep(0.22, 0.78, f));',
      '  col = mix(col, cSky, smoothstep(0.46, 0.90, q.x * 0.72 + f * 0.46) * 0.56);',
      '  col = mix(col, cSilk, ridge * 0.50);',
      '',
      '  // 指针冰白镜面微光跟随',
      '  float mDist = length((uv - u_mouse) * vec2(aspect, 1.0));',
      '  col = mix(col, cSilk, smoothstep(0.42, 0.0, mDist) * 0.32);',
      '',
      '  gl_FragColor = vec4(col, 1.0);',
      '}'
    ].join('\n');

    function compile(type, src) {
      var sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    }

    var vs = compile(gl.VERTEX_SHADER, vertSrc);
    var fs = compile(gl.FRAGMENT_SHADER, fragSrc);
    if (!vs || !fs) return;

    var prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;

    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    var aPos = gl.getAttribLocation(prog, 'a_pos');
    var uTime = gl.getUniformLocation(prog, 'u_time');
    var uMouse = gl.getUniformLocation(prog, 'u_mouse');
    var uRes = gl.getUniformLocation(prog, 'u_res');
    var uScroll = gl.getUniformLocation(prog, 'u_scroll');

    gl.useProgram(prog);
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    function resize() {
      // 低分辨率柔和采样（约 0.55x），流光更柔润且 GPU 负载极低
      var scale = 0.55;
      var w = Math.max(320, Math.round(global.innerWidth * scale));
      var h = Math.max(200, Math.round(global.innerHeight * scale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    }
    resize();
    canvas.classList.add('is-ready');

    global.addEventListener('resize', resize, { passive: true });
    document.addEventListener('mousemove', function (e) {
      glState.tmx = e.clientX / Math.max(1, global.innerWidth);
      glState.tmy = 1 - e.clientY / Math.max(1, global.innerHeight);
    }, { passive: true });
    global.addEventListener('scroll', function () {
      var docH = Math.max(1, document.documentElement.scrollHeight - global.innerHeight);
      glState.scroll = Math.min(1, Math.max(0, (global.scrollY || 0) / docH));
    }, { passive: true });

    var startTime = performance.now();
    var lastFrame = 0;

    function frame(now) {
      glState.raf = requestAnimationFrame(frame);
      if (document.hidden) return;
      // 柔和流光壁纸限帧 ~30fps 即可丝滑流动且省电
      if (now - lastFrame < 32) return;
      lastFrame = now;
      glState.mx += (glState.tmx - glState.mx) * 0.04;
      glState.my += (glState.tmy - glState.my) * 0.04;
      gl.uniform1f(uTime, (now - startTime) * 0.001);
      gl.uniform2f(uMouse, glState.mx, glState.my);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uScroll, glState.scroll);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    glState.started = true;
    glState.raf = requestAnimationFrame(frame);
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
    var maxL = Math.max(expLines.length, actLines.length);
    var expOut = [], actOut = [];
    for (var i = 0; i < maxL; i++) {
      var el = i < expLines.length ? expLines[i] : '';
      var al = i < actLines.length ? actLines[i] : '';
      var res = diffLineChars(el, al);
      expOut.push(res.expHTML);
      actOut.push(res.actHTML);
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
