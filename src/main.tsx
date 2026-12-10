import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Dashboard,
  Papers,
  Details,
  Reading,
  Repro,
  Digests,
  Trends,
  Baseline,
  Empty,
} from "./Pages";
import { Icon, Mark } from "./Icon";
import { isoWeek, nextRun, shanghai, validLibrary } from "./types";
import type { DB, Library, Note } from "./types";
import cfg from "../config/radar.json";
import dataUrl from "../data/radar.json?url";
import "./style.css";

const nav = [
  ["dashboard", "研究总览", "Dashboard", "CSI 反馈与 MIMO 预编码研究动态"],
  [
    "papers",
    "论文检索",
    "Latest Papers",
    "检索原始题录、研究方法与可核实的实验信息",
  ],
  [
    "digest",
    "每周简报",
    "Weekly Digest",
    "按 ISO 周归档的新增研究、版本变更与阅读推荐",
  ],
  [
    "trends",
    "研究趋势",
    "Research Trends",
    "观察收录论文的方向、方法与关键词变化",
  ],
  [
    "repro",
    "复现中心",
    "Reproduction Center",
    "查阅作者代码、数据、预训练权重和运行条件",
  ],
  [
    "baseline",
    "基线对比",
    "Baseline Tracker",
    "比较研究的系统假设、评价指标与对照算法",
  ],
  [
    "library",
    "阅读清单",
    "Reading List",
    "收藏、笔记和阅读状态保存在当前浏览器",
  ],
];
function getRoute() {
  const [path, query] = location.hash.slice(1).replace(/^\//, "").split("?");
  return {
    path: path || "dashboard",
    q: new URLSearchParams(query).get("q") || "",
  };
}
function resolveAlias(db: DB, id: string) {
  const seen = new Set<string>();
  while (db.aliases[id] && !seen.has(id)) {
    seen.add(id);
    id = db.aliases[id];
  }
  return id;
}
function remap(db: DB, lib: Library) {
  return Object.fromEntries(
    Object.entries(lib).map(([id, n]) => [resolveAlias(db, id), n]),
  );
}
function App({ db }: { db: DB }) {
  const [route, setRoute] = useState(getRoute),
    [mobile, setMobile] = useState(false),
    [search, setSearch] = useState(""),
    [msg, setMsg] = useState("");
  const [theme, setTheme] = useState(() => {
    try {
      return (
        localStorage.getItem("wrr:theme") ||
        (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
      );
    } catch {
      return "light";
    }
  });
  const [lib, setLib] = useState<Library>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem("wrr:library") || "{}");
      return validLibrary(raw) ? remap(db, raw) : {};
    } catch {
      return {};
    }
  });
  const searchEl = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const hash = () => {
      setRoute(getRoute());
      setMobile(false);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", hash);
    return () => window.removeEventListener("hashchange", hash);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("wrr:theme", theme);
    } catch {
      /* Browser storage may be unavailable. */
    }
  }, [theme]);
  useEffect(() => {
    if (!msg) return;
    const timer = setTimeout(() => setMsg(""), 4800);
    return () => clearTimeout(timer);
  }, [msg]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobile(false);
      if (
        e.key === "/" &&
        !["INPUT", "TEXTAREA", "SELECT"].includes(
          (e.target as HTMLElement).tagName,
        )
      ) {
        e.preventDefault();
        searchEl.current?.focus();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const persist = (v: Library) => {
    try {
      localStorage.setItem("wrr:library", JSON.stringify(v));
      setLib(v);
      return true;
    } catch {
      setMsg("浏览器存储写入失败，请检查可用空间和权限。");
      return false;
    }
  };
  const save = (id: string, n: Note | null) => {
    const v = { ...lib };
    if (n) v[id] = n;
    else delete v[id];
    persist(v);
  };
  const transfer = async (file?: File) => {
    if (file) {
      try {
        if (file.size > 10_000_000) throw Error();
        const obj = JSON.parse(await file.text());
        if (obj.version !== 1 || !validLibrary(obj.entries)) throw Error();
        if (persist({ ...lib, ...remap(db, obj.entries) }))
          setMsg("清单已合并，同一论文使用导入的状态及笔记。");
      } catch {
        setMsg("导入失败，请选择有效的 Radar 清单 JSON（小于 10 MB）。");
      }
      return;
    }
    const url = URL.createObjectURL(
      new Blob([JSON.stringify({ version: 1, entries: lib }, null, 2)], {
        type: "application/json",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "wireless-radar-reading-list.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const detail = route.path.startsWith("paper/"),
    active = detail ? "papers" : route.path,
    info = nav.find((x) => x[0] === active);
  const p = detail
    ? db.papers.find((p) => p.id === resolveAlias(db, route.path.slice(6)))
    : undefined;
  const week = isoWeek(new Date());
  const pages: Record<string, React.ReactNode> = {
    dashboard: <Dashboard db={db} />,
    papers: <Papers key={route.q} initial={route.q} db={db} />,
    digest: <Digests db={db} />,
    trends: <Trends db={db} />,
    repro: <Repro db={db} />,
    baseline: <Baseline db={db} />,
    library: <Reading db={db} lib={lib} save={save} transfer={transfer} />,
  };
  return (
    <div className="app">
      {mobile && (
        <button
          className="overlay"
          aria-label="关闭菜单"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className={mobile ? "open" : ""}>
        <a className="brand" href="#/dashboard">
          <Mark />
          <div>
            Wireless Radar<small>RESEARCH WORKSPACE</small>
          </div>
        </a>
        <div className="sidebar-group">研究工作台</div>
        <nav>{nav.slice(0, 4).map((item) => navLink(item))}</nav>
        <div className="sidebar-group spaced">个人工作区</div>
        <nav>{nav.slice(4).map((item) => navLink(item))}</nav>
        <div className="sidebottom">
          <div className="schedule">
            <span className="schedule-icon">
              <Icon name="rss" />
            </span>
            <div>
              <b>更新计划</b>
              <small>
                周{"一二三四五六日"[cfg.schedule.weekday - 1]} ·{" "}
                {String(cfg.schedule.hour).padStart(2, "0")}:
                {String(cfg.schedule.minute).padStart(2, "0")} 北京时间
              </small>
            </div>
          </div>
          <div className="sidefoot">
            <i /> Wireless Research Radar
          </div>
        </div>
      </aside>
      <div className="main">
        <header className="top">
          <button
            className="mobile-toggle"
            aria-label="打开导航"
            onClick={() => setMobile(true)}
          >
            <Icon name="menu" />
          </button>
          <div className="crumb">
            <Icon name="dashboard" size={15} /> <span>工作台</span>
            <i>/</i> {detail ? "论文详情" : info?.[1] || "页面"}
          </div>
          <form
            className="topsearch"
            onSubmit={(e) => {
              e.preventDefault();
              location.hash = "/papers?q=" + encodeURIComponent(search.trim());
              searchEl.current?.blur();
            }}
          >
            <Icon name="search" size={15} />
            <input
              ref={searchEl}
              aria-label="全站搜索"
              placeholder="搜索论文…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <kbd>/</kbd>
          </form>
          <button
            className="theme"
            title="切换明暗主题"
            aria-label="切换明暗主题"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          >
            <Icon name={theme === "dark" ? "sun" : "moon"} size={17} />
          </button>
        </header>
        <main>
          <div className="page-title">
            <div>
              <div className="eyebrow">
                <i />
                {detail
                  ? "PAPER DETAILS"
                  : info?.[2].toUpperCase() || "WIRELESS RADAR"}
              </div>
              <h1>{detail ? "论文详情" : info?.[1] || "页面未找到"}</h1>
              <p>{detail ? "论文原始信息、证据与结构化科研解读" : info?.[3]}</p>
            </div>
            {active === "dashboard" && (
              <a className="week" href="#/digest">
                <Icon name="calendar" size={15} />
                {week.replace("-W", " · WEEK ")}
              </a>
            )}
          </div>
          {detail ? (
            p ? (
              <Details p={p} note={lib[p.id]} save={(n) => save(p.id, n)} />
            ) : (
              <Empty>未找到该论文</Empty>
            )
          ) : (
            pages[active] || <a href="#/dashboard">返回研究总览</a>
          )}
          <footer>
            <span>最近更新 {shanghai(db.last_update)}</span>
            <span>下次计划 {nextRun(cfg.schedule)}（北京时间）</span>
          </footer>
        </main>
      </div>
      {msg && (
        <div role="status" className="toast">
          {msg}
        </div>
      )}
    </div>
  );
  function navLink(item: string[]) {
    const [key, title, en] = item;
    return (
      <a
        key={key}
        href={"#/" + key}
        className={active === key ? "active" : ""}
        aria-current={active === key ? "page" : undefined}
        onClick={() => setMobile(false)}
      >
        <Icon name={key} />
        <span>{title}</span>
        <small>{en === "Dashboard" ? "" : null}</small>
        {key === "library" && Object.keys(lib).length > 0 && (
          <b>{Object.keys(lib).length}</b>
        )}
      </a>
    );
  }
}
const root = createRoot(document.getElementById("root")!);
root.render(<div className="load">正在读取论文库…</div>);
fetch(dataUrl)
  .then((r) => {
    if (!r.ok) throw Error();
    return r.json();
  })
  .then((db: DB) => {
    if (db.schema !== 1) throw Error();
    root.render(<App db={db} />);
  })
  .catch(() =>
    root.render(
      <div className="load">
        论文库加载失败。
        <button onClick={() => location.reload()}>重新加载</button>
      </div>,
    ),
  );
