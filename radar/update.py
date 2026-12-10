"""Run from repository root with python -m radar.update."""

import argparse
import copy
import hashlib
import json
import logging
import os
import re
import sys
import unicodedata
from contextlib import contextmanager
from datetime import datetime, timedelta
from pathlib import Path
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

from . import sources
from .analysis import analyze, classify, safe_url, translate
from .http import Client, atomic_write

ROOT = Path(__file__).resolve().parents[1]
DB = ROOT / "data/radar.json"
CFG = ROOT / "config/radar.json"


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def normalized(text):
    return "".join(
        c for c in unicodedata.normalize("NFKD", text.casefold()) if c.isalnum()
    )


def identities(p):
    keys = set()
    if p.get("doi"):
        keys.add("doi:" + p["doi"].lower().removeprefix("https://doi.org/"))
    aid = p.get("arxiv_id") or ""
    if not aid and (p.get("doi") or "").lower().startswith("10.48550/arxiv."):
        aid = p["doi"].lower().split("arxiv.")[-1]
    if aid:
        keys.add("arxiv:" + re.sub(r"v\d+$", "", aid.lower()))
    title = normalized(p["title"])
    if title and p.get("authors"):
        for author in p["authors"][:2]:
            parts = author.replace(",", " ").split()
            if parts:
                keys.add("title:" + title + ":" + normalized(parts[-1]))
    return keys


def combine(a, b):
    """Prefer explicit, verified values and preserve date semantics across editions."""
    out = dict(a)
    for k, v in b.items():
        if v and (
            not out.get(k)
            or k
            in ("title_zh", "summary_zh", "analysis", "source_note", "repro", "basis")
            and b.get("curated")
        ):
            out[k] = v
    if b.get("translation") == "依据来源题录或摘要整理" and not a.get("curated"):
        for field in ("title_zh", "summary_zh", "translation"):
            out[field] = b[field]
    for k in ["sources", "institutions", "keywords"]:
        out[k] = list(dict.fromkeys((a.get(k) or []) + (b.get(k) or [])))
    for k, fn in [("first_date", min), ("published_date", min), ("updated_date", max)]:
        out[k] = fn(filter(None, [a.get(k), b.get(k)]), default=None)
    if b.get("status") == "正式发表" or b.get("published_date"):
        out.update(status="正式发表", venue=b.get("venue") or out.get("venue"))
    if (
        b.get("updated_date")
        and b["updated_date"] > (a.get("updated_date") or "")
        and b.get("abstract")
    ):
        out.update(abstract=b["abstract"], title=b["title"])
        if a.get("curated") and a.get("abstract") != b.get("abstract"):
            out["source_note"] = (
                a.get("source_note") or ""
            ) + " 中文解读对应先前核验版本，新版本差异待核对。"
    return out


def link_assets(client, row):
    # Only verify repositories explicitly presented by authors as their own implementation.
    if row.get("code"):
        return
    m = re.search(
        r"(?:our (?:source )?code|(?:our )?implementation|source code|code (?:is|will be)).{0,90}?(https://github\.com/[A-Za-z0-9-]+/[\w.-]+)",
        row.get("abstract", ""),
        re.I,
    )
    if not m:
        return
    url = m[1].rstrip(".,)")
    headers = {"Accept": "application/vnd.github+json"}
    if os.getenv("GITHUB_TOKEN"):
        headers["Authorization"] = "Bearer " + os.environ["GITHUB_TOKEN"]
    try:
        repo = client.get(
            "https://api.github.com/repos/" + urlsplit(url).path.strip("/"),
            headers=headers,
        )
    except RuntimeError as e:
        logging.warning("仓库未核实：%s", e)
        return
    if (repo.get("full_name") or "").lower() == urlsplit(url).path.strip(
        "/"
    ).lower() and not repo.get("private"):
        row.update(
            code=repo["html_url"], license=(repo.get("license") or {}).get("spdx_id")
        )
        row["sources"].append(repo["html_url"])


