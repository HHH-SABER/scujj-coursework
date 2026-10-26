#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Extract the STANDARD ANSWER of a 新道/数智实践教学平台 runner task (单据/记账凭证).

Two lanes:

  A) offline: parse a saved `data/get` response with `--from-json`.
  B) API: call `POST /api/busbill/invoice/excel/data/get` with `dataType=ANSWER`.

The easiest way to supply the required parameters is `--qs <base64>`:
copy the `qs=` value from the task iframe URL
(`/bus_bill_web/billPreviewCommon?qs=...`) or from DevTools; it already
contains devParamId / stuParamId / orgIds / schoolId / userId / userName.

`--cookie-file` avoids putting a multi-KB Cookie header on the command line.

Examples:
  python find_task_answer.py --base http://192.168.2.231:3000 \
      --qs "<base64>" --cookie-file cookie.txt --out answers.json
  python find_task_answer.py --from-json saved-data-get.json --out answers.json
"""

from __future__ import annotations

import argparse
import base64
import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

DATA_GET = "/api/busbill/invoice/excel/data/get"

QS_ATTRS = {
    "devParamId": "dev_param_id",
    "stuParamId": "stu_param_id",
    "orgIds": "org_ids",
    "schoolId": "school_id",
    "userId": "user_id",
    "userName": "user_name",
    "invoiceCode": "invoice_code",
    "invoiceName": "invoice_name",
    "excelTemplateParamId": "excel_template_param_id",
    "continuationSheet": "continuation_sheet",
}


def decode_base64_text(value: str) -> str:
    """Decode a (possibly unpadded / URL-safe) base64 string to UTF-8 text."""
    value = urllib.parse.unquote(value.strip())
    padded = value + "=" * (-len(value) % 4)
    for decoder in (base64.b64decode, base64.urlsafe_b64decode):
        try:
            return decoder(padded).decode("utf-8")
        except Exception:
            continue
    raise ValueError("not a valid base64 string")


def parse_qs(value: str) -> dict[str, str]:
    """Accept a raw query string, a URL containing `qs=`, or a base64 qs blob."""
    value = value.strip()
    if "://" in value and "?" in value:
        value = value.split("?", 1)[1]
    if "qs=" in value:
        value = value.split("qs=", 1)[1]
    first = value.split("=", 1)[0]
    if "&" in value or (len(first) <= 30 and first.replace("_", "").isalnum() and first[:1].isalpha()):
        return dict(urllib.parse.parse_qsl(value, keep_blank_values=True))
    return dict(urllib.parse.parse_qsl(decode_base64_text(value), keep_blank_values=True))


def read_cookie(args) -> str | None:
    if args.cookie_file:
        with open(args.cookie_file, encoding="utf-8") as fh:
            for line in fh:
                line = line.strip()
                if line:
                    return line
    return args.cookie


def format_money(raw) -> str:
    if raw in (None, ""):
        return ""
    s = str(raw).replace("¥", "").replace(",", "").strip()
    if not s.isdigit():
        return str(raw)
    fen = int(s)
    return "¥{:,}.{:02d}".format(fen // 100, fen % 100)


def build_body(args, page_index: int | None, data_type: str) -> bytes:
    fields = {
        "dataType": data_type,
        "excelTemplateParamId": args.excel_template_param_id,
        "invoiceName": args.invoice_name,
        "invoiceCode": args.invoice_code,
        "orgIds": args.org_ids,
        "devParamId": args.dev_param_id,
        "stuParamId": args.stu_param_id,
        "continuationSheet": args.continuation_sheet,
        "schoolId": args.school_id,
        "userId": args.user_id,
        "userName": args.user_name,
    }
    if page_index is not None:
        fields["pageIndex"] = str(page_index)
    return urllib.parse.urlencode({k: v for k, v in fields.items() if v is not None}).encode()


def post(url: str, body: bytes, cookie: str | None, timeout: int = 30):
    """Return (payload, error)."""
    req = urllib.request.Request(url, data=body, method="POST")
    req.add_header("Content-Type", "application/x-www-form-urlencoded")
    if cookie:
        req.add_header("Cookie", cookie)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8")), None
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", "replace")[:300]
        return None, f"HTTP {exc.code}: {detail}"
    except urllib.error.URLError as exc:
        return None, f"network error: {exc.reason}"
    except json.JSONDecodeError as exc:
        return None, f"response is not JSON: {exc}"


def normalize_answer(answer_data: dict) -> dict:
    """Turn the platform's flat key/value answer blob into rows + meta."""
    meta, rows = {}, {}
    for key, val in answer_data.items():
        json_data = val.get("jsonData", val) if isinstance(val, dict) else val
        value = val.get("value") if isinstance(val, dict) else val

        m = re.match(r"^(summary|account|detail|debit|credit)_(\d+)_(\d+)$", key)
        if m:
            field, row, _col = m.groups()
            rows.setdefault(int(row), {})[field] = json_data
        else:
            meta[key] = value
    out_rows = []
    for row in sorted(rows):
        r = rows[row]
        out_rows.append(
            {
                "row": row,
                "summary": (r.get("summary") or {}).get("data"),
                "account": (r.get("account") or {}).get("subjectName"),
                "accountId": (r.get("account") or {}).get("data"),
                "detail": (r.get("detail") or {}).get("subjectName"),
                "detailId": (r.get("detail") or {}).get("data"),
                "debit": (r.get("debit") or {}).get("data"),
                "credit": (r.get("credit") or {}).get("data"),
            }
        )
    return {"meta": meta, "rows": out_rows}


