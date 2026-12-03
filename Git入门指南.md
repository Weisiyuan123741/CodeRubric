# 第一次用 Git · 码尺 CodeRubric 团队入门说明（可以全程让 AI 操作）

> 读完约 15 分钟。看不懂也没关系：每一步都写了“对 AI 说”的话，复制给 Codex / DeepSeek 编程助手，它会替你执行命令。
> 你唯一要做的，是**看懂 AI 要执行什么、确认它没在做危险的事**（见第 7 节）。
> 适用：荣彦博、刘畅、刘子旸。合并由魏思远负责。

---

## 1. Git 是什么（三句话）

- **存档**：像游戏存档。每“提交”一次，就给整个项目拍一张快照，以后随时能回到任何一张。
- **平行线**：每人在自己的“分支”上改，互不干扰。荣彦博的分支叫 `dev-rong`，刘畅 `dev-chang`，刘子旸 `dev-zi`；魏思远负责把大家的分支合进主线 `main`。
- **远程仓库**：所有人的存档都放在 GitHub 上（`Weisiyuan123741/CodeRubric`）。你 `push` 上去，别人 `pull` 下来，不用再发压缩包。

```text
main      ●──────────●───────────●     ← 主线：合并好、能跑的版本
           \        /  \         /
dev-rong    ●──●──●     ●──●───●      ← 你的分支：每天在这上面改
```

## 2. 只需要认识的 5 个词

| 词 | 意思 | 你什么时候会碰到 |
|---|---|---|
| 仓库 | 被 Git 管理的项目文件夹（`D:\CodeRubric`） | 所有命令都要在这个文件夹里执行 |
| 提交（commit） | 存一次档，附一句说明 | 每做完一小步 |
| 分支（branch） | 你自己的那条平行线 | 开工前确认在自己的分支上 |
| 推送（push）/ 拉取（pull） | 把自己分支传上 GitHub / 把别人的改动拉下来 | 每天收工、每天开工 |
| 冲突（conflict） | 你和别人改了同一行，Git 不知道留谁的 | 偶尔，同步主线时 |

---

## 3. 第一次设置（只做一次）

**① 安装 Git**：https://git-scm.com/download/win ，一路点“下一步”。

**② 告诉 Git 你是谁**（邮箱随便写，不会发出去；建议写 GitHub 的邮箱，方便记录对上人）。

对 AI 说：

```text
帮我检查电脑上有没有装 Git，然后把 Git 的全局用户名设置为“荣彦博”，邮箱设置为“rong@coderubric.local”。
```

或者自己在 PowerShell 里敲：

```powershell
git config --global user.name "荣彦博"
```

```powershell
git config --global user.email "rong@coderubric.local"
```

**③ 拿到仓库权限**：把 GitHub 用户名发给魏思远，他会在仓库 `Settings → Collaborators` 里把你加进来。加完你会收到邮件，点接受。

**④ 第一次登录 GitHub**：第一次 `push` 时会弹窗让你登录，跟着浏览器走一遍授权即可。
如果弹不出窗口，就手动生成令牌：GitHub → 右上角头像 → `Settings` → 最下面 `Developer settings` → `Personal access tokens` → `Tokens (classic)` → `Generate new token`，勾选 **`repo`**，生成后复制那串字符。
推送时用户名填 GitHub 用户名，密码粘贴这串令牌（**令牌只显示一次，存到记事本里**）。

---

## 4. 拿到代码（只做一次）

仓库地址：`https://github.com/Weisiyuan123741/CodeRubric`

> 这一步要在**项目文件夹还不存在**的时候做，所以自己敲最简单。

```powershell
cd D:\
```

```powershell
git clone https://github.com/Weisiyuan123741/CodeRubric.git
```

```powershell
cd D:\CodeRubric
```

**建立自己的分支**（荣彦博 `dev-rong`、刘畅 `dev-chang`、刘子旸 `dev-zi`）。

对 AI 说（以后都在 `D:\CodeRubric` 里启动 AI）：

```text
帮我新建一个叫 dev-rong 的 Git 分支并切换过去。以后我所有的修改都在这个分支上做，不要在 main 上改。
```

或者自己敲：

```powershell
git switch -c dev-rong
```

---

## 5. 每天的 4 个动作

### ① 开工：先同步主线

对 AI 说：

```text
把我本地的 main 更新到最新，再让我的分支合并一次 main。有冲突先告诉我冲突在哪些文件。
```

自己敲（四行依次执行）：

```powershell
git switch main
```

```powershell
git pull
```

```powershell
git switch dev-rong
```

```powershell
git merge main
```

### ② 干活：只改自己的文件

对照 `AGENTS.md` 里的文件归属表：判题改 `judge.js`（荣彦博），页面改 `app.js`、`style.css`（刘畅），数据和题目改 `store.js`（刘子旸）。改完先自测：

```powershell
cd 系统原型
```

```powershell
node test_judge.js
```

显示 `8/8 passed` 再往下走；再用浏览器打开一遍相关页面（双击 `启动.bat`）。

### ③ 存档：每做完一小步就提交一次

“一小步”指能说清楚的一件事，比如“作业查看加了导出按钮”。不要攒一整天才提交。

对 AI 说：

```text
先告诉我这次改了哪些文件，确认都是我负责的文件后，把修改提交，提交说明用中文写清楚改了什么。
```

自己敲：

```powershell
git add -A
```

```powershell
git commit -m "C1 作业查看加筛选与导出"
```

### ④ 收工：推送到自己的分支

对 AI 说：

```text
把我的分支推送到 GitHub，如果提示需要设置上游分支，按提示做。
```

自己敲：

```powershell
git push
```

第一次推会提示设置上游，照着复制它给的那行命令即可（`git push --set-upstream origin dev-rong`）。

