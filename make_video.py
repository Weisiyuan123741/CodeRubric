# -*- coding: utf-8 -*-
"""码尺 CodeRubric · 一分钟项目介绍视频（v2）

修正：半透明元素正确混色、截图完整显示、标题居中、长文本换行。
画面 1920x1080 / 25fps，旁白来自 _video/vo/*.wav。
"""
import math
import os
import subprocess
import wave

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = r"D:\京彩大创"
VO_DIR = os.path.join(ROOT, "_video", "vo")
OUT_MP4 = os.path.join(ROOT, "码尺CodeRubric-项目介绍.mp4")
SHOTS = os.path.join(ROOT, "系统原型", "shots")

W, H, FPS = 1920, 1080, 25
FFMPEG = r"D:\LenovoSoftstore\Install\zipjieyasuo\ffmpeg.exe"

F_BOLD = r"C:\Windows\Fonts\msyhbd.ttc"
F_REG = r"C:\Windows\Fonts\msyh.ttc"

BG_TOP = (13, 21, 36)
BG_BOT = (28, 47, 84)
ACCENT = (74, 155, 232)
WHITE = (255, 255, 255)
MUTED = (170, 184, 206)
SOFT = (206, 218, 236)
GREEN = (34, 197, 94)
AMBER = (234, 179, 8)


def font(size, bold=False):
    return ImageFont.truetype(F_BOLD if bold else F_REG, size)


# ---------------------------------------------------------------- 画布工具
def base_bg():
    top = np.array(BG_TOP, dtype=np.float32)
    bot = np.array(BG_BOT, dtype=np.float32)
    ramp = np.linspace(0, 1, H, dtype=np.float32)[:, None, None]
    arr = (top * (1 - ramp) + bot * ramp).astype(np.uint8)
    arr = np.repeat(arr, W, axis=1)
    img = Image.fromarray(arr, "RGB").convert("RGBA")

    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse([W - 780, -340, W + 260, 540], fill=(74, 155, 232, 42))
    img = Image.alpha_composite(img, glow.filter(ImageFilter.GaussianBlur(150)))

    grid = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(grid)
    for x in range(0, W, 80):
        gd.line([(x, 0), (x, H)], fill=(255, 255, 255, 7))
    for y in range(0, H, 80):
        gd.line([(0, y), (W, y)], fill=(255, 255, 255, 7))
    return Image.alpha_composite(img, grid)


BG = base_bg()


def ease(t):
    t = min(max(t, 0.0), 1.0)
    return 1 - (1 - t) ** 3


def layer(img, fn):
    lay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    fn(ImageDraw.Draw(lay))
    return Image.alpha_composite(img, lay)


def T(img, xy, s, f, fill=WHITE, anchor="la", alpha=255):
    if alpha <= 0 or not s:
        return img
    return layer(img, lambda d: d.text(xy, s, font=f, fill=fill + (int(alpha),), anchor=anchor))


def R(img, box, radius=20, fill=None, outline=None, width=2):
    return layer(img, lambda d: d.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width))


def LINE(img, pts, fill, width=2):
    return layer(img, lambda d: d.line(pts, fill=fill, width=width))


def tw(s, f):
    b = f.getbbox(s)
    return b[2] - b[0]


def wrap(s, f, max_w):
    lines, cur = [], ""
    punct = "、，。；：！？）》”’%"
    for ch in s:
        if tw(cur + ch, f) > max_w and cur and ch not in punct:
            lines.append(cur)
            cur = ch
        else:
            cur += ch
    if cur:
        lines.append(cur)
    return lines


def logo(img, x, y, size=54):
    img = R(img, [x, y, x + size, y + size], radius=int(size * 0.28), fill=ACCENT + (255,))
    f = font(int(size * 0.52), True)
    return T(img, (x + size / 2, y + size / 2 - 1), "码", f, WHITE, anchor="mm")


def brand(img, alpha=230):
    img = logo(img, 88, 52, 50)
    return T(img, (152, 62), "码尺 CodeRubric", font(28, True), WHITE, alpha=alpha)


def subtitle(img, s, alpha=255):
    f = font(38)
    lines = wrap(s, f, 1440)
    lh = 56
    bw = max(tw(l, f) for l in lines) + 64
    bh = lh * len(lines) + 28
    x0, y0 = (W - bw) / 2, H - 42 - bh
    img = R(img, [x0, y0, x0 + bw, y0 + bh], radius=18, fill=(8, 14, 26, int(150 * alpha / 255)))
    for i, l in enumerate(lines):
        img = T(img, (W / 2, y0 + 14 + i * lh), l, f, WHITE, anchor="ma", alpha=alpha)
    return img


