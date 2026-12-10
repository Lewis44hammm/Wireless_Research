import { useState } from "react";
import {
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import type { DB } from "./types";
import { topics, colors, isoWeek } from "./types";

export function Activity({ db, split = false }: { db: DB; split?: boolean }) {
  const [mode, setMode] = useState("发表");
  const [span, setSpan] = useState(12);
  const latest = new Date(db.last_update);
  const rows = Array.from({ length: span }, (_, i) => {
    const week = isoWeek(new Date(+latest - (span - 1 - i) * 7 * 86400000));
    const digest = db.digests.find((d) => d.week === week);
    const list =
      mode === "入库"
        ? db.papers.filter((p) => digest?.added.includes(p.id))
        : db.papers.filter(
            (p) =>
              p.first_date &&
              isoWeek(new Date(p.first_date + "T04:00:00Z")) === week,
          );
    return {
      week,
      label: "W" + week.slice(-2),
      count: mode === "入库" && !digest ? null : list.length,
      ...Object.fromEntries(
        topics.map((t) => [t, list.filter((p) => p.tags.includes(t)).length]),
      ),
    };
  });
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <span className="kicker">PUBLICATION ACTIVITY</span>
          <h3>{split ? "研究方向随时间变化" : "论文更新趋势"}</h3>
        </div>
        <select
          aria-label="趋势时间范围"
          value={span}
          onChange={(e) => setSpan(+e.target.value)}
        >
          {[6, 12, 24, 52].map((n) => (
            <option key={n} value={n}>
              近 {n} 周
            </option>
          ))}
        </select>
      </div>
      <div className="chart-controls">
        <label>
          <span className="dot" /> {split ? "各方向篇数" : "论文数量"}
        </label>
        <div className="seg">
          {["发表", "入库"].map((v) => (
            <button
              key={v}
              className={v === mode ? "on" : ""}
              onClick={() => setMode(v)}
            >
              {v}
            </button>
          ))}
        </div>
      </div>
      <div className="chart-box">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={rows}
            margin={{ top: 4, right: 5, left: -28, bottom: 0 }}
          >
            <CartesianGrid
              stroke="var(--line)"
              strokeDasharray="3 4"
              vertical={false}
            />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              tick={{ fill: "var(--muted)", fontSize: 11 }}
              minTickGap={12}
            />
            <YAxis
              allowDecimals={false}
              axisLine={false}
              tickLine={false}
              tick={{ fill: "var(--muted)", fontSize: 11 }}
            />
            <Tooltip
              cursor={{ fill: "var(--wash)" }}
              contentStyle={{
                background: "var(--panel)",
                border: "1px solid var(--line)",
                borderRadius: 8,
              }}
            />
            {(split ? topics : ["count"]).map((t, i) => (
              <Bar
                key={t}
                isAnimationActive={false}
                dataKey={t}
                name={split ? t : "论文数"}
                fill={colors[i]}
                stackId={split ? "topics" : undefined}
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <small>
        {mode === "入库"
          ? "按检索周统计，缺少周报的周无观测值。"
          : "按可核实的首次发表周统计，日期未知的论文未计入。"}
      </small>
    </section>
  );
}
export function Distribution({ db }: { db: DB }) {
  const counts = topics.map(
    (t) => db.papers.filter((p) => p.tags.includes(t)).length,
  );
  const sum = counts.reduce((a, b) => a + b, 0);
  let acc = 0;
  const stops = counts
    .map((n, i) => {
      const prev = acc;
      acc += (n / Math.max(1, sum)) * 100;
      return colors[i] + " " + prev + "% " + acc + "%";
    })
    .join(",");
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <span className="kicker">TOPIC DISTRIBUTION</span>
          <h3>研究方向分布</h3>
        </div>
      </div>
      <div className="distribution">
        <div
          className="donut"
          style={{
            background: sum ? "conic-gradient(" + stops + ")" : "var(--line)",
          }}
        >
          <div>
            <strong>{db.papers.length}</strong>
            <small>收录论文</small>
          </div>
        </div>
        <ul>
          {topics.map((t, i) => (
            <li key={t}>
              <i style={{ background: colors[i] }} />
              {t}
              <b>{counts[i]}</b>
            </li>
          ))}
        </ul>
      </div>
      <small>按论文标签计数，同一篇可归属多个方向。</small>
    </section>
  );
}
