/* ==========================================================================
   码尺 CodeRubric · 前端应用
   路由：#/{role}/{module}/...
   角色：student / teacher / admin
   ========================================================================== */

(function () {
  'use strict';

  var app = document.getElementById('app');
  var modalRoot = document.getElementById('modal-root');
  var toastRoot = document.getElementById('toast-root');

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

  function fmtDate(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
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

  function fmtDuration(sec) {
    if (!sec) return '—';
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ' 分 ' + pad(s) + ' 秒';
  }

  function toast(msg, type) {
    var el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    el.textContent = msg;
    toastRoot.appendChild(el);
    setTimeout(function () {
      el.style.opacity = '0';
      el.style.transform = 'translateX(12px)';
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
    function close() { mask.remove(); document.removeEventListener('keydown', onKey); }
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
        body: '<p style="font-size:14px;line-height:1.8">' + esc(text) + '</p>',
        footer: '<button class="btn btn-ghost" data-no>取消</button>'
              + '<button class="btn btn-danger" data-yes>' + esc(okText || '确认') + '</button>'
      });
      m.root.querySelector('[data-no]').onclick = function () { m.close(); resolve(false); };
      m.root.querySelector('[data-yes]').onclick = function () { m.close(); resolve(true); };
    });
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
    edit: '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M11.3 2.3l2.4 2.4-8 8H3.3v-2.4l8-8z"/><path d="M9.7 3.9l2.4 2.4"/></svg>',
    clock: '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="8" cy="8" r="6"/><path d="M8 4.6V8l2.4 1.6"/></svg>',
    list: '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M5 4h8M5 8h8M5 12h8M2.6 4h.01M2.6 8h.01M2.6 12h.01"/></svg>',
    file: '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M9 2.5H4.5v11h7v-8L9 2.5z"/><path d="M9 2.5v3h2.5"/></svg>',
    star: '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M8 2.2l1.8 3.7 4 .5-2.9 2.8.8 4-3.7-2-3.7 2 .8-4L2.2 6.4l4-.5L8 2.2z"/></svg>',
    users: '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="6" cy="6" r="2.4"/><path d="M1.8 13.2c.5-2.2 2.2-3.4 4.2-3.4s3.7 1.2 4.2 3.4"/><path d="M11 4.2a2 2 0 010 3.8M12.2 13.2c-.2-.9-.6-1.6-1.1-2.2"/></svg>',
    lock: '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3.2" y="7" width="9.6" height="6.4" rx="1.4"/><path d="M5.4 7V5.2a2.6 2.6 0 015.2 0V7"/></svg>',
    gear: '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="8" cy="8" r="2.2"/><path d="M8 1.6v1.6M8 12.8v1.6M1.6 8h1.6M12.8 8h1.6M3.5 3.5l1.1 1.1M11.4 11.4l1.1 1.1M12.5 3.5l-1.1 1.1M4.6 11.4l-1.1 1.1"/></svg>',
    chart: '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M2.5 13.5h11"/><rect x="3.6" y="8" width="2.2" height="5.5"/><rect x="7" y="5" width="2.2" height="8.5"/><rect x="10.4" y="9.5" width="2.2" height="4"/></svg>',
    route: '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="4" cy="4" r="1.6"/><circle cx="12" cy="12" r="1.6"/><path d="M5.6 4h4.2a2.2 2.2 0 010 4.4H6.2a2.2 2.2 0 000 4.4h4.2"/></svg>'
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
    // 测试/截图用：?as=teacher|student|admin 自动登录
    var params = new URLSearchParams(location.search);
    var as = params.get('as');
    if (as && !Store.currentUser()) {
      var map = { teacher: 'teacher1', student: 'student1', admin: 'admin' };
      var pwd = as === 'admin' ? 'admin123' : '123456';
      if (map[as]) Store.login(map[as], pwd);
    }
    window.addEventListener('hashchange', render);
    render();
  }

  function render() {
    var user = Store.currentUser();
    if (!user) { renderLogin(); return; }
    renderShell(user);
    route(user);
  }

  /* ================================================================
     登录页
     ================================================================ */
  var loginRole = 'student';

  function renderLogin() {
    app.innerHTML = ''
      + '<div class="login">'
      + '  <div class="login-brand">'
      + '    <div class="brand-mark">'
      + '      <div class="brand-logo">码</div>'
      + '      <div><div class="brand-name">码尺 CodeRubric</div><div class="brand-sub">SMART GRADING</div></div>'
      + '    </div>'
      + '    <div class="login-hero">'
      + '      <h1>提交即出分<br><span>每一分都有据可查</span></h1>'
      + '      <p>面向高校程序设计课程的细粒度智能评分系统：学生在线编码提交，系统自动编译、运行、比对输出，秒级反馈得分与扣分理由。</p>'
      + '      <ul class="login-points">'
      + '        <li><i>01</i><div>教师布置作业与考试，配置评分标准，无需逐份批改</div></li>'
      + '        <li><i>02</i><div>学生提交 C / C++ / Java / Python 代码，即时获得分数与逐条反馈</div></li>'
      + '        <li><i>03</i><div>管理员统一管理教师、学生账号与各端功能权限</div></li>'
      + '      </ul>'
      + '    </div>'
      + '    <div class="login-foot">第五届“京彩大创”参赛作品 · 系统原型 v1.0</div>'
      + '  </div>'
      + '  <div class="login-panel">'
      + '    <div class="login-card">'
      + '      <h2>登录</h2>'
      + '      <p class="hint">选择身份后使用对应账号进入系统</p>'
      + '      <div class="role-tabs">'
      + '        <button class="role-tab' + (loginRole === 'student' ? ' active' : '') + '" data-role="student">学生端</button>'
      + '        <button class="role-tab' + (loginRole === 'teacher' ? ' active' : '') + '" data-role="teacher">教师端</button>'
      + '        <button class="role-tab' + (loginRole === 'admin' ? ' active' : '') + '" data-role="admin">管理员端</button>'
      + '      </div>'
      + '      <form id="login-form" autocomplete="off">'
      + '        <div class="field"><label>账号</label><input class="input" name="username" placeholder="请输入账号" value="' + (loginRole === 'admin' ? 'admin' : loginRole === 'teacher' ? 'teacher1' : 'student1') + '"></div>'
      + '        <div class="field"><label>密码</label><input class="input" type="password" name="password" placeholder="请输入密码" value="' + (loginRole === 'admin' ? 'admin123' : '123456') + '"></div>'
      + '        <button class="btn btn-primary btn-block" type="submit">进入系统</button>'
      + '      </form>'
      + '      <div class="demo-accounts">'
      + '        <p>演示账号（点击自动填入）</p>'
      + '        <div class="demo-list">'
      + '          <div class="demo-item" data-u="student1" data-p="123456"><span>学生 · 张浩</span><code>student1 / 123456</code></div>'
      + '          <div class="demo-item" data-u="teacher1" data-p="123456"><span>教师 · 李明远</span><code>teacher1 / 123456</code></div>'
      + '          <div class="demo-item" data-u="admin" data-p="admin123"><span>管理员 · 王建国</span><code>admin / admin123</code></div>'
      + '        </div>'
      + '      </div>'
      + '    </div>'
      + '  </div>'
      + '</div>';

    app.querySelectorAll('.role-tab').forEach(function (btn) {
      btn.onclick = function () {
        loginRole = btn.dataset.role;
        renderLogin();
      };
    });
    app.querySelectorAll('.demo-item').forEach(function (item) {
      item.onclick = function () {
        app.querySelector('[name=username]').value = item.dataset.u;
        app.querySelector('[name=password]').value = item.dataset.p;
      };
    });
    app.querySelector('#login-form').onsubmit = function (e) {
      e.preventDefault();
      var u = this.username.value, p = this.password.value;
      var res = Store.login(u, p);
      if (!res.ok) { toast(res.msg, 'err'); return; }
      var role = res.user.role;
      location.hash = '#/'.slice(0, 0) + '#' + (firstAllowedPath(role) || homePath(role));
      render();
    };
  }

  /* ================================================================
     框架
     ================================================================ */
  function renderShell(user) {
    var nav = NAV[user.role] || [];
    var navHTML = nav.map(function (group) {
      var items = group.items.filter(function (it) { return Store.can(user.role, it.id); });
      if (!items.length) return '';
      return '<div class="nav-group">'
        + '<div class="nav-title">' + esc(group.group) + '</div>'
        + items.map(function (it) {
            return '<div class="nav-item" data-path="' + it.path + '" data-module="' + it.id + '">'
              + '<span class="ic">' + (ICONS[it.icon] || '') + '</span>'
              + '<span>' + esc(it.label) + '</span></div>';
          }).join('')
        + '</div>';
    }).join('');

    app.innerHTML = ''
      + '<div class="layout">'
      + '  <aside class="sidebar">'
      + '    <div class="brand-mark">'
      + '      <div class="brand-logo">码</div>'
      + '      <div><div class="brand-name">码尺 CodeRubric</div><div class="brand-sub">' + ROLE_LABEL[user.role] + '</div></div>'
      + '    </div>'
      + '    <nav>' + navHTML + '</nav>'
      + '    <div class="sidebar-foot">v1.0 原型 · 第五届京彩大创参赛作品</div>'
      + '  </aside>'
      + '  <div class="main">'
      + '    <header class="topbar">'
      + '      <div class="crumb" id="crumb"></div>'
      + '      <div class="topbar-right">'
      + '        <div class="who"><strong>' + esc(user.name) + '</strong><span>' + esc(user.title || (user.role === 'student' ? user.className : '')) + '</span></div>'
      + '        <div class="avatar">' + esc(user.name.slice(0, 1)) + '</div>'
      + '        <button class="btn btn-ghost btn-sm" id="logout">退出</button>'
      + '      </div>'
      + '    </header>'
      + '    <main class="content" id="view"></main>'
      + '  </div>'
      + '</div>';

    app.querySelector('#logout').onclick = function () {
      Store.logout();
      location.hash = '';
      render();
    };
    app.querySelectorAll('.nav-item').forEach(function (el) {
      el.onclick = function () {
        location.hash = '#' + el.dataset.path;
      };
    });
  }

  function setActiveNav(moduleId) {
    app.querySelectorAll('.nav-item').forEach(function (el) {
      el.classList.toggle('active', el.dataset.module === moduleId);
    });
  }

  function setCrumb(text) {
    var el = app.querySelector('#crumb');
    if (el) el.innerHTML = text;
  }

  /* ================================================================
     路由
     ================================================================ */
  function currentPath() {
    var h = location.hash.replace(/^#/, '');
    return h || '';
  }

  function route(user) {
    var path = currentPath();
    var seg = path.split('?')[0].split('/').filter(Boolean);

    if (!path || seg[0] !== user.role) {
      location.hash = '#' + (firstAllowedPath(user.role) || homePath(user.role));
      return;
    }

    var moduleId = routeModule(seg);
    if (moduleId && !Store.can(user.role, moduleId)) {
      renderForbidden(moduleId);
      return;
    }

    var view = app.querySelector('#view');
    setActiveNav(moduleId);

    try {
      if (seg[0] === 'teacher') routeTeacher(seg, view, user);
      else if (seg[0] === 'student') routeStudent(seg, view, user);
      else routeAdmin(seg, view, user);
    } catch (err) {
      console.error(err);
      view.innerHTML = '<div class="card"><div class="card-body"><div class="empty"><div class="ic">!</div><h4>页面渲染失败</h4><p>' + esc(err.message) + '</p></div></div></div>';
    }
  }

  function routeModule(seg) {
    if (seg[0] === 'teacher') {
      if (seg[1] === 'homework' && seg[2] === 'new') return 't.homework.new';
      if (seg[1] === 'exam' && seg[2] === 'new') return 't.exam.new';
      if (seg[1] === 'homework') return 't.homework.view';
      if (seg[1] === 'exam') return 't.exam.view';
      if (seg[1] === 'insight') return 't.insight';
    }
    if (seg[0] === 'student') {
      if (seg[1] === 'homework') return 's.homework';
      if (seg[1] === 'exam') return 's.exam';
      if (seg[1] === 'work') return 's.homework';
      if (seg[1] === 'scores') return 's.scores';
      if (seg[1] === 'track') return 's.track';
    }
    if (seg[0] === 'admin') {
      if (seg[1] === 'users') return 'a.users';
      if (seg[1] === 'perms') return 'a.perms';
      if (seg[1] === 'settings') return 'a.settings';
    }
    return null;
  }

  function renderForbidden(moduleId) {
    var user = Store.currentUser();
    app.querySelector('#view').innerHTML = ''
      + '<div class="card"><div class="card-body">'
      + '  <div class="empty"><div class="ic">锁</div>'
      + '    <h4>暂无访问权限</h4>'
      + '    <p>当前角色无权访问「' + esc(MODULE_LABEL[moduleId] || '该模块') + '」，请联系管理员在「权限管理」中开通。</p>'
      + '    <p style="margin-top:16px"><button class="btn btn-primary" id="go-home">返回可用页面</button></p>'
      + '  </div></div></div>';
    var btn = app.querySelector('#go-home');
    if (btn) btn.onclick = function () {
      location.hash = '#' + (firstAllowedPath(user.role) || homePath(user.role));
    };
  }

  /* ================================================================
     教师端
     ================================================================ */
  function routeTeacher(seg, view, user) {
    if (seg[1] === 'homework' && seg[2] === 'new') return pageAssignForm(view, user, 'homework');
    if (seg[1] === 'exam' && seg[2] === 'new') return pageAssignForm(view, user, 'exam');
    if (seg[1] === 'homework' && seg[2]) return pageAssignDetail(view, user, seg[2], 'homework');
    if (seg[1] === 'exam' && seg[2]) return pageAssignDetail(view, user, seg[2], 'exam');
    if (seg[1] === 'insight') return pageInsight(view, user);
    if (seg[1] === 'homework') return pageAssignList(view, user, 'homework');
    if (seg[1] === 'exam') return pageAssignList(view, user, 'exam');
    view.innerHTML = '';
  }

  /* -------------------------------------------------- 布置作业 / 考试 */
  function pageAssignForm(view, user, type) {
    var isExam = type === 'exam';
    setCrumb('<b>' + (isExam ? '考试布置' : '作业布置') + '</b>');

    var list = Store.listAssignments({ type: type, teacherId: user.id });

    view.innerHTML = ''
      + '<div class="page-head">'
      + '  <div><h2>' + (isExam ? '考试布置' : '作业布置') + '</h2>'
      + '  <p>' + (isExam ? '发布考试题目，学生开考后限时作答，交卷即自动判分' : '发布编程作业，学生提交后由系统自动编译、运行并评分') + '</p></div>'
      + '</div>'
      + '<div class="card">'
      + '  <div class="card-head"><h3>新建' + (isExam ? '考试' : '作业') + '</h3><span class="sub">带 * 为必填项</span></div>'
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
      + '          <textarea class="textarea" name="description" rows="5" placeholder="描述题目要求、输入输出格式，例如：&#10;从键盘读入三个整数，输出其中的最大值。&#10;输入示例：12 30 25&#10;输出示例：最大值是：30" required></textarea>'
      + '          <div class="form-tip">建议写清输入格式与输出格式，学生端会原样展示。</div></div>'
      + '        <div class="field full"><label>标准答案输出 *</label>'
      + '          <textarea class="code" name="expectedOutput" rows="4" placeholder="这里填写程序正确运行后的完整输出，系统会逐行比对">'
      + '          </textarea>'
      + '          <div class="form-tip">判题时把学生的实际输出与这段内容逐行比对，完全一致即满分。</div></div>'
      + '        <div class="field full"><label>初始代码（可选）</label>'
      + '          <textarea class="code" name="starterCode" rows="6" placeholder="学生打开题目时看到的代码框架"></textarea>'
      + '          <div class="form-tip">切换语言时会自动填充该语言的默认框架。</div></div>'
      + '      </div>'
      + '      <div class="row" style="margin-top:18px">'
      + '        <button class="btn btn-primary" type="submit">' + (isExam ? '发布考试' : '发布作业') + '</button>'
      + '        <button class="btn btn-ghost" type="reset">清空</button>'
      + '        <span class="spacer"></span>'
      + '        <span class="muted" style="font-size:12px">发布后学生端立即可见</span>'
      + '      </div>'
      + '    </form>'
      + '  </div>'
      + '</div>'
      + '<div class="card">'
      + '  <div class="card-head"><h3>已发布的' + (isExam ? '考试' : '作业') + '</h3><span class="sub">共 ' + list.length + ' 条</span></div>'
      + '  <div class="card-body tight">' + assignTable(list, type) + '</div>'
      + '</div>';

    var form = view.querySelector('#assign-form');
    var langSel = form.language;
    var starter = form.starterCode;
    starter.value = starterFor(langSel.value);
    var lastAuto = starter.value;

    langSel.onchange = function () {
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
      toast((isExam ? '考试' : '作业') + '《' + item.title + '》已发布，学生端已同步', 'ok');
      pageAssignForm(view, user, type);
    };

    bindAssignTable(view, type);
  }

  function assignTable(list, type) {
    if (!list.length) {
      return '<div class="empty"><div class="ic">空</div><h4>还没有发布' + (type === 'exam' ? '考试' : '作业') + '</h4>'
        + '<p>在上方表单中填写题目信息并发布</p></div>';
    }
    return '<div class="table-wrap"><table class="tb"><thead><tr>'
      + '<th>题目</th><th>班级</th><th>语言</th><th>截止时间</th><th>提交情况</th><th>平均分</th><th style="text-align:right">操作</th>'
      + '</tr></thead><tbody>'
      + list.map(function (a) {
          var st = Store.assignmentStats(a.id);
          var pct = st.total ? Math.round(st.submitted / st.total * 100) : 0;
          return '<tr>'
            + '<td><div class="cell-strong">' + esc(a.title) + '</div>'
            + '<div class="cell-sub">发布 ' + relTime(a.createdAt) + (a.duration ? ' · 限时 ' + a.duration + ' 分钟' : '') + '</div></td>'
            + '<td>' + esc(a.className) + '</td>'
            + '<td><span class="tag-lang">' + langName(a.language) + '</span></td>'
            + '<td>' + fmtTime(a.deadline) + '</td>'
            + '<td style="min-width:150px"><div class="row"><span class="mono">' + st.submitted + '/' + st.total + '</span>'
            + '<div class="bar" style="flex:1;min-width:60px"><i style="width:' + pct + '%"></i></div></div></td>'
            + '<td class="mono">' + (st.submitted ? st.avg : '—') + '</td>'
            + '<td><div class="td-actions">'
            + '<button class="btn btn-ghost btn-sm" data-open="' + a.id + '">查看提交</button>'
            + '<button class="btn btn-danger btn-sm" data-del="' + a.id + '">删除</button>'
            + '</div></td></tr>';
        }).join('')
      + '</tbody></table></div>';
  }

  function bindAssignTable(view, type) {
    view.querySelectorAll('[data-open]').forEach(function (btn) {
      btn.onclick = function () {
        location.hash = '#/' + (type === 'exam' ? 'teacher/exam/' : 'teacher/homework/') + btn.dataset.open;
      };
    });
    view.querySelectorAll('[data-del]').forEach(function (btn) {
      btn.onclick = function () {
        var a = Store.getAssignment(btn.dataset.del);
        if (!a) return;
        confirmBox('确定删除《' + a.title + '》吗？该题目下已提交的答卷也会一并删除，操作不可恢复。', '删除')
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
    setCrumb('<b>' + (isExam ? '试卷查看' : '作业查看') + '</b>');
    var list = Store.listAssignments({ type: type, teacherId: user.id });

    var totalSub = list.reduce(function (n, a) { return n + Store.listSubmissions({ assignmentId: a.id }).length; }, 0);
    var allScores = [];
    list.forEach(function (a) {
      Store.listSubmissions({ assignmentId: a.id }).forEach(function (s) { allScores.push(s.score); });
    });
    var avg = allScores.length ? Math.round(allScores.reduce(function (x, y) { return x + y; }, 0) / allScores.length) : 0;

    view.innerHTML = ''
      + '<div class="page-head"><div><h2>' + (isExam ? '试卷查看' : '作业查看') + '</h2>'
      + '<p>' + (isExam ? '查看考试题目与学生答卷' : '查看已布置作业的提交情况与自动评分结果') + '</p></div></div>'
      + '<div class="stats">'
      + '  <div class="stat"><div class="k">题目数量</div><div class="v">' + list.length + '<small>个</small></div></div>'
      + '  <div class="stat"><div class="k">累计提交</div><div class="v">' + totalSub + '<small>份</small></div></div>'
      + '  <div class="stat"><div class="k">平均得分</div><div class="v">' + (allScores.length ? avg : '—') + '<small>分</small></div></div>'
      + '  <div class="stat accent"><div class="k">自动判分率</div><div class="v">100<small>%</small></div></div>'
      + '</div>'
      + '<div class="card"><div class="card-head"><h3>题目列表</h3><span class="sub">点击行可查看该题全部答卷</span></div>'
      + '<div class="card-body tight">' + assignTable(list, type) + '</div></div>';

    bindAssignTable(view, type);
  }

  function pageAssignDetail(view, user, assignmentId, type) {
    var a = Store.getAssignment(assignmentId);
    if (!a) { view.innerHTML = '<div class="card"><div class="card-body"><div class="empty"><h4>题目不存在</h4></div></div></div>'; return; }
    var isExam = a.type === 'exam';
    setCrumb('<b>' + (isExam ? '试卷查看' : '作业查看') + '</b> / ' + esc(a.title));

    var subs = Store.listSubmissions({ assignmentId: a.id });
    var students = Store.classStudents(a.className);
    var st = Store.assignmentStats(a.id);
    var submittedIds = subs.map(function (s) { return s.studentId; });
    var missing = students.filter(function (s) { return submittedIds.indexOf(s.id) === -1; });

    var rows = subs.map(function (s) {
      var stu = Store.userById(s.studentId) || { name: '未知学生', no: '—' };
      return '<tr>'
        + '<td><div class="cell-strong">' + esc(stu.name) + '</div><div class="cell-sub mono">' + esc(stu.no) + '</div></td>'
        + '<td>' + fmtTime(s.submittedAt) + '<div class="cell-sub">用时 ' + fmtDuration(s.elapsed) + '</div></td>'
        + '<td><div class="row" style="gap:8px"><span class="mono" style="font-weight:700;color:' + (s.score >= s.max ? 'var(--ok)' : 'var(--ink)') + '">' + s.score + '</span>'
        + '<div class="bar' + (s.score >= s.max ? ' ok' : '') + '" style="flex:1;min-width:70px"><i style="width:' + s.score + '%"></i></div></div></td>'
        + '<td>' + scoreBadge(s.score, s.max) + '</td>'
        + '<td><div class="td-actions"><button class="btn btn-ghost btn-sm" data-file="' + s.id + '">查看代码</button></div></td>'
        + '</tr>';
    }).join('');

    view.innerHTML = ''
      + '<div class="page-head">'
      + '  <div><h2>' + esc(a.title) + '</h2><p>' + esc(a.className) + ' · ' + langName(a.language) + ' · 满分 ' + a.totalScore + ' 分</p></div>'
      + '  <div class="actions"><button class="btn btn-ghost" id="back">返回列表</button></div>'
      + '</div>'
      + '<div class="stats">'
      + '  <div class="stat"><div class="k">应交人数</div><div class="v">' + st.total + '<small>人</small></div></div>'
      + '  <div class="stat"><div class="k">已提交</div><div class="v">' + st.submitted + '<small>份</small></div></div>'
      + '  <div class="stat"><div class="k">平均分</div><div class="v">' + (st.submitted ? st.avg : '—') + '</div></div>'
      + '  <div class="stat accent"><div class="k">满分人数</div><div class="v">' + st.full + '<small>人</small></div></div>'
      + '</div>'
      + '<div class="card">'
      + '  <div class="card-head"><h3>题目要求</h3><span class="sub">截止 ' + fmtTime(a.deadline) + '</span></div>'
      + '  <div class="card-body"><div class="problem">' + esc(a.description) + '</div>'
      + '    <div style="margin-top:14px"><div class="form-section-title">标准答案输出</div>'
      + '    <pre style="margin:0;background:#0F172A;color:#E2E8F0;padding:12px 14px;border-radius:10px;font-family:var(--mono);font-size:12.5px;white-space:pre-wrap">' + esc(a.expectedOutput) + '</pre></div>'
      + '  </div>'
      + '</div>'
      + '<div class="card">'
      + '  <div class="card-head"><h3>提交记录</h3><span class="sub">' + st.submitted + ' 份答卷，均由系统自动判分</span></div>'
      + '  <div class="card-body tight">'
      + (subs.length
          ? '<div class="table-wrap"><table class="tb"><thead><tr><th>学生</th><th>提交时间</th><th>得分</th><th>状态</th><th style="text-align:right">操作</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
          : '<div class="empty"><div class="ic">空</div><h4>还没有学生提交</h4><p>学生提交后，系统会自动判分并在这里显示</p></div>')
      + '  </div>'
      + '</div>'
      + (missing.length
          ? '<div class="card"><div class="card-head"><h3>未提交名单</h3><span class="sub">' + missing.length + ' 人</span></div>'
            + '<div class="card-body"><div class="row wrap">'
            + missing.map(function (s) { return '<span class="badge">' + esc(s.name) + ' · ' + esc(s.no) + '</span>'; }).join(' ')
            + '</div></div></div>'
          : '');

    view.querySelector('#back').onclick = function () {
      location.hash = '#/' + (isExam ? 'teacher/exam' : 'teacher/homework');
    };
    view.querySelectorAll('[data-file]').forEach(function (btn) {
      btn.onclick = function () { showSubmission(btn.dataset.file); };
    });
  }

  function showSubmission(subId) {
    var s = Store.getSubmission(subId);
    if (!s) return;
    var a = Store.getAssignment(s.assignmentId);
    var stu = Store.userById(s.studentId) || {};
    var j = s.judge || { items: [], expected: a.expectedOutput, actual: '' };

    var m = openModal({
      title: '答卷详情 · ' + (stu.name || '') + ' · ' + s.score + ' / ' + s.max + ' 分',
      wide: true,
      body: ''
        + '<div class="row" style="margin-bottom:12px;gap:8px">'
        + '<span class="badge info">' + esc(a.title) + '</span>'
        + '<span class="tag-lang">' + langName(s.language) + '</span>'
        + '<span class="badge">' + fmtTime(s.submittedAt) + '</span>'
        + '<span class="badge">用时 ' + fmtDuration(s.elapsed) + '</span>'
        + '</div>'
        + '<pre style="margin:0 0 16px;background:#0F172A;color:#E2E8F0;padding:14px 16px;border-radius:10px;font-family:var(--mono);font-size:12.5px;line-height:1.7;white-space:pre-wrap;max-height:300px;overflow:auto">' + esc(s.code) + '</pre>'
        + renderJudgeDetail(j),
      footer: '<button class="btn btn-ghost" data-x>关闭</button>'
    });
    return m;
  }

  /* ================================================================
     判分结果渲染（教师端与学生端共用）
     ================================================================ */
  function renderJudgeDetail(j) {
    var items = (j.items || []).map(function (it) {
      var d = it.deduction || 0;
      return '<div class="deduct">'
        + '<div class="v ' + (d === 0 ? 'ok' : '') + '">' + (d === 0 ? '通过' : d) + '</div>'
        + '<div class="t">' + esc(it.label) + (it.reason ? '<small>' + esc(it.reason) + '</small>' : '') + '</div>'
        + '</div>';
    }).join('');

    var expectedLines = String(j.expected || '');
    var actualLines = String(j.actual || '');
    var mismatch = expectedLines !== actualLines;

    return ''
      + '<div class="form-section-title">评分明细</div>'
      + '<div class="deduct-list">' + (items || '<div class="muted">无扣分项</div>') + '</div>'
      + '<div class="diff">'
      + '  <div class="diff-box"><div class="h">标准输出</div><pre>' + esc(expectedLines || '（未设置）') + '</pre></div>'
      + '  <div class="diff-box ' + (mismatch ? 'bad' : '') + '"><div class="h">实际输出' + (mismatch ? ' · 不一致' : ' · 一致') + '</div><pre>' + esc(actualLines || '（无输出）') + '</pre></div>'
      + '</div>';
  }

  /* ================================================================
     学生端
     ================================================================ */
  function routeStudent(seg, view, user) {
    if (seg[1] === 'homework') return pageStudentList(view, user, 'homework');
    if (seg[1] === 'exam') return pageStudentList(view, user, 'exam');
    if (seg[1] === 'work') return pageWork(view, user, seg[2]);
    if (seg[1] === 'scores') return pageScores(view, user);
    if (seg[1] === 'track') return pageTrack(view, user);
    view.innerHTML = '';
  }

  function pageStudentList(view, user, type) {
    var isExam = type === 'exam';
    setCrumb('<b>' + (isExam ? '考试查看' : '作业查看') + '</b>');
    var list = Store.listAssignments({ type: type, className: user.className });

    var cards = list.map(function (a) {
      var sub = Store.findSubmission(a.id, user.id);
      var expired = a.deadline < Date.now();
      var badge = sub ? scoreBadge(sub.score, sub.max)
        : expired ? '<span class="badge">已截止</span>'
        : '<span class="badge info dot">待完成</span>';
      var action = sub
        ? '<button class="btn btn-ghost btn-sm" data-view="' + a.id + '">查看结果</button>'
        : expired
          ? '<button class="btn btn-ghost btn-sm" disabled>已截止</button>'
          : '<button class="btn btn-primary btn-sm" data-do="' + a.id + '">' + (isExam ? '开始考试' : '开始作答') + '</button>';

      return '<div class="work-card">'
        + '<div class="row"><span class="tag-lang">' + langName(a.language) + '</span>' + badge
        + '<span class="spacer"></span><span class="muted" style="font-size:12px">' + (a.duration ? '限时 ' + a.duration + ' 分钟' : '') + '</span></div>'
        + '<h4>' + esc(a.title) + '</h4>'
        + '<div class="desc">' + esc(a.description) + '</div>'
        + '<div class="foot"><span class="muted" style="font-size:12px">截止 ' + fmtTime(a.deadline) + '</span>'
        + '<span class="spacer"></span>' + action + '</div>'
        + '</div>';
    }).join('');

    view.innerHTML = ''
      + '<div class="page-head"><div><h2>' + (isExam ? '考试查看' : '作业查看') + '</h2>'
      + '<p>' + (isExam ? '限时考试，交卷后立即判分' : '完成老师布置的编程作业，提交后立即获得分数与反馈') + '</p></div></div>'
      + (list.length
          ? '<div class="sub-grid">' + cards + '</div>'
          : '<div class="card"><div class="card-body"><div class="empty"><div class="ic">空</div><h4>暂无' + (isExam ? '考试' : '作业') + '</h4><p>老师发布后会显示在这里</p></div></div></div>');

    view.querySelectorAll('[data-do]').forEach(function (btn) {
      btn.onclick = function () { location.hash = '#/student/work/' + btn.dataset.do; };
    });
    view.querySelectorAll('[data-view]').forEach(function (btn) {
      btn.onclick = function () { location.hash = '#/student/work/' + btn.dataset.view; };
    });
  }

  /* -------------------------------------------------- 答题页 */
  function pageWork(view, user, assignmentId) {
    var a = Store.getAssignment(assignmentId);
    if (!a) { view.innerHTML = '<div class="card"><div class="card-body"><div class="empty"><h4>题目不存在</h4></div></div></div>'; return; }
    if (a.className !== user.className) {
      view.innerHTML = '<div class="card"><div class="card-body"><div class="empty"><h4>该题目不属于你的班级</h4><p>题目面向 ' + esc(a.className) + '</p></div></div></div>';
      return;
    }

    var isExam = a.type === 'exam';
    var sub = Store.findSubmission(a.id, user.id);
    setCrumb('<b>' + (isExam ? '考试查看' : '作业查看') + '</b> / ' + esc(a.title));

    var startAt = sub ? sub.submittedAt - (sub.elapsed || 0) * 1000 : Date.now();
    var remain = isExam && a.duration ? Math.max(0, Math.round((startAt + a.duration * 60000 - Date.now()) / 1000)) : 0;

    view.innerHTML = ''
      + '<div class="page-head"><div><h2>' + esc(a.title) + '</h2>'
      + '<p>' + esc(a.className) + ' · ' + langName(a.language) + ' · 满分 ' + a.totalScore + ' 分</p></div>'
      + '<div class="actions">'
      + (isExam && !sub && a.duration ? '<span class="timer" id="timer">--:--</span>' : '')
      + '<button class="btn btn-ghost" id="back">返回</button></div></div>'
      + '<div class="work-grid">'
      + '  <div>'
      + '    <div class="card"><div class="card-head"><h3>题目要求</h3><span class="sub">截止 ' + fmtTime(a.deadline) + '</span></div>'
      + '      <div class="card-body"><div class="problem">' + esc(a.description) + '</div></div></div>'
      + '    <div class="card"><div class="card-head"><h3>编写代码</h3>'
      + (sub ? '<span class="badge ok dot">已提交</span>' : '<span class="sub">提交后系统自动编译运行并判分</span>')
      + '      </div><div class="card-body">'
      + editorHTML(sub ? sub.code : (a.starterCode || starterFor(a.language)), a.language, !!sub)
      + '      </div>'
      + '      <div class="card-body" style="padding-top:0"><div class="row">'
      + '        <button class="btn btn-primary" id="submit"' + (sub ? ' disabled' : '') + '>' + (sub ? '已提交' : '提交并评分') + '</button>'
      + '        <span class="muted" style="font-size:12px">Ctrl + Enter 快捷提交</span>'
      + '      </div></div>'
      + '    </div>'
      + '  </div>'
      + '  <div id="result-panel">' + (sub ? resultPanelHTML(sub, a) : emptyResultHTML()) + '</div>'
      + '</div>';

    view.querySelector('#back').onclick = function () {
      location.hash = '#/' + (isExam ? 'student/exam' : 'student/homework');
    };

    var ta = view.querySelector('#code');
    setupEditor(view, ta);
    mountChat(view, user, a);

    if (!sub) {
      view.querySelector('#submit').onclick = doSubmit;
      ta.addEventListener('keydown', function (e) {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); doSubmit(); }
      });
      if (isExam && a.duration) startTimer(remain);
    }

    function doSubmit() {
      var code = ta.value;
      if (!code.trim()) { toast('请先编写代码再提交', 'err'); return; }
      var btn = view.querySelector('#submit');
      btn.disabled = true;
      btn.textContent = '判题中…';
      var panel = view.querySelector('#result-panel');
      panel.innerHTML = '<div class="card"><div class="card-body"><div class="empty"><div class="ic">…</div>'
        + '<h4>正在编译运行</h4><p>系统正在比对输出结果，请稍候</p></div></div></div>';

      var elapsed = Math.round((Date.now() - startAt) / 1000);
      Judge.run({
        code: code, language: a.language,
        expectedOutput: a.expectedOutput, totalScore: a.totalScore
      }).then(function (res) {
        Store.addEvent({ type: 'submit', assignmentId: a.id, payload: { score: res.score } });
        var rec = Store.addSubmission({
          assignmentId: a.id, studentId: user.id, language: a.language,
          code: code, submittedAt: Date.now(), elapsed: elapsed,
          score: res.score, max: res.max, status: res.status, judge: res
        });
        if (timerId) { clearInterval(timerId); timerId = null; }
        view.querySelector('#result-panel').innerHTML = resultPanelHTML(rec, a);
        btn.textContent = '已提交';
        toast('提交成功，得分 ' + res.score + ' 分', res.score >= res.max ? 'ok' : '');
        setCrumb('<b>' + (isExam ? '考试查看' : '作业查看') + '</b> / ' + esc(a.title));
        var t = view.querySelector('#timer');
        if (t) t.remove();
      });
    }

    var timerId = null;
    function startTimer(seconds) {
      var el = view.querySelector('#timer');
      if (!el) return;
      function tick() {
        if (seconds <= 0) {
          clearInterval(timerId);
          el.textContent = '已结束';
          if (!Store.findSubmission(a.id, user.id)) {
            toast('考试时间到，系统已自动交卷', 'err');
            if (!view.querySelector('#submit').disabled) doSubmit();
          }
          return;
        }
        el.textContent = '剩余 ' + pad(Math.floor(seconds / 60)) + ':' + pad(seconds % 60);
        el.classList.toggle('safe', seconds > 300);
        seconds--;
      }
      tick();
      timerId = setInterval(tick, 1000);
    }
    window.addEventListener('hashchange', function once() {
      if (timerId) { clearInterval(timerId); timerId = null; }
      window.removeEventListener('hashchange', once);
    });
  }

  function editorHTML(value, lang, readonly) {
    return '<div class="editor">'
      + '  <div class="editor-bar">'
      + '    <div class="dot3"><i></i><i></i><i></i></div>'
      + '    <span class="file">' + langFile(lang) + '</span>'
      + '    <div class="right"><span class="lang-chip">' + langName(lang) + '</span></div>'
      + '  </div>'
      + '  <div class="editor-body">'
      + '    <div class="gutter" id="gutter"></div>'
      + '    <textarea id="code" spellcheck="false"' + (readonly ? ' readonly' : '') + '>' + esc(value) + '</textarea>'
      + '  </div>'
      + '  <div class="editor-foot"><span class="hint">Tab 缩进 4 空格' + (readonly ? ' · 已提交，不可修改' : ' · Ctrl + Enter 提交') + '</span></div>'
      + '</div>';
  }

  function setupEditor(view, ta) {
    var gutter = view.querySelector('#gutter');
    function sync() {
      var lines = ta.value.split('\n').length;
      var html = '';
      for (var i = 1; i <= Math.max(lines, 1); i++) html += i + '<br>';
      gutter.innerHTML = html;
    }
    sync();
    ta.addEventListener('input', sync);
    ta.addEventListener('scroll', function () { gutter.scrollTop = ta.scrollTop; });
    ta.addEventListener('keydown', function (e) {
      if (e.key === 'Tab') {
        e.preventDefault();
        var s = ta.selectionStart, en = ta.selectionEnd;
        ta.value = ta.value.slice(0, s) + '    ' + ta.value.slice(en);
        ta.selectionStart = ta.selectionEnd = s + 4;
        sync();
      }
    });
  }

  function emptyResultHTML() {
    return '<div class="card"><div class="card-head"><h3>评分结果</h3></div>'
      + '<div class="card-body"><div class="empty"><div class="ic">分</div>'
      + '<h4>还没有提交</h4><p>提交代码后，这里会显示得分、扣分明细与输出对比</p></div></div></div>';
  }

  function resultPanelHTML(sub, a) {
    var j = sub.judge || { items: [], expected: a.expectedOutput, actual: '' };
    var pass = sub.score >= sub.max;
    return '<div class="card"><div class="card-head"><h3>评分结果</h3>'
      + '<span class="sub mono">' + (j.durationMs ? '判题耗时 ' + j.durationMs + ' ms' : '') + '</span></div>'
      + '<div class="card-body">'
      + '  <div class="row" style="justify-content:space-between;align-items:flex-end">'
      + '    <div class="result-score"><span class="num ' + (pass ? 'pass' : 'fail') + '">' + sub.score + '</span>'
      + '      <span class="max">/ ' + sub.max + '</span></div>'
      + '    <div>' + (pass ? '<span class="badge ok dot">全部通过</span>' : '<span class="badge bad dot">存在扣分</span>') + '</div>'
      + '  </div>'
      + '  <div class="bar ' + (pass ? 'ok' : '') + '" style="margin-top:14px"><i style="width:' + (sub.score / sub.max * 100) + '%"></i></div>'
      + renderJudgeDetail(j)
      + '  <div class="note" style="margin-top:16px"><div><b>说明：</b>本系统按评分点逐条比对，输出与标准答案完全一致时得满分；'
      + '存在差异时按扣分细则逐项扣分（细则可在管理端配置，当前为演示规则）。</div></div>'
      + '</div></div>';
  }

  /* -------------------------------------------------- 分数查询 */
  function pageScores(view, user) {
    setCrumb('<b>分数查询</b>');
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

    view.innerHTML = ''
      + '<div class="page-head"><div><h2>分数查询</h2><p>查看每次提交的得分、扣分明细与输出对比</p></div></div>'
      + '<div class="stats">'
      + '  <div class="stat"><div class="k">提交次数</div><div class="v">' + total + '<small>次</small></div></div>'
      + '  <div class="stat"><div class="k">平均得分</div><div class="v">' + (total ? avg : '—') + '</div></div>'
      + '  <div class="stat"><div class="k">满分次数</div><div class="v">' + full + '<small>次</small></div></div>'
      + '  <div class="stat accent"><div class="k">自动判分</div><div class="v">100<small>%</small></div></div>'
      + '</div>'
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
        + '<div class="row" style="margin-bottom:12px;gap:8px">'
        + '<span class="badge info">' + esc(a ? a.title : '') + '</span>'
        + '<span class="tag-lang">' + langName(s.language) + '</span>'
        + '<span class="badge">' + fmtTime(s.submittedAt) + '</span>'
        + '<span class="badge">用时 ' + fmtDuration(s.elapsed) + '</span>'
        + '</div>'
        + '<pre style="margin:0 0 16px;background:#0F172A;color:#E2E8F0;padding:14px 16px;border-radius:10px;font-family:var(--mono);font-size:12.5px;line-height:1.7;white-space:pre-wrap;max-height:260px;overflow:auto">' + esc(s.code) + '</pre>'
        + renderJudgeDetail(j),
      footer: '<button class="btn btn-ghost" data-x>关闭</button>'
    });
  }

  /* ================================================================
     学习过程：学生轨迹 / 教师学情
     ================================================================ */
  var EVENT_META = {
    submit: { label: '提交作品', color: 'var(--blue)' },
    rework: { label: '重新修改', color: 'var(--warn)' },
    chat: { label: '向智能助教提问', color: '#7C3AED' },
    view: { label: '查看反馈', color: 'var(--muted)' }
  };

  function abilitiesHTML(list) {
    return '<div class="ability-list">' + list.map(function (a) {
      var lv = Store.abilityLevel(a.value);
      return '<div class="ability-row">'
        + '<div class="ability-label">' + esc(a.label) + '</div>'
        + '<div class="bar"><i style="width:' + a.value + '%"></i></div>'
        + '<div class="ability-val mono">' + a.value + '</div>'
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
      return '<div class="empty"><div class="ic">路</div><h4>还没有学习记录</h4><p>提交作业、向助教提问后，这里会形成你的学习轨迹</p></div>';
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

  function pageTrack(view, user) {
    setCrumb('<b>学习轨迹</b>');
    var subs = Store.listSubmissions({ studentId: user.id });
    var chats = Store.listChats({ studentId: user.id }).filter(function (c) { return c.role === 'student'; });
    var abs = Store.abilities(user.id);
    var avg = subs.length ? Math.round(subs.reduce(function (n, s) { return n + s.score; }, 0) / subs.length) : 0;
    var level = Store.abilityLevel(Math.round(abs.reduce(function (n, a) { return n + a.value; }, 0) / abs.length));

    view.innerHTML = ''
      + '<div class="page-head"><div><h2>学习轨迹</h2>'
      + '<p>平台记录你的提交、迭代与提问，并据此形成能力画像</p></div></div>'
      + '<div class="stats">'
      + '  <div class="stat"><div class="k">提交次数</div><div class="v">' + subs.length + '<small>次</small></div></div>'
      + '  <div class="stat"><div class="k">提问次数</div><div class="v">' + chats.length + '<small>次</small></div></div>'
      + '  <div class="stat"><div class="k">平均得分</div><div class="v">' + (subs.length ? avg : '—') + '</div></div>'
      + '  <div class="stat accent"><div class="k">综合能力档位</div><div class="v">' + (subs.length || chats.length ? level : '—') + '</div></div>'
      + '</div>'
      + '<div class="work-grid">'
      + '  <div class="card"><div class="card-head"><h3>学习时间线</h3><span class="sub">按时间倒序</span></div>'
      + '    <div class="card-body">' + timelineHTML(user.id, 20) + '</div></div>'
      + '  <div class="card"><div class="card-head"><h3>五维能力画像</h3>'
      + '    <span class="sub">依据过程数据估算，供教师复核</span></div>'
      + '    <div class="card-body">' + abilitiesHTML(abs)
      + '      <div class="note" style="margin-top:16px"><div><b>说明：</b>能力档位由提交、迭代、提问等过程证据估算，'
      + '      教师可逐条下钻查看证据并调整；作品分数只是其中一项。</div></div>'
      + '    </div></div>'
      + '</div>'
      + '<div class="card"><div class="card-head"><h3>最近提问</h3><span class="sub">与智能助教的对话会计入过程评价</span></div>'
      + '  <div class="card-body">' + (chats.length
            ? Store.listChats({ studentId: user.id }).slice(-6).map(function (c) {
                return '<div class="qa ' + (c.role === 'assistant' ? 'assistant' : '') + '">'
                  + '<div class="qa-role">' + (c.role === 'assistant' ? '智能助教' : '我') + '</div>'
                  + '<div class="qa-text">' + esc(c.text) + '</div></div>';
              }).join('')
            : '<div class="muted">还没有提问记录</div>') + '</div></div>';
  }

  function pageInsight(view, user) {
    setCrumb('<b>学情分析</b>');
    var classes = Store.classes();
    var current = classes[0];
    var assignments = Store.listAssignments({ teacherId: user.id });

    function renderBody() {
      var students = Store.classStudents(current);
      var rows = students.map(function (s) {
        var subs = Store.listSubmissions({ studentId: s.id });
        var chats = Store.listChats({ studentId: s.id }).filter(function (c) { return c.role === 'student'; });
        var abs = Store.abilities(s.id);
        var avg = subs.length ? Math.round(subs.reduce(function (n, x) { return n + x.score; }, 0) / subs.length) : 0;
        var lv = Store.abilityLevel(Math.round(abs.reduce(function (n, a) { return n + a.value; }, 0) / abs.length));
        return '<tr>'
          + '<td><div class="cell-strong">' + esc(s.name) + '</div><div class="cell-sub mono">' + esc(s.no) + '</div></td>'
          + '<td class="mono">' + subs.length + '</td>'
          + '<td class="mono">' + chats.length + '</td>'
          + '<td class="mono">' + (subs.length ? avg : '—') + '</td>'
          + '<td><span class="budget lv-' + lv + '">' + (subs.length || chats.length ? lv : '—') + '</span></td>'
          + '<td><div class="td-actions"><button class="btn btn-ghost btn-sm" data-stu="' + s.id + '">查看轨迹</button></div></td>'
          + '</tr>';
      }).join('');

      // 班级能力均值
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

      view.querySelector('#insight-body').innerHTML = ''
        + '<div class="card" style="margin-bottom:18px"><div class="card-head"><h3>班级能力均值</h3>'
        + '<span class="sub">' + esc(current) + ' · ' + cnt + ' 名学生有过程数据</span></div>'
        + '<div class="card-body">' + abilitiesHTML(avgDims) + '</div></div>'
        + '<div class="card"><div class="card-head"><h3>学生过程数据</h3>'
        + '<span class="sub">提交、提问与能力档位，点击可查看完整轨迹</span></div>'
        + '<div class="card-body tight">' + (students.length
            ? '<div class="table-wrap"><table class="tb"><thead><tr><th>学生</th><th>提交</th><th>提问</th><th>平均分</th><th>能力档位</th><th style="text-align:right">操作</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
            : '<div class="empty"><h4>该班级暂无学生</h4></div>') + '</div></div>';

      view.querySelectorAll('[data-stu]').forEach(function (btn) {
        btn.onclick = function () {
          var s = Store.userById(btn.dataset.stu);
          var abs = Store.abilities(s.id);
          openModal({
            title: '学习轨迹 · ' + s.name,
            wide: true,
            body: '<div class="form-section-title">五维能力</div>' + abilitiesHTML(abs)
              + '<div class="form-section-title" style="margin-top:18px">过程时间线</div>'
              + timelineHTML(s.id, 12),
            footer: '<button class="btn btn-ghost" data-x>关闭</button>'
          });
        };
      });
    }

    view.innerHTML = ''
      + '<div class="page-head"><div><h2>学情分析</h2>'
      + '<p>从过程数据看班级与个人：谁在真做、卡在哪、能力长在哪</p></div>'
      + '<div class="actions"><select class="select" id="class-sel" style="min-width:160px">'
      + classes.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + '</option>'; }).join('')
      + '</select></div></div>'
      + '<div id="insight-body"></div>';

    view.querySelector('#class-sel').onchange = function () { current = this.value; renderBody(); };
    renderBody();
  }

  /* ================================================================
     AI 助教（学生端浮窗）
     ================================================================ */
  var CHAT_REPLIES = [
    '先把题目要求拆成「输入 / 处理 / 输出」三步，再检查每一步是否都覆盖了边界情况。',
    '可以先写一个最小可运行版本，跑通后再补边界处理；每次改动后重新提交，系统会记录你的迭代过程。',
    '报错信息通常在最后一行，先定位到具体行号，再判断是语法问题还是逻辑问题。',
    '如果你不确定某个写法是否等价，可以先用一组小数据手算一遍，再和程序输出对照。',
    '这个问题属于「方案设计」维度：试着写下两种可行思路，比较它们的复杂度与可读性。'
  ];

  function mountChat(view, user, assignment) {
    var wrap = document.createElement('div');
    wrap.className = 'chat-wrap';
    wrap.innerHTML = ''
      + '<button class="chat-fab" id="chat-fab">AI 助教</button>'
      + '<div class="chat-panel" id="chat-panel" hidden>'
      + '  <div class="chat-head"><b>智能助教</b><span>提问会记入学习过程</span>'
      + '    <div class="x" id="chat-close">&times;</div></div>'
      + '  <div class="chat-body" id="chat-body"></div>'
      + '  <div class="chat-input"><input class="input" id="chat-text" placeholder="描述你卡住的地方…">'
      + '  <button class="btn btn-primary btn-sm" id="chat-send">发送</button></div>'
      + '</div>';
    view.appendChild(wrap);

    var body = wrap.querySelector('#chat-body');
    var input = wrap.querySelector('#chat-text');

    function render() {
      var msgs = Store.listChats({ studentId: user.id, assignmentId: assignment.id });
      body.innerHTML = msgs.length
        ? msgs.map(function (m) {
            return '<div class="msg ' + (m.role === 'assistant' ? 'ai' : 'me') + '">' + esc(m.text) + '</div>';
          }).join('')
        : '<div class="chat-empty">遇到问题可以直接问，我会引导你定位，而不是直接给答案。</div>';
      body.scrollTop = body.scrollHeight;
    }

    function send() {
      var text = input.value.trim();
      if (!text) return;
      Store.addChat({ text: text, role: 'student', assignmentId: assignment.id });
      Store.addEvent({ type: 'chat', assignmentId: assignment.id, payload: { q: text } });
      input.value = '';
      render();
      setTimeout(function () {
        var reply = CHAT_REPLIES[Math.floor(Math.random() * CHAT_REPLIES.length)];
        Store.addChat({ text: reply, role: 'assistant', assignmentId: assignment.id });
        render();
      }, 600);
    }

    wrap.querySelector('#chat-fab').onclick = function () {
      var p = wrap.querySelector('#chat-panel');
      p.hidden = !p.hidden;
      if (!p.hidden) render();
    };
    wrap.querySelector('#chat-close').onclick = function () { wrap.querySelector('#chat-panel').hidden = true; };
    wrap.querySelector('#chat-send').onclick = send;
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') send(); });
  }

  /* ================================================================
     管理员端
     ================================================================ */
  function routeAdmin(seg, view, user) {
    if (seg[1] === 'users') return pageUsers(view, user);
    if (seg[1] === 'perms') return pagePerms(view, user);
    if (seg[1] === 'settings') return pageSettings(view, user);
    view.innerHTML = '';
  }

  function pageUsers(view, user) {
    setCrumb('<b>用户管理</b>');
    var keyword = '';
    var roleFilter = '';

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
        ? '<div class="table-wrap"><table class="tb"><thead><tr><th>姓名 / 账号</th><th>学号 / 工号</th><th>角色</th><th>班级 / 职称</th><th>状态</th><th style="text-align:right">操作</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
        : '<div class="empty"><div class="ic">空</div><h4>没有匹配的账号</h4><p>换个关键词或角色筛选试试</p></div>';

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

    view.innerHTML = ''
      + '<div class="page-head"><div><h2>用户管理</h2><p>管理教师与学生的账号、角色与启用状态</p></div>'
      + '<div class="actions"><button class="btn btn-primary" id="add-user">新增账号</button></div></div>'
      + '<div class="card"><div class="card-head">'
      + '  <input class="input" id="kw" placeholder="搜索姓名 / 账号 / 学号" style="max-width:260px">'
      + '  <select class="select" id="role-filter" style="max-width:140px">'
      + '    <option value="">全部角色</option><option value="student">学生</option>'
      + '    <option value="teacher">教师</option><option value="admin">管理员</option></select>'
      + '  <span class="spacer"></span><span class="sub" id="count"></span>'
      + '</div><div class="card-body tight" id="user-table"></div></div>';

    view.querySelector('#add-user').onclick = function () { editUser(null); };
    view.querySelector('#kw').oninput = function () { keyword = this.value; renderTable(); };
    view.querySelector('#role-filter').onchange = function () { roleFilter = this.value; renderTable(); };
    renderTable();
    var c = Store.counts();
    view.querySelector('#count').textContent = '共 ' + c.users + ' 个账号（教师 ' + c.teachers + ' · 学生 ' + c.students + '）';
  }

  function pagePerms() {
    setCrumb('<b>权限管理</b>');
    var view = app.querySelector('#view');

    var groups = [
      { role: 'teacher', label: '教师端', items: ['t.homework.new', 't.exam.new', 't.homework.view', 't.exam.view', 't.insight'] },
      { role: 'student', label: '学生端', items: ['s.homework', 's.exam', 's.scores', 's.track'] },
      { role: 'admin', label: '管理员端', items: ['a.users', 'a.perms', 'a.settings'] }
    ];
    var roles = ['teacher', 'student', 'admin'];

    var rows = [];
    ['t.homework.new', 't.exam.new', 't.homework.view', 't.exam.view', 't.insight'].forEach(function (id) {
      rows.push(permRow(id, roles));
    });
    rows.push('<tr><td colspan="4" style="background:#F8FAFE;font-size:12px;color:var(--muted)">学生端</td></tr>');
    ['s.homework', 's.exam', 's.scores', 's.track'].forEach(function (id) { rows.push(permRow(id, roles)); });
    rows.push('<tr><td colspan="4" style="background:#F8FAFE;font-size:12px;color:var(--muted)">管理员端</td></tr>');
    ['a.users', 'a.perms', 'a.settings'].forEach(function (id) { rows.push(permRow(id, roles)); });

    function permRow(id, roles) {
      return '<tr><td><div class="cell-strong">' + MODULE_LABEL[id] + '</div><div class="cell-sub mono">' + id + '</div></td>'
        + roles.map(function (r) {
            var checked = Store.can(r, id) ? ' checked' : '';
            var disabled = (r === 'admin' && id === 'a.perms') ? ' disabled' : '';
            return '<td style="text-align:center"><input type="checkbox" data-role="' + r + '" data-mod="' + id + '"' + checked + disabled + '></td>';
          }).join('')
        + '</tr>';
    }

    view.innerHTML = ''
      + '<div class="page-head"><div><h2>权限管理</h2><p>控制各角色可以访问的功能模块，取消勾选后该角色将无法进入对应页面</p></div></div>'
      + '<div class="note warn" style="margin-bottom:16px"><div><b>提示：</b>「权限管理」自身不允许取消，避免管理员把自己锁在系统外。</div></div>'
      + '<div class="card"><div class="card-head"><h3>模块权限矩阵</h3><span class="sub">修改后立即生效</span></div>'
      + '<div class="card-body tight"><div class="table-wrap"><table class="tb"><thead><tr>'
      + '<th>功能模块</th><th style="text-align:center">教师</th><th style="text-align:center">学生</th><th style="text-align:center">管理员</th>'
      + '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div></div></div>'
      + '<div class="row" style="margin-top:16px"><button class="btn btn-primary" id="save-perms">保存权限</button>'
      + '<button class="btn btn-ghost" id="reset-perms">恢复默认</button></div>';

    view.querySelector('#save-perms').onclick = function () {
      var next = { teacher: [], student: [], admin: [] };
      view.querySelectorAll('input[type=checkbox][data-mod]').forEach(function (cb) {
        if (cb.checked) next[cb.dataset.role].push(cb.dataset.mod);
      });
      ['teacher', 'student', 'admin'].forEach(function (r) { Store.setPerms(r, next[r]); });
      toast('权限已保存', 'ok');
      render();
    };
    view.querySelector('#reset-perms').onclick = function () {
      Store.setPerms('teacher', ['t.homework.new', 't.exam.new', 't.homework.view', 't.exam.view', 't.insight']);
      Store.setPerms('student', ['s.homework', 's.exam', 's.scores', 's.track']);
      Store.setPerms('admin', ['a.users', 'a.perms', 'a.settings']);
      toast('已恢复默认权限', 'ok');
      render();
    };
  }

  function pageSettings() {
    setCrumb('<b>系统设置</b>');
    var view = app.querySelector('#view');
    var st = Store.settings();
    var c = Store.counts();

    view.innerHTML = ''
      + '<div class="page-head"><div><h2>系统设置</h2><p>配置判题服务与演示数据</p></div></div>'
      + '<div class="stats">'
      + '  <div class="stat"><div class="k">账号总数</div><div class="v">' + c.users + '</div></div>'
      + '  <div class="stat"><div class="k">题目总数</div><div class="v">' + c.assignments + '</div></div>'
      + '  <div class="stat"><div class="k">提交记录</div><div class="v">' + c.submissions + '</div></div>'
      + '  <div class="stat accent"><div class="k">存储方式</div><div class="v" style="font-size:18px">' + (Store.persistent ? '浏览器本地' : '内存（临时）') + '</div></div>'
      + '</div>'
      + '<div class="card"><div class="card-head"><h3>判题服务</h3><span class="sub">接入真实编译运行环境</span></div>'
      + '  <div class="card-body">'
      + '    <div class="field"><label>判题接口地址</label>'
      + '      <input class="input" id="judge-api" placeholder="例如 http://localhost:8000/api/judge" value="' + esc(st.judgeApi || '') + '">'
      + '      <div class="form-tip">留空则使用内置的本地演示判题（静态检查 + 输出比对）。接口约定见 README.md。</div></div>'
      + '    <div class="switch-row" style="margin-bottom:16px">'
      + '      <input type="checkbox" id="demo-mode"' + (st.demoMode ? ' checked' : '') + '>'
      + '      <label for="demo-mode" style="margin:0">演示模式（不调用真实判题服务）</label></div>'
      + '    <button class="btn btn-primary" id="save-settings">保存设置</button>'
      + '  </div></div>'
      + '<div class="card"><div class="card-head"><h3>数据维护</h3></div><div class="card-body">'
      + '  <div class="row wrap">'
      + '    <button class="btn btn-ghost" id="export-data">导出全部数据（JSON）</button>'
      + '    <button class="btn btn-danger" id="reset-data">重置演示数据</button>'
      + '  </div>'
      + '  <div class="note" style="margin-top:16px"><div><b>说明：</b>本系统为前端原型，数据保存在浏览器 localStorage 中；'
      + '  清除浏览器数据或点击「重置演示数据」会恢复到初始状态。</div></div>'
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
      confirmBox('将清空当前所有账号、题目与提交记录，恢复到演示初始状态。确定继续？', '重置').then(function (ok) {
        if (!ok) return;
        Store.resetAll();
        toast('已重置', 'ok');
        location.hash = '';
        render();
      });
    };
  }

  /* ================================================================ */
  boot();
})();




