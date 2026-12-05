#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把课件 + 讲稿备注合成为带解说的 mp4（仿 dsa-modernization/courseware/make_video.py）。

用法:
    python3 course/make_video.py 04                # 合成第 4 讲（1080p 视频 + 字幕 + 时间轴）
    python3 course/make_video.py all               # 全部 8 讲
    python3 course/make_video.py 04 --audio-only   # 只跑 TTS，看总时长
    python3 course/make_video.py 04 --check        # 只校验视频是否与课件、讲稿同版

画面从当前 pptx 现导（LibreOffice → PDF → PNG）；旁白取 slides/src/LNN.json 每页的 notes
（课件备注里的讲稿），一页一段。封面没有 notes 时用“第N讲 题目 + 副标题”。

产物:
    course/video/LNN.mp4           视频（1080p，入库）
    course/video/LNN.srt           字幕（每页一条：P页号｜标题）
    course/video/LNN.timeline.json 每页起止、时长、字数，以及课件与讲稿的摘要

环境变量:
    TTS_VOICE   默认 zh-CN-YunyangNeural
    TTS_RATE    默认 +0%
    VIDEO_WORK  中间产物目录，默认 course/.videowork（已 gitignore）

语音按“讲稿文本 + 语音 + 语速”的哈希缓存：改了哪页的讲稿，只重新合成那一页。
"""

import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SLIDES = HERE / 'slides'
OUTV = HERE / 'video'
WORK = Path(os.environ.get('VIDEO_WORK', HERE / '.videowork'))
VOICE = os.environ.get('TTS_VOICE', 'zh-CN-YunyangNeural')
RATE = os.environ.get('TTS_RATE', '+0%')

HEAD = 0.4       # 每页开始前的静默
TAIL = 1.0       # 每页读完后的留白
BG = '0x1E2A2F'  # 补边色：课件的“黛”


def run(cmd, **kw):
    r = subprocess.run([str(c) for c in cmd], capture_output=True, **kw)
    if r.returncode != 0:
        sys.exit('FAILED: %s\n%s' % (' '.join(map(str, cmd)), r.stderr.decode('utf-8', 'replace')[-2000:]))
    return r.stdout.decode('utf-8', 'replace')


def duration(path):
    return float(run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', path]).strip())


def fmt(sec):
    s = int(round(sec))
    return '%02d:%02d' % (s // 60, s % 60)


def srt_ts(sec):
    ms = int(round(sec * 1000))
    return '%02d:%02d:%02d,%03d' % (ms // 3600000, ms // 60000 % 60, ms // 1000 % 60, ms % 1000)


def sha(data):
    return hashlib.sha256(data if isinstance(data, bytes) else data.encode('utf-8')).hexdigest()


# ---------------------------------------------------------------- 讲次与讲稿
def lecture(no):
    src = SLIDES / 'src' / f'L{no}.json'
    if not src.exists():
        sys.exit(f'没有第 {no} 讲：{src}')
    spec = json.loads(src.read_text(encoding='utf-8'))
    pptx = sorted(SLIDES.glob(f'L{no}-*.pptx'))
    if not pptx:
        sys.exit(f'第 {no} 讲的课件还没生成：cd course/slides && node build.js L{no}')
    return spec, src, pptx[0]


def sections(spec):
    out = []
    for i, s in enumerate(spec['slides'], start=1):
        title = s.get('title') or ('封面' if s['type'] == 'cover' else '思考与讨论' if s['type'] == 'discuss' else '')
        text = (s.get('notes') or '').strip()
        if not text and s['type'] == 'cover':
            text = f'《红楼梦》通识课，第{spec["cn"]}讲：{spec["title"]}。' + (s.get('subtitle', '') and f'{s["subtitle"]}。')
            title = '封面'
        if not text:
            sys.exit(f'第 {i} 页「{title}」没有讲稿（notes）')
        out.append(dict(page=i, title=title, text=text))
    return out


def script_digest(secs):
    return sha('\n'.join(f'{s["page"]}|{s["text"]}' for s in secs))


def deck_digest(src):
    """课件画面的摘要：内容 JSON + 生成器 + 用到的图片。pptx 文件本身每次生成字节都不同，不能当指纹。"""
    h = hashlib.sha256()
    h.update(src.read_bytes())
    h.update((SLIDES / 'build.js').read_bytes())
    spec = json.loads(src.read_text(encoding='utf-8'))
    imgs = set()
    def walk(o):
        if isinstance(o, dict):
            for k, v in o.items():
                if k == 'image' and isinstance(v, str): imgs.add(v)
                else: walk(v)
        elif isinstance(o, list):
            for v in o: walk(v)
    walk(spec)
    for p in sorted(imgs):
        h.update(p.encode()); h.update((HERE / 'assets' / p).read_bytes())
    return h.hexdigest()


# 朗读兜底替换：书名号、引号不读；破折号、省略号换成停顿
TTS_REPLACE = [('——', '，'), ('—', '，'), ('……', '。'), ('…', '。'), ('「', ''), ('」', ''), ('“', ''), ('”', ''),
               ('‘', ''), ('’', ''), ('《', ''), ('》', ''), ('〈', ''), ('〉', ''), ('·', '，'), ('／', '或'), ('/', '或'),
               ('→', '到'), ('×', '乘'), ('–', '到')]


def norm_for_tts(text):
    for a, b in TTS_REPLACE:
        text = text.replace(a, b)
    return text


# ---------------------------------------------------------------- 语音
def synth(secs, audio_dir):
    audio_dir.mkdir(parents=True, exist_ok=True)
    meta = []
    for s in secs:
        pid = '%02d' % s['page']
        spoken = norm_for_tts(s['text'])
        key = sha(f'{VOICE}|{RATE}|{spoken}')[:16]
        mp3 = audio_dir / f'n-{pid}-{key}.mp3'
        mark = ''
        if not (mp3.exists() and mp3.stat().st_size > 0):
            for stale in [*audio_dir.glob(f'n-{pid}-*.mp3'), *audio_dir.glob(f'n-{pid}-*.part')]:
                stale.unlink()
            part = mp3.with_name(mp3.name + '.part')
            for attempt in range(3):   # 语音服务偶尔断连，重试两次
                r = subprocess.run(['edge-tts', '--voice', VOICE, '--rate', RATE, '--text', spoken, '--write-media', str(part)], capture_output=True)
                if r.returncode == 0 and part.exists() and part.stat().st_size > 0:
                    break
            else:
                part.unlink(missing_ok=True)
                sys.exit(f'P{pid} 的 TTS 失败：{r.stderr.decode("utf-8", "replace")[-500:]}')
            duration(part)
            part.replace(mp3)
            mark = ' 新'
        d = duration(mp3)
        meta.append(dict(page=s['page'], title=s['title'], chars=len(s['text']), speech=d, clip=HEAD + d + TAIL, audio=str(mp3)))
        print('P%s %-24s %4d字  语音%6.1fs%s' % (pid, s['title'][:24], len(s['text']), d, mark))
    return meta


# ---------------------------------------------------------------- 画面
def export_frames(pptx, digest, outdir):
    stamp = outdir / 'source.sha256'
    pngs = sorted(outdir.glob('slide-*.png'))
    if stamp.exists() and stamp.read_text().strip() == digest and pngs:
        print('画面：复用已导出的 %d 页（课件未变）' % len(pngs))
        return len(pngs)
    shutil.rmtree(outdir, ignore_errors=True)
    outdir.mkdir(parents=True)
    tmp = outdir / 'deck.pptx'
    shutil.copy(pptx, tmp)
    # 每讲用独立的 LibreOffice 配置目录，几讲并行导出时互不干扰
    profile = (outdir / 'lo-profile').resolve().as_uri()
    run(['soffice', f'-env:UserInstallation={profile}', '--headless', '--convert-to', 'pdf', '--outdir', outdir, tmp])
    run(['pdftoppm', '-r', '144', '-png', outdir / 'deck.pdf', outdir / 'slide'])
    shutil.rmtree(outdir / 'lo-profile', ignore_errors=True)
    stamp.write_text(digest)
    n = len(list(outdir.glob('slide-*.png')))
    print('画面：导出 %d 页' % n)
    return n


# ---------------------------------------------------------------- 合成
def build_clips(meta, frames, clips):
    clips.mkdir(parents=True, exist_ok=True)
    paths = []
    for m in meta:
        pid = '%02d' % m['page']
        clip = clips / f'c-{pid}.mp4'
        run(['ffmpeg', '-y', '-loop', '1', '-framerate', '30', '-i', frames / f'slide-{pid}.png', '-i', m['audio'],
             '-filter_complex',
             '[0:v]scale=1920:1080:force_original_aspect_ratio=decrease:flags=lanczos,'
             f'pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color={BG},setsar=1[v];'
             '[1:a]adelay=%d|%d,apad=whole_dur=%.3f,aresample=48000[a]' % (int(HEAD * 1000), int(HEAD * 1000), m['clip']),
             '-map', '[v]', '-map', '[a]', '-t', '%.3f' % m['clip'],
             '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-tune', 'stillimage', '-pix_fmt', 'yuv420p',
             '-c:a', 'aac', '-ar', '48000', '-ac', '2', '-b:a', '128k', '-movflags', '+faststart', clip])
        paths.append(clip)
    return paths


def concat(paths, out, work):
    lst = work / 'concat.txt'
    lst.write_text('\n'.join("file '%s'" % p for p in paths) + '\n', encoding='utf-8')
    # 1080p（720p 看不清小字）；响度归一：TTS 原始输出偏轻，教室放映听不清
    run(['ffmpeg', '-y', '-f', 'concat', '-safe', '0', '-i', lst,
         '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-r', '30', '-fps_mode', 'cfr', '-crf', '22',
         '-tune', 'stillimage', '-video_track_timescale', '90000',
         '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-c:a', 'aac', '-ar', '48000', '-ac', '1', '-b:a', '96k',
         '-movflags', '+faststart', out])


def write_srt(meta, path):
    lines, t = [], 0.0
    for i, m in enumerate(meta, start=1):
        lines.append('%d\n%s --> %s\nP%d｜%s\n' % (i, srt_ts(t + HEAD), srt_ts(t + HEAD + m['speech']), m['page'], m['title']))
        t += m['clip']
    path.write_text('\n'.join(lines), encoding='utf-8')


def write_timeline(meta, path, deck_sha, script_sha, total):
    t, rows = 0.0, []
    for m in meta:
        rows.append(dict(page=m['page'], title=m['title'], start=fmt(t), end=fmt(t + m['clip']), seconds=round(m['clip'], 1), chars=m['chars']))
        t += m['clip']
    path.write_text(json.dumps(dict(voice=VOICE, rate=RATE, total=fmt(total), source_deck_sha256=deck_sha,
                                    source_script_sha256=script_sha, sections=rows), ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


# ---------------------------------------------------------------- 入口
def make(no, audio_only=False, check=False):
    spec, src, pptx = lecture(no)
    secs = sections(spec)
    deck_sha, script_sha = deck_digest(src), script_digest(secs)
    timeline = OUTV / f'L{no}.timeline.json'
    if check:
        if not timeline.exists():
            return [f'第 {no} 讲还没有视频']
        tl = json.loads(timeline.read_text(encoding='utf-8'))
        bad = []
        if tl.get('source_deck_sha256') != deck_sha: bad.append(f'第 {no} 讲视频过期：课件改过')
        if tl.get('source_script_sha256') != script_sha: bad.append(f'第 {no} 讲视频过期：讲稿改过')
        return bad
    work = WORK / f'L{no}'
    print(f'== 第 {no} 讲 {spec["title"]}（{len(secs)} 页，语音 {VOICE} {RATE}）')
    meta = synth(secs, work / 'audio')
    total = sum(m['clip'] for m in meta)
    print('合计 %s' % fmt(total))
    if audio_only:
        return []
    n = export_frames(pptx, deck_sha, work / 'frames')
    if n != len(secs):
        sys.exit(f'课件导出 {n} 页，讲稿 {len(secs)} 页，对不上')
    clips = build_clips(meta, work / 'frames', work / 'clips')
    OUTV.mkdir(exist_ok=True)
    full = OUTV / f'L{no}.mp4'
    concat(clips, full, work)
    write_srt(meta, OUTV / f'L{no}.srt')
    write_timeline(meta, timeline, deck_sha, script_sha, duration(full))
    print('成品 video/%s（%.0f MB）；时长 %s' % (full.name, full.stat().st_size / 2**20, fmt(duration(full))))
    return []


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('lecture', help='讲次，如 04；all 为全部')
    ap.add_argument('--audio-only', action='store_true')
    ap.add_argument('--check', action='store_true')
    a = ap.parse_args()
    nos = sorted(p.stem[1:] for p in (SLIDES / 'src').glob('L??.json')) if a.lecture == 'all' else [a.lecture.zfill(2)]
    problems = []
    for no in nos:
        problems += make(no, a.audio_only, a.check)
    for p in problems:
        print('✗', p)
    if a.check and not problems:
        print('视频与课件、讲稿同版')
    sys.exit(1 if problems else 0)


if __name__ == '__main__':
    main()
