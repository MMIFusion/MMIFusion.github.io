# 多模态信息融合 · 学术主页

公众号「多模态信息融合」的学术资源主站。

主站地址：https://mmifusion.github.io/

数据资源：https://mmifusion.github.io/datasets.html

## 视觉与阅读体验

- 深色融合主题首屏，原创信息光轨与立体模块，支持三种主题切换。
- 正文以 16–18 px 为主，论文标题 18–20 px；Noto Sans SC 与 Space Grotesk 字体随网站本地托管。
- 文章分类卡片、三个研究方向入口、数据集真实样例图与研究工具入口。
- 滚动渐入、悬停反馈和阅读进度默认开启，遵循系统减弱动画设置。回顶按钮在桌面导航「首页」左侧，窄屏位于菜单旁。
- 无 JavaScript 时仍提供完整文章、主题阅读和资源链接。

## 公众号投稿

主导航「我要投稿」打开[投稿编辑台](https://mmifusion.github.io/submission.html)。可用当前稿件试排 14 类共 96 套模板，按标题、正文、图文、引导、分割、背景和问答分别设置样式，保存常用版式并下载带图投稿包，按手机屏宽检查插图、公式和章节。支持 Markdown、公众号 HTML、图文复制、离线素材包和 PDF 打印。读者将完整投稿包交给编辑，编辑可重新打开继续校稿。使用与维护见[投稿台说明](docs/SUBMISSIONS.md)。

## 已有功能

- 数据资源库收录 111 项资源、6 个方向、16 组任务。可跨筛选选取两到三项对比，查看差异，分享链接或复制 Markdown 表格。

- 公众号原始文章标题、日期与微信原文链接。
- 在输入框外按 `Ctrl + K` / `⌘ K`，可直达论文、数据集、指标公式、研究者、会议节点和配色。按上下键选择，回车打开，Esc 关闭。学术资源页可按栏目进一步筛选。
- 关键词、文章类型、研究方向、会议期刊组合筛选，排序和分页。
- 可分享筛选后的地址；按 `/` 聚焦搜索；手机导航。
- 九个四字栏目：论文阅读、数据资源、评估指标、融合团队、会议日历、期刊推荐、导师招生、配色模板、广告合作；放大导航字体并提供跟随选中的滑块。
- 北京时间实时日期、时钟和BSZ 网站访问次数（PV），数值载入时有动画。
- 公众号阅读 / 点赞 / 转发 / 在看 TOP 10，使用 Excel 的真实快照数据，可收藏和分享原文链接。
- 趣味投稿日历、可点击的好运祝福和本机投稿检查清单；与真实会议日期分开。
- 论文阅读支持直接跳页和「只看收藏」。收藏保存在当前浏览器，可导出带原文链接的 Markdown 清单，用 JSON 备份在设备间迁移。导入前预览新增文章，只合并当前目录中尚未收藏的条目。
- 会议日历收录 21 场会议、355 个已公布节点。可单看主会初投、多选会议、切换时区、按月份、节点类型和关键词筛选时间线，复制筛选链接或下载单条、筛选结果与整组 ICS。下载筛选结果时可为精确截止时间添加提前 1、3 或 7 天的提醒。
- 128 项单图指标、73 项三图融合指标，按用途分为两级，单图 36 个细类、融合对照 25 个细类，提供可展开的数学公式，内置 TNO · 农场、TNO · 行人及六组合成示例，可在均值与最大值间切换并对照行人融合原图，支持本地上传与 CSV 导出。
- 计算结果支持同时查找多个指标。可按用途筛选、跳转到对应公式，或导出完整结果 CSV。双源对照可查看 12 项指标的两路得分和汇总方式，支持单独导出。
- 34 位研究者的独立卡片、81 条招生与报考咨询信息、678 项期刊与会议资料。导师招生可按 11 个研究方向筛选，并区分招募说明、方向咨询和已截止批次。
- 672 组从浅到深的基础色系、672 组组会配色，两类各覆盖 84 个色系 × 8 种风格，提供大色盘取色、HEX 输入与三排五色色卡，可复制色值及下载 SVG。输入 HEX 或 RGB 可查找相同色和近似色。支持按用途筛选、分页及查看色值详情，提供单卡 SVG / JSON、整库 CSV / JSON 与系列 ZIP 下载。另有可编辑融合框架图与 Matplotlib 绘图脚本。
- 「关于我们」的「内容更新日志」按北京时间记录每次发布的具体变动，可展开查看早期记录及内容收录说明。
- 资源推荐表单生成可复制草稿与预填 GitHub Issue；不会自动发送或保存投稿。
- 无 JavaScript 时仍能阅读完整文章目录。
- 数据和页面分离，字体本地托管；核心阅读与工具无需第三方服务。访问次数由 BSZ 在页面加载后同步。服务暂时不可用时，显示本机上次同步的次数；首次访问以确认过的 1,100 次历史访问为基数。

## 本地运行

构建使用 Python 3.10 或更新版本，无需安装依赖。指标单元检查需要 Node.js 18 或更新版本。下载的绘图脚本另需其声明的库。

```sh
python3 scripts/build.py
python3 scripts/check.py
for suite in scripts/test*.cjs; do
  case "$suite" in scripts/test_submission_browser.cjs|scripts/test_submission_view.cjs|scripts/test_submission_render.cjs|scripts/test_submission_pdf.cjs) continue;; esac
  node "$suite" || exit 1
done
python3 scripts/check_updates.py
python3 -m http.server 8765 --bind 127.0.0.1 --directory dist
```

打开 http://localhost:8765/ 。不要直接用 `file://` 打开，以免浏览器限制读取筛选数据。

## 发布到 GitHub Pages

1. 在 **MMIFusion** 账号下创建公开空仓库 `MMIFusion.github.io`。
2. 推送本项目到 `main`。
3. 使用 GitHub 用户主站自动启用的发布设置：Settings → Pages → Source 为 **Deploy from a branch**，分支 `main`，目录 `/ (root)`。
4. 每次构建后将生成页面一并推送到 `main`，GitHub Pages 会自动发布。`.nojekyll` 使站点直接按静态文件部署。

独立的 `Check website content` 工作流检查内容与生成文件一致性；发布由 GitHub 自带的 `pages build and deployment` 工作流完成。

仓库 SSH 地址：`git@github-mmif:MMIFusion/MMIFusion.github.io.git`。

## 更新内容

```sh
python3 scripts/merge_articles.py '/path/to/previous/merge-data.json' '/path/to/壹伴-图文分析导出-多模态信息融合.xlsx' \
  --new-date 2026-12-17 --exclude-row 22 --exclude-row 49 --exclude-row 71 \
  --workbook-data outputs/articles-20261217/merge-data.json
python3 scripts/build.py
python3 scripts/check.py
```

12 月 17 日更新后共 309 篇，新增 24 篇，88 篇沿用原文章 ID 并更新统计。示例中的上一批合并数据已补记人工核对的 DSERT-RoLL 短链接别名，三个跳过的行号仅适用于本次缺链接记录。每次导入前应单独核对。首轮合并可用原始微信工作簿和 `--old-date`，以后用上次保存的私有合并 JSON 接续。文章地址从壹伴首列超链接读取。网站展示阅读、点赞、在看、转发及有值的收藏数，保留各篇的统计日期。原始导出和合并工作簿仅保存在本机。

详细字段与维护流程见 [内容维护说明](docs/MAINTENANCE.md)；数据资源迁入记录、后续维护与链接约定见 [数据目录说明](docs/DATASETS.md)。融合团队收录 34 位研究者（每人独立建卡），支持机构/地区/方向筛选、展开资料和复制条目链接；来源与署名规则见 [团队目录维护说明](docs/TEAMS.md)。

期刊推荐收录 678 项期刊与会议资料，按 CCF 第七版分组，可按类型、分类、投稿侧重和主题筛选。每页 30 项，支持跨页选择 2–3 项对比。会议日历另列 ECCV 届次说明。官方日程与计算口径见[来源说明](docs/SOURCES.md)，刊会分类依据见[目录核对说明](docs/VENUES.md)。内容数据在 `data/portal.json`，每次修改后重新构建。

代码与文档：Copyright (c) 2026 公众号「多模态信息融合」。整理与维护：汐萌、囗〇。

原创代码采用 MIT License。原创 SVG 模板与色板采用 CC BY 4.0，使用时注明“多模态信息融合”。头像、文章及第三方内容的权利归各自权利人；代码许可不扩展到这些内容。
