"""Commit the generated workflow alongside config/radar.json after changing the schedule."""

import argparse
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def sync(check=False):
    s = json.loads((ROOT / "config/radar.json").read_text())["schedule"]
    hour, minute, weekday = s["hour"], s["minute"], s["weekday"]
    if s["timezone"] != "Asia/Shanghai" or not (
        0 <= hour < 24 and 0 <= minute < 60 and 1 <= weekday <= 7
    ):
        raise ValueError("请输入北京时间，weekday 为 ISO 1–7")
    cron = f"{minute} {(hour - 8) % 24} * * {(weekday - (hour < 8)) % 7}"
    path = ROOT / ".github/workflows/radar.yml"
    old = path.read_text()
    new, count = re.subn(r"(?m)^    - cron: '.*'$", f"    - cron: '{cron}'", old)
    if count != 1:
        raise ValueError("未找到唯一 schedule 配置")
    if check and new != old:
        raise ValueError("请运行 python3 scripts/schedule.py 并提交更新后的工作流")
    if not check and old != new:
        path.write_text(new)
    return cron


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--check", action="store_true")
    print(sync(p.parse_args().check))
