import { useEffect, useState } from "react";
import { Activity, Distribution } from "./charts";
import { Icon, SignalArt } from "./Icon";
import {
  day,
  cname,
  href,
  topics,
  fields,
  states,
  recommended,
  shanghai,
  isoWeek,
} from "./types";
import type { Paper, DB, Library, Note } from "./types";
import cfg from "../config/radar.json";
export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="empty">{children}</div>;
}
function Links({ p }: { p: Paper }) {
  return (
    <div className="links">
      {[
        ["原文", p.url],
        ["DOI", p.doi ? "https://doi.org/" + p.doi : null],
        ["PDF", p.pdf],
        ["作者代码", p.code],
        ["数据集", p.dataset],
        ["预训练权重", p.weights],
      ]
        .filter(([, u]) => u)
        .map(([name, u]) => (
          <a key={name} href={u!} target="_blank" rel="noopener noreferrer">
            {name}
            <Icon name="ext" size={13} />
          </a>
        ))}
    </div>
  );
}
export function PaperRow({ p }: { p: Paper }) {
  return (
    <a className="paper-row" href={href(p)}>
      <div className="paper-copy">
        <div className="meta">
          <span className="tag">{p.tags[0]}</span>
          <span>{p.venue?.slice(0, 65) || p.status}</span>
          {p.code && <Icon name="code" size={15} />}
        </div>
        <h4>{cname(p)}</h4>
        {cname(p) !== p.title && <p lang="en">{p.title}</p>}
        <small>
          {day(p.first_date)} · {p.authors.slice(0, 2).join(", ")}
          {p.authors.length > 2 ? " et al." : ""}
        </small>
      </div>
      <span className="grade" title="科研价值评分">
        {p.grade} <b>{p.score}</b>
      </span>
    </a>
  );
}
function PanelList({
  name,
  kicker,
  rows,
  path,
  empty,
}: {
  name: string;
  kicker: string;
  rows: Paper[];
  path: string;
  empty: string;
}) {
  return (
    <section className="panel listpanel">
      <div className="panel-head">
        <div>
          <span className="kicker">{kicker}</span>
          <h3>{name}</h3>
        </div>
        <a className="textlink" href={path}>
          查看全部 <Icon name="right" size={14} />
        </a>
      </div>
      {rows.length ? (
        rows.slice(0, 3).map((p) => <PaperRow p={p} key={p.id} />)
      ) : (
        <Empty>{empty}</Empty>
      )}
    </section>
  );
}
export function Dashboard({ db }: { db: DB }) {
  const current = db.digests.find((d) => d.week === isoWeek(new Date()));
  const rows = db.papers.filter((p) => current?.added.includes(p.id));
  const picks = recommended(rows);
  const featured =
    picks.find(
      (p) =>
        p.first_date &&
        isoWeek(new Date(p.first_date + "T04:00:00Z")) === isoWeek(new Date()),
    ) ||
    picks[0] ||
    null;
  const repro = rows
    .filter((p) => p.code || p.weights || p.dataset)
    .sort((a, b) => b.score - a.score);
  const stats = [
    ["papers", "本周新增", rows.length, "本周首次入库"],
    [
      "star",
      "高价值论文",
      db.papers.filter((p) => p.score >= 80).length,
      "全库 S / A 级",
    ],
    ["stack", "累计收录", db.papers.length, "历史论文总数"],
    [
      "code",
      "公开代码",
      db.papers.filter((p) => p.code).length,
      "已确认作者仓库",
    ],
  ];
  return (
    <>
      <section className="feature">
        <SignalArt />
        <div className="feature-copy">
          <span className="feature-tag">
            <span /> WEEKLY SPOTLIGHT
          </span>
          <div className="feature-heading">
            {featured ? "本周研究焦点" : "本周研究简报"}
          </div>
          <h2>{featured ? cname(featured) : "本周暂无重要研究更新"}</h2>
          <div className="feature-bottom">
            <a
              className="hero-button"
              href={featured ? href(featured) : "#/digest"}
            >
              {featured ? "阅读论文解读" : "查看历史周报"}{" "}
              <Icon name="arrow" size={15} />
            </a>
            {featured && (
              <span>
                {featured.arxiv_id ? "arXiv" : featured.status} ·{" "}
                {day(featured.first_date)}
              </span>
            )}
          </div>
        </div>
      </section>
      <div className="stats">
        {stats.map(([ic, label, value, sub], i) => (
          <div className={"stat s" + i} key={ic}>
            <div>
              <span className="stat-icon">
                <Icon name={String(ic)} />
              </span>
              <span>{label}</span>
            </div>
            <strong>{value}</strong>
            <small>{sub}</small>
          </div>
        ))}
      </div>
      <div className="charts">
        <Activity db={db} />
        <Distribution db={db} />
      </div>
      <div className="two">
        <PanelList
          name="本周精读推荐"
          kicker="READING PICKS"
          rows={picks}
          path="#/digest"
          empty="本周暂无重要研究更新"
        />
        <PanelList
          name="本周复现推荐"
          kicker="REPRODUCTION PICKS"
          rows={repro}
          path="#/repro"
          empty="本周暂无可核实的复现资源"
        />
      </div>
    </>
  );
}
export function Papers({ db, initial = "" }: { db: DB; initial?: string }) {
  const [search, setSearch] = useState(initial),
    [topic, setTopic] = useState(""),
    [venue, setVenue] = useState(""),
    [status, setStatus] = useState(""),
    [code, setCode] = useState(""),
    [priority, setPriority] = useState(""),
    [order, setOrder] = useState("首次发表"),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [min, setMin] = useState(0),
    [page, setPage] = useState(1);
  useEffect(
    () => setPage(1),
    [search, topic, venue, status, code, priority, order, from, to, min],
  );
  const list = db.papers
    .filter(
      (p) =>
        (!topic || p.tags.includes(topic)) &&
        (!venue || p.venue === venue) &&
        (!status || p.status === status) &&
        (!code || (code === "有代码") === !!p.code) &&
        (!priority || priority === p.priority) &&
        (!from || (!!p.first_date && p.first_date >= from)) &&
        (!to || (!!p.first_date && p.first_date <= to)) &&
        p.relevance >= min &&
        [
          p.title,
          p.title_zh,
          p.abstract,
          p.authors.join(" "),
          p.doi,
          p.venue,
          p.arxiv_id,
          ...p.tags,
          ...p.methods,
        ]
          .join(" ")
          .toLowerCase()
          .includes(search.toLowerCase().trim()),
    )
    .sort((a, b) =>
      order === "综合评分"
        ? b.score - a.score
        : order === "方向相关性"
          ? b.relevance - a.relevance
          : order === "复现优先级"
            ? ["高", "中", "待核实"].indexOf(a.priority) -
              ["高", "中", "待核实"].indexOf(b.priority)
            : (
                b[order === "最近入库" ? "added_at" : "first_date"] || ""
              ).localeCompare(
                a[order === "最近入库" ? "added_at" : "first_date"] || "",
              ),
    );
  const selects: [string, string, (s: string) => void, string[]][] = [
    ["研究方向", topic, setTopic, topics],
    [
      "期刊会议",
      venue,
      setVenue,
      [
        ...new Set(
          db.papers.map((p) => p.venue).filter((v): v is string => !!v),
        ),
      ].sort(),
    ],
    ["发表状态", status, setStatus, ["预印本", "正式发表", "未知"]],
    ["开源状态", code, setCode, ["有代码", "未核实代码"]],
    ["复现优先级", priority, setPriority, ["高", "中", "待核实"]],
  ];
  return (
    <>
      <section className="panel filters">
        <div className="searchbox">
          <Icon name="search" />
          <input
            aria-label="搜索论文"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索论文标题、作者、DOI 或方法…"
          />
        </div>
        <div className="filtergrid">
          {selects.map(([name, val, set, items]) => (
            <label key={name}>
              {name}
              <select value={val} onChange={(e) => set(e.target.value)}>
                <option value="">全部</option>
                {items.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          ))}
          <label>
            发表起始
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label>
            发表截止
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
          <label>
            相关性最低分
            <input
              type="number"
              min="0"
              max="35"
              value={min}
              onChange={(e) => setMin(Number(e.target.value))}
            />
          </label>
        </div>
      </section>
      <section className="panel">
        <div className="panel-head">
          <h3>{list.length} 篇论文</h3>
          <select
            aria-label="排序方式"
            value={order}
            onChange={(e) => setOrder(e.target.value)}
          >
            {[
              "首次发表",
              "最近入库",
              "方向相关性",
              "综合评分",
              "复现优先级",
            ].map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        </div>
        {list.slice((page - 1) * 15, page * 15).map((p) => (
          <PaperRow key={p.id} p={p} />
        ))}
        {!list.length && <Empty>没有符合当前条件的论文</Empty>}
        {list.length > 15 && (
          <div className="pager">
            <button disabled={page <= 1} onClick={() => setPage(page - 1)}>
              上一页
            </button>
            {page} / {Math.ceil(list.length / 15)}
            <button
              disabled={page * 15 >= list.length}
              onClick={() => setPage(page + 1)}
            >
              下一页
            </button>
          </div>
        )}
      </section>
    </>
  );
}
export function NoteEditor({
  note,
  save,
}: {
  note: Note;
  save: (n: Note) => void;
}) {
  return (
    <div className="note-editor">
      <label>
        阅读状态
        <select
          aria-label="阅读状态"
          value={note.status}
          onChange={(e) => save({ ...note, status: e.target.value })}
        >
          {states.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <label>
        个人笔记
        <textarea
          maxLength={20000}
          rows={3}
          placeholder="记录系统假设、待验证问题或复现实验…"
          value={note.note}
          onChange={(e) => save({ ...note, note: e.target.value })}
        />
      </label>
    </div>
  );
}
export function Details({
  p,
  note,
  save,
}: {
  p: Paper;
  note?: Note;
  save: (n: Note | null) => void;
}) {
  return (
    <>
      <a href="#/papers" className="textlink">
        ← 返回论文库
      </a>
      <section className="panel detail">
        <div className="meta">
          {p.tags.map((t) => (
            <span className="tag" key={t}>
              {t}
            </span>
          ))}
        </div>
        <h2>{cname(p)}</h2>
        <p className="english">{p.title}</p>
        <p>{p.authors.join(" · ")}</p>
        <Links p={p} />
        <button
          className="primary"
          onClick={() => save(note ? null : { note: "", status: "未阅读" })}
        >
          <Icon name="library" />
          {note ? "移出阅读清单" : "加入阅读清单"}
        </button>
        {note && <NoteEditor note={note} save={save} />}
      </section>
      <div className="two">
        <section className="panel">
          <span className="kicker">RESEARCH SUMMARY</span>
          <h3>中文总结</h3>
          <span className="tag">{p.basis}</span>
          <p>{p.summary_zh}</p>
          {p.translation && <small>{p.translation}</small>}
          <details>
            <summary>展开英文原始摘要</summary>
            <p lang="en">{p.abstract || "来源未提供摘要"}</p>
          </details>
        </section>
        <section className="panel">
          <span className="kicker">RESEARCH VALUE</span>
          <h3>
            {p.grade} 级 · {p.score} / 100
          </h3>
          {p.scores.map((s) => (
            <details className="score" key={s.name}>
              <summary>
                {s.name}
                <span>
                  {s.value} / {s.max}
                </span>
              </summary>
              <p>{s.reason}</p>
            </details>
          ))}
          <small>
            S ≥90 · A ≥80 · B ≥70 · C
            ＜70。评分用于个人筛选，证据缺失会影响得分。
          </small>
        </section>
      </div>
      <section className="panel">
        <h3>研究分析</h3>
        <dl className="facts">
          {Object.entries(fields).map(([key, label]) => (
            <div key={key}>
              <dt>{label}</dt>
              <dd>{p.analysis[key] || "待核实"}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="panel">
        <h3>题录与分析依据</h3>
        <dl className="facts">
          {Object.entries({
            作者机构: p.institutions.join(" · "),
            首次发表: p.first_date,
            版本更新: p.updated_date,
            正式发表: p.published_date,
            索引日期: p.indexed_date,
            收录时间: shanghai(p.added_at),
            发表状态: p.status,
            "期刊 / 会议": p.venue,
            DOI: p.doi,
            "arXiv ID": p.arxiv_id,
            PDF: p.pdf,
            作者代码: p.code,
            训练数据: p.dataset,
            模型权重: p.weights,
            复现优先级: p.priority,
            核验依据: p.source_note || p.basis,
          }).map(([label, val]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{val || "未知 / 待核实"}</dd>
            </div>
          ))}
        </dl>
        <div className="links">
          {p.sources.map((u, i) => (
            <a href={u} key={u} rel="noreferrer" target="_blank">
              来源 {i + 1} · {new URL(u).hostname}
              <Icon name="ext" size={13} />
            </a>
          ))}
        </div>
      </section>
    </>
  );
}
export function Digests({ db }: { db: DB }) {
  const all = [...db.digests].sort((a, b) => b.week.localeCompare(a.week));
  const [week, setWeek] = useState(all[0]?.week);
  const d = all.find((d) => d.week === week);
  if (!d) return <Empty>尚无历史周报</Empty>;
  const rows = db.papers.filter((p) => d.added.includes(p.id)),
    picks = recommended(rows),
    rev = db.papers.filter((p) => d.revised.includes(p.id));
  const methods = [...new Set(rows.flatMap((p) => p.methods))];
  return (
    <>
      <section className="panel">
        <div className="panel-head">
          <div>
            <span className="kicker">WEEKLY DIGEST</span>
            <h3>每周研究报告</h3>
          </div>
          <select
            aria-label="历史周报"
            value={week}
            onChange={(e) => setWeek(e.target.value)}
          >
            {all.map((x) => (
              <option key={x.week}>{x.week}</option>
            ))}
          </select>
        </div>
        <h2>{d.week} 研究进展</h2>
        <p>
          本周首次收录 {rows.length} 篇，跟踪到 {rev.length}{" "}
          篇已收录论文的版本或发表状态变化。
        </p>
        <h4>本周收录的方法</h4>
        <div className="pills">
          {methods.length
            ? methods.map((m) => (
                <span className="tag" key={m}>
                  {m}
                </span>
              ))
            : "暂无新增方法"}
        </div>
        <h4>值得精读</h4>
        {picks.length ? (
          picks.map((p) => <PaperRow p={p} key={p.id} />)
        ) : (
          <Empty>本周暂无重要研究更新</Empty>
        )}
        <h4>Baseline 更新</h4>
        {rows
          .filter(
            (p) =>
              p.baseline_mentions.length ||
              (p.curated &&
                p.analysis.baselines &&
                !p.analysis.baselines.includes("待核实")),
          )
          .map((p) => (
            <p key={p.id}>
              <a className="textlink" href={href(p)}>
                {cname(p)}
              </a>{" "}
              ·{" "}
              {p.curated
                ? p.analysis.baselines
                : p.baseline_mentions.join("、")}
            </p>
          ))}
        {!rows.some((p) => p.baseline_mentions.length || p.curated) && (
          <small>暂无已识别的 Baseline 更新。</small>
        )}
      </section>
      <section className="panel">
        <h3>检索记录</h3>
        {d.archive && <details><summary>查看当周归档报告</summary><div className="archive">{d.archive}</div></details>}
        {d.runs.map((r, i) => (
          <details key={i}>
            <summary>
              {shanghai(r.at)} · {r.mode} · 新增 {r.added}
            </summary>
            <p>窗口 {r.window.join(" 至 ")}</p>
            {r.notes.map((n) => (
              <small className="block" key={n}>
                {n}
              </small>
            ))}
          </details>
        ))}
        <details>
          <summary>本周全部新增（{rows.length}）</summary>
          {rows.map((p) => (
            <PaperRow key={p.id} p={p} />
          ))}
        </details>
        <details>
          <summary>版本及发表状态变化（{rev.length}）</summary>
          {rev.map((p) => (
            <PaperRow key={p.id} p={p} />
          ))}
        </details>
      </section>
    </>
  );
}
export function Trends({ db }: { db: DB }) {
  const [kw, setKw] = useState("Transformer");
  const methods = [...new Set(db.papers.flatMap((p) => p.methods))].sort();
  const options = [
    ...new Set([
      ...methods,
      "Type II",
      "ZF",
      "RZF",
      "MMSE",
      "WMMSE",
      "near-field",
      "feedback overhead",
      "generalization",
      "pretraining",
    ]),
  ];
  const sub = {
    ...db,
    papers: db.papers.filter((p) =>
      [p.title, p.abstract, ...p.methods, ...(p.keywords || [])]
        .join(" ")
        .toLowerCase()
        .includes(kw.toLowerCase()),
    ),
  };
  return (
    <>
      <div className="notice">
        统计仅代表本站收录范围。各方向可交叉，历史检索窗口与来源会影响趋势。
      </div>
      <Activity db={db} split />
      <div className="two">
        <section className="panel">
          <h3>方法分类</h3>
          {methods.map((m) => (
            <div className="method" key={m}>
              <span>{m}</span>
              <b>{db.papers.filter((p) => p.methods.includes(m)).length} 篇</b>
            </div>
          ))}
        </section>
        <section className="panel">
          <h3>关键词趋势</h3>
          <label>
            关键词
            <select value={kw} onChange={(e) => setKw(e.target.value)}>
              {options.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <p>共匹配 {sub.papers.length} 篇</p>
          <Activity db={sub} />
        </section>
      </div>
      <section className="panel">
        <h3>3GPP 标准资料</h3>
        <div className="links">
          {cfg.standards.map((s) => (
            <a href={s.url} key={s.url} target="_blank" rel="noreferrer">
              {s.name}
              <Icon name="ext" />
            </a>
          ))}
        </div>
      </section>
    </>
  );
}
export function Repro({ db }: { db: DB }) {
  const rows = db.papers
    .filter((p) => p.code || p.weights || p.dataset)
    .sort((a, b) => b.score - a.score);
  return (
    <>
      {rows.length ? (
        rows.map((p) => (
          <section className="panel" key={p.id}>
            <PaperRow p={p} />
            <Links p={p} />
            <dl className="facts">
              {Object.entries({
                复现优先级: p.priority,
                软件环境: p.repro.environment,
                学习框架: p.repro.framework,
                "CPU / GPU": p.repro.hardware,
                预训练权重: p.weights ? "已提供链接" : "待核实",
                训练数据: p.dataset ? "已提供链接" : "待核实",
                复现难度: p.repro.difficulty,
                "Apple Silicon CPU": p.repro.apple,
                推荐实验: p.analysis.reproduction,
              }).map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))
      ) : (
        <Empty>暂无已核实的代码、数据集或预训练权重</Empty>
      )}
    </>
  );
}
export function Baseline({ db }: { db: DB }) {
  const [topic, setTopic] = useState(""),
    [open, setOpen] = useState(false),
    [query, setQuery] = useState("");
  const all = db.papers.filter(
    (p) =>
      p.baseline_mentions.length ||
      (p.curated &&
        p.analysis.baselines &&
        !p.analysis.baselines.includes("待核实")),
  );
  const list = all.filter(
    (p) =>
      (!topic || p.tags.includes(topic)) &&
      (!open || p.code) &&
      [
        p.title,
        p.analysis.baselines,
        p.analysis.complexity,
        p.analysis.experiments,
        p.analysis.results,
        ...p.baseline_mentions,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <section className="panel">
      <div className="panel-head">
        <h3>Baseline 对照表</h3>
        <b>{list.length} 篇</b>
      </div>
      <div className="toolbar">
        <input
          placeholder="搜索算法、系统模型、指标或复杂度"
          aria-label="筛选对照表"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          aria-label="研究方向"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
        >
          <option value="">所有方向</option>
          {topics.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <label>
          <input
            type="checkbox"
            checked={open}
            onChange={(e) => setOpen(e.target.checked)}
          />{" "}
          有代码
        </label>
      </div>
      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              {[
                "论文 / 方向",
                "Baseline / 算法",
                "系统模型与设置",
                "评价指标与结果",
                "复杂度",
                "代码",
              ].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id}>
                <td>
                  <a className="textlink" href={href(p)}>
                    {cname(p)}
                  </a>
                  <small>{p.tags.join(" · ")}</small>
                </td>
                <td>
                  {p.curated
                    ? p.analysis.baselines
                    : "摘要提及：" +
                      p.baseline_mentions.join("、") +
                      "（对照身份待核实）"}
                </td>
                {["experiments", "results", "complexity"].map((f) => (
                  <td key={f}>{p.analysis[f]}</td>
                ))}
                <td>
                  {p.code ? (
                    <a className="textlink" href={p.code}>
                      仓库 ↗
                    </a>
                  ) : (
                    "待核实"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!list.length && <Empty>暂无符合条件的记录</Empty>}
    </section>
  );
}
export function Reading({
  db,
  lib,
  save,
  transfer,
}: {
  db: DB;
  lib: Library;
  save: (id: string, n: Note | null) => void;
  transfer: (l?: File) => void;
}) {
  const [filter, setFilter] = useState("");
  const rows = db.papers.filter(
    (p) => lib[p.id] && (!filter || lib[p.id].status === filter),
  );
  return (
    <>
      <section className="panel toolbar">
        <select
          aria-label="阅读状态筛选"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="">全部阅读状态</option>
          {states.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <button onClick={() => transfer()}>
          <Icon name="download" size={16} /> 导出清单
        </button>
        <label className="filebtn">
          导入清单
          <input
            aria-label="导入清单文件"
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) transfer(f);
              e.target.value = "";
            }}
          />
        </label>
      </section>
      {rows.length ? (
        rows.map((p) => (
          <section className="panel" key={p.id}>
            <PaperRow p={p} />
            <NoteEditor note={lib[p.id]} save={(n) => save(p.id, n)} />
            <button onClick={() => save(p.id, null)}>移出清单</button>
          </section>
        ))
      ) : (
        <Empty>
          暂无收藏论文。打开论文详情，点击「加入阅读清单」即可开始记录。
        </Empty>
      )}
    </>
  );
}
