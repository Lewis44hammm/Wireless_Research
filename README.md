# Wireless Research Radar — CSI Feedback & MIMO Precoding

个人无线通信科研论文追踪站。首页可以直接阅读本周焦点，论文详情保留原始英文题录和分析依据，阅读清单支持在浏览器中记录笔记。Python 在 GitHub Actions 上采集和更新 JSON，GitHub Pages 提供静态网站。完成部署后，个人电脑可以关机。

[打开网站](https://lewis44hammm.github.io/Wireless_Research/) · [查看工作流与运行日志](https://github.com/Lewis44hammm/Wireless_Research/actions/workflows/radar.yml) · [架构与维护](docs/维护说明.md) · [测试与覆盖边界](docs/验证记录.md)

## 在 Apple Silicon Mac 上运行

需要 Node.js 22.12 或更新的 22.x、npm 和 Python 3.11 以上版本。可使用 Node.js 官方 macOS arm64 安装包或已有的 Node 版本管理器。进入包含 package.json 的项目目录。

```sh
node --version
npm ci
npm run dev
```

打开终端打印的本地地址，默认是 `http://127.0.0.1:5173/`。仓库包含首次采集的真实数据库，启动网页无需密钥和联网检索。结束开发服务按 Ctrl+C。

生产预览使用以下命令。

```sh
npm run build
npm run preview
```

构建产物位于 `dist/`。GitHub Pages 项目子路径和详情页刷新通过相对资源 URL 和 hash 路由支持。

## 使用网站

| 页面 | 可执行的操作 |
| --- | --- |
| 研究总览 | 查看本周首次入库量、高价值论文数、累计收录、作者代码、发表或入库趋势和周推荐 |
| 论文检索 | 搜索中英文标题、作者、方法、DOI、摘要；组合时间、方向、期刊会议、代码、发表状态、相关性与复现优先级条件 |
| 论文详情 | 对照摘要、中文分析、证据、六项评分和原文；添加到阅读清单 |
| 每周简报 | 按 ISO 年和周选择报告，查看方法、Baseline、新增、修订、检索窗口和限额提示 |
| 研究趋势 | 比较各方向及关键词在不同周的数量，查看方法分类与 3GPP 官方标准入口 |
| 复现中心 | 检查作者仓库、数据集、权重、软件环境及 Apple Silicon CPU 可行性证据 |
| 阅读清单 | 保存六种阅读/复现状态与笔记；导出版本化 JSON，导入时合并，同 ID 使用导入内容 |
| 基线对比 | 按方向和代码状态筛选，搜索算法、实验模型、指标、复杂度；区分论文全文对照与摘要提及 |

每周新增按本站首次发现时间计，首轮包含 90 天回溯。发表趋势按已知日期计，多标签论文可出现在多个方向。最新推荐仅从本周新收录论文中选取。当推荐条件没有命中时显示“本周暂无重要研究更新”。阅读清单按浏览器和站点来源隔离，可用导出、导入在本地站与线上站之间迁移。

## 本机执行检索

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m radar.update
python -m radar.update --check
```

初次完整扫描回溯 90 天。已有 `last_scan` 的数据库默认回看 14 天，如上次成功扫描更早，则扩大窗口以覆盖停运期间。重叠窗口中的同一篇不会重复计为新增。以本仓库的已建库快照开始时，将直接进入增量模式。仅导入核验资料可使用 `python -m radar.update --curated-only`，该命令不会推进完整扫描时间。

可在 macOS/Linux 使用 `cp .env.example .env` 后填写所需值，再执行 `source .env`。Windows PowerShell 可使用 `.venv\Scripts\Activate.ps1`，通过 `$env:变量名` 设置环境变量。

## 数据与中文分析

- 默认检索 arXiv Atom API 与 Crossref REST API。arXiv 根据版本更新时间发现新稿和修订，Crossref 根据首次注册时间发现延迟入库记录。OpenAlex 可加入 `config/radar.json` 的 `sources`。Semantic Scholar、IEEE Xplore 可按已知标识补充题录。GitHub API 用于核实作者在摘要中声明的仓库。
- 分类需要无线系统上下文，并在标题或摘要的贡献陈述中识别具体任务。研究方向覆盖 CSI、预编码、3GPP 码本和无线 AI。期刊会议用于解释评分，搜索范围也包括预印本和跨学科会议。
- 首次快照内的中文译名和摘要见 `data/translations.json`；6 篇全文核验资料含章节、图表或仓库依据，见 `data/curated.json`。精确到日的日期未提供时保留空值。
- 每周云端作业默认启用开源中译模型，CPU 执行，无需 API Key。它翻译标题、摘要的引入、贡献及结尾句，页面标明机器翻译。模型使用固定版本，初次下载需要网络。术语、否定和量纲请对照英文。
- 本机启用同一翻译路径，执行 `python -m pip install -r requirements-translation.txt` 并设置 `export RADAR_OFFLINE_ZH=1`。配置 OpenAI Key 可优先为预算内论文生成中文译名和总结。翻译服务不可用时继续采集、分类、评分和展示英文摘要，缺少中文译名会标注待核实。
- 实验数值、硬件最低要求、模型结构和可复现性只有在有依据时填写。公开仓库与开源许可是不同属性，页面的代码统计采用已确认的公开作者仓库数。

## GitHub Actions 和 Pages

1. 使用自己的 GitHub 账户创建仓库，默认分支使用 `main`。GitHub Free 可使用公开仓库部署 Pages。
2. 将本项目推送至该仓库。本地已有 origin 时先用 `git remote -v` 核对目标。首次从其他目录使用时可执行下方命令。
3. 在仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。确认仓库启用 Actions，允许本项目持有 `contents: write` 的保存作业向 main 追加数据提交。
4. 推送 main 会测试、构建并发布已提交的数据库。首次附带数据库的部署无需再次检索。进入 **Actions → Wireless Research Radar → Run workflow**，选择 main；勾选检索选项会进行真实增量更新，取消勾选可单独重建部署。
5. 打开成功运行的 **deploy** 环境链接即可访问线上站点。第一次部署需成功完成构建、浏览器检查和 Pages 发布步骤。

```sh
git init -b main
git add .
git commit -m "Initialize wireless research radar"
git remote add origin https://github.com/OWNER/REPO.git
git push -u origin main
```

默认每周五北京时间 09:00 执行，对应 UTC 01:00。修改 `config/radar.json` 中的 `schedule` 后，运行 `python3 scripts/schedule.py`，将配置与生成的工作流一起提交。CI 会检查两者一致。GitHub 调度可能因负载延迟，页面显示计划时间。公开仓库长时间无活动或 fork 后可能需要在 Actions 中重新启用计划。[GitHub 调度说明](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) · [GitHub Pages 工作流说明](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

## 可选配置

| 名称 | 存放位置 | 作用 |
| --- | --- | --- |
| RADAR_EMAIL | Actions variable / 环境变量 | Crossref polite pool 联系邮箱 |
| OPENALEX_API_KEY | Actions secret / 环境变量 | 为启用 OpenAlex 的检索请求提供额度 |
| S2_API_KEY | Actions secret / 环境变量 | Semantic Scholar 元数据补充 |
| IEEE_API_KEY | Actions secret / 环境变量 | 按 DOI 查询有访问权限的 IEEE 元数据 |
| OPENAI_API_KEY | Actions secret / 环境变量 | 可选中文分析 |
| OPENAI_MODEL | Actions variable / 环境变量 | 支持 JSON 输出的 Chat Completions 模型 |
| GITHUB_TOKEN | 工作流自动提供 / 本地可选 | 核对公开的作者仓库 |

GitHub 配置入口为 **Settings → Secrets and variables → Actions**。前端只读取公开的业务配置与 JSON。密钥均由 Python 进程读取，请勿添加 `VITE_` 前缀。

## 测试

```sh
python3 -m unittest discover -s tests -v
python3 -m radar.update --check
npm run build
npm run test:browser
```

浏览器测试需要机器上有 Google Chrome，会在临时端口从 `/Wireless_Research/` 加载生产产物并使用隔离浏览器上下文。测试笔记和模拟 API 记录不会写入正式数据库。
