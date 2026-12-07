/* ==========================================================================
   码尺 CodeRubric · 数据适配层（C5）
   - 对外暴露与 window.Store 完全同名的方法与属性，当前默认代理到本地 localStorage（Store）
   - 后续对接真实后端服务时，只需修改本文件内的模式切换与远程请求映射，业务页面零改动
   - 严格原生 ES5（var + function），无构建、无第三方依赖
   ========================================================================== */

(function (global) {
  'use strict';

  var config = {
    mode: 'local', // 'local' | 'remote'
    baseUrl: '',
    timeoutMs: 8000,
    headers: { 'Content-Type': 'application/json' }
  };

  function getStore() {
    if (!global.Store) {
      throw new Error('Api 适配层初始化失败：请先加载 js/store.js');
    }
    return global.Store;
  }

  /* ------------------------------------------------------------ 配置与通用远程请求 */
  function configure(patch) {
    if (!patch || typeof patch !== 'object') return getConfig();
    if (patch.mode === 'local' || patch.mode === 'remote') config.mode = patch.mode;
    if (typeof patch.baseUrl === 'string') config.baseUrl = patch.baseUrl.replace(/\/+$/, '');
    if (typeof patch.timeoutMs === 'number' && patch.timeoutMs > 0) config.timeoutMs = patch.timeoutMs;
    if (patch.headers && typeof patch.headers === 'object') {
      config.headers = Object.assign({}, config.headers, patch.headers);
    }
    return getConfig();
  }

  function getConfig() {
    return {
      mode: config.mode,
      baseUrl: config.baseUrl,
      timeoutMs: config.timeoutMs,
      headers: Object.assign({}, config.headers)
    };
  }

  /**
   * 预留远程 REST 请求通道（带超时控制，后端上线后供各业务方法按需接入）
   */
  function request(method, path, body) {
    if (!config.baseUrl || typeof global.fetch !== 'function') {
      return Promise.reject(new Error('远程接口未配置或当前环境不支持 fetch'));
    }
    var url = config.baseUrl + (path.charAt(0) === '/' ? path : '/' + path);
    var opts = {
      method: method || 'GET',
      headers: Object.assign({}, config.headers)
    };
    if (body !== undefined && body !== null && opts.method !== 'GET') {
      opts.body = JSON.stringify(body);
    }

    var controller = typeof global.AbortController === 'function' ? new global.AbortController() : null;
    var timer = null;
    if (controller) {
      opts.signal = controller.signal;
      timer = setTimeout(function () { controller.abort(); }, config.timeoutMs);
    }

    return global.fetch(url, opts).then(function (resp) {
      if (timer) clearTimeout(timer);
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      return resp.json();
    }, function (err) {
      if (timer) clearTimeout(timer);
      throw err;
    });
  }

  /* ------------------------------------------------------------ 同步代理封装 */
  function delegate(methodName) {
    return function () {
      var store = getStore();
      return store[methodName].apply(store, arguments);
    };
  }

  /* ------------------------------------------------------------ 本地偏好与草稿存储 */
  var memPref = {};
  function readPref(key) {
    try {
      var raw = global.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return memPref[key] || null;
    }
  }
  function writePref(key, val) {
    memPref[key] = val;
    try { global.localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }
  function removePref(key) {
    delete memPref[key];
    try { global.localStorage.removeItem(key); } catch (e) {}
  }
  function removePrefByPrefix(prefix) {
    Object.keys(memPref).forEach(function (k) {
      if (k.indexOf(prefix) === 0) delete memPref[k];
    });
    try {
      for (var i = global.localStorage.length - 1; i >= 0; i--) {
        var k = global.localStorage.key(i);
        if (k && k.indexOf(prefix) === 0) global.localStorage.removeItem(k);
      }
    } catch (e) {}
  }

  var drafts = {
    load: function (userId, assignmentId) {
      return readPref('cr_draft_' + userId + '_' + assignmentId);
    },
    save: function (userId, assignmentId, data) {
      var payload = {
        code: (data && data.code) || '',
        language: (data && data.language) || 'c',
        savedAt: Date.now()
      };
      writePref('cr_draft_' + userId + '_' + assignmentId, payload);
      return payload;
    },
    clear: function (userId, assignmentId) {
      removePref('cr_draft_' + userId + '_' + assignmentId);
    },
    clearAll: function () {
      removePrefByPrefix('cr_draft_');
    }
  };

  var prefs = {
    getLastLang: function (userId) {
      var v = readPref('cr_last_lang_' + userId);
      return (v === 'c' || v === 'cpp' || v === 'java' || v === 'python') ? v : '';
    },
    setLastLang: function (userId, lang) {
      if (lang === 'c' || lang === 'cpp' || lang === 'java' || lang === 'python') {
        writePref('cr_last_lang_' + userId, lang);
      }
    },
    clearAll: function () {
      removePrefByPrefix('cr_last_lang_');
    }
  };

  /**
   * 按当前班级应交名单统一口径统计提交人数与得分（过滤已转班学生的历史答卷，避免误报已收齐）
   */
  function assignmentStats(assignmentId) {
    var store = getStore();
    var a = store.getAssignment(assignmentId);
    if (!a) return { total: 0, submitted: 0, avg: 0, full: 0, pass: 0 };
    var students = store.classStudents(a.className);
    var inClass = {};
    students.forEach(function (stu) { inClass[stu.id] = true; });
    var subs = store.listSubmissions({ assignmentId: assignmentId }).filter(function (s) {
      return !!inClass[s.studentId];
    });
    var sum = subs.reduce(function (acc, s) { return acc + (s.score || 0); }, 0);
    return {
      total: students.length,
      submitted: subs.length,
      avg: subs.length ? Math.round(sum / subs.length) : 0,
      full: subs.filter(function (s) { return s.score >= s.max; }).length,
      pass: subs.filter(function (s) { return s.score >= 60; }).length
    };
  }

  function resetAll() {
    drafts.clearAll();
    prefs.clearAll();
    return getStore().resetAll();
  }

  /* ------------------------------------------------------------ 统一对外接口（与 Store 同名） */
  var Api = {
    // 适配层元信息与远程预留接口
    configure: configure,
    getConfig: getConfig,
    request: request,
    drafts: drafts,
    prefs: prefs,

    // 用户与会话
    login: delegate('login'),
    logout: delegate('logout'),
    currentUser: delegate('currentUser'),
    userById: delegate('userById'),
    listUsers: delegate('listUsers'),
    addUser: delegate('addUser'),
    updateUser: delegate('updateUser'),
    deleteUser: delegate('deleteUser'),

    // 班级与题目
    classes: delegate('classes'),
    listAssignments: delegate('listAssignments'),
    getAssignment: delegate('getAssignment'),
    addAssignment: delegate('addAssignment'),
    updateAssignment: delegate('updateAssignment'),
    deleteAssignment: delegate('deleteAssignment'),

    // 提交记录与统计
    listSubmissions: delegate('listSubmissions'),
    getSubmission: delegate('getSubmission'),
    findSubmission: delegate('findSubmission'),
    addSubmission: delegate('addSubmission'),
    classStudents: delegate('classStudents'),
    assignmentStats: assignmentStats,

    // 过程数据与能力画像
    addEvent: delegate('addEvent'),
    listEvents: delegate('listEvents'),
    addChat: delegate('addChat'),
    listChats: delegate('listChats'),
    abilities: delegate('abilities'),
    abilityLevel: delegate('abilityLevel'),

    // 权限管理
    permsFor: delegate('permsFor'),
    setPerms: delegate('setPerms'),
    can: delegate('can'),

    // 系统设置与维护
    settings: delegate('settings'),
    saveSettings: delegate('saveSettings'),
    exportData: delegate('exportData'),
    resetAll: resetAll,
    counts: delegate('counts')
  };

  Object.defineProperty(Api, 'persistent', {
    enumerable: true,
    get: function () {
      return config.mode === 'remote' ? true : !!getStore().persistent;
    }
  });

  Object.defineProperty(Api, 'mode', {
    enumerable: true,
    get: function () { return config.mode; }
  });

  global.Api = Api;
})(window);