def shot(img, path, box, radius=20, pad=0.94):
    """完整显示截图（contain），带阴影与圆角。"""
    src = Image.open(path).convert("RGB")
    bw, bh = box[2] - box[0], box[3] - box[1]
    scale = min(bw / src.width, bh / src.height) * pad
    nw, nh = int(src.width * scale), int(src.height * scale)
    src = src.resize((nw, nh), Image.LANCZOS)

    x = box[0] + (bw - nw) // 2
    y = box[1] + (bh - nh) // 2

    mask = Image.new("L", (nw, nh), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, nw, nh], radius=radius, fill=255)
    src = src.convert("RGBA")
    src.putalpha(mask)

    shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle([x, y + 16, x + nw, y + nh + 16], radius=radius, fill=(0, 0, 0, 130))
    img = Image.alpha_composite(img, shadow.filter(ImageFilter.GaussianBlur(26)))
    img.alpha_composite(src, (x, y))
    return img


# ---------------------------------------------------------------- 时间轴
def wav_dur(p):
    with wave.open(p) as w:
        return w.getnframes() / w.getframerate()


KEYS = ["s1", "s2a", "s2b", "s3a", "s3b", "s4a", "s4b", "s5a", "s5b", "s6"]
VO = {k: os.path.join(VO_DIR, k + ".wav") for k in KEYS}
D = {k: wav_dur(p) for k, p in VO.items()}
GAP = 0.35

S1 = 0.9
T2 = S1 + D["s1"] + 1.3
S2A = T2 + 0.5
S2B = S2A + D["s2a"] + GAP
T3 = S2B + D["s2b"] + 1.1

S3A = T3 + 0.5
S3B = S3A + D["s3a"] + GAP
T4 = S3B + D["s3b"] + 1.0

S4A = T4 + 0.5
S4B = S4A + D["s4a"] + GAP
T5 = S4B + D["s4b"] + 1.6

S5A = T5 + 0.5
S5B = S5A + D["s5a"] + GAP
T6 = S5B + D["s5b"] + 1.4

S6 = T6 + 0.9
TOTAL = S6 + D["s6"] + 2.6

SCENES = [(0, T2), (T2, T3), (T3, T4), (T4, T5), (T5, T6), (T6, TOTAL)]

SUBS = [
    (S1, S1 + D["s1"], "码尺 CodeRubric —— 面向高校实践课的 AI 实验与过程评价平台"),
    (S2A, S2A + D["s2a"], "学生在一套工具里做实验，老师却在另一套系统里打分"),
    (S2B, S2B + D["s2b"], "AI 能写代码之后，只看作品，已无法判断真实能力"),
    (S3A, S3A + D["s3a"], "码尺把实验、分析和评价，放进同一个平台"),
    (S3B, S3B + D["s3b"], "编程、数据与机器学习实验，全过程记录"),
    (S4A, S4A + D["s4a"], "每份作品被逐条分析，给出分数与扣分证据"),
    (S4B, S4B + D["s4b"], "每次提问、每版修改，都沉淀为学习轨迹"),
    (S5A, S5A + D["s5a"], "五维能力画像：从问题定义到表达反思"),
    (S5B, S5B + D["s5b"], "教师看到成长，而不只是分数"),
]


# ---------------------------------------------------------------- 场景
def scene_cover(t, dur):
    img = BG.copy()
    a = ease(t / 0.9)
    dy = int(30 * (1 - a))

    title_f = font(88, True)
    sub_f = font(46)
    team_f = font(30)
    tag_f = font(40)

    tw_title = tw("码尺 CodeRubric", title_f)
    logo_size = 76
    gap = 26
    total = logo_size + gap + tw_title
    x0 = (W - total) / 2
    y0 = 300 + dy

    img = logo(img, x0, y0, logo_size)
    img = T(img, (x0 + logo_size + gap, y0 - 6), "码尺 CodeRubric", title_f, WHITE, alpha=int(255 * a))
    img = T(img, (W / 2, y0 + 130), "AI 实践课程实验与学习过程评价平台", sub_f, ACCENT, anchor="ma",
            alpha=int(255 * a))

    lw = int(190 * a)
    img = LINE(img, [(W / 2 - lw, y0 + 220), (W / 2 + lw, y0 + 220)], (255, 255, 255, 90), 2)

    a2 = ease((t - 0.5) / 0.9)
    img = T(img, (W / 2, y0 + 262), "让每一次学习都留下证据", tag_f, SOFT, anchor="ma", alpha=int(255 * a2))

    a3 = ease((t - 1.5) / 0.9)
    img = T(img, (W / 2, 806), "北京城市学院 · 信息学部", team_f, (198, 210, 228), anchor="ma",
            alpha=int(255 * a3))
    img = T(img, (W / 2, 856), "第五届“京彩大创” · 民生服务赛道（科教）", font(26), (150, 166, 190),
            anchor="ma", alpha=int(255 * a3))
    return img