def prepare(row):
    row = copy.deepcopy(row)
    row["abstract"] = row.get("abstract") or ""
    for key in ("url", "pdf", "code", "dataset", "weights"):
        row[key] = safe_url(row.get(key))
    row["sources"] = [s for s in row.get("sources", []) if safe_url(s)]
    if (
        not row["sources"]
        or not row["url"]
        or not row.get("title")
        or not row.get("authors")
    ):
        return None
    row["institutions"] = row.get("institutions") or row.get("affiliations") or []
    row["status"] = row.get("status") or (
        "正式发表"
        if row.get("published_date")
        else "预印本"
        if row.get("arxiv_id")
        else "未知"
    )
    for k in (
        "arxiv_id",
        "doi",
        "venue",
        "first_date",
        "published_date",
        "updated_date",
        "indexed_date",
    ):
        row.setdefault(k, None)
    return row


def archive_report(papers, digest):
    rows = sorted((papers[i] for i in digest["added"]), key=lambda p: -p["score"])
    lines = [
        f"{digest['week']} 研究周报",
        f"首次入库 {len(rows)} 篇，版本或发表状态变化 {len(digest['revised'])} 篇。",
    ]
    methods = sorted({m for p in rows for m in p["methods"]})
    lines.append("本周方法：" + ("、".join(methods) or "暂无"))
    picks = [
        p
        for p in rows
        if p["score"] >= 80 or (p.get("curated") and p["relevance"] >= 30)
    ]
    lines.append("精读推荐" if picks else "本周暂无重要研究更新")
    for p in picks:
        lines.extend([p["title"], p["summary_zh"], p["analysis"]["reading"], p["url"]])
    lines.append("Baseline 更新")
    for p in rows:
        if p.get("curated") or p["baseline_mentions"]:
            baseline = (
                p["analysis"]["baselines"]
                if p.get("curated")
                else "摘要提及 " + "、".join(p["baseline_mentions"])
            )
            lines.append(p["title"] + " — " + baseline)
    return "\n".join(lines)


def week_key(dt):
    return dt.strftime("%G-W%V")


def ingest(old, rows, now, notes, window, client=None, budget=0, mode="检索更新"):
    db = copy.deepcopy(old)
    papers = {p["id"]: p for p in db.get("papers", [])}
    original = set(papers)
    index = {
        k: p["id"]
        for p in papers.values()
        for k in p.get("identity_keys", sorted(identities(p)))
    }
    changed = set()
    aliases = db.setdefault("aliases", {})
    for raw in rows:
        row = prepare(raw)
        if not row:
            continue
        keys = identities(row)
        matches = {index[k] for k in keys if k in index}
        if not keys or (not matches and not classify(row)[0]):
            continue
        # If one source bridges editions first recorded independently, retain the oldest bookmark.
        if matches:
            ids = sorted(matches, key=lambda x: (papers[x]["added_at"], x))
            ident = ids[0]
            prev = papers[ident]
            for duplicate in ids[1:]:
                other = papers.pop(duplicate)
                prev = combine(prev, other)
                keys.update(other["identity_keys"])
                aliases[duplicate] = ident
                for digest in db.get("digests", []):
                    for field in ("added", "revised"):
                        digest[field] = list(
                            dict.fromkeys(
                                ident if x == duplicate else x for x in digest[field]
                            )
                        )
            keys.update(prev.get("identity_keys", []))
            material = bool(
                row.get("updated_date")
                and row["updated_date"] > (prev.get("updated_date") or "")
                or row.get("status") == "正式发表"
                and prev.get("status") != "正式发表"
            )
            row = combine(prev, row)
            if material:
                changed.add(ident)
        else:
            ident = hashlib.sha256(sorted(keys)[0].encode()).hexdigest()[:18]
            row.update(id=ident, added_at=now.isoformat())
        if client and not matches:
            sources.enrich(client, row)
        if client and not row.get("code"):
            link_assets(client, row)
        if (
            client
            and budget
            and os.getenv("OPENAI_API_KEY")
            and row.get("title_zh", "中文译名待核实") == "中文译名待核实"
            and row.get("abstract")
        ):
            budget -= 1
            try:
                translate(client, row)
            except (ValueError, KeyError, IndexError, RuntimeError) as exc:
                logging.warning("可选中文分析未完成：%s", type(exc).__name__)
        if (
            client
            and os.getenv("RADAR_OFFLINE_ZH") == "1"
            and row.get("title_zh", "中文译名待核实") == "中文译名待核实"
        ):
            from .offline import localize

            try:
                localize(row)
            except (ValueError, RuntimeError) as exc:
                logging.warning("离线翻译跳过该记录 (%s)", type(exc).__name__)
        p = analyze(row)
        if not p:
            continue
        keys.update(identities(p))
        p["identity_keys"] = sorted(keys)
        papers[ident] = p
        index.update({k: ident for k in keys})
    key = week_key(now)
    digests = db.setdefault("digests", [])
    digest = next((d for d in digests if d["week"] == key), None)
    if digest is None:
        digest = {"week": key, "added": [], "revised": [], "runs": []}
        digests.append(digest)
    added = set(papers) - original
    digest["added"] = sorted(set(digest["added"]) | added)
    digest["revised"] = sorted(
        ((set(digest["revised"]) | changed) - set(digest["added"])) & papers.keys()
    )
    digest["runs"].append(
        dict(
            at=now.isoformat(), window=window, mode=mode, added=len(added), notes=notes
        )
    )
    digest["archive"] = archive_report(papers, digest)
    db.update(
        schema=1,
        papers=sorted(papers.values(), key=lambda r: r["id"]),
        last_update=now.isoformat(),
    )
    if mode == "检索更新":
        db["last_scan"] = now.isoformat()
    return db


