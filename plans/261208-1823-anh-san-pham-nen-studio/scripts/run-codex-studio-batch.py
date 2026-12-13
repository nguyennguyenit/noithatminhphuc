#!/usr/bin/env python3
"""Chạy codex-studio.sh cho mọi dòng trong codex-studio-jobs.tsv chưa có ảnh.

Truyền tham số dạng list (không qua shell) để ô ghi chú trống không làm lệch cột.
Dừng gọi tiếp khi codex báo hết hạn mức, để không đốt lượt vô ích.
Cần biến môi trường WORK (thư mục làm việc có gen/).
"""
import glob
import os
import subprocess
import threading
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
PLAN = os.path.dirname(HERE)
GEN = os.path.join(os.environ["WORK"], "gen")
limit_hit = threading.Event()

jobs = []
for row in open(os.path.join(HERE, "codex-studio-jobs.tsv"), encoding="utf-8"):
    out, src, note = (row.rstrip("\n").split("\t") + [""])[:3]
    if os.path.exists(os.path.join(GEN, f"{out}.png")):
        continue
    ref = glob.glob(os.path.join(PLAN, "images", "raw", f"{src}.*"))[0]
    jobs.append((out, [os.path.join(HERE, "codex-studio.sh"), ref, out, note]))
print(len(jobs), "ảnh cần tạo", flush=True)


def run(job):
    out, cmd = job
    if limit_hit.is_set():
        return f"SKIP {out}"
    res = subprocess.run(cmd, capture_output=True, text=True).stdout.strip()
    log = os.path.join(GEN, f"log-{out}.txt")
    if os.path.exists(log) and "usage limit" in open(log, encoding="utf-8", errors="ignore").read():
        limit_hit.set()
        return f"LIMIT {out}"
    return res


with ThreadPoolExecutor(int(os.environ.get("JOBS", "3"))) as ex:
    for line in ex.map(run, jobs):
        print(line, flush=True)
