/* ==========================================================================
   码尺 CodeRubric · 数据层
   - 使用 localStorage 持久化；不支持时自动降级为内存存储（刷新即重置）
   - 演示数据：1 管理员 / 2 教师 / 4 学生 / 4 份题目 / 4 条已判分记录
   ========================================================================== */

(function (global) {
  'use strict';

  var DB_KEY = 'coderubric_db_v1';
  var SESSION_KEY = 'coderubric_session';
  var memoryDB = null;

  /* ------------------------------------------------------------ 存储封装 */
  function canUseStorage() {
    try {
      var k = '__probe__';
      localStorage.setItem(k, '1');
      localStorage.removeItem(k);
      return true;
    } catch (e) { return false; }
  }
  var persistent = canUseStorage();

  function readRaw() {
    if (!persistent) return memoryDB;
    try {
      var s = localStorage.getItem(DB_KEY);
      return s ? JSON.parse(s) : null;
    } catch (e) { return null; }
  }
  function writeRaw(db) {
    if (!persistent) { memoryDB = db; return; }
    try { localStorage.setItem(DB_KEY, JSON.stringify(db)); }
    catch (e) { memoryDB = db; }
  }

  function uid(prefix) {
    return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }
  function now() { return Date.now(); }
  function iso(ts) { return new Date(ts).toISOString(); }
  function daysFromNow(d) { return now() + d * 86400000; }

  /* ------------------------------------------------------------ 演示数据 */
  var C_HW1 = [
    '#include <stdio.h>',
    '',
    'int main() {',
    '    int a, b, c;',
    '    scanf("%d %d %d", &a, &b, &c);',
    '    int max = a;',
    '    if (b > max) max = b;',
    '    if (c > max) max = c;',
    '    printf("最大值是：%d\\n", max);',
    '    return 0;',
    '}'
  ].join('\n');

  function seed() {
    var t = now();
    var db = {
      version: 1,
      users: [
        { id: 'u_admin', username: 'admin', password: 'admin123', name: '王建国', role: 'admin',
          no: 'A0001', className: '', title: '系统管理员', status: 'active', createdAt: t },
        { id: 'u_t1', username: 'teacher1', password: '123456', name: '李明远', role: 'teacher',
          no: 'T1024', className: '', title: '副教授 · 计算机学院', status: 'active', createdAt: t },
        { id: 'u_t2', username: 'teacher2', password: '123456', name: '陈静', role: 'teacher',
          no: 'T1088', className: '', title: '讲师 · 软件工程系', status: 'active', createdAt: t },
        { id: 'u_s1', username: 'student1', password: '123456', name: '张浩', role: 'student',
          no: '20220101', className: '计算机2201', title: '', status: 'active', createdAt: t },
        { id: 'u_s2', username: 'student2', password: '123456', name: '刘思远', role: 'student',
          no: '20220102', className: '计算机2201', title: '', status: 'active', createdAt: t },
        { id: 'u_s3', username: 'student3', password: '123456', name: '赵雨欣', role: 'student',
          no: '20220103', className: '软件2202', title: '', status: 'active', createdAt: t },
        { id: 'u_s4', username: 'student4', password: '123456', name: '孙磊', role: 'student',
          no: '20220104', className: '计算机2201', title: '', status: 'disabled', createdAt: t }
      ],
      classes: ['计算机2201', '软件2202', '大数据2301'],
      assignments: [
        {
          id: 'a_hw1', type: 'homework', title: '求三个整数的最大值',
          language: 'c', className: '计算机2201', teacherId: 'u_t1',
          description: '从键盘读入三个整数，比较后输出其中的最大值。\n\n输入示例：12 30 25\n输出示例：最大值是：30',
          starterCode: '#include <stdio.h>\n\nint main() {\n    int a, b, c;\n    scanf("%d %d %d", &a, &b, &c);\n    // 请在此处补全代码\n    return 0;\n}\n',
          expectedOutput: '最大值是：30',
          totalScore: 100, deadline: daysFromNow(6), duration: 0,
          status: 'published', createdAt: t - 3600000 * 6
        },
        {
          id: 'a_hw2', type: 'homework', title: '字符串反转',
          language: 'python', className: '软件2202', teacherId: 'u_t2',
          description: '读入一行字符串，输出它的反转结果。\n\n输入示例：hello\n输出示例：olleh',
          starterCode: 's = input().strip()\n# 请在此处补全代码\n',
          expectedOutput: 'olleh',
          totalScore: 100, deadline: daysFromNow(4), duration: 0,
          status: 'published', createdAt: t - 3600000 * 30
        },
        {
          id: 'a_exam1', type: 'exam', title: '期中测验：数组求和',
          language: 'c', className: '计算机2201', teacherId: 'u_t1',
          description: '读入 5 个整数，输出它们的和。\n\n输入示例：10 20 30 40 50\n输出示例：150',
          starterCode: '#include <stdio.h>\n\nint main() {\n    int a[5], sum = 0;\n    for (int i = 0; i < 5; i++) {\n        scanf("%d", &a[i]);\n        sum += a[i];\n    }\n    // 请在此处输出结果\n    return 0;\n}\n',
          expectedOutput: '150',
          totalScore: 100, deadline: daysFromNow(2), duration: 45,
          status: 'published', createdAt: t - 3600000 * 52
        },
        {
          id: 'a_hw3', type: 'homework', title: '输出问候语',
          language: 'java', className: '计算机2201', teacherId: 'u_t1',
          description: '编写 Java 程序，在控制台输出一行问候语。\n\n输出示例：Hello, CodeRubric!',
          starterCode: 'public class Main {\n    public static void main(String[] args) {\n        // 请在此处补全代码\n    }\n}\n',
          expectedOutput: 'Hello, CodeRubric!',
          totalScore: 100, deadline: daysFromNow(9), duration: 0,
          status: 'published', createdAt: t - 3600000 * 2
        }
      ],
      submissions: [
        {
          id: 's_1', assignmentId: 'a_hw1', studentId: 'u_s1', language: 'c',
          code: C_HW1, submittedAt: t - 3600000 * 5, elapsed: 612,
          score: 100, max: 100, status: 'pass',
          judge: {
            status: 'pass', score: 100, max: 100, engine: 'local', durationMs: 860,
            expected: '最大值是：30', actual: '最大值是：30',
            items: [
              { id: 'structure', label: '代码结构完整，编译通过', deduction: 0, reason: '检测到入口函数 main，括号与语句完整' },
              { id: 'output', label: '输出结果与标准答案一致', deduction: 0, reason: '逐行比对一致' }
            ]
          }
        },
        {
          id: 's_2', assignmentId: 'a_hw1', studentId: 'u_s2', language: 'c',
          code: '#include <stdio.h>\n\nint main() {\n    int a, b, c;\n    scanf("%d %d %d", &a, &b, &c);\n    int max = a;\n    if (b > max) max = b;\n    printf("最大值是：20\\n");\n    return 0;\n}\n',
          submittedAt: t - 3600000 * 4.2, elapsed: 438,
          score: 40, max: 100, status: 'fail',
          judge: {
            status: 'fail', score: 40, max: 100, engine: 'local', durationMs: 720,
            expected: '最大值是：30', actual: '最大值是：20',
            items: [
              { id: 'structure', label: '代码结构完整，编译通过', deduction: 0, reason: '检测到入口函数 main，括号与语句完整' },
              { id: 'output', label: '输出与标准答案不一致', deduction: -60, reason: '第 1 行期望「最大值是：30」，实际输出「最大值是：20」' }
            ]
          }
        },
        {
          id: 's_3', assignmentId: 'a_hw2', studentId: 'u_s3', language: 'python',
          code: 's = input().strip()\nprint(s[::-1])\n',
          submittedAt: t - 3600000 * 20, elapsed: 275,
          score: 100, max: 100, status: 'pass',
          judge: {
            status: 'pass', score: 100, max: 100, engine: 'local', durationMs: 410,
            expected: 'olleh', actual: 'olleh',
            items: [
              { id: 'structure', label: '代码结构完整，运行通过', deduction: 0, reason: '未发现语法问题' },
              { id: 'output', label: '输出结果与标准答案一致', deduction: 0, reason: '逐行比对一致' }
            ]
          }
        },
        {
          id: 's_4', assignmentId: 'a_exam1', studentId: 'u_s1', language: 'c',
          code: '#include <stdio.h>\n\nint main() {\n    int a[5], sum = 0;\n    for (int i = 0; i < 5; i++) {\n        scanf("%d", &a[i]);\n        sum = sum + a[i];\n    }\n    printf("%d\\n" sum);\n    return 0;\n}\n',
          submittedAt: t - 3600000 * 1.2, elapsed: 1500,
          score: 90, max: 100, status: 'fail',
          judge: {
            status: 'fail', score: 90, max: 100, engine: 'local', durationMs: 900,
            expected: '150', actual: '150',
            items: [
              { id: 'semicolon', label: '第 9 行缺少语句结束分号', deduction: -10, reason: 'printf("%d\\n" sum); 在参数之间缺少逗号，且语句不完整' }
            ]
          }
        }
      ]
    };
    db.perms = defaultPerms();
    db.settings = { judgeApi: '', demoMode: true };

    // 演示用学习过程数据：提问与事件
    db.chats = [
      { id: 'c_1', studentId: 'u_s1', assignmentId: 'a_hw1', role: 'student', at: t - 3600000 * 6.4,
        text: 'scanf 读三个数之后，怎么比较才能不漏掉相等的情况？' },
      { id: 'c_2', studentId: 'u_s1', assignmentId: 'a_hw1', role: 'assistant', at: t - 3600000 * 6.3,
        text: '先假设第一个数是最大值，再依次比较其余两个；相等时保留原值即可。你可以试着把判断条件写完整。' },
      { id: 'c_3', studentId: 'u_s1', assignmentId: 'a_hw1', role: 'student', at: t - 3600000 * 5.2,
        text: '如果三个数一样大，我的写法会输出什么？' },
      { id: 'c_4', studentId: 'u_s1', assignmentId: 'a_exam1', role: 'student', at: t - 3600000 * 1.5,
        text: 'printf 里少了逗号会怎样？' },
      { id: 'c_5', studentId: 'u_s1', assignmentId: 'a_exam1', role: 'assistant', at: t - 3600000 * 1.45,
        text: '会导致编译错误。printf 的参数之间必须用逗号分隔，建议先编译再提交。' },
      { id: 'c_6', studentId: 'u_s2', assignmentId: 'a_hw1', role: 'student', at: t - 3600000 * 4.5,
        text: '最大值这里，为什么我直接写 printf 里的数字也可以？' }
    ];
    db.events = [
      { id: 'e_1', studentId: 'u_s1', assignmentId: 'a_hw1', type: 'submit', at: t - 3600000 * 6.2, payload: { v: 1 } },
      { id: 'e_2', studentId: 'u_s1', assignmentId: 'a_hw1', type: 'rework', at: t - 3600000 * 5.6, payload: {} },
      { id: 'e_3', studentId: 'u_s1', assignmentId: 'a_hw1', type: 'submit', at: t - 3600000 * 5.0, payload: { v: 2 } },
      { id: 'e_4', studentId: 'u_s1', assignmentId: 'a_exam1', type: 'submit', at: t - 3600000 * 1.2, payload: { v: 1 } },
      { id: 'e_5', studentId: 'u_s2', assignmentId: 'a_hw1', type: 'submit', at: t - 3600000 * 4.2, payload: { v: 1 } },
      { id: 'e_6', studentId: 'u_s3', assignmentId: 'a_hw2', type: 'submit', at: t - 3600000 * 20, payload: { v: 1 } }
    ];
    return db;
  }

  function defaultPerms() {
    return {
      teacher: ['t.homework.new', 't.exam.new', 't.homework.view', 't.exam.view', 't.insight'],
      student: ['s.homework', 's.exam', 's.scores', 's.track'],
      admin: ['a.users', 'a.perms', 'a.settings']
    };
  }

  /* ------------------------------------------------------------ 初始化 */
  var db = readRaw();
  if (!db || !db.users) {
    db = seed();
    writeRaw(db);
  }
  if (!db.perms) { db.perms = defaultPerms(); writeRaw(db); }
  if (!db.settings) { db.settings = { judgeApi: '', demoMode: true }; writeRaw(db); }
  if (!db.events) { db.events = []; writeRaw(db); }
  if (!db.chats) { db.chats = []; writeRaw(db); }
  // 旧版权限缺少新模块时补齐
  ['teacher', 'student'].forEach(function (r) {
    if (!db.perms[r]) return;
    var add = r === 'teacher' ? 't.insight' : 's.track';
    if (db.perms[r].indexOf(add) === -1) db.perms[r].push(add);
  });

  function persist() { writeRaw(db); }

  /* ------------------------------------------------------------ 会话 */
  var session = null;
  try {
    var ss = sessionStorage.getItem(SESSION_KEY);
    if (ss) session = JSON.parse(ss);
  } catch (e) { session = null; }

  function setSession(user) {
    session = user ? { id: user.id, username: user.username, name: user.name, role: user.role } : null;
    try {
      if (session) sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
      else sessionStorage.removeItem(SESSION_KEY);
    } catch (e) { /* ignore */ }
  }

  /* ------------------------------------------------------------ 用户 */
  function login(username, password) {
    var u = db.users.find(function (x) { return x.username === String(username || '').trim(); });
    if (!u) return { ok: false, msg: '账号不存在' };
    if (u.password !== password) return { ok: false, msg: '密码错误' };
    if (u.status !== 'active') return { ok: false, msg: '该账号已被停用，请联系管理员' };
    setSession(u);
    return { ok: true, user: u };
  }
  function logout() { setSession(null); }

  function currentUser() {
    if (!session) return null;
    var u = db.users.find(function (x) { return x.id === session.id; });
    return u && u.status === 'active' ? u : null;
  }

  function userById(id) {
    return db.users.find(function (x) { return x.id === id; }) || null;
  }

  function listUsers(opts) {
    opts = opts || {};
    var kw = (opts.keyword || '').trim().toLowerCase();
    return db.users.filter(function (u) {
      if (opts.role && u.role !== opts.role) return false;
      if (!kw) return true;
      return [u.username, u.name, u.no].join(' ').toLowerCase().indexOf(kw) > -1;
    });
  }

  function addUser(data) {
    if (db.users.some(function (x) { return x.username === data.username; })) {
      return { ok: false, msg: '用户名已存在' };
    }
    var u = {
      id: uid('u'), username: data.username.trim(), password: data.password || '123456',
      name: data.name.trim(), role: data.role, no: data.no || '', className: data.className || '',
      title: data.title || '', status: 'active', createdAt: now()
    };
    db.users.push(u); persist();
    return { ok: true, user: u };
  }

  function updateUser(id, patch) {
    var u = userById(id);
    if (!u) return { ok: false, msg: '用户不存在' };
    if (patch.username && db.users.some(function (x) { return x.id !== id && x.username === patch.username; })) {
      return { ok: false, msg: '用户名已存在' };
    }
    Object.keys(patch).forEach(function (k) { u[k] = patch[k]; });
    persist();
    if (session && session.id === id) setSession(u);
    return { ok: true, user: u };
  }

  function deleteUser(id) {
    if (session && session.id === id) return { ok: false, msg: '不能删除当前登录账号' };
    db.users = db.users.filter(function (x) { return x.id !== id; });
    db.submissions = db.submissions.filter(function (s) { return s.studentId !== id; });
    persist();
    return { ok: true };
  }

  /* ------------------------------------------------------------ 题目 */
  function listAssignments(opts) {
    opts = opts || {};
    return db.assignments.filter(function (a) {
      if (opts.type && a.type !== opts.type) return false;
      if (opts.teacherId && a.teacherId !== opts.teacherId) return false;
      if (opts.className && a.className !== opts.className) return false;
      return true;
    }).sort(function (x, y) { return y.createdAt - x.createdAt; });
  }
  function getAssignment(id) {
    return db.assignments.find(function (a) { return a.id === id; }) || null;
  }
  function addAssignment(data) {
    var a = Object.assign({
      id: uid('a'), status: 'published', createdAt: now(), teacherId: session ? session.id : '',
      duration: 0, totalScore: 100
    }, data);
    db.assignments.push(a); persist();
    return a;
  }
  function updateAssignment(id, patch) {
    var a = getAssignment(id);
    if (!a) return null;
    Object.assign(a, patch); persist();
    return a;
  }
  function deleteAssignment(id) {
    db.assignments = db.assignments.filter(function (a) { return a.id !== id; });
    db.submissions = db.submissions.filter(function (s) { return s.assignmentId !== id; });
    persist();
  }

  /* ------------------------------------------------------------ 提交记录 */
  function listSubmissions(opts) {
    opts = opts || {};
    return db.submissions.filter(function (s) {
      if (opts.assignmentId && s.assignmentId !== opts.assignmentId) return false;
      if (opts.studentId && s.studentId !== opts.studentId) return false;
      if (opts.type) {
        var a = getAssignment(s.assignmentId);
        if (!a || a.type !== opts.type) return false;
      }
      return true;
    }).sort(function (x, y) { return y.submittedAt - x.submittedAt; });
  }
  function getSubmission(id) {
    return db.submissions.find(function (s) { return s.id === id; }) || null;
  }
  function findSubmission(assignmentId, studentId) {
    return db.submissions.find(function (s) {
      return s.assignmentId === assignmentId && s.studentId === studentId;
    }) || null;
  }
  function addSubmission(data) {
    var existing = findSubmission(data.assignmentId, data.studentId);
    if (existing) {
      Object.assign(existing, data, { id: existing.id });
      persist();
      return existing;
    }
    var s = Object.assign({ id: uid('s') }, data);
    db.submissions.push(s); persist();
    return s;
  }

  /* ------------------------------------------------------------ 统计 */
  function classStudents(className) {
    return db.users.filter(function (u) { return u.role === 'student' && u.className === className; });
  }

  function assignmentStats(assignmentId) {
    var a = getAssignment(assignmentId);
    if (!a) return { total: 0, submitted: 0, avg: 0, full: 0, pass: 0 };
    var subs = listSubmissions({ assignmentId: assignmentId });
    var total = classStudents(a.className).length;
    var sum = subs.reduce(function (acc, s) { return acc + (s.score || 0); }, 0);
    return {
      total: total,
      submitted: subs.length,
      avg: subs.length ? Math.round(sum / subs.length) : 0,
      full: subs.filter(function (s) { return s.score >= s.max; }).length,
      pass: subs.filter(function (s) { return s.score >= 60; }).length
    };
  }

  /* ------------------------------------------------------------ 权限 */
  function permsFor(role) {
    return (db.perms && db.perms[role]) ? db.perms[role].slice() : [];
  }
  function setPerms(role, list) {
    db.perms[role] = list.slice(); persist();
  }
  function can(role, moduleId) {
    return permsFor(role).indexOf(moduleId) > -1;
  }

  /* ------------------------------------------------------------ 学习过程数据 */
  // 事件类型：submit 提交 / chat 提问 / view 查看反馈 / rework 重新提交
  function addEvent(ev) {
    var e = Object.assign({
      id: uid('e'), at: now(), studentId: session ? session.id : '', type: 'submit', payload: {}
    }, ev);
    db.events.push(e);
    persist();
    return e;
  }

  function listEvents(opts) {
    opts = opts || {};
    return db.events.filter(function (e) {
      if (opts.studentId && e.studentId !== opts.studentId) return false;
      if (opts.type && e.type !== opts.type) return false;
      return true;
    }).sort(function (a, b) { return b.at - a.at; });
  }

  function addChat(msg) {
    var m = Object.assign({ id: uid('c'), at: now(), studentId: session ? session.id : '', role: 'student' }, msg);
    db.chats.push(m);
    persist();
    return m;
  }

  function listChats(opts) {
    opts = opts || {};
    return db.chats.filter(function (c) {
      if (opts.studentId && c.studentId !== opts.studentId) return false;
      if (opts.assignmentId && c.assignmentId !== opts.assignmentId) return false;
      return true;
    }).sort(function (a, b) { return a.at - b.at; });
  }

  /* 五维能力：由过程数据估算（演示规则，后续可替换为模型输出） */
  function abilities(studentId) {
    var subs = listSubmissions({ studentId: studentId });
    var chats = listChats({ studentId: studentId });
    var events = listEvents({ studentId: studentId });

    var avg = subs.length ? subs.reduce(function (n, s) { return n + s.score; }, 0) / subs.length : 0;
    var attempts = events.filter(function (e) { return e.type === 'submit'; }).length || subs.length;
    var rework = Math.max(0, attempts - subs.length);
    var questions = chats.filter(function (c) { return c.role === 'student'; }).length;

    function clamp(v) { return Math.max(35, Math.min(98, Math.round(v))); }

    return [
      { key: 'define', label: '问题定义', value: clamp(55 + questions * 3) },
      { key: 'design', label: '方案设计', value: clamp(50 + avg * 0.35) },
      { key: 'build', label: '实现与调试', value: clamp(45 + avg * 0.4 + rework * 2) },
      { key: 'verify', label: '实验与验证', value: clamp(50 + subs.length * 4 + avg * 0.2) },
      { key: 'express', label: '表达与反思', value: clamp(45 + questions * 2 + subs.length * 3) }
    ];
  }

  function abilityLevel(v) {
    if (v >= 85) return 'A';
    if (v >= 75) return 'B';
    if (v >= 65) return 'C';
    return 'D';
  }

  /* ------------------------------------------------------------ 设置 / 维护 */
  function settings() { return db.settings; }
  function saveSettings(patch) { Object.assign(db.settings, patch); persist(); }

  function exportData() { return JSON.stringify(db, null, 2); }

  function resetAll() {
    db = seed();
    writeRaw(db);
    setSession(null);
  }

  function counts() {
    return {
      users: db.users.length,
      teachers: db.users.filter(function (u) { return u.role === 'teacher'; }).length,
      students: db.users.filter(function (u) { return u.role === 'student'; }).length,
      assignments: db.assignments.length,
      submissions: db.submissions.length
    };
  }

  global.Store = {
    persistent: persistent,
    login: login,
    logout: logout,
    currentUser: currentUser,
    userById: userById,
    listUsers: listUsers,
    addUser: addUser,
    updateUser: updateUser,
    deleteUser: deleteUser,
    classes: function () { return db.classes.slice(); },
    listAssignments: listAssignments,
    getAssignment: getAssignment,
    addAssignment: addAssignment,
    updateAssignment: updateAssignment,
    deleteAssignment: deleteAssignment,
    listSubmissions: listSubmissions,
    getSubmission: getSubmission,
    findSubmission: findSubmission,
    addSubmission: addSubmission,
    classStudents: classStudents,
    assignmentStats: assignmentStats,
    addEvent: addEvent,
    listEvents: listEvents,
    addChat: addChat,
    listChats: listChats,
    abilities: abilities,
    abilityLevel: abilityLevel,
    permsFor: permsFor,
    setPerms: setPerms,
    can: can,
    settings: settings,
    saveSettings: saveSettings,
    exportData: exportData,
    resetAll: resetAll,
    counts: counts
  };
})(window);