@contextmanager
def lock(path):
    try:
        path.mkdir(parents=True)
    except FileExistsError:
        raise SystemExit(
            "已有更新程序运行。若上次被强制中止，请先确认进程已退出，再移除 .cache/update.lock 目录。"
        )
    try:
        yield
    finally:
        path.rmdir()


def validate(db):
    ids = {p["id"] for p in db["papers"]}
    if db.get("schema") != 1 or len(ids) != len(db["papers"]):
        raise ValueError("无效数据库或重复记录")
    seen = set()
    for p in db["papers"]:
        keys = set(p["identity_keys"])
        if (
            seen & keys
            or not p["sources"]
            or not safe_url(p["url"])
            or p["score"] != sum(s["value"] for s in p["scores"])
            or any(not 0 <= s["value"] <= s["max"] for s in p["scores"])
        ):
            raise ValueError("论文完整性验证失败 " + p["id"])
        seen.update(keys)
    for d in db["digests"]:
        if not (set(d["added"]) | set(d["revised"])) <= ids:
            raise ValueError("周报引用失效")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--curated-only", action="store_true", help="仅导入已核验资料，不推进检索日期"
    )
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    if args.check:
        validate(load(DB))
        return
    (ROOT / "logs").mkdir(exist_ok=True)
    logging.basicConfig(
        level=logging.INFO,
        handlers=[
            logging.FileHandler(ROOT / "logs/update.log", encoding="utf-8"),
            logging.StreamHandler(),
        ],
    )
    cfg = load(CFG)
    now = datetime.now(ZoneInfo("Asia/Shanghai"))
    with lock(ROOT / ".cache/update.lock"):
        old = load(DB) if DB.exists() else {}
        if old:
            validate(old)
        start = now.date() - timedelta(
            days=(cfg["overlap_days"] if old.get("last_scan") else cfg["first_days"])
            - 1
        )
        if old.get("last_scan"):
            start = min(start, datetime.fromisoformat(old["last_scan"]).date())
        window = [str(start), str(now.date())]
        client = Client(cfg)
        translations = load(ROOT / "data/translations.json")
        curated = [dict(r, curated=True) for r in load(ROOT / "data/curated.json")]
        notes = []
        rows = []
        if not args.curated_only:
            for name in cfg["sources"]:
                logging.info("正在检索 %s：%s", name, window)
                rows.extend(
                    {
                        "arxiv": sources.arxiv,
                        "crossref": sources.crossref,
                        "openalex": sources.openalex,
                    }[name](client, cfg, *window, notes)
                )
        for r in rows:
            if r["title"] in translations:
                r.update(translations[r["title"]])
                r["translation"] = "依据来源题录或摘要整理"
        result = ingest(
            old,
            [*curated, *rows],
            now,
            notes,
            window,
            client if not args.curated_only else None,
            cfg["analysis_budget"],
            mode="核验资料导入" if args.curated_only else "检索更新",
        )
        validate(result)
        if DB.exists():
            atomic_write(
                ROOT / ".backups" / (now.strftime("%Y%m%dT%H%M%S%f") + ".json"),
                DB.read_bytes(),
            )
        atomic_write(
            DB, (json.dumps(result, ensure_ascii=False, indent=1) + "\n").encode()
        )
        logging.info("已提交 %d 篇记录；%s", len(result["papers"]), notes)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        logging.exception("更新失败，已保留原数据库")
        sys.exit(1)
