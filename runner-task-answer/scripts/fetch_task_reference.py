#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Extract the platform's own reference answer for 金税仿真系统 tasks.

Voucher tasks expose their answer through `dataType=ANSWER` (see
find_task_answer.py).  Simulation tasks (金税仿真系统 / 自然人税务局) instead
ship `data.extendInfo.dbeProjectTrain.taskGuide` and `.referenceAnswer` in
`POST /api/runner/tc/project/project/task/get`; both fields are base64-encoded
markdown (referenceAnswer contains the step-by-step operation + the values to
enter + screenshots/videos).

`--qs` is the base64 query string from the simulation tab URL
(`/bus_social_platform_web/tax/login?qs=...`); it already contains
classId/projectVersionId/taskId/userId/userToken/schoolId/... .

Examples:
  python fetch_task_reference.py --base http://192.168.2.231:3000 \
      --qs "<base64>" --cookie-file cookie.txt --out-dir ref
  python fetch_task_reference.py --from-json saved-task-get.json --out-dir ref
"""

from __future__ import annotations

import argparse
import base64
import json
import os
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


def read_cookie(args) -> str | None:
    if args.cookie_file:
        with open(args.cookie_file, encoding="utf-8") as fh:
            for line in fh:
                line = line.strip()
                if line:
                    return line
    return args.cookie


def decode_field(value: str) -> str:
    """taskGuide/referenceAnswer are base64 markdown; tolerate plain text."""
    if not value:
        return ""
    if value.lstrip().startswith(("#", "<")):
        return value
    try:
        return decode_base64_text(value)
    except Exception:
        return value


def post(url: str, body: bytes, cookie: str | None, timeout: int = 30):
    req = urllib.request.Request(url, data=body, method="POST")
    req.add_header("Content-Type", "application/x-www-form-urlencoded")
    if cookie:
        req.add_header("Cookie", cookie)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8")), None
    except urllib.error.HTTPError as exc:
        return None, f"HTTP {exc.code}: {exc.read().decode('utf-8', 'replace')[:300]}"
    except urllib.error.URLError as exc:
        return None, f"network error: {exc.reason}"
    except json.JSONDecodeError as exc:
        return None, f"response is not JSON: {exc}"


def find_train(data: dict) -> dict | None:
    ext = (data or {}).get("extendInfo") or {}
    train = ext.get("dbeProjectTrain")
    if isinstance(train, list):
        train = train[0] if train else None
    return train if isinstance(train, dict) else None


def load_payload(path: str) -> dict:
    with open(path, encoding="utf-8-sig") as fh:
        blob = json.load(fh)
    if isinstance(blob, list):
        blob = blob[0] if blob else {}
    return blob


def main() -> int:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")

    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://192.168.2.231:3000")
    ap.add_argument("--qs", help="base64 qs from the simulation tab URL (preferred)")
    ap.add_argument("--task-id")
    ap.add_argument("--class-id")
    ap.add_argument("--project-version-id")
    ap.add_argument("--user-id")
    ap.add_argument("--user-name")
    ap.add_argument("--user-token")
    ap.add_argument("--member-id")
    ap.add_argument("--school-id")
    ap.add_argument("--org-id")
    ap.add_argument("--org-type", default="SCHOOL")
    ap.add_argument("--member-type", default="STUDENT")
    ap.add_argument("--user-type", default="PLATFORM")
    ap.add_argument("--cookie")
    ap.add_argument("--cookie-file")
    ap.add_argument("--from-json", help="offline: parse a saved task/get response")
    ap.add_argument("--out-dir", default="task-reference")
    args = ap.parse_args()

    if args.from_json:
        payload = load_payload(args.from_json)
        data = payload.get("data", payload)
    else:
        params = parse_qs(args.qs) if args.qs else {}
        for key, attr in PARAM_ATTRS.items():
            if params.get(key) and not getattr(args, attr, None):
                setattr(args, attr, params[key])

        body = urllib.parse.urlencode({
            key: getattr(args, attr) for key, attr in PARAM_ATTRS.items()
            if getattr(args, attr, None)
        }).encode()
        payload, error = post(args.base.rstrip("/") + TASK_GET, body, read_cookie(args))
        if error:
            print("request failed: " + error, file=sys.stderr)
            return 1
        data = payload.get("data", {})

    name = data.get("name") or args.task_id or "task"
    train = find_train(data)
    if not train:
        print("no extendInfo.dbeProjectTrain in response", file=sys.stderr)
        return 1

    guide = decode_field(train.get("taskGuide") or "")
    answer = decode_field(train.get("referenceAnswer") or "")
    os.makedirs(args.out_dir, exist_ok=True)
    stem = str(data.get("id") or args.task_id or "task")
    guide_path = os.path.join(args.out_dir, f"{stem}-guide.md")
    answer_path = os.path.join(args.out_dir, f"{stem}-answer.md")
    json_path = os.path.join(args.out_dir, f"{stem}.json")
    with open(guide_path, "w", encoding="utf-8") as fh:
        fh.write(guide)
    with open(answer_path, "w", encoding="utf-8") as fh:
        fh.write(answer)
    with open(json_path, "w", encoding="utf-8") as fh:
        json.dump({"id": stem, "name": name, "guide": guide, "answer": answer}, fh, ensure_ascii=False, indent=2)

    print(f"{name}  id={stem}")
    print(f"  guide  {len(guide):5d} chars -> {guide_path}")
    print(f"  answer {len(answer):5d} chars -> {answer_path}")
    print(f"  raw            -> {json_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
