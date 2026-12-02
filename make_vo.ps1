# 生成旁白（提速版）：逐句合成 WAV，供后续按句长排片
Add-Type -AssemblyName System.Speech

$outDir = "D:\京彩大创\_video\vo"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null
Get-ChildItem $outDir -Filter *.wav -ErrorAction SilentlyContinue | Remove-Item -Force

$lines = @(
    @{ id = "s1";  text = "码尺 CodeRubric，面向高校实践课的 AI 实验与过程评价平台。" },
    @{ id = "s2a"; text = "今天，学生在一套工具里做实验，老师却在另一套系统里打分。" },
    @{ id = "s2b"; text = "AI 能写代码之后，只看作品，已经无法判断学生的真实能力。" },
    @{ id = "s3a"; text = "码尺把实验、分析和评价，放进同一个平台。" },
    @{ id = "s3b"; text = "学生编程、做数据与机器学习实验，系统记录提交、迭代、提问和结果。" },
    @{ id = "s4a"; text = "每份作品被逐条分析，给出分数与扣分证据。" },
    @{ id = "s4b"; text = "每次提问、每版修改，都沉淀为学习轨迹。" },
    @{ id = "s5a"; text = "平台据此生成五维能力画像，从问题定义到表达反思。" },
    @{ id = "s5b"; text = "教师看到成长，而不只是分数。" },
    @{ id = "s6";  text = "码尺，让每一次学习都留下证据。北京城市学院团队。" }
)

$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$synth.SelectVoice("Microsoft Huihui Desktop")
$synth.Rate = 4

foreach ($l in $lines) {
    $path = Join-Path $outDir ($l.id + ".wav")
    $synth.SetOutputToWaveFile($path)
    $synth.Speak($l.text)
    $synth.SetOutputToNull()
}
$synth.Dispose()

& "C:\Users\10151\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe" -c @"
import wave, glob, os
tot = 0
for f in sorted(glob.glob(r'D:\京彩大创\_video\vo\*.wav')):
    w = wave.open(f)
    d = w.getnframes() / w.getframerate()
    tot += d
    print('%-4s %5.2fs' % (os.path.basename(f)[:-4], d))
print('TOTAL %.2fs' % tot)
"@