推完在群里说一句：**「C1 推上去了，改了 app.js，8/8 通过」**，魏思远就会合并。

---

## 6. 查看情况

| 想知道 | 对 AI 说 | 自己敲 |
|---|---|---|
| 改了哪些文件还没提交 | “我有哪些修改还没提交？” | `git status` |
| 具体改了什么内容 | “把我还没提交的改动逐个文件讲给我听。” | `git diff` |
| 最近提交过什么 | “列出最近 10 次提交。” | `git log --oneline -10` |
| 某个文件是谁改的 | “这个文件最近几次是谁改的、改了什么？” | `git log --oneline -- 文件路径` |
| 我推上去的和别人差多少 | “我的分支和 origin/main 差几个提交？” | `git status -sb` |

---

## 7. 让 AI 操作 Git 的安全规则（重要）

Codex 等工具在执行命令前通常会问你要不要允许。**看到下面这些命令，先别同意**，让 AI 先解释会发生什么：

| 危险命令 | 后果 |
|---|---|
| `git reset --hard` | 丢掉所有没提交的修改，找不回来 |
| `git clean -fd` | 删除所有没被 Git 管理的新文件 |
| `git checkout -- .` 或 `git restore .` | 丢掉所有没提交的修改 |
| `git push --force` / `-f` | 覆盖远程分支，可能把别人的提交冲掉 |
| `git push origin main` | 直接往主线上写，绕过合并 |
| `git branch -D 分支名` | 强制删除分支 |
| 删除 `.git` 文件夹 | 整个存档记录没了 |

遇到上面这些，对 AI 说：

```text
先别执行。用简单的话告诉我这条命令会丢掉什么，有没有更安全的做法。
```

另外三条铁律：
1. **不在 `main` 上改代码**，只在自己的分支上改，推也只推自己的分支。
2. **不提交敏感信息**：令牌、密码不要写进任何文件；`.gitignore` 已经屏蔽了 `_video/`、`_待替换/`、`~$*` 等临时文件。
3. **提交前看一眼改了哪些文件**：出现不归你管的文件（对照 `AGENTS.md` 的文件归属表），先问清楚再提交。

---

## 8. 后悔药

| 情况 | 对 AI 说 | 自己敲 |
|---|---|---|
| 某个文件改乱了，还没提交 | “撤销我对 xxx 文件还没提交的修改。” | `git restore 文件路径` |
| 刚提交完发现说明写错了 / 漏了文件（还没推） | “撤销上一次提交，但保留修改内容，我重新提交。” | `git reset --soft HEAD~1` |
| 想看某个文件以前的样子 | “给我看 xxx 文件在上一次提交时的内容，不要改动现在的文件。” | `git show HEAD~1:文件路径` |
| 改了一堆，想全部放弃回到上次存档 | “我想放弃所有没提交的修改，先列出会丢掉哪些，等我确认。” | 让 AI 来做，自己不要敲 |
| 已经推上去的提交想撤回 | 别自己改，直接告诉魏思远 | — |

---

## 9. 合并冲突怎么办

**什么时候出现**：同步主线（`git merge main`）时，你和别人恰好改了同一个文件的同一几行。

**它长什么样**：文件里会出现这样的标记：

```text
<<<<<<< HEAD
你的写法
=======
别人的写法
>>>>>>> main
```

**怎么办**——对 AI 说：

```text
现在有 Git 合并冲突。逐个告诉我冲突在哪些文件、双方各改了什么，然后在保留双方功能的前提下解决冲突，
解决后跑 node test_judge.js，并在浏览器里把相关页面点一遍，都通过了再提交。
```

拿不准的时候，什么都别动，把截图发给魏思远。

---

## 10. 常见报错

| 看到 | 原因 | 怎么办 |
|---|---|---|
| `not a git repository` | 不在项目文件夹里 | 先 `cd D:\CodeRubric` |
| `Please tell me who you are` | 没设置用户名 | 回到第 3 节 |
| `Authentication failed` / `403` | 令牌不对或没权限 | 重新生成 token（勾 `repo`），或用 `git config --global credential.helper manager` 走弹窗登录 |
| `Support for password authentication was removed` | 用了账号密码 | 密码位置要填**令牌**，不是 GitHub 密码 |
| `Your local changes would be overwritten` | 有没提交的修改 | 先提交（第 5 节 ③），再做刚才的操作 |
| `Updates were rejected because the remote contains work...` | 远程有新提交，你落后了 | 先 `git pull`（必要时 `git pull --rebase`），再推 |
| `CONFLICT` | 合并冲突 | 第 9 节 |
| `fatal: The current branch dev-rong has no upstream branch` | 第一次推没设上游 | 复制它给的那行：`git push --set-upstream origin dev-rong` |
| `LF will be replaced by CRLF` | 换行符提示 | 无害，忽略 |
| 中文文件名显示成 `\346\226\207...` | Git 默认转义 | `git config --global core.quotepath false` |
| 推上去的 docx/pptx 特别大 | 二进制文件，每次改动都存一份 | 正常；这两个文件只有魏思远改 |

---

## 11. 一页速查

| 我想… | 对 AI 说 |
|---|---|
| 确认分支 | “我在哪个分支？不在 dev-rong 就切过去。” |
| 同步主线 | “更新本地 main，再把它合并进我的分支。” |
| 存档 | “列出改了哪些文件，确认都是我负责的，然后用中文说明提交。” |
| 推送 | “把我的分支推到 GitHub。” |
| 看改了什么 | “我有哪些修改还没提交？逐个讲给我听。” |
| 后悔 | “撤销我对 xxx 文件还没提交的修改。” |
| 冲突 | “解决合并冲突，保留双方功能，跑完 test_judge.js 再提交。” |