def scene_problem(t, dur):
    img = BG.copy()

    band_a = ease(t / 0.6)
    img = R(img, [0, 0, W, 92], radius=0, fill=(7, 20, 38, int(232 * band_a)))
    img = LINE(img, [(0, 92), (W, 92)], ACCENT + (int(120 * band_a),), 2)
    img = T(img, (86, 28), "3,119 所高校", font(30, True), WHITE, alpha=int(255 * band_a))
    img = T(img, (430, 28), "4,846 万在学规模", font(30, True), WHITE, alpha=int(255 * band_a))
    img = T(img, (846, 28), "0 条", font(30, True), (255, 168, 118), alpha=int(255 * band_a))
    img = T(img, (952, 30), "可回看的实验过程记录", font(25), (200, 212, 230), alpha=int(255 * band_a))

    a = ease((t - 0.3) / 0.8)
    img = T(img, (150, 200 + int(18 * (1 - a))), "今天的实践课，几乎是教学黑箱", font(62, True), WHITE,
            alpha=int(255 * a))

    cards = [
        ("只看结果", ["唯一的证据是最终作品", "看不到学生怎么想、怎么试"]),
        ("两套系统", ["实验在 A 平台，打分在 B 系统", "数据不通，评价只能凭结果"]),
        ("能力难证", ["AI 能写出答案之后", "作品已经不能证明真实能力"]),
    ]
    cy = 400
    for i, (title, lines) in enumerate(cards):
        ca = ease((t - (0.6 + i * 0.2)) / 0.7)
        if ca <= 0:
            continue
        x = 150 + i * 550
        y = cy + int(34 * (1 - ca))
        img = R(img, [x, y, x + 500, y + 340], radius=26,
                fill=(255, 255, 255, int(16 * ca)), outline=(255, 255, 255, int(42 * ca)))
        img = R(img, [x, y + 34, x + 6, y + 100], radius=3, fill=ACCENT + (int(255 * ca),))
        img = T(img, (x + 42, y + 44), title, font(44, True), WHITE, alpha=int(255 * ca))
        img = T(img, (x + 42, y + 160), lines[0], font(28), SOFT, alpha=int(255 * ca))
        img = T(img, (x + 42, y + 214), lines[1], font(28), SOFT, alpha=int(255 * ca))
    return img


def scene_platform(t, dur):
    img = BG.copy()
    img = brand(img)

    a = ease((t - 0.1) / 0.8)
    img = T(img, (150, 178), "三层能力，一条闭环", font(58, True), WHITE, alpha=int(255 * a))
    img = T(img, (150, 262), "实验环境  ·  AI 分析  ·  过程评价", font(31), ACCENT, alpha=int(255 * a))

    layers = [
        ("实验环境", "编程 / 数据 / 机器学习实验", "在线编码、数据集与指标曲线、课程设计"),
        ("AI 分析", "作品 + 过程双通道", "正确性、效率、规范；错误归因与调试路径"),
        ("过程评价", "五维能力画像", "问题定义、方案设计、实现与调试、实验验证、表达反思"),
    ]
    px0, px1 = 150, 1210
    for i, (name, sub, desc) in enumerate(layers):
        ca = ease((t - (0.45 + i * 0.35)) / 0.7)
        if ca <= 0:
            continue
        y = 372 + i * 186 + int(24 * (1 - ca))
        img = R(img, [px0, y, px1, y + 152], radius=20,
                fill=(255, 255, 255, int(15 * ca)), outline=(255, 255, 255, int(38 * ca)))
        img = R(img, [px0, y, px0 + 7, y + 152], radius=4, fill=ACCENT + (int(255 * ca),))
        img = T(img, (px0 + 40, y + 26), name, font(40, True), WHITE, alpha=int(255 * ca))
        img = T(img, (px0 + 40, y + 88), sub, font(25), ACCENT, alpha=int(255 * ca))
        for j, line in enumerate(wrap(desc, font(24), 500)[:2]):
            img = T(img, (px0 + 400, y + 40 + j * 40), line, font(24), SOFT, alpha=int(255 * ca))

    ca = ease((t - 1.6) / 0.8)
    if ca > 0:
        cx, cy, r = 1560, 560, 180
        img = layer(img, lambda d: d.ellipse([cx - r, cy - r, cx + r, cy + r],
                                             outline=(74, 155, 232, int(80 * ca)), width=3))
        for ang, label in [(-90, "做实验"), (0, "留痕迹"), (90, "评能力"), (180, "促改进")]:
            px = cx + (r + 44) * math.cos(math.radians(ang))
            py = cy + (r + 44) * math.sin(math.radians(ang))
            img = T(img, (px, py), label, font(26, True), SOFT, anchor="mm", alpha=int(255 * ca))
        img = T(img, (cx, cy), "数据闭环", font(34, True), ACCENT, anchor="mm", alpha=int(255 * ca))
    return img