def fetch(base: str, args, page_index: int | None, data_type: str, cookie: str | None):
    url = base.rstrip("/") + DATA_GET
    payload, error = post(url, build_body(args, page_index, data_type), cookie)
    if error:
        return None, error
    if payload.get("code") != 200:
        return None, payload
    data = payload.get("data")
    if isinstance(data, list):
        data = data[0] if data else None
    return data, payload


def apply_qs(args) -> None:
    if not args.qs:
        return
    params = parse_qs(args.qs)
    for key, attr in QS_ATTRS.items():
        if params.get(key):
            setattr(args, attr, params[key])


def load_from_json(path: str) -> list[dict]:
    with open(path, encoding="utf-8-sig") as fh:
        blob = json.load(fh)
    records = blob if isinstance(blob, list) else [blob]
    pages = []
    for rec in records:
        data = rec.get("data") if isinstance(rec, dict) and "data" in rec else rec
        if isinstance(data, list):
            data = data[0] if data else None
        if not isinstance(data, dict):
            continue
        raw = data.get("answerData")
        if raw:
            pages.append(normalize_answer(json.loads(raw)))
    return pages


def main() -> int:
    # Windows consoles often default to GBK, which cannot encode the "¥" sign.
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")

    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://192.168.2.231:3000")
    ap.add_argument("--qs", help="base64 qs from the task iframe URL (preferred)")
    ap.add_argument("--invoice-code", default="DJY0066")
    ap.add_argument("--invoice-name", default="记账凭证")
    ap.add_argument("--excel-template-param-id", default="1")
    ap.add_argument("--dev-param-id")
    ap.add_argument("--stu-param-id")
    ap.add_argument("--org-ids")
    ap.add_argument("--school-id")
    ap.add_argument("--user-id")
    ap.add_argument("--user-name")
    ap.add_argument("--continuation-sheet", default="1")
    ap.add_argument("--task-id", help="only used to label the output")
    ap.add_argument("--cookie", help="raw Cookie header (optional)")
    ap.add_argument("--cookie-file", help="file containing the raw Cookie header")
    ap.add_argument("--from-json", help="offline: parse a saved data/get response")
    ap.add_argument("--max-pages", type=int, default=5)
    ap.add_argument("--out", default="answers.json")
    args = ap.parse_args()

    apply_qs(args)
    cookie = read_cookie(args)

    result = {"taskId": args.task_id, "invoiceCode": args.invoice_code, "pages": []}

    if args.from_json:
        result["pages"] = load_from_json(args.from_json)
    else:
        missing = [name for name in ("dev_param_id", "stu_param_id", "org_ids") if not getattr(args, name)]
        if missing:
            print("缺少参数: " + ", ".join("--" + m.replace("_", "-") for m in missing) +
                  "（或直接用 --qs <base64>）", file=sys.stderr)
            return 2

        seen = set()
        for page in range(1, args.max_pages + 1):
            # 1st request: omit pageIndex (the API then returns a full page);
            # later pages are fetched explicitly.
            page_index = None if page == 1 else page
            data, payload = fetch(args.base, args, page_index, "ANSWER", cookie)
            if not data and page == 1 and page_index is None:
                data, payload = fetch(args.base, args, 1, "ANSWER", cookie)
            if not data or not data.get("answerData"):
                if page > 1:
                    break
                detail = payload if isinstance(payload, str) else json.dumps(payload, ensure_ascii=False)[:300]
                print("no answerData on page 1; payload=%s" % detail, file=sys.stderr)
                break
            page_data = normalize_answer(json.loads(data["answerData"]))
            signature = json.dumps(page_data, ensure_ascii=False, sort_keys=True)
            if signature not in seen:
                seen.add(signature)
                result["pages"].append(page_data)

    with open(args.out, "w", encoding="utf-8") as fh:
        json.dump(result, fh, ensure_ascii=False, indent=2)

    print("pages=%d -> %s" % (len(result["pages"]), args.out))
    for i, page in enumerate(result["pages"], 1):
        rows = page["rows"]
        head = " / ".join(filter(None, [r.get("account") or "" for r in rows]))
        print("  page %d: %d rows  [%s]  debit_total=%s  credit_total=%s" % (
            i, len(rows), head,
            format_money(page["meta"].get("debit_total")),
            format_money(page["meta"].get("credit_total"))))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
