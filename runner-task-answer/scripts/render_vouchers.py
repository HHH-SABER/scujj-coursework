#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Render 记账凭证 standard answers (output of find_task_answer.py) into PNG images.

Usage:
  python render_vouchers.py --in answers.json --out-dir ./out \
      [--font C:\\Windows\\Fonts\\msyh.ttc] [--bold C:\\Windows\\Fonts\\msyhbd.ttc]

Input JSON shape (see find_task_answer.py):
  {"taskId": "...", "pages": [{"meta": {...}, "rows": [
      {"row":1,"summary":"...","account":"6401-主营业务成本","detail":null,
       "debit":"1000000","credit":null}, ...]}, ...]}

Renders one image per page plus a combined image. Amounts are printed from the
raw cents by inserting a decimal point (1469000 -> 14,690.00).
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from PIL import Image, ImageDraw, ImageFont


def to_yuan(raw):
    if raw in (None, ""):
        return ""
    s = str(raw).replace("¥", "").replace(",", "").strip()
    if not s.isdigit():
        return str(raw)
    return "{:,}".format(int(s[:-2] or "0")) + "." + s[-2:].rjust(2, "0")


def resolve_fonts(args):
    reg = args.font or r"C:\Windows\Fonts\msyh.ttc"
    bold = args.bold or r"C:\Windows\Fonts\msyhbd.ttc"
    if not os.path.exists(reg):
        raise SystemExit("regular font not found: %s (pass --font)" % reg)
    if not os.path.exists(bold):
        bold = reg
    return reg, bold


def draw_page(page, idx, reg, bold, width=1400, height=None):
    meta = page.get("meta", {})
    rows = page.get("rows", [])
    cols = [560, 210, 250, 155, 155]
    left, top, head_h, row_h = 50, 74, 48, 52
    if height is None:
        height = top + head_h + row_h * (len(rows) + 1) + 30

    img = Image.new("RGB", (width, height), (255, 255, 255))
    d = ImageDraw.Draw(img)
    f_title = ImageFont.truetype(bold, 28)
    f_head = ImageFont.truetype(bold, 22)
    f_cell = ImageFont.truetype(reg, 21)
    f_small = ImageFont.truetype(reg, 19)

    has_debit_total = "debit_total" in meta and meta.get("debit_total")
    title = "第 %d 张（答案第 %d 页）" % (idx, idx)
    if not has_debit_total:
        title += "   —— 合计留空"
    d.text((left, 16), title, font=f_title, fill=(20, 20, 20))

    date = " %s 年 %s 月 %s 日" % (meta.get("year", ""), meta.get("month", ""), meta.get("day", ""))
    d.text((left + 560, 20), "记账凭证" + date, font=f_head, fill=(60, 60, 60))

    x0, y0 = left, top
    total_w = sum(cols)
    d.rectangle([x0, y0, x0 + total_w, y0 + head_h], fill=(240, 244, 252), outline=(70, 70, 70), width=2)
    cx = x0
    for i, h in enumerate(["摘 要", "总账科目", "明细科目", "借方金额", "贷方金额"]):
        d.rectangle([cx, y0, cx + cols[i], y0 + head_h], outline=(70, 70, 70), width=1)
        tw = d.textlength(h, font=f_head)
        d.text((cx + (cols[i] - tw) / 2, y0 + 12), h, font=f_head, fill=(25, 25, 25))
        cx += cols[i]

    y = y0 + head_h
    for r in rows:
        detail = r.get("detail")
        cells = [r.get("summary") or "", r.get("account") or "", detail or "—",
                 to_yuan(r.get("debit")), to_yuan(r.get("credit"))]
        cx = x0
        for i, cell in enumerate(cells):
            d.rectangle([cx, y, cx + cols[i], y + row_h], outline=(70, 70, 70), width=1)
            if cell:
                if i in (3, 4):
                    tw = d.textlength(cell, font=f_cell)
                    d.text((cx + cols[i] - tw - 12, y + 14), cell, font=f_cell, fill=(25, 25, 25))
                else:
                    d.text((cx + 8, y + 14), cell, font=f_cell if i == 0 else f_small, fill=(25, 25, 25))
            cx += cols[i]
        y += row_h

    d.rectangle([x0, y, x0 + cols[0] + cols[1] + cols[2], y + row_h], outline=(70, 70, 70), width=2)
    label = "合　　计"
    tw = d.textlength(label, font=f_head)
    d.text((x0 + (cols[0] + cols[1] + cols[2] - tw) / 2, y + 13), label, font=f_head, fill=(25, 25, 25))
    cx = x0 + cols[0] + cols[1] + cols[2]
    for i, key in ((3, "debit_total"), (4, "credit_total")):
        d.rectangle([cx, y, cx + cols[i], y + row_h], outline=(70, 70, 70), width=2)
        val = meta.get(key)
        if val:
            amount = to_yuan(val)
            val = amount if amount.startswith("¥") else ("¥" + amount if amount else amount)
            tw2 = d.textlength(str(val), font=f_head)
            d.text((cx + (cols[i] - tw2) / 2, y + 12), str(val), font=f_head, fill=(25, 25, 25))
        else:
            t = "（留空）"
            tw2 = d.textlength(t, font=f_small)
            d.text((cx + (cols[i] - tw2) / 2, y + 15), t, font=f_small, fill=(190, 60, 60))
        cx += cols[i]
    return img


def main():
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")

    ap = argparse.ArgumentParser()
    ap.add_argument("--in", dest="inp", required=True)
    ap.add_argument("--out-dir", default=".")
    ap.add_argument("--font")
    ap.add_argument("--bold")
    args = ap.parse_args()

    reg, bold = resolve_fonts(args)
    with open(args.inp, encoding="utf-8-sig") as fh:
        blob = json.load(fh)
    pages = blob.get("pages", [])
    if not pages:
        raise SystemExit("no pages in %s" % args.inp)

    os.makedirs(args.out_dir, exist_ok=True)
    imgs = []
    for i, page in enumerate(pages, 1):
        im = draw_page(page, i, reg, bold)
        path = os.path.join(args.out_dir, "答案_第%d张.png" % i)
        im.save(path)
        imgs.append(im)
        print("saved", path)

    gap = 24
    comp = Image.new("RGB", (imgs[0].width, sum(im.height for im in imgs) + gap * (len(imgs) - 1)), (255, 255, 255))
    y = 0
    for im in imgs:
        comp.paste(im, (0, y))
        y += im.height + gap
    cpath = os.path.join(args.out_dir, "答案_全部.jpg")
    comp.save(cpath, quality=92)
    print("saved", cpath, comp.size)


if __name__ == "__main__":
    main()