DEMO = [
    (os.path.join(SHOTS, "student-work.png"), "提交即判分", "逐条扣分理由 + 行号定位", "分数与证据同时给出"),
    (os.path.join(SHOTS, "track.png"), "学习轨迹", "提交、迭代、提问全记录", "每一步都成为评价依据"),
    (os.path.join(SHOTS, "insight.png"), "学情分析", "班级与个人能力画像", "教师看到成长而非一个分数"),
]


def scene_demo(t, dur):
    img = BG.copy()
    img = brand(img)
    img = T(img, (150, 158), "提交即判分，过程即证据", font(52, True), WHITE)

    seg = dur / 3
    idx = min(int(t / seg), 2)
    local = t - idx * seg
    fade = min(1.0, local / 0.45, max(0.0, (seg - local) / 0.45) + 0.35)

    path, title, l1, l2 = DEMO[idx]
    temp = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    temp = shot(temp, path, [110, 250, 1120, 950], radius=18)
    alpha = temp.split()[3].point(lambda v: int(v * fade))
    temp.putalpha(alpha)
    img.alpha_composite(temp)

    px = 1190
    ya = 330 + int(24 * (1 - fade))
    img = R(img, [px, ya, px + 610, ya + 272], radius=22,
            fill=(255, 255, 255, int(14 * fade)), outline=(255, 255, 255, int(36 * fade)))
    img = T(img, (px + 40, ya + 40), "0%d" % (idx + 1), font(28, True), ACCENT, alpha=int(210 * fade))
    img = T(img, (px + 40, ya + 84), title, font(46, True), WHITE, alpha=int(255 * fade))
    img = T(img, (px + 40, ya + 160), l1, font(26), SOFT, alpha=int(255 * fade))
    img = T(img, (px + 40, ya + 208), l2, font(26), SOFT, alpha=int(255 * fade))

    for i in range(3):
        cx = W / 2 - 44 + i * 44
        col = ACCENT if i == idx else (86, 102, 128)
        img = layer(img, lambda d, c=col, x=cx: d.ellipse([x - 6, 986, x + 6, 998], fill=c + (230,)))
    return img


def scene_ability(t, dur):
    img = BG.copy()
    img = brand(img)
    img = T(img, (150, 168), "五维能力画像", font(56, True), WHITE)
    img = T(img, (150, 250), "从过程证据推导档位，教师可逐条复核", font(30), ACCENT)

    dims = [("问题定义", 78, "B"), ("方案设计", 84, "B"), ("实现与调试", 88, "A"),
            ("实验与验证", 80, "B"), ("表达与反思", 72, "C")]
    lx, bx, bw = 150, 480, 760
    for i, (name, val, lv) in enumerate(dims):
        p = ease((t - (0.15 + i * 0.16)) / 0.9)
        y = 372 + i * 110
        img = T(img, (lx, y + 10), name, font(32), (216, 226, 240))
        img = R(img, [bx, y + 12, bx + bw, y + 46], radius=16, fill=(255, 255, 255, 26))
        w = int(bw * val / 100 * p)
        if w > 8:
            img = R(img, [bx, y + 12, bx + w, y + 46], radius=16, fill=ACCENT + (235,))
        img = T(img, (bx + bw + 30, y + 10), str(int(val * p)), font(30, True), WHITE, alpha=int(255 * p))
        if p > 0.85:
            col = {"A": GREEN, "B": ACCENT, "C": AMBER}[lv]
            img = R(img, [bx + bw + 92, y + 10, bx + bw + 138, y + 50], radius=9, fill=col + (255,))
            img = T(img, (bx + bw + 115, y + 30), lv, font(26, True), (12, 20, 34), anchor="mm")
    return img


