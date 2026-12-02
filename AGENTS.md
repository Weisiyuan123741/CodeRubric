# AGENTS.md · 码尺 CodeRubric

> 给 AI 编程助手（Codex / DeepSeek / Claude Code）读的规则。动手前先读本文件，再读 `README.md`。

## 项目是什么

面向高校实践类课程的「实验 + 学习过程评价」平台原型：学生在线做编程/实验任务、提交代码、向 AI 助教提问；系统记录过程数据，判题并生成五维能力画像；教师端看学情。

纯前端：HTML + CSS + 原生 JavaScript（ES5 写法，`var` + `function`），**无构建、无第三方库**。

## 目录

```
系统原型/index.html      入口
系统原型/css/style.css   全部样式
系统原型/js/store.js     数据层：用户、题目、提交、事件、对话、演示数据
系统原型/js/judge.js     判题：RULES 规则表 + 静态判题 + 远程接口
系统原型/js/app.js       路由与全部页面
系统原型/test_judge.js   判题单元测试（node test_judge.js，应 8/8 通过）
```

## 文件归属（最重要）

| 文件 | 负责人 | 其他人 |
|---|---|---|
| `js/judge.js`、`test_judge.js`、`js/ability.js` | 荣彦博 | 不要改 |
| `js/app.js`、`css/style.css`、`index.html` | 刘畅 | 不要改 |
| `js/store.js`（含 seed 数据） | 刘子旸 | 不要改 |
| docx / pptx / mp4 / `make_*.py` | 魏思远 | 不要改 |

**只改自己被分配的文件。** 如果必须改别人的文件，先说明理由并停下等确认。

## 代码约定

1. 不引入依赖、不用 ES Module、不用构建工具；新增文件用 `<script>` 在 `index.html` 里按顺序引入。
2. 沿用现有写法：`var`、`function`、中文注释；不要顺手重构无关代码。
3. 数据读写一律走 `Store.*` 方法，不要直接操作 `localStorage`。
4. 判题规则集中在 `judge.js` 的 `RULES`，不要在页面里写死分数。
5. 界面文案用中文全角标点；学校统一写「北京城市学院信息学部」。
6. 新增页面在 `NAV` 里登记，并在管理端权限矩阵同步。

## 自测（改完必须跑）

```powershell
cd 系统原型
node --check js/app.js
node --check js/store.js
node test_judge.js
```

期望：语法检查无输出，测试 `8/8 passed`。再用浏览器把相关页面点一遍（双击 `启动.bat`）。

## 提交

- 一次只做一项任务，提交信息写「编号 + 做了什么」，例如 `R2 判题规则按语言生效`。
- 不提交 `_video/`、`_待替换/`、`~$*` 等临时文件（已在 `.gitignore`）。
- 不要在 `main` 上直接改；用 `dev-rong` / `dev-chang` / `dev-zi` 分支。
