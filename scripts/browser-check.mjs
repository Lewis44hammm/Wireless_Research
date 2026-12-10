// CI tests the built site under a project path using the runner's installed Chrome.
import { chromium } from "playwright-core";
import { strict as assert } from "node:assert";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
const base = "/Wireless_Research/";
const root = resolve("dist");
const mime = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
};
const server = createServer(async (req, res) => {
  try {
    const route = new URL(req.url, "http://localhost").pathname;
    if (!route.startsWith(base)) throw Error();
    const path = resolve(root, route.slice(base.length) || "index.html");
    if (!path.startsWith(root + sep)) throw Error();
    res.setHeader(
      "Content-Type",
      mime[extname(path)] ?? "application/octet-stream",
    );
    res.end(await readFile(path));
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((ok, fail) => {
  server.once("error", fail);
  server.listen(0, "127.0.0.1", ok);
});
const url = "http://127.0.0.1:" + server.address().port + base;
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.goto(url);
  await page.getByRole("heading", { name: "研究总览", exact: true }).waitFor();
  await page.getByRole("button", { name: "切换明暗主题" }).click();
  const theme = await page.locator("html").getAttribute("data-theme");
  await page.reload();
  assert.equal(await page.locator("html").getAttribute("data-theme"), theme);
  if (theme === "dark")
    await page.getByRole("button", { name: "切换明暗主题" }).click();
  if (process.env.RADAR_SCREENSHOT)
    await page.screenshot({ path: process.env.RADAR_SCREENSHOT });
  for (const [path, name] of Object.entries({
    papers: "论文检索",
    digest: "每周简报",
    trends: "研究趋势",
    repro: "复现中心",
    baseline: "基线对比",
    library: "阅读清单",
  })) {
    await page.locator('aside nav a[href="#/' + path + '"]').click();
    await page.getByRole("heading", { name, exact: true, level: 1 }).waitFor();
  }
  await page.locator('aside nav a[href="#/papers"]').click();
  await page
    .getByLabel("搜索论文", { exact: true })
    .fill("impossible-fixture-search");
  await page.getByText("没有符合当前条件的论文").waitFor();
  await page.getByLabel("搜索论文", { exact: true }).fill("DCRNetV2");
  await page.locator(".paper-row").first().click();
  await page.getByRole("button", { name: "加入阅读清单" }).click();
  await page.getByLabel("个人笔记").fill("local smoke test");
  await page.getByLabel("阅读状态", { exact: true }).selectOption("阅读中");
  await page.reload();
  assert.equal(
    await page.getByLabel("个人笔记").inputValue(),
    "local smoke test",
  );
  await page.locator('aside nav a[href="#/library"]').click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出清单" }).click();
  const file = await (await download).path();
  await page.getByRole("button", { name: "移出清单" }).click();
  await page.getByLabel("导入清单文件").setInputFiles(file);
  await page.getByRole("status").filter({ hasText: "清单已合并" }).waitFor();
  assert.equal(
    await page.getByLabel("阅读状态", { exact: true }).inputValue(),
    "阅读中",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "打开导航" }).click();
  await page.locator('aside nav a[href="#/dashboard"]').click();
  await page.getByRole("heading", { name: "研究总览", exact: true }).waitFor();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS · Project subpath, 8 views, themes, search, reading state, notes, import/export, mobile navigation",
  );
} finally {
  await browser?.close();
  await new Promise((ok) => server.close(ok));
}
