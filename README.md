# 多模态信息融合 · 学术主页

公众号「多模态信息融合」的学术资源主站。

主站地址：https://mmifusion.github.io/

数据资源：https://mmifusion.github.io/datasets.html

## 视觉与阅读体验

- 深色融合主题首屏，原创信息光轨与立体模块，支持三种主题切换。
- 正文以 16–18 px 为主，论文标题 18–20 px；Noto Sans SC 与 Space Grotesk 字体随网站本地托管。
- 文章分类卡片、三个研究方向入口、数据集真实样例图与研究工具入口。
- 滚动渐入、悬停反馈、阅读进度和回到顶部；可暂停动效并记住选择，默认遵循系统减弱动画设置。
- 无 JavaScript 时仍提供完整文章、主题阅读和资源链接。

## 公众号投稿

主导航「我要投稿」打开[投稿编辑台](https://mmifusion.github.io/submission.html)。支持 Markdown 与公众号 HTML 双栏编排、公式、图文复制、离线素材包和 PDF 打印。读者将完整投稿包交给编辑，编辑可重新打开继续校稿。使用与维护见[投稿台说明](docs/SUBMISSIONS.md)。

## 已有功能

- 站内数据资源库：111 项资源、6 个方向、16 组任务，支持全文检索、分类、排序、完整档案、原图和条目分享。

- 公众号原始文章标题、日期与微信原文链接。
- 学术资源页支持跨栏目检索，按关键词或栏目查找文章、数据集、指标、研究者、会议和配色。
- 关键词、文章类型、研究方向、会议期刊组合筛选，排序和分页。
- 可分享筛选后的地址；按 `/` 聚焦搜索；手机导航。
- 九个四字栏目：论文阅读、数据资源、评估指标、融合团队、会议日历、投稿推荐、导师招生、配色模板、广告合作；放大导航字体并提供跟随选中的滑块。
- 北京时间实时日期、时钟和BSZ 网站访问次数（PV），数值载入时有动画。
- 公众号阅读 / 点赞 / 转发 / 在看 TOP 10，使用 Excel 的真实快照数据，可收藏和分享原文链接。
- 趣味投稿日历、可点击的好运祝福和本机投稿检查清单；与真实会议日期分开。
- 文章收藏保存在当前浏览器，可筛选“只看收藏”。
- 会议日历收录 16 场会议、92 个已公布节点，提供按月份和节点类型查看的时间线、时区切换、单条与整组 ICS 下载。
- 128 项单图指标、70 项三图融合指标，按用途分为两级，单图 36 个细类、融合对照 25 个细类，提供可展开的数学公式，内置 TNO · 农场、TNO · 行人及六组合成示例，可在均值与最大值间切换并对照行人融合原图，支持本地上传与 CSV 导出。
- 34 位研究者的独立团队卡片、官方长期招募条目、183 个会议期刊档案，可筛选并对比投稿方向。
- 288 组从浅到深的基础色系、288 组组会配色，两类各覆盖 48 个色系 × 6 种风格，提供大色盘取色、HEX 输入与三排五色色卡，可复制色值及下载 SVG；支持独立搜索筛选、分页、HEX / RGB 复制、使用建议及建议字色，提供单卡 SVG / JSON、整库 CSV / JSON 与系列 ZIP 下载。另有可编辑融合框架图与 Matplotlib 绘图脚本。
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
python3 -m http.server 8765 --directory dist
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
python3 scripts/merge_articles.py '/path/to/261028.xlsx' '/path/to/壹伴-图文分析导出-多模态信息融合.xlsx' \
  --old-date 2026-10-28 --new-date 2026-11-12 --exclude-row 22 \
  --workbook-data outputs/merge-data.json
python3 scripts/build.py
python3 scripts/check.py
```

当前合并版共 261 篇，新增 22 篇、更新 2 篇重复文章；第 22 行由维护者确认属于统计错误，以上排除行参数仅适用于本次源表。合并会重建目录，务必使用覆盖全部待收录文章的来源。壹伴链接从第一列标题的超链接读取，重复文章使用最新计数，不累加；原文章 ID 保持稳定。网站展示阅读、点赞、在看（列表标作推荐）、转发，以及原表有值的收藏统计，每篇标明统计日期。完整原始表格与合并工作簿保留本机，不提交公开仓库。缺失的公众号收藏数略去，右侧星标仍只保存到当前浏览器。链接统一 HTTPS，移除会话及场景参数。单一旧格式仍可使用 `import_articles.py` 和 `import_stats.py`，不要用部分导出覆盖完整目录。

详细字段与维护流程见 [内容维护说明](docs/MAINTENANCE.md)；数据资源迁入记录、后续维护与链接约定见 [数据目录说明](docs/DATASETS.md)。融合团队收录 34 位研究者（每人独立建卡），支持机构/地区/方向筛选、展开资料和复制条目链接；来源与署名规则见 [团队目录维护说明](docs/TEAMS.md)。

投稿目录更新于 2026-11-12：收录 183 个会议期刊（CCF A 27、B 65、C 90，领域补充 1），按参考的 CCF 第七版分组，支持类型、分类、投稿侧重、主题筛选、全文检索、每页 12 项和跨页 2–3 项对比；会议日历于 2026-11-28 重新核对，收录 16 场 2027 年相关 A 类会议、92 个已公布节点，并提供会议快捷导航与 ECCV 届次说明；未公布时间明确标注。官方来源及计算约定见 [来源说明](docs/SOURCES.md)，分类依据见 [投稿目录核对说明](docs/VENUES.md)。内容数据在 `data/portal.json`，新增条目后重新构建即可发布。

代码与文档：Copyright (c) 2026 公众号「多模态信息融合」。整理与维护：汐萌、囗〇。

原创代码采用 MIT License。原创 SVG 模板与色板采用 CC BY 4.0，使用时注明“多模态信息融合”。头像、文章及第三方内容的权利归各自权利人；代码许可不扩展到这些内容。
