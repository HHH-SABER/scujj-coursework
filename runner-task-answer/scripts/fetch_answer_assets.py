#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Download the images/videos embedded in a 金税仿真 `referenceAnswer`.

Why this exists: for 申报类任务（企税月季预缴、年度汇算清缴）the reference
answer contains **only screenshots** — the numbers to enter live in the pixels,
not in the markdown text. `fetch_task_reference.py` gives you the .md; this
script pulls every `![](...)` / `<source src=...>` next to it so you can read
the values directly.

Two lanes:

  A) online:  --qs <base64>  -> calls task/get, decodes referenceAnswer, downloads
  B) offline: --in <answer.md>  (or a previously saved raw task JSON)

Examples:
  python fetch_answer_assets.py --qs "<base64>" --out-dir ref
  python fetch_answer_assets.py --in ref/844066100798283776-answer.md --out-dir ref/imgs
  python fetch_answer_assets.py --from-json ref/844066100798283776.json --out-dir ref/imgs

Output: <out-dir>/01.png, 02.png ... plus <out-dir>/index.txt mapping
序号 -> 原始文件名 (so you can tell 图1-5填写申报表.png from 图1-14填写申报表.png).

Assets are served from `/api/dbe3/res/download/<id>` and need no Cookie.
"""
from __future__ import annotations

import argparse
import base64
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

TASK_GET = "/api/runner/tc/project/project/task/get"
PARAM_ATTRS = {
    "classId": "class_id",
    "projectVersionId": "project_version_id",
    "taskId": "task_id",
    "userId": "user_id",
    "userName": "user_name",
    "userToken": "user_token",
    "userType": "user_type",
    "memberType": "member_type",
    "memberId": "member_id",
    "orgType": "org_type",
    "orgId": "org_id",
    "schoolId": "school_id",
}

IMG_RE = re.compile(r"!\[([^\]]*)\]\((https?://[^)\s]+)\)")
SRC_RE = re.compile(r"<source\s+src=([^\s>]+)", re.I)


def decode_base64_text(value: str) -> str:
    value = urllib.parse.unquote(value.strip())
    padded = value + "=" * (-len(value) % 4)
    for decoder in (base64.b64decode, base64.urlsafe_b64decode):
        try:
            return decoder(padded).decode("utf-8")
        except Exception:
            continue
    raise ValueError("not a valid base64 string")


def parse_qs(value: str) -> dict[str, str]:
    value = value.strip()
    if "://" in value and "?" in value:
        value = value.split("?", 1)[1]
    if "qs=" in value:
        value = value.split("qs=", 1)[1]
    first = value.split("=", 1)[0]
    if "&" in value or (len(first) <= 30 and first.replace("_", "").isalnum() and first[:1].isalpha()):
        return dict(urllib.parse.parse_qsl(value, keep_blank_values=True))
    return dict(urllib.parse.parse_qsl(decode_base64_text(value), keep_blank_values=True))


def decode_field(value: str) -> str:
    if not value:
        return ""
    if value.lstrip().startswith(("#", "<")):
        return value
    try:
        return decode_base64_text(value)
    except Exception:
        return value


def answer_from_qs(base: str, qs: str, cookie: str | None) -> tuple[str, str]:
    params = parse_qs(qs)
    body = urllib.parse.urlencode(
        {k: v for k, v in ((k, params.get(k)) for k in PARAM_ATTRS) if v}
    ).encode()
    req = urllib.request.Request(base.rstrip("/") + TASK_GET, data=body, method="POST")
    req.add_header("Content-Type", "application/x-www-form-urlencoded")
    if cookie:
        req.add_header("Cookie", cookie)
    with urllib.request.urlopen(req, timeout=30) as resp:
        payload = json.loads(resp.read().decode("utf-8"))
    if payload.get("code") != 200:
        raise SystemExit("task/get failed: %s" % json.dumps(payload, ensure_ascii=False)[:300])
    data = payload.get("data") or {}
    train = (data.get("extendInfo") or {}).get("dbeProjectTrain") or {}
    if isinstance(train, list):
        train = train[0] if train else {}
    return str(data.get("name") or ""), decode_field(train.get("referenceAnswer") or "")


def collect(markdown: str) -> list[tuple[str, str]]:
    items = [(m.group(1) or "image", m.group(2)) for m in IMG_RE.finditer(markdown)]
    items += [("video", m.group(1)) for m in SRC_RE.finditer(markdown)]
    seen, out = set(), []
    for name, url in items:
        if url in seen:
            continue
        seen.add(url)
        out.append((name, url))
    return out


def extension(url: str, ctype: str) -> str:
    low = (ctype or "").lower()
    if "png" in low:
        return ".png"
    if "jpeg" in low or "jpg" in low:
        return ".jpg"
    if "mp4" in low or "video" in low:
        return ".mp4"
    tail = os.path.splitext(urllib.parse.urlparse(url).path)[1].lower()
    return tail if tail in (".png", ".jpg", ".jpeg", ".mp4") else ".bin"


def download(items: list[tuple[str, str]], out_dir: str) -> list[str]:
    os.makedirs(out_dir, exist_ok=True)
    written = []
    for i, (name, url) in enumerate(items, 1):
        try:
            with urllib.request.urlopen(url, timeout=60) as resp:
                blob = resp.read()
                ext = extension(url, resp.headers.get("Content-Type", ""))
        except urllib.error.URLError as exc:
            print("  !! %02d %s -> %s" % (i, name, exc), file=sys.stderr)
            continue
        path = os.path.join(out_dir, "%02d%s" % (i, ext))
        with open(path, "wb") as fh:
            fh.write(blob)
        written.append(path)
        print("  %02d  %-40s %8d B  %s" % (i, name[:40], len(blob), path))
    index = os.path.join(out_dir, "index.txt")
    with open(index, "w", encoding="utf-8") as fh:
        for i, (name, url) in enumerate(items, 1):
            fh.write("%02d\t%s\t%s\n" % (i, name, url))
    print("  index -> %s" % index)
    return written


def main() -> int:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")

    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://192.168.2.231:3000")
    ap.add_argument("--qs", help="base64 qs from the simulation tab URL (online lane)")
    ap.add_argument("--in", dest="infile", help="an already-saved *-answer.md")
    ap.add_argument("--from-json", help="a saved task/get JSON (contains referenceAnswer)")
    ap.add_argument("--cookie")
    ap.add_argument("--out-dir", default="answer-assets")
    args = ap.parse_args()

    markdown, title = "", ""
    if args.qs:
        title, markdown = answer_from_qs(args.base, args.qs, args.cookie)
        print("task: %s" % title)
    elif args.infile:
        markdown = open(args.infile, encoding="utf-8-sig").read()
    elif args.from_json:
        blob = json.load(open(args.from_json, encoding="utf-8-sig"))
        markdown = blob.get("answer") or ""
        title = blob.get("name") or ""
    else:
        ap.error("need one of --qs / --in / --from-json")

    if not markdown:
        print("no referenceAnswer content found", file=sys.stderr)
        return 1

    items = collect(markdown)
    print("assets: %d" % len(items))
    download(items, args.out_dir)

    numbers = re.findall(r"(?<![A-Za-z0-9])(-?\d[\d,]*\.\d{2})", markdown)
    if numbers:
        print("numbers already inline in the md: %s" % ", ".join(numbers[:20]))
    else:
        print("NOTE: the markdown has no numbers — every value is inside the images above.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
