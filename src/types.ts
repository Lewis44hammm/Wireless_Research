export type Paper = {
  id: string;
  title: string;
  title_zh: string;
  authors: string[];
  institutions: string[];
  first_date: string | null;
  updated_date: string | null;
  published_date: string | null;
  indexed_date: string | null;
  added_at: string;
  venue: string | null;
  status: string;
  doi: string | null;
  arxiv_id: string | null;
  url: string;
  pdf: string | null;
  code: string | null;
  dataset: string | null;
  weights: string | null;
  abstract: string;
  summary_zh: string;
  tags: string[];
  methods: string[];
  keywords: string[];
  score: number;
  relevance: number;
  grade: string;
  basis: string;
  priority: string;
  analysis: Record<string, string>;
  scores: { name: string; value: number; max: number; reason: string }[];
  sources: string[];
  baseline_mentions: string[];
  repro: Record<string, string>;
  source_note?: string;
  curated?: boolean;
  translation?: string;
};
export type Digest = {
  archive?: string;
  week: string;
  added: string[];
  revised: string[];
  runs: {
    at: string;
    mode: string;
    added: number;
    window: string[];
    notes: string[];
  }[];
};
export type DB = {
  schema: 1;
  papers: Paper[];
  digests: Digest[];
  aliases: Record<string, string>;
  last_update: string;
  last_scan?: string;
};
export type Note = { status: string; note: string };
export type Library = Record<string, Note>;
export const topics = [
  "CSI Feedback",
  "MIMO Precoding",
  "Codebook & 3GPP",
  "AI for Wireless",
];
export const colors = ["#24aa88", "#658fd7", "#e8a958", "#ae84d1"];
export const states = [
  "未阅读",
  "阅读中",
  "已阅读",
  "计划复现",
  "正在复现",
  "已复现",
];
export const fields: Record<string, string> = {
  problem: "研究问题",
  innovation: "核心创新点",
  method: "方法及网络框架",
  io: "算法输入与输出",
  experiments: "实验设置",
  baselines: "对比 Baseline",
  results: "主要性能结果",
  complexity: "算法复杂度",
  limitations: "局限性",
  connection: "与研究方向的关联",
  reading: "值得精读的原因",
  reproduction: "复现建议",
};
export const cname = (p: Paper) =>
  p.title_zh.includes("待核实") ? p.title : p.title_zh;
export const day = (s: string | null) => s?.slice(0, 10) || "待核实";
export const shanghai = (s: string) =>
  new Date(s).toLocaleString("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
export function isoWeek(d: Date) {
  const t = new Date(
    d.toLocaleDateString("en-CA", { timeZone: "Asia/Shanghai" }) + "T00:00:00Z",
  );
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const start = Date.UTC(t.getUTCFullYear(), 0, 1);
  return (
    t.getUTCFullYear() +
    "-W" +
    String(Math.ceil(((+t - start) / 86400000 + 1) / 7)).padStart(2, "0")
  );
}
export function nextRun(
  s: { weekday: number; hour: number; minute: number },
  now = new Date(),
) {
  const bj = new Date(+now + 8 * 3600000);
  const next = new Date(
    Date.UTC(
      bj.getUTCFullYear(),
      bj.getUTCMonth(),
      bj.getUTCDate(),
      s.hour - 8,
      s.minute,
    ),
  );
  next.setUTCDate(next.getUTCDate() + ((s.weekday - bj.getUTCDay() + 7) % 7));
  if (next <= now) next.setUTCDate(next.getUTCDate() + 7);
  return shanghai(next.toISOString());
}
export function validLibrary(raw: unknown): raw is Library {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  return Object.entries(raw).every(
    ([id, v]) =>
      /^[a-f0-9]{18}$/.test(id) &&
      v &&
      typeof v === "object" &&
      states.includes(v.status) &&
      typeof v.note === "string" &&
      v.note.length <= 20000,
  );
}
export const href = (p: Paper) => "#/paper/" + p.id;
export function recommended(rows: Paper[]) {
  return [...rows]
    .filter((p) => p.score >= 80 || (p.curated && p.relevance >= 30))
    .sort((a, b) => b.score - a.score);
}
