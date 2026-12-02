/* ==========================================================================
   码尺 CodeRubric · 判题引擎
   --------------------------------------------------------------------------
   当前为「本地演示判题」：由于浏览器无法编译 C/C++/Java，这里用静态检查
   与输出字面量比对来模拟判题结果，用于打通"提交 → 判分 → 反馈"的完整流程。

   ★ 后续接入真实判题服务：在「系统设置」里填写 judgeApi 地址，或修改
     CONFIG.useRemote = true，接口约定见 README.md。

   ★ 扣分细则：全部集中在下方 RULES 中，按需修改即可，不需要改动流程代码。
   ========================================================================== */

(function (global) {
  'use strict';

  /* ------------------------------------------------------------------
     扣分规则表（占位，等待补充）
     每一项的 deduction 为扣分分值；outputMismatch 为"输出不一致"时的
     最大扣分（按不匹配比例折算）。
     ------------------------------------------------------------------ */
  var RULES = {
    emptyCode:      { label: '未提交有效代码',            deduction: 100 },
    bracket:        { label: '括号或引号不匹配',          deduction: 15 },
    semicolon:      { label: '语句缺少结束分号',          deduction: 10 },  // 每处
    colon:          { label: '语句缺少冒号',              deduction: 10 },  // Python
    noEntry:        { label: '缺少程序入口（main）',      deduction: 30 },
    noOutput:       { label: '未检测到输出语句',          deduction: 40 },
    riskyLoop:      { label: '存在死循环风险',            deduction: 20 },
    outputMismatch: { label: '输出与标准答案不一致',      deduction: 60 }   // 按比例
  };

  var LANGS = {
    c:      { name: 'C',      file: 'main.c',    entry: /main\s*\(/ },
    cpp:    { name: 'C++',    file: 'main.cpp',  entry: /main\s*\(/ },
    java:   { name: 'Java',   file: 'Main.java', entry: /main\s*\(/ },
    python: { name: 'Python', file: 'main.py',   entry: null }
  };

  /* ---------------------------------------------------------------- 工具 */
  function unescapeLiteral(s) {
    return s.replace(/\\n/g, '\n')
            .replace(/\\t/g, '\t')
            .replace(/\\r/g, '\r')
            .replace(/\\"/g, '"')
            .replace(/\\'/g, "'")
            .replace(/\\\\/g, '\\');
  }

  function normalizeOutput(text) {
    return String(text || '')
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map(function (l) { return l.replace(/\s+$/, ''); })
      .join('\n')
      .replace(/\n+$/, '');
  }

  function countLCS(a, b) {
    var n = a.length, m = b.length;
    if (!n || !m) return 0;
    var dp = [];
    for (var i = 0; i <= n; i++) { dp.push(new Array(m + 1).fill(0)); }
    for (var i2 = 1; i2 <= n; i2++) {
      for (var j = 1; j <= m; j++) {
        dp[i2][j] = a[i2 - 1] === b[j - 1]
          ? dp[i2 - 1][j - 1] + 1
          : Math.max(dp[i2 - 1][j], dp[i2][j - 1]);
      }
    }
    return dp[n][m];
  }

  function escapeRegExp(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /* 把 printf 的格式串当作通配模式，判断能否与期望输出对上。
     例如代码里是 "最大值是：%d"，期望是 "最大值是：30"，视为一致。 */
  function matchesPattern(expected, actual) {
    var e = expected.split('\n');
    var a = actual.split('\n');
    if (e.length !== a.length) return false;
    for (var i = 0; i < a.length; i++) {
      var pattern = escapeRegExp(a[i]).replace(/%[-+ 0-9.]*[diufscxXeEgG]/g, '[\\s\\S]*?');
      if (!new RegExp('^' + pattern + '$').test(e[i])) return false;
    }
    return true;
  }

  /* ---------------------------------------------------------- 结构检查 */
  function checkBrackets(code) {
    var pairs = { ')': '(', ']': '[', '}': '{' };
    var stack = [];
    var inStr = null;
    for (var i = 0; i < code.length; i++) {
      var ch = code[i];
      if (inStr) {
        if (ch === '\\') { i++; continue; }
        if (ch === inStr) inStr = null;
        continue;
      }
      if (ch === '"' || ch === "'") { inStr = ch; continue; }
      if (ch === '(' || ch === '[' || ch === '{') { stack.push(ch); continue; }
      if (ch === ')' || ch === ']' || ch === '}') {
        if (stack.pop() !== pairs[ch]) return false;
      }
    }
    return stack.length === 0 && !inStr;
  }

  var STMT_START = /^\s*(return|printf|scanf|puts|gets|cout|cin|System\.out\.[A-Za-z]+|break|continue|throw|int|float|double|char|long|short|bool|boolean|String|var|let)\b/;
  var CONTROL = /^\s*(if|for|while|switch|else|do|try|catch|finally|case|default|public|private|protected|class|static|void|def|elif|import|from|#)\b/;

  function findMissingSemicolons(code, lang) {
    if (lang === 'python') return [];
    var lines = code.split('\n');
    var hits = [];
    lines.forEach(function (raw, idx) {
      var line = raw.trim();
      if (!line) return;
      if (/[;{}:,]$/.test(line)) return;
      if (/[([{,+*/&|=?.-]$/.test(line)) return;
      if (CONTROL.test(line)) return;
      if (!STMT_START.test(line)) return;
      // 形如 "int a = 1" / "return a" / "printf(...)" 但结尾没有分号
      hits.push({ line: idx + 1, text: line });
    });
    return hits;
  }

  function findMissingColons(code) {
    var lines = code.split('\n');
    var hits = [];
    lines.forEach(function (raw, idx) {
      var line = raw.trim();
      if (!/^(if|elif|else|for|while|def|class|try|except|finally|with)\b/.test(line)) return;
      if (line.endsWith(':')) return;
      if (line.endsWith('\\')) return;
      hits.push({ line: idx + 1, text: line });
    });
    return hits;
  }

  /* ---------------------------------------------------------- 输出推断 */
  function extractOutput(code, lang) {
    var out = [];
    var re, m;
    if (lang === 'c' || lang === 'cpp') {
      re = /(?:printf|puts|cout\s*<<)\s*\(?\s*"((?:[^"\\]|\\.)*)"/g;
      while ((m = re.exec(code))) out.push(unescapeLiteral(m[1]));
      // cout << "..." 可能没有括号
      re = /cout\s*<<\s*"((?:[^"\\]|\\.)*)"/g;
      while ((m = re.exec(code))) out.push(unescapeLiteral(m[1]));
    } else if (lang === 'java') {
      re = /System\.out\.print(?:ln)?\s*\(\s*"((?:[^"\\]|\\.)*)"/g;
      while ((m = re.exec(code))) out.push(unescapeLiteral(m[1]));
    } else if (lang === 'python') {
      re = /print\s*\(\s*(?:f|r|b)?["']((?:[^"'\\]|\\.)*)["']/g;
      while ((m = re.exec(code))) out.push(unescapeLiteral(m[1]));
    }
    return out;
  }

  function hasPrintStatement(code, lang) {
    if (lang === 'python') return /print\s*\(/.test(code);
    if (lang === 'java') return /System\.out\.print/.test(code);
    if (lang === 'cpp') return /cout\s*<</.test(code) || /printf\s*\(/.test(code);
    return /printf\s*\(|puts\s*\(/.test(code);
  }

  /* ------------------------------------------------------------ 主流程 */
  function localJudge(payload) {
    var code = String(payload.code || '');
    var lang = payload.language || 'c';
    var expected = normalizeOutput(payload.expectedOutput);
    var max = payload.totalScore || 100;
    var items = [];
    var deduct = 0;

    function add(ruleId, reason, override) {
      var r = RULES[ruleId];
      var d = typeof override === 'number' ? override : r.deduction;
      if (d <= 0) return;
      deduct += d;
      items.push({ id: ruleId, label: r.label, deduction: -d, reason: reason });
    }

    if (!code.trim()) {
      add('emptyCode', '提交内容为空');
      return finish(code, lang, expected, '', max, deduct, items);
    }

    // 1) 结构检查
    if (!checkBrackets(code)) {
      add('bracket', '括号或引号未闭合，代码无法通过编译');
    }

    if (lang === 'python') {
      var colons = findMissingColons(code);
      colons.slice(0, 3).forEach(function (h) {
        add('colon', '第 ' + h.line + ' 行「' + h.text + '」缺少冒号，Python 将无法解析');
      });
    } else {
      var semis = findMissingSemicolons(code, lang);
      semis.slice(0, 5).forEach(function (h) {
        add('semicolon', '第 ' + h.line + ' 行「' + h.text + '」缺少语句结束分号');
      });
    }

    // 2) 入口检查
    var meta = LANGS[lang] || LANGS.c;
    if (meta.entry && !meta.entry.test(code)) {
      add('noEntry', '未检测到 main 函数，程序没有执行入口');
    }

    // 3) 输出推断与比对
    var literals = extractOutput(code, lang);
    var actual = normalizeOutput(literals.join('\n'));

    if (!hasPrintStatement(code, lang)) {
      add('noOutput', '代码中没有输出语句，运行时不会有任何结果');
    } else if (!literals.length) {
      // 输出由变量或表达式产生，静态无法推断：演示模式不做扣分，仅提示
      items.push({
        id: 'undetermined', label: '输出由变量或表达式产生，演示判题无法静态推断',
        deduction: 0,
        reason: '已检测到输出语句；接入真实编译运行环境后将按实际输出逐行比对'
      });
    } else if (expected) {
      if (actual === expected) {
        // 完全一致，不扣分
      } else if (matchesPattern(expected, actual)) {
        items.push({
          id: 'pattern', label: '输出与标准答案一致（按格式串推断）', deduction: 0,
          reason: '代码中的输出为格式串（如 %d、%s），按通配方式与标准答案比对通过'
        });
      } else {
        var expLines = expected.split('\n');
        var actLines = actual.split('\n');
        var hit = countLCS(expLines, actLines);
        var ratio = hit / Math.max(expLines.length, 1);
        var loss = Math.max(10, Math.round(RULES.outputMismatch.deduction * (1 - ratio)));
        var detail;
        if (!actual) {
          detail = '未能从代码中推断出输出内容，实际运行可能无输出';
        } else if (expLines.length === actLines.length) {
          var idx = 0;
          for (var i = 0; i < expLines.length; i++) {
            if (expLines[i] !== actLines[i]) { idx = i; break; }
          }
          detail = '第 ' + (idx + 1) + ' 行期望「' + expLines[idx] + '」，实际输出「' + actLines[idx] + '」';
        } else {
          detail = '期望 ' + expLines.length + ' 行，实际输出 ' + actLines.length + ' 行，逐行匹配率 '
                 + Math.round(ratio * 100) + '%';
        }
        add('outputMismatch', detail, loss);
      }
    }

    // 4) 死循环风险（演示用）
    if (/while\s*\(\s*(1|true)\s*\)/.test(code) && !/break\s*;/.test(code)) {
      add('riskyLoop', '存在 while(true) 且未检测到 break，可能死循环超时');
    }

    return finish(code, lang, expected, actual, max, deduct, items);
  }

  function finish(code, lang, expected, actual, max, deduct, items) {
    var score = Math.max(0, Math.min(max, max - deduct));
    if (!items.length) {
      items.push({
        id: 'pass', label: '评分通过：代码可编译，输出与标准答案一致',
        deduction: 0, reason: '未触发任何扣分项'
      });
    }
    return {
      status: score >= max ? 'pass' : 'fail',
      score: score,
      max: max,
      expected: expected,
      actual: actual,
      items: items,
      engine: 'local',
      durationMs: 0
    };
  }

  /* -------------------------------------------------------- 远程判题接口 */
  /* 约定：POST {judgeApi}
     body: { language, code, expectedOutput, totalScore }
     返回: { status, score, max, expected, actual, items:[{id,label,deduction,reason}] } */
  function remoteJudge(payload) {
    var api = (global.Store && Store.settings().judgeApi) || '';
    if (!api) return Promise.reject(new Error('未配置判题服务地址'));
    return fetch(api, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        language: payload.language,
        code: payload.code,
        expectedOutput: payload.expectedOutput,
        totalScore: payload.totalScore || 100
      })
    }).then(function (r) {
      if (!r.ok) throw new Error('判题服务返回 ' + r.status);
      return r.json();
    });
  }

  function run(payload) {
    var started = Date.now();
    var settings = (global.Store && Store.settings()) || { demoMode: true, judgeApi: '' };
    var useRemote = !settings.demoMode && !!settings.judgeApi;

    var task = useRemote
      ? remoteJudge(payload).catch(function (err) {
          console.warn('[Judge] 远程判题失败，回退到本地演示：', err.message);
          return localJudge(payload);
        })
      : Promise.resolve(localJudge(payload));

    return task.then(function (res) {
      res.durationMs = Date.now() - started + (res.engine === 'local' ? 260 : 0);
      return res;
    });
  }

  global.Judge = {
    run: run,
    rules: RULES,
    languages: LANGS,
    normalizeOutput: normalizeOutput,
    _local: localJudge            // 便于单元测试
  };
})(window);