def scene_end(t, dur):
    img = BG.copy()
    a = ease(t / 0.9)
    title_f = font(72, True)
    total = 76 + 26 + tw("码尺 CodeRubric", title_f)
    x0 = (W - total) / 2
    img = logo(img, x0, 288, 76)
    img = T(img, (x0 + 76 + 26, 294), "码尺 CodeRubric", title_f, WHITE, alpha=int(255 * a))
    img = T(img, (W / 2, 470), "让每一次学习都留下证据", font(46), ACCENT, anchor="ma", alpha=int(255 * a))

    a2 = ease((t - 0.8) / 0.9)
    img = T(img, (W / 2, 646), "北京城市学院 · 信息学部", font(32), SOFT, anchor="ma",
            alpha=int(255 * a2))
    img = T(img, (W / 2, 704), "指导教师：李畅", font(28), MUTED, anchor="ma", alpha=int(255 * a2))

    a3 = ease((t - 1.6) / 0.8)
    img = T(img, (W / 2, 890), "第五届“京彩大创”北京大学生创新创业大赛 · 民生服务赛道", font(24),
            (140, 156, 180), anchor="ma", alpha=int(255 * a3))
    return img


SCENE_FUNCS = [scene_cover, scene_problem, scene_platform, scene_demo, scene_ability, scene_end]


def frame_at(t):
    for i, (s, e) in enumerate(SCENES):
        if s <= t < e or i == len(SCENES) - 1:
            local, dur = t - s, e - s
            img = SCENE_FUNCS[i](local, dur)
            if local < 0.4 and i > 0:
                ps, pe = SCENES[i - 1]
                prev = SCENE_FUNCS[i - 1](pe - ps, pe - ps)
                img = Image.blend(prev, img, local / 0.4)
            if i == len(SCENES) - 1 and t > TOTAL - 1.2:
                k = max(0.0, (TOTAL - t) / 1.2)
                img = Image.blend(Image.new("RGBA", (W, H), (0, 0, 0, 255)), img, k)
            for (ss, ee, s) in SUBS:
                if ss <= t <= ee:
                    fade = min(1.0, (t - ss) / 0.25, (ee - t) / 0.25 + 0.2)
                    img = subtitle(img, s, alpha=int(255 * max(0.0, min(1.0, fade))))
            return img.convert("RGB")
    return BG.convert("RGB")


# ---------------------------------------------------------------- 音频 / 编码
def build_audio(path):
    sr = 22050
    total = int(TOTAL * sr) + sr
    buf = np.zeros(total, dtype=np.float32)

    def place(k, at):
        with wave.open(VO[k]) as w:
            data = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
        i = int(at * sr)
        buf[i:i + len(data)] += data

    for k, at in [("s1", S1), ("s2a", S2A), ("s2b", S2B), ("s3a", S3A), ("s3b", S3B),
                  ("s4a", S4A), ("s4b", S4B), ("s5a", S5A), ("s5b", S5B), ("s6", S6)]:
        place(k, at)

    peak = float(np.max(np.abs(buf))) or 1.0
    buf = buf / peak * 0.9
    with wave.open(path, "w") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes((buf * 32767).astype(np.int16).tobytes())


def main():
    print("总时长 %.2fs" % TOTAL)
    audio = os.path.join(ROOT, "_video", "mix.wav")
    build_audio(audio)

    cmd = [
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "%dx%d" % (W, H), "-r", str(FPS), "-i", "-",
        "-i", audio,
        "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-r", str(FPS),
        "-c:a", "aac", "-b:a", "128k", "-ar", "44100",
        "-shortest", "-movflags", "+faststart", OUT_MP4
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    n = int(TOTAL * FPS)
    for i in range(n):
        proc.stdin.write(frame_at(i / FPS).tobytes())
        if i % 300 == 0:
            print("  frame %d/%d" % (i, n))
    proc.stdin.close()
    proc.wait()
    print("done ->", OUT_MP4, os.path.getsize(OUT_MP4) // 1024, "KB")


if __name__ == "__main__":
    main()
