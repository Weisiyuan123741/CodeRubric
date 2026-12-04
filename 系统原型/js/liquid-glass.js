/* ==========================================================================
   LiquidGlass · 物理光学级液态玻璃组件（原生 ES5，零依赖）
   渲染方案：
     1. 离屏 Canvas 基于圆角矩形 SDF + Snell 折射定律 + 凸透镜方程
        实时计算每个像素的 (dx, dy) 位移向量图与 Fresnel/镜面高光法线图；
     2. 动态生成 SVG <filter>（feImage + 3 通道色散 feDisplacementMap +
        feColorMatrix + feBlend），通过 backdrop-filter: url(#id) 实时折射
        与放大组件背后真实 DOM 页面内容（文字、网格、图片、滚动区域）；
     3. 内置 Hooke 弹簧物理积分器（点击形变、指针高光追踪、拖拽惯性）；
     4. 对不支持 backdrop-filter: url() 的引擎自动优雅降级为 CSS 光学层。
   ========================================================================== */

(function (global) {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var XLINK_NS = 'http://www.w3.org/1999/xlink';

  var DEFAULTS = {
    refraction: 0.85,        // 折射强度 (0 ~ 2)
    magnification: 1.09,     // 放大倍率 (1.0 ~ 1.35)
    thickness: 22,           // 玻璃边缘光学厚度 px (6 ~ 48)
    curvature: 1.85,         // 边缘曲率指数 (0.8 ~ 3.5)
    blur: 0.8,               // 背景微模糊 px (0 ~ 12)
    opacity: 0.14,           // 玻璃本体乳白透明度 (0 ~ 0.6)
    specular: 0.82,          // 菲涅尔与镜面高光强度 (0 ~ 1.5)
    dispersion: 0.35,        // 边缘光学色散强度 (0 ~ 1.5)
    radius: 'auto',          // 圆角 px、'pill' 或 'auto'（读取 CSS）
    spring: { stiffness: 300, damping: 22 }, // 弹簧物理参数
    draggable: false,        // 是否支持拖动实时折射
    interactive: true        // 是否启用悬停高光与点击弹性
  };

  var uidCounter = 0;
  var svgDefs = null;
  var instances = [];
  var supportsBackdropSvg = detectBackdropSvgSupport();

  function detectBackdropSvgSupport() {
    if (typeof window === 'undefined' || !window.CSS || !CSS.supports) return false;
    var isChromium = !!(window.chrome || /Chrome|Chromium|Edg\//.test(navigator.userAgent))
      && !/Firefox|FxiOS/.test(navigator.userAgent);
    var supported = CSS.supports('backdrop-filter', 'url(#lg-test)')
      || CSS.supports('-webkit-backdrop-filter', 'url(#lg-test)');
    return isChromium && supported;
  }

  function ensureSvgDefs() {
    if (svgDefs && document.body && document.body.contains(svgDefs.ownerSVGElement)) {
      return svgDefs;
    }
    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.style.position = 'fixed';
    svg.style.left = '-9999px';
    svg.style.top = '-9999px';
    svg.style.width = '1px';
    svg.style.height = '1px';
    svg.style.overflow = 'hidden';
    svg.style.pointerEvents = 'none';
    var defs = document.createElementNS(SVG_NS, 'defs');
    svg.appendChild(defs);
    document.body.appendChild(svg);
    svgDefs = defs;
    return svgDefs;
  }

  function mergeOpts(base, extra) {
    var out = {};
    var k;
    for (k in base) {
      if (Object.prototype.hasOwnProperty.call(base, k)) out[k] = base[k];
    }
    if (extra) {
      for (k in extra) {
        if (Object.prototype.hasOwnProperty.call(extra, k) && extra[k] !== undefined) {
          if (k === 'spring' && typeof extra[k] === 'object' && extra[k] !== null) {
            out.spring = {
              stiffness: extra[k].stiffness != null ? extra[k].stiffness : base.spring.stiffness,
              damping: extra[k].damping != null ? extra[k].damping : base.spring.damping
            };
          } else {
            out[k] = extra[k];
          }
        }
      }
    }
    return out;
  }

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  /* ================================================================
     光学核心：圆角矩形 SDF + Snell 折射定律 + 凸透镜位移场生成
     ================================================================ */
  function sdRoundedBox(px, py, bx, by, r) {
    var qx = Math.abs(px) - bx + r;
    var qy = Math.abs(py) - by + r;
    var ox = qx > 0 ? qx : 0;
    var oy = qy > 0 ? qy : 0;
    var outside = Math.sqrt(ox * ox + oy * oy);
    var inside = Math.min(Math.max(qx, qy), 0);
    return outside + inside - r;
  }

  function resolveRadiusPx(el, w, h, radiusOpt) {
    var maxR = Math.min(w, h) * 0.5;
    if (radiusOpt === 'pill') return maxR;
    if (typeof radiusOpt === 'number' && !isNaN(radiusOpt)) {
      return clamp(radiusOpt, 0, maxR);
    }
    var cs = window.getComputedStyle(el);
    var parsed = parseFloat(cs.borderTopLeftRadius);
    if (isNaN(parsed) || parsed <= 0) return Math.min(20, maxR);
    return clamp(parsed, 0, maxR);
  }

  /**
   * 生成两张与目标尺寸匹配的物理贴图：
   *  1. dispUrl: RG 通道编码每个像素的真实光学位移 (dx, dy)
   *  2. specUrl: 编码曲面边缘 Fresnel 反射 + 顶部/对角镜面高光
   */
  function generateOpticalMaps(width, height, radius, opts) {
    var w = Math.max(24, Math.round(width));
    var h = Math.max(24, Math.round(height));
    // 位移图使用合理分辨率（最大边 260px，双线性插值在玻璃曲面中极度平滑且生成仅需 ~2ms）
    var maxDim = 260;
    var down = Math.min(1, maxDim / Math.max(w, h));
    var cw = Math.max(20, Math.round(w * down));
    var ch = Math.max(20, Math.round(h * down));
    var r = clamp(radius * down, 1, Math.min(cw, ch) * 0.5);
    var bx = cw * 0.5;
    var by = ch * 0.5;

    var thickness = clamp(Number(opts.thickness) || 22, 4, 60);
    // 将曲面折射严格约束在玻璃外缘倒角带（不超过短边的 26%），确保中央视窗文字锐利不扭曲
    var bevel = clamp(thickness * down * 0.95, 2.5, Math.min(cw, ch) * 0.26);
    var curvature = clamp(Number(opts.curvature) || 2.1, 0.8, 4.0);
    var refraction = clamp(Number(opts.refraction) || 0.85, 0, 2.5);
    var magnification = clamp(Number(opts.magnification) || 1.09, 0.9, 1.45);
    var specularStrength = clamp(Number(opts.specular) || 0.82, 0, 2.0);

    var dispCanvas = document.createElement('canvas');
    dispCanvas.width = cw;
    dispCanvas.height = ch;
    var dispCtx = dispCanvas.getContext('2d');
    var dispImg = dispCtx.createImageData(cw, ch);
    var dData = dispImg.data;

    var specCanvas = document.createElement('canvas');
    specCanvas.width = cw;
    specCanvas.height = ch;
    var specCtx = specCanvas.getContext('2d');
    var specImg = specCtx.createImageData(cw, ch);
    var sData = specImg.data;

    var n1 = 1.0;
    var n2 = 1.50; // 钠钙光学玻璃折射率
    var f0 = 0.04;

    // 预分配浮点位移缓冲，用于计算真实最大偏移并归一化到 [0..255]
    var total = cw * ch;
    var vxArr = new Float32Array(total);
    var vyArr = new Float32Array(total);
    var maxDisp = 1.0;

    // 主光源方向（来自左上方微斜，呈现苹果标志性顶部与边缘折射高光）
    var lx1 = -0.52, ly1 = -0.78, lz1 = 0.35;
    // 副环境反射光（右下方柔和回光）
    var lx2 = 0.48, ly2 = 0.76, lz2 = 0.42;

    var eps = 0.75;
    var y, x, idx, px, py, sd, dIn;

    for (y = 0; y < ch; y++) {
      py = (y + 0.5) - by;
      for (x = 0; x < cw; x++) {
        px = (x + 0.5) - bx;
        idx = y * cw + x;
        sd = sdRoundedBox(px, py, bx, by, r);
        dIn = -sd; // 内部为正，边缘为 0

        var dx = 0;
        var dy = 0;
        var specAlpha = 0;

        if (dIn >= -0.5) {
          var dClamped = dIn > 0 ? dIn : 0;

          // 1) 凸透镜全局放大位移（指向中心，使背景在视觉上向外自然放大）
          var magFactor = (magnification - 1.0);
          if (Math.abs(magFactor) > 0.0005) {
            // 径向平滑凸面：中心略鼓、向边缘自然过渡
            var nxCenter = px / (bx || 1);
            var nyCenter = py / (by || 1);
            var r2 = clamp(nxCenter * nxCenter + nyCenter * nyCenter, 0, 1.35);
            var domeWeight = 0.65 + 0.35 * (1 - Math.min(1, r2) * 0.4);
            dx += -(px / down) * magFactor * domeWeight;
            dy += -(py / down) * magFactor * domeWeight;
          }

          // 2) 边缘曲面折射（基于 SDF 梯度求内法线 + Snell 折射定律）
          if (dClamped < bevel) {
            // 数值梯度指向 SDF 增大方向（即指向外部）
            var gx = sdRoundedBox(px + eps, py, bx, by, r) - sdRoundedBox(px - eps, py, bx, by, r);
            var gy = sdRoundedBox(px, py + eps, bx, by, r) - sdRoundedBox(px, py - eps, bx, by, r);
            var gLen = Math.sqrt(gx * gx + gy * gy) || 1;
            var outX = gx / gLen;
            var outY = gy / gLen;

            // t = 0 在平坦内部，t = 1 在玻璃外缘
            var t = clamp(1.0 - dClamped / bevel, 0, 0.995);
            // 曲面高度轮廓 h(t) = (1 - t^k)^(1/k)，其斜率在边缘连续陡增
            var tk = Math.pow(t, curvature);
            var slope = (curvature * Math.pow(t, Math.max(0.01, curvature - 1)))
              / Math.pow(Math.max(0.06, 1.0 - tk), 1.0 - 1.0 / curvature);
            slope = clamp(slope * 0.72, 0, 4.2);

            // Snell's Law: theta1 = atan(slope)
            var theta1 = Math.atan(slope);
            var sinT2 = clamp((n1 / n2) * Math.sin(theta1), -0.99, 0.99);
            var theta2 = Math.asin(sinT2);
            var bend = Math.tan(theta1 - theta2);

            // 沿内法线 (-outX, -outY) 产生克制、连续的边缘折射位移（用 t*t 平滑过渡，避免内圈拉扯）
            var rimMag = bend * thickness * refraction * (0.45 + 0.65 * t * t);
            dx += -outX * rimMag;
            dy += -outY * rimMag;

            // 3) 物理三维法线 -> Fresnel + 镜面高光贴图
            var nLen = Math.sqrt(slope * slope + 1.0);
            var nx3 = (outX * slope) / nLen;
            var ny3 = (outY * slope) / nLen;
            var nz3 = 1.0 / nLen;

            var fresnel = f0 + (1.0 - f0) * Math.pow(1.0 - nz3, 3.2);
            var dot1 = Math.max(0, nx3 * lx1 + ny3 * ly1 + nz3 * lz1);
            var dot2 = Math.max(0, nx3 * lx2 + ny3 * ly2 + nz3 * lz2);
            var spec1 = Math.pow(dot1, 7.0) * 0.95;
            var spec2 = Math.pow(dot2, 9.0) * 0.52;

            // 紧贴最外缘 1.5px 的细腻折射边线（非生硬粗白边）
            var rimEdge = dClamped < 2.2 ? (1.0 - dClamped / 2.2) * 0.42 : 0;
            specAlpha = clamp((fresnel * 0.55 + spec1 + spec2 + rimEdge) * specularStrength, 0, 1);
          }
        }

        vxArr[idx] = dx;
        vyArr[idx] = dy;
        var aDx = Math.abs(dx);
        var aDy = Math.abs(dy);
        if (aDx > maxDisp) maxDisp = aDx;
        if (aDy > maxDisp) maxDisp = aDy;

        var p4 = idx * 4;
        // 写入物理镜面高光贴图（纯白略带极微冷调）
        sData[p4] = 255;
        sData[p4 + 1] = 255;
        sData[p4 + 2] = 255;
        sData[p4 + 3] = Math.round(specAlpha * 255);
      }
    }

    // 限制极端缩放，确保平滑且足够明显
    var scale = clamp(maxDisp, 1, 96);
    for (idx = 0; idx < total; idx++) {
      var p4d = idx * 4;
      var nx = clamp(vxArr[idx] / scale, -1, 1);
      var ny = clamp(vyArr[idx] / scale, -1, 1);
      dData[p4d] = Math.round(128 + nx * 127);
      dData[p4d + 1] = Math.round(128 + ny * 127);
      dData[p4d + 2] = 128;
      dData[p4d + 3] = 255;
    }

    dispCtx.putImageData(dispImg, 0, 0);
    specCtx.putImageData(specImg, 0, 0);

    return {
      dispUrl: dispCanvas.toDataURL('image/png'),
      specUrl: specCanvas.toDataURL('image/png'),
      scale: scale,
      width: w,
      height: h
    };
  }

  /* ================================================================
     SVG Filter 构建（支持微模糊 + 3 通道光学色散位移折射）
     ================================================================ */
  function buildFilterNode(id, maps, opts) {
    var filter = document.createElementNS(SVG_NS, 'filter');
    filter.setAttribute('id', id);
    filter.setAttribute('x', '0%');
    filter.setAttribute('y', '0%');
    filter.setAttribute('width', '100%');
    filter.setAttribute('height', '100%');
    filter.setAttribute('filterUnits', 'objectBoundingBox');
    filter.setAttribute('primitiveUnits', 'userSpaceOnUse');
    filter.setAttribute('color-interpolation-filters', 'sRGB');

    var blurVal = clamp(Number(opts.blur) || 0, 0, 16);
    var dispersion = clamp(Number(opts.dispersion) || 0, 0, 1.5);
    var scale = maps.scale;

    // 1. 载入物理位移贴图
    var feImg = document.createElementNS(SVG_NS, 'feImage');
    feImg.setAttribute('x', '0');
    feImg.setAttribute('y', '0');
    feImg.setAttribute('width', String(maps.width));
    feImg.setAttribute('height', String(maps.height));
    feImg.setAttribute('preserveAspectRatio', 'none');
    feImg.setAttribute('href', maps.dispUrl);
    feImg.setAttributeNS(XLINK_NS, 'xlink:href', maps.dispUrl);
    feImg.setAttribute('result', 'dispMap');
    filter.appendChild(feImg);

    // 2. 可选背景微模糊（保持高透明度与文字清晰度，避免传统重度毛玻璃）
    var sourceName = 'SourceGraphic';
    if (blurVal > 0.05) {
      var feBlur = document.createElementNS(SVG_NS, 'feGaussianBlur');
      feBlur.setAttribute('in', 'SourceGraphic');
      feBlur.setAttribute('stdDeviation', blurVal.toFixed(2));
      feBlur.setAttribute('edgeMode', 'duplicate');
      feBlur.setAttribute('result', 'softSrc');
      filter.appendChild(feBlur);
      sourceName = 'softSrc';
    }

    // 3. 光学折射位移 + 可选边缘色散（R/G/B 不同折射率轻微分离）
    if (dispersion > 0.03) {
      var delta = dispersion * 0.14;
      var sR = (scale * (1 + delta)).toFixed(2);
      var sG = scale.toFixed(2);
      var sB = (scale * Math.max(0.2, 1 - delta)).toFixed(2);

      // Red channel
      var dR = makeDisplacement(sourceName, 'dispMap', sR, 'dispR');
      var mR = makeChannelMatrix('dispR', '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0', 'chR');
      // Green channel
      var dG = makeDisplacement(sourceName, 'dispMap', sG, 'dispG');
      var mG = makeChannelMatrix('dispG', '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0', 'chG');
      // Blue channel
      var dB = makeDisplacement(sourceName, 'dispMap', sB, 'dispB');
      var mB = makeChannelMatrix('dispB', '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0', 'chB');

      var bRG = document.createElementNS(SVG_NS, 'feBlend');
      bRG.setAttribute('in', 'chR');
      bRG.setAttribute('in2', 'chG');
      bRG.setAttribute('mode', 'screen');
      bRG.setAttribute('result', 'chRG');

      var bRGB = document.createElementNS(SVG_NS, 'feBlend');
      bRGB.setAttribute('in', 'chRG');
      bRGB.setAttribute('in2', 'chB');
      bRGB.setAttribute('mode', 'screen');
      bRGB.setAttribute('result', 'refracted');

      filter.appendChild(dR);
      filter.appendChild(mR);
      filter.appendChild(dG);
      filter.appendChild(mG);
      filter.appendChild(dB);
      filter.appendChild(mB);
      filter.appendChild(bRG);
      filter.appendChild(bRGB);
    } else {
      var dSingle = makeDisplacement(sourceName, 'dispMap', scale.toFixed(2), 'refracted');
      filter.appendChild(dSingle);
    }

    return filter;
  }

  function makeDisplacement(inSrc, inMap, scaleStr, resultName) {
    var el = document.createElementNS(SVG_NS, 'feDisplacementMap');
    el.setAttribute('in', inSrc);
    el.setAttribute('in2', inMap);
    el.setAttribute('scale', scaleStr);
    el.setAttribute('xChannelSelector', 'R');
    el.setAttribute('yChannelSelector', 'G');
    el.setAttribute('result', resultName);
    return el;
  }

  function makeChannelMatrix(inName, values, resultName) {
    var el = document.createElementNS(SVG_NS, 'feColorMatrix');
    el.setAttribute('type', 'matrix');
    el.setAttribute('in', inName);
    el.setAttribute('values', values);
    el.setAttribute('result', resultName);
    return el;
  }

  /* ================================================================
     Hooke 弹簧物理驱动（点击弹性形变 + 指针高光跟随）
     ================================================================ */
  function createSpring(initial, stiffness, damping) {
    return {
      val: initial,
      target: initial,
      vel: 0,
      stiffness: stiffness,
      damping: damping
    };
  }

  function stepSpring(s, dt) {
    var force = -s.stiffness * (s.val - s.target);
    var damp = -s.damping * s.vel;
    var acc = force + damp;
    s.vel += acc * dt;
    s.val += s.vel * dt;
    if (Math.abs(s.val - s.target) < 0.0005 && Math.abs(s.vel) < 0.0005) {
      s.val = s.target;
      s.vel = 0;
      return false;
    }
    return true;
  }

  /* ================================================================
     单实例封装：attach / update / destroy
     ================================================================ */
  function attach(el, userOpts) {
    if (!el) return null;
    if (el.__lgInstance) {
      update(el, userOpts);
      return el.__lgInstance;
    }

    var opts = mergeOpts(DEFAULTS, userOpts);
    var id = 'lg-filter-' + (++uidCounter);

    el.classList.add('lg-surface');
    if (supportsBackdropSvg) {
      el.classList.add('lg-svg-refract');
    } else {
      el.classList.add('lg-css-fallback');
    }

    // 物理高光叠层（仅承担曲面 Fresnel 反射 + 指针动态镜面反射，不阻挡事件）
    var rimLayer = document.createElement('span');
    rimLayer.className = 'lg-rim-layer';
    rimLayer.setAttribute('aria-hidden', 'true');

    var sheenLayer = document.createElement('span');
    sheenLayer.className = 'lg-sheen-layer';
    sheenLayer.setAttribute('aria-hidden', 'true');

    el.insertBefore(sheenLayer, el.firstChild);
    el.insertBefore(rimLayer, el.firstChild);

    var inst = {
      el: el,
      id: id,
      opts: opts,
      filterNode: null,
      rimLayer: rimLayer,
      sheenLayer: sheenLayer,
      lastW: 0,
      lastH: 0,
      ro: null,
      rafId: null,
      lastTime: 0,
      scaleSpring: createSpring(1, opts.spring.stiffness, opts.spring.damping),
      sxSpring: createSpring(0.5, opts.spring.stiffness * 0.45, opts.spring.damping * 0.8),
      sySpring: createSpring(0.25, opts.spring.stiffness * 0.45, opts.spring.damping * 0.8),
      dragX: 0,
      dragY: 0,
      isDragging: false,
      cleanups: []
    };

    function applyVisualVars() {
      var o = inst.opts;
      var op = clamp(Number(o.opacity), 0, 0.75);
      el.style.setProperty('--lg-opacity', op.toFixed(3));
      el.style.setProperty('--lg-specular', clamp(Number(o.specular), 0, 2).toFixed(2));
      el.style.setProperty('--lg-blur', clamp(Number(o.blur), 0, 16) + 'px');
      if (o.radius === 'pill') {
        el.style.borderRadius = '999px';
      } else if (typeof o.radius === 'number' && !isNaN(o.radius)) {
        el.style.borderRadius = o.radius + 'px';
      }
      inst.scaleSpring.stiffness = o.spring.stiffness;
      inst.scaleSpring.damping = o.spring.damping;
    }

    function rebuildOptics(force) {
      var rect = el.getBoundingClientRect();
      var w = Math.round(rect.width);
      var h = Math.round(rect.height);
      if (w < 16 || h < 16) return;
      if (!force && Math.abs(w - inst.lastW) < 2 && Math.abs(h - inst.lastH) < 2) return;
      inst.lastW = w;
      inst.lastH = h;

      var radiusPx = resolveRadiusPx(el, w, h, inst.opts.radius);
      var maps = generateOpticalMaps(w, h, radiusPx, inst.opts);

      // 物理 Fresnel 曲面边缘高光图
      inst.rimLayer.style.backgroundImage = 'url("' + maps.specUrl + '")';
      inst.rimLayer.style.opacity = clamp(inst.opts.specular, 0, 1.5).toFixed(2);

      if (supportsBackdropSvg) {
        var defs = ensureSvgDefs();
        if (inst.filterNode && inst.filterNode.parentNode) {
          inst.filterNode.parentNode.removeChild(inst.filterNode);
        }
        inst.filterNode = buildFilterNode(inst.id, maps, inst.opts);
        defs.appendChild(inst.filterNode);

        // 结合微饱和增强，保留背景鲜活通透感
        var filterStr = 'url(#' + inst.id + ') saturate(135%) brightness(1.03)';
        el.style.backdropFilter = filterStr;
        el.style.webkitBackdropFilter = filterStr;
      } else {
        var fallbackStr = 'blur(' + Math.max(8, inst.opts.blur * 4) + 'px) saturate(180%)';
        el.style.backdropFilter = fallbackStr;
        el.style.webkitBackdropFilter = fallbackStr;
      }
    }

    function runSpringLoop() {
      if (inst.rafId) return;
      inst.lastTime = performance.now();
      function frame(now) {
        var dt = Math.min(0.032, Math.max(0.004, (now - inst.lastTime) / 1000));
        inst.lastTime = now;
        var a1 = stepSpring(inst.scaleSpring, dt);
        var a2 = stepSpring(inst.sxSpring, dt);
        var a3 = stepSpring(inst.sySpring, dt);

        inst.sheenLayer.style.setProperty('--lg-hx', (inst.sxSpring.val * 100).toFixed(1) + '%');
        inst.sheenLayer.style.setProperty('--lg-hy', (inst.sySpring.val * 100).toFixed(1) + '%');

        var sc = inst.scaleSpring.val;
        if (inst.opts.draggable) {
          el.style.transform = 'translate3d(' + inst.dragX.toFixed(1) + 'px,' + inst.dragY.toFixed(1) + 'px,0) scale(' + sc.toFixed(4) + ')';
        } else if (Math.abs(sc - 1) > 0.0005) {
          el.style.transform = 'scale(' + sc.toFixed(4) + ')';
        } else if (!el.classList.contains('is-tilting') && !el.classList.contains('is-magnetizing')) {
          el.style.transform = '';
        }

        if (a1 || a2 || a3) {
          inst.rafId = requestAnimationFrame(frame);
        } else {
          inst.rafId = null;
        }
      }
      inst.rafId = requestAnimationFrame(frame);
    }

    // 悬停高光跟随 + 点击弹簧形变
    if (opts.interactive) {
      var onMove = function (e) {
        var rect = el.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        inst.sxSpring.target = clamp((e.clientX - rect.left) / rect.width, 0, 1);
        inst.sySpring.target = clamp((e.clientY - rect.top) / rect.height, 0, 1);
        el.classList.add('lg-hover');
        runSpringLoop();
      };
      var onLeave = function () {
        el.classList.remove('lg-hover');
        inst.sxSpring.target = 0.35;
        inst.sySpring.target = 0.15;
        inst.scaleSpring.target = 1.0;
        runSpringLoop();
      };
      var onDown = function (e) {
        if (e.target && e.target.closest && e.target.closest('input, textarea, select')) return;
        inst.scaleSpring.target = 0.968;
        runSpringLoop();
      };
      var onUp = function () {
        inst.scaleSpring.target = 1.0;
        runSpringLoop();
      };

      el.addEventListener('mousemove', onMove, { passive: true });
      el.addEventListener('mouseleave', onLeave);
      el.addEventListener('mousedown', onDown);
      window.addEventListener('mouseup', onUp);
      inst.cleanups.push(function () {
        el.removeEventListener('mousemove', onMove);
        el.removeEventListener('mouseleave', onLeave);
        el.removeEventListener('mousedown', onDown);
        window.removeEventListener('mouseup', onUp);
      });
    }

    // 可拖动实时折射支持（拖拽期间持续实时折射背后文字、网格、图像）
    if (opts.draggable) {
      el.classList.add('lg-draggable');
      var startX = 0, startY = 0, origX = 0, origY = 0;

      var onDragStart = function (e) {
        if (e.button && e.button !== 0) return;
        e.preventDefault();
        inst.isDragging = true;
        el.classList.add('lg-dragging');
        startX = e.clientX;
        startY = e.clientY;
        origX = inst.dragX;
        origY = inst.dragY;
        inst.scaleSpring.target = 1.028;
        runSpringLoop();
      };
      var onDragMove = function (e) {
        if (!inst.isDragging) return;
        inst.dragX = origX + (e.clientX - startX);
        inst.dragY = origY + (e.clientY - startY);
        var sc = inst.scaleSpring.val;
        el.style.transform = 'translate3d(' + inst.dragX.toFixed(1) + 'px,' + inst.dragY.toFixed(1) + 'px,0) scale(' + sc.toFixed(4) + ')';
      };
      var onDragEnd = function () {
        if (!inst.isDragging) return;
        inst.isDragging = false;
        el.classList.remove('lg-dragging');
        inst.scaleSpring.target = 1.0;
        runSpringLoop();
      };

      el.addEventListener('mousedown', onDragStart);
      window.addEventListener('mousemove', onDragMove, { passive: true });
      window.addEventListener('mouseup', onDragEnd);
      inst.cleanups.push(function () {
        el.removeEventListener('mousedown', onDragStart);
        window.removeEventListener('mousemove', onDragMove);
        window.removeEventListener('mouseup', onDragEnd);
      });
    }

    // 尺寸变化时自动重建精确的像素级折射位移图
    if (window.ResizeObserver) {
      inst.ro = new ResizeObserver(function () {
        rebuildOptics(false);
      });
      inst.ro.observe(el);
    }

    inst.rebuild = rebuildOptics;
    inst.applyVars = applyVisualVars;

    applyVisualVars();
    // 下一帧布局稳定后生成首次物理位移贴图
    requestAnimationFrame(function () { rebuildOptics(true); });

    el.__lgInstance = inst;
    instances.push(inst);
    return inst;
  }

  function update(el, partialOpts) {
    var inst = el && el.__lgInstance;
    if (!inst) return attach(el, partialOpts);
    inst.opts = mergeOpts(inst.opts, partialOpts);
    inst.applyVars();
    inst.rebuild(true);
    return inst;
  }

  function destroy(el) {
    var inst = el && el.__lgInstance;
    if (!inst) return;
    if (inst.ro) inst.ro.disconnect();
    if (inst.rafId) cancelAnimationFrame(inst.rafId);
    if (inst.filterNode && inst.filterNode.parentNode) {
      inst.filterNode.parentNode.removeChild(inst.filterNode);
    }
    if (inst.rimLayer && inst.rimLayer.parentNode) inst.rimLayer.parentNode.removeChild(inst.rimLayer);
    if (inst.sheenLayer && inst.sheenLayer.parentNode) inst.sheenLayer.parentNode.removeChild(inst.sheenLayer);
    inst.cleanups.forEach(function (fn) { fn(); });
    el.style.backdropFilter = '';
    el.style.webkitBackdropFilter = '';
    el.classList.remove('lg-surface', 'lg-svg-refract', 'lg-css-fallback', 'lg-draggable', 'lg-dragging', 'lg-hover');
    delete el.__lgInstance;
    var idx = instances.indexOf(inst);
    if (idx !== -1) instances.splice(idx, 1);
  }

  function cleanupDetached() {
    for (var i = instances.length - 1; i >= 0; i--) {
      if (!document.body.contains(instances[i].el)) {
        destroy(instances[i].el);
      }
    }
  }

  function create(opts) {
    var el = document.createElement((opts && opts.tag) || 'div');
    if (opts && opts.className) el.className = opts.className;
    if (opts && opts.html) el.innerHTML = opts.html;
    attach(el, opts);
    return el;
  }

  global.LiquidGlass = {
    DEFAULTS: DEFAULTS,
    supportsRealRefraction: supportsBackdropSvg,
    attach: attach,
    update: update,
    destroy: destroy,
    create: create,
    cleanupDetached: cleanupDetached
  };
})(window);
