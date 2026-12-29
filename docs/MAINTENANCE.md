# 内容维护说明

## 信息架构

| 页面 | 数据来源与用途 |
| --- | --- |
| 首页 | 文章总数、最新文章、四种前十榜单、九个栏目入口 |
| 论文阅读 | `data/articles.json` 全部文章、浏览器本地收藏、导出清单与合并备份 |
| 数据资源 | `data/datasets.json` 完整站内目录、筛选、档案、原图和跨筛选对比，见[数据目录说明](DATASETS.md) |
| 评估指标 | 128 项单图指标与 73 项三图融合指标，支持实拍样例、上传、结果检索和导出 |
| 融合团队 | `portal.json` 官方团队档案 |
| 会议日历 | `portal.json` 官方日程、多选时间线、时区、ICS 与可选截止提醒 |
| 期刊推荐 | `portal.json` 全部 CCF 刊会、视觉优先排序和对比 |
| 导师招生 | `portal.json` 公开资料，`listing` 区分「招募说明」「方向咨询」和「已截止」。公开研究方向不等同于当年有名额。 |
| 配色模板 | `community.json` 色板、原创下载模板与公众号文章 |
| 我要投稿 | Markdown 与公众号 HTML 编辑、模板试排、交稿检查、图文复制、带图离线包与 PDF 打印，见[投稿台说明](SUBMISSIONS.md) |
| 关于我们 | 站点与团队介绍、`data/updates.json` 内容更新日志、收录与统计说明 |
| 学术资源 | `data/resource-index.json` 全站搜索目录，和快捷键检索共用 |
| 推荐资源 | 本地生成草稿，由访客确认后前往 GitHub 提交 |
| 广告合作 | 联盟成员、优质公众号推荐、合作类型与微信联系入口。推荐卡片按 `data/community.json` 的 `recommendedAccounts` 顺序展示，头像放在 `assets/recommended-accounts/`，未提供官网时省略 `website`。不填写虚构客户、价格或承诺。 |
| 投稿日历 | 科研趣味日签，与官方会议截止日期独立 |

## 内容更新日志

每次修改读者可见的资料、页面、功能或计算口径，都要在同一次更新中维护 `data/updates.json`。「关于我们」依次显示最近三条，历史记录展开后可按日期跳转。近期单条记录含六项以上改动时，默认展示前三项，建议把读者最关心的调整排在前面。查找日志仅使用页面已有的标题、日期和改动，清除筛选后恢复原先展开的记录。栏目入口为 `about.html#updates`，原收录说明保留在 `about.html#sources`。

数据资源独立站及旧链接迁移的历史单独保存在 `data/dataset-updates.json`。从独立站初版至并入来源版本 `7f997a2` 共 35 条，加上后续旧链接迁移版本 `4fc74fe`，共 36 条。按原仓库提交的北京时间逆序排列；每条链接到 `MMIFusion/Datasets`。这些条目的版本与时间作为固定归档离线校验，可修正说明文字。归档入口为 `about.html#dataset-updates-on-2026-11-11`。并入后的数据资源更新记在主站日志。

- 将新记录插在数组最前面。`time` 填实际整理更新的北京时间，使用带 `+08:00` 的 ISO 8601 日期时间。`title` 写明主题，`changes` 逐项说明读者能看到的改动及影响。新一条记录使用 `after` 写入更新前的完整提交号，同批尚未发布的改动可继续补在此条。
- 已发布的记录保留。`after` 是长期标识，保留原值。下次维护可另填已发布版本的完整 `commit`，并使用 Git 的实际提交时间，页面将生成该版本的「查看改动」链接。校验会比对提交时间、重复项和覆盖情况。
- 从建站至历史上首次发布更新日志为止，所有可达版本各有一条记录，包含格式修正、样式微调等小改动。这一回溯边界由 Git 根据 `data/updates.json` 首次进入历史的提交定位。请在包含完整历史的仓库中执行检查。
- 如果既有指标的公式、输入或数值约定发生变化，指出受影响的指标与对旧结果的影响。数字、日期、资源名称和界面行为应与本次发布内容一致。
- 发布前检查最新记录、以往记录的时间顺序，以及收录说明展开和旧锚点。普通访问或重建页面不会产生更新记录。 发布前可运行 `python3 scripts/check_updates.py --base HEAD`，线上检查会与此次发布前的版本比较。

## 文章

初始来源：`261028-多模态信息融合.xlsx`（本机现名 `261028.xlsx`），工作表「微信文章导出」，第 2–240 行，共 239 条。2026-11-12 合并「壹伴-图文分析导出-多模态信息融合.xlsx」Sheet1 第 3–27 行：新增 22 篇、合并更新 2 篇、按用户确认剔除第 22 行统计错误，共 261 篇。11 月 30 日续合并 41 行，其中新增 24 篇、更新 16 篇，按维护者确认跳过缺少标题链接的第 25 行，目录共 285 篇。

12 月 17 日导出表的 115 条记录中，第 22、49、71 行没有标题超链接，仅保留在本机来源表。其余 112 篇中新增 24 篇（含补收的 10 月 8 日文章），更新 88 篇，目录共 309 篇，最新发布日期为 12 月 16 日。

旧格式的 `import_articles.py` 读取 B 标题、C 发布时间、F 微信链接。两格式合并使用 `scripts/merge_articles.py`：壹伴标题在 A 列，链接必须从 A 单元格的 hyperlink relationship 读取，不能从显示文字猜测。新表 C/D/E 为日期/小时/分钟。每篇保存 `sourceFile`、`sourceSheet`、`sourceRow`；发布日期不是论文发表日期。完整原始字段保存在本机合并工作簿的各批来源表，不发布到网站。

论文阅读每页 50 篇，配色模板和评估指标的相关文章列表每页 12 篇。容量由 `scripts/build.py` 的 `collection()` 定义，首批显示范围和字体分包也使用这个数值。改动后运行 `scripts/test_paper_reader.cjs` 和 `scripts/test_reading_list.cjs`，核对首末页、搜索、前进后退和跨页收藏。校名与简称的对应关系在 `scripts/resource_search.py` 的 `SCHOOLS` 中维护。论文阅读、团队、招生、数据资源与全站检索只根据标题、单位或公众号简介中的校名补充检索词。

论文阅读摘要中的最近同步时间读取 `data/articles.json` 的 `syncedAt`，精确到分钟，使用北京时间。文章导入、表格合并或独立导入互动统计时，只要归档内容发生变化，脚本就会记录本次同步时间。重复导入相同内容和重新构建页面均不改动时间。直接手工修订归档时同步填写带 `+08:00` 的 ISO 时间。

`snapshotDate` 表示来源表快照日期，`latestArticleDate` 表示最新文章发布日期。此前 285 篇的首次时间回填采用「内容更新日志」中 2026-11-30 15:32 的文章更新记录。

分类与主题由 `scripts/import_articles.py` 中规则辅助生成；可以修正规则后重导入，或直接修改 `data/articles.json`。重新导入会覆盖直接编辑，长期修正应改规则或为导入流程增设人工覆盖文件。会议期刊字段只从文章标题提取，不代表独立核验了录用状态。

优先以规范化微信链接去重。新表使用短链接、旧表使用参数链接时，只有“同一公众号、完整标题、发布日期、图文位置”唯一跨格式匹配才合并；不能仅按标题去重，也不能合并两个不同的参数文章标识。新短链接作为 `urlAliases` 保留，原 URL 和 ID 不变。重复文章的发布时间和互动统计均采用新表，完整旧记录保留在来源表中。

12 月 17 日核对到 48 个相同链接和 39 条常规跨格式匹配。另有一条人工合并记录，原始旧表第 151 行和本批第 111 行的 DSERT-RoLL 标题唯一且完全相同，图文位置、时分（23:59）及前后文章顺序一致，日期相差一天。微信原文返回验证页，依据表内信息判断为同一篇。重做本批时，先在上批合并数据的工作副本中为该记录补入本批 A111 的规范化短链接作为 `alias`，再按示例命令合并。后续更新直接使用本批合并数据。

## 站点设置

`data/site.json` 保存公众号链接、数据资源站内入口、交流微信、维护者与主站域名。不要填写未经确认的账号、二维码或邮箱。

## 扩展栏目

编辑 `data/portal.json`。每个条目使用稳定唯一的 `id`，保留 `source` 官方链接。`verifiedAt` 记录最近一次整体核对日期；批量更新前应逐项核实来源，不要只改日期。

- `conferences`：当前收录 2027 年人工智能、多模态、机器学习、信息检索、数据管理及人机交互方向的 21 场 CCF A 类会议，共 355 个已公布节点。每场会议包含 `events`、地点 `location` 和可选的待公布说明 `pending`；没有已公布日期时 `events` 必须为空，不放占位日期。每个节点用 `stage` 明确指定 `submission`、`review` 或 `meeting`。主会初投用 `primary: true` 标记，包含首次登记、摘要、全文或确认投稿。精确截止节点使用 `kind: deadline` 和带 UTC 偏移的 ISO `at`。AoE 用 `-12:00`，不能误写成 UTC。公布了具体时刻的通知和注册开放用 `kind: instant` 与 `at`，参与时区换算，关闭截止倒计时及提醒。只公布日期时用 `kind: date`、`start` 和不包含在事件中的 `endExclusive`。例如 8 月 2–4 日的结束值为 8 月 5 日。`original` 保留原始日期 / 时区说明。事件可有自己的 `source`，否则继承会议来源。构建自动生成已确认节点的单条及全部 `.ics`，不安排自动更新订阅。
- `teams`：一人一卡，`name`、`lead` 与单元素 `members` 必须对应同一人；每人使用自己的简介与链接。前四位固定为马佳义、刘日升、吴小俊、刘羽，其余参考图像融合代表方法、公开基准与持续贡献编排，新增成员由主编逐一核对。`note` 和 `links` 展开显示，`verification` 区分核对来源。`aliases` 兼容旧资料检索，`cities` 支持跨地区筛选。`relatedQuery` 检索公众号文章，招生入口按 `opportunities[].teamId` 自动关联到个人卡片。来源与编辑规则见 [团队目录维护说明](TEAMS.md)。
- `opportunities`：有对应团队卡片时填写 `teamId`，独立招生信息可仅链接官方来源。`types` 表示招募类别。研究方向从已核实的标签和条目标题提取。新增时检查条目所属分类和原文，确保方向咨询不会被写成当年仍有名额。招生状态沿用导师或院校的公开表述，区分长期招募、具体批次、接受咨询与研招专业目录。`verifiedAt` 记录该条目的核对日期。已公布准确截止时刻的批次用带时区的 `expires` 标记，页面到时显示「本批次已截止」并保留原文入口。
- `calendarVerifiedAt`：会议本轮核对日期，独立于其他资源的 `verifiedAt`，用作日历整页的最近核对日期。分批核对时，为每场会议设置独立的 `verifiedAt`，卡片和 ICS 均取各会议自己的时间。修改已有节点的日期或时区时保留原始 ID，并增加该节点的 ICS 修订号 `sequence`。`calendarNotes` 仅收录 ECCV 等届次说明，不混入 2027 A 类会议统计与下载。会议快捷导航先列 CVPR、ICCV、ECCV、AAAI、ACM MM、ICLR、NeurIPS，再列其他方向；点击会显示被筛选隐藏的目标、聚焦并滚动定位，兼容深链接和减少动效。事实来源与分类见 [会议日历核对记录](CALENDAR.md)。
- `venues`：将官方 `scope` 与本站整理的 `fit` 建议分开。`ccf`、`ccfPage`、`ccfArea` 对应所参考目录，未收录条目使用 `未收录` 和空页码；数组先列图像融合重点 A 类刊会，再列视觉相关刊会，最后列其他学科刊会。各组按 CCF A、B、C 和领域补充排列。`guide` 可为空，并用 `guideNote` 说明待公布；旧届指南必须用 `guideLabel` 明示年份。`aliases` 用于简称检索；`articleVenue` 若非空必须匹配现有文章分类，否则使用 `relatedQuery` 检索。`calendar` 可关联会议 ID。未核实的信息不填影响因子或录用率。分类与来源记录见 [投稿目录核对说明](VENUES.md)。
- `datasets`：首页精选入口；`catalog` 使用 `datasets.html#dataset=条目ID`，链接站内完整档案。完整目录的维护见 [数据目录说明](DATASETS.md)。本站仅保存说明与示例图，不托管数据集本体。
- 指标目录由 `data/portal.json` 的 `metrics` 与 `scripts/metric_catalog.py` 的 EXTENSIONS 所列数据文件合成。每项提供计算模式、大类（`category`）、细分用途（`subcategory`）、纯文本公式、TeX、计算口径与适用条件。页面构建时生成 MathML。新增指标按模式追加到 `data/metric-columns.json`，保留既有 CSV 列的位置。双源对照单独导出 CSV，结果来自同一次计算。核对内置样例时同时检查 `samples` 中的汇总值与 `sources` 中的两路分量。
- 按[指标覆盖说明](METRIC-COVERAGE.md)核对基准、公式、输入与测试样例。单图 BRISQUE 使用 `assets/brisque-live-4.11.bin`，程序在需要时从本站加载。模型读取失败仍可导出其他数值，随后可在评估台重试。融合模式不依赖这份模型。
- 预置 TNO 样例的成绩与计算引擎、输入处理、模型和原图的指纹绑定。调整这些文件后，可在依赖 NumPy 和 Pillow 的环境运行 `python scripts/test_metric_parity.py --refresh-samples` 与 `python scripts/build.py` 刷新样例。指纹失配时页面改用浏览器实时计算。

`data/community.json` 保存两类色板：`basicPalettes` 为单色系的五级浅至深序列；`palettes` 为组会组合色板。两类各 672 组，均覆盖 84 个色系 × 8 种风格。字段包括稳定 `id`、`name`、`note`、`colors`（HEX）、`family`、`style`、`uses`、`tips`、`background`、`roles`；`paletteLibrary` 维护筛选选项与版本。请直接编辑数据，`scripts/palette_library.py --initialize` 仅供首次初始化，不覆盖已经维护的库。取色台通过二维色盘选择色相和饱和度，角度对应色相，半径对应饱和度。下方饱和度、明度滑块与盘面、系统取色器和 HEX 输入双向同步，可复制或导出原色、对比色与邻近色三排色卡。中性色使用明度对比和冷暖中性色。色值搜索优先返回精确匹配，无精确匹配时按 OKLab 空间的距离显示最接近的 12 组并标记本组最近色。色板翻页仅保留当前页的卡片节点，返回时恢复详情展开状态。两类独立搜索、筛选和分页（每页 12 组）；无 JavaScript 时完整展示。卡片锚点可直接打开所在页，筛选会清理失效的卡片锚点。

构建生成每组 SVG / JSON、整库 CSV / JSON 及基础、组会、完整三份 ZIP。基础系列使用 `palette-basic-{id}`；组合色板使用固定数组序号 `palette-{n}`，保留原 `palette-1` 至 `palette-4`，新增只能追加，不重排数组，以免旧链接变化。单卡详情及导出含 RGB、颜色用途，以及按 sRGB 相对亮度计算的黑/白建议字色与对比度；不宣称全部配色满足色觉障碍可分辨性。`scripts/check.py` 验证两类数量相等、全部色系/风格组合、颜色唯一性、基础亮度递减、RGB/对比度及 ZIP 内文件一致性。框架 SVG 由 `scripts/portal.py` 生成，绘图脚本在 `downloads/` 维护。

收藏保存在当前浏览器的 localStorage 中。首页和论文目录共用 `mmifusion-bookmark-v2:<文章ID>`，值为 1 表示收藏，0 表示已取消。旧版 `mmifusion-bookmarks-v1` 数组中的收藏继续显示，每篇文章以其最新选择为准。图片只在内存中计算，不上传、不持久保存。推荐资源表单只生成预览与 GitHub 链接，维护者在仓库 Issues 中审核后手动更新数据。

网站 PV 于 2026-11-17 从旧 JSONP 接口迁至 `https://bsz.saop.cc/api`（[公开 API 契约](https://github.com/AdingApkgg/bsz/blob/main/backend/README.md)）。用户确认最后看到的 1,100 次作为历史保留基数；迁移前已用只读 GET 确认新接口的 `site_pv` 为 0。页面显示 `1100 + site_pv`，不把缓存再叠加到基数上；接口验证和线上核验访问也会计入。基数存于 `scripts/community.py` 的 `data-visit-baseline`，不要随着发布递增。该保留值不是从旧服务完整导出的明细。

只有生产域名在 `window.load` 之后用原生 fetch 发起一次 POST；`x-bsz-referer` 固定为主站根地址，所有站内页面汇入同一总数，不发送搜索词、页面参数或额外 Cookie。8 秒超时会通过 AbortController 取消请求及响应读取；离开页面也会取消。已移除旧第三方脚本及 JSONP，不再让统计请求拖住页面加载，也不自动重试计数。

`mmifusion-site-pv-v2` 缓存成功返回的总数、时间与迁移标识，并兼容读取旧 `mmifusion-site-pv-v1`。先显示有效缓存和确认历史基数中的较大值；失败时保持该数值，连接状态仅写入屏幕阅读器可读的隐藏状态区，卡片不显示缓存、历史或更新说明。新结果低于已保存的总数时不覆盖，明确保留旧同步状态；只有新服务追平后才切回实时状态。localStorage 不可用时仍可显示服务结果，重新打开失败时使用历史基数，不伪造本地递增。

统计故障回归：`node scripts/test_visits.cjs`；真实浏览器需核对请求挂起时 `load` 仍完成、超时确实中止、首次离线显示 1,100、旧缓存与较大值保留，以及请求次数为每页一次。服务端重置或更换提供方时须人工核对历史基数，不能直接清空用户缓存。

每张配色卡同时提供整组复制、SVG 和 JSON 下载；下载入口必须覆盖全部色板，构建检查会核对。下方单独展示框架图和绘图脚本，避免重复展示同一组配色。

官方来源旁的「反馈勘误」会将来源链接与标题带入推荐资源表单，只填写输入框，不自动提交。生成草稿后焦点转到预览，手机端同时滚动到预览。

## 检索、收藏与指标结果

`assets/app.js` 统一处理红外与可见光的中英文查询，例如 `IR+VIS`、`VIS/IR` 与 `infrared and visible image fusion`。保留连写的方法名和原始 URL 查询。学术资源检索、配色页和投稿台共享 RGB 十进制通道解析，每个通道取 0 到 255 的整数。

在 `data/portal.json` 的刊会记录中维护 `name`、`fullName` 和 `aliases`。已有解读的刊会通过 `articleVenue` 对应论文阅读的标签。构建时，论文筛选与全站检索共用这些名称，无需改写文章标题。检索索引仍为四列，刊会关键词首行保存一般检索词，后续每行是可精确匹配的全称或别名。

输入框外按 `Ctrl + K` 或 `⌘ K` 可打开快捷检索。全站检索在首次输入关键词时才加载公开目录。站内服务和会议节点在 `scripts/resource_search.py` 生成，调整入口时同步检查锚点。快捷检索与学术资源页共享 `assets/resource-search.js`。跨页链接由 `scripts/test_quick_search.cjs` 检查，覆盖慢速加载、重试、输入法、同页跳转与嵌套的 404 地址。

收藏备份仅包含格式名、版本与稳定文章 ID。合并时按当前站内目录查找标题和链接，未知 ID 不导入，不覆盖本地收藏。更新原文链接时保留旧 ID，避免收藏失联。回归测试见 `scripts/test_reading_list.cjs`。

评估页支持多项指标查找、按分类筛选和公式定位。CSV 导出保留完整结果。改动界面后运行 `scripts/test_metric_comparison.cjs`，并按下文核对数值样本。

## 日程展示与交互回归

日程时间线支持研讨会、工作坊和 Workshop 等同义词。英文关键词仅参与匹配，结果与下载均引用已有的日程节点。

时间线多选用 `meet` 保留会议 ID，用 `node` 保留会议和节点关键词，和页面现有检索、领域及状态过滤共同生效。它不改变下方会议卡片。分享链接不包含提醒偏好。下载筛选后的 ICS 时，只有提供精确时刻且提醒时间仍在未来的截止节点才按选择添加 VALARM。关闭提醒时保留原始事件，事件 UID 不变。ICS 为一次性导出，通知设置以导入的日历应用为准。

首页从已收录的全部日程中按时间选择最近三个未结束节点，每 30 秒及页面重新可见时更新；全部结束后明确显示空状态，不以过期节点填充。会议日历支持「只看未结束节点」、领域/已公布状态筛选、检索组合、URL 保留筛选，截止前 72 小时突出提示。尚有待公布节点的会议保留可见，避免把未公布误判为已结束。所有已公布日程各有稳定锚点，提醒链接可直达对应节点。

`assets/calendar-core.js` 区分精确截止、非截止时刻和纯日期：前两种按 ISO 时刻换算，仅截止节点显示倒计时和截止提醒。纯日期不倒计时，只有在结束日期连 UTC−12 时区也已结束时才移入往期。这个保守边界仅用于界面归档，不生成或暗示官方截止时刻，也不改变 ICS 的全天编码。单元检查：`node scripts/test_calendar.cjs`。

`assets/app.js` 提供全站统一的 `MMIFusionUI.notify`，复制、转发等功能共享提示计时器。提示显示于当前弹窗或页面；弹窗关闭后归还页面，避免后续操作提示藏在已关闭的弹窗内。会议对比弹窗需保留标题关联、滚动锁定、Escape 关闭与焦点返回。

## 构建与发布

页面模板见 `scripts/build.py`、`scripts/portal.py`，样式见 `assets/style.css`、`assets/portal.css`，交互见 `assets/app.js`、`assets/portal.js`。指标的浏览器实现位于 `scripts/metrics_base.js` 与 `assets/metrics-*.js`，构建时合并为 `assets/metrics-core.js`。评估台顶部的代码库卡片和“下载 Python 实现”共用 [MMIF Metrics](https://mmifusion.github.io/Metrics/) 根地址。独立 Python 实现保存在官网仓库之外。

构建输出 `dist/` 供本地预览，同时将生成的 HTML、robots.txt、sitemap.xml 和 `.nojekyll` 同步到仓库根目录，复用根目录的 `assets/` 与 `data/`。请修改源文件后重新构建，不要直接编辑生成页面。

运行 `python3 scripts/check_performance.py` 校验根目录与预览页面是否逐字节相同，并核对脚本、样式、检索目录、字体和计算工作线程引用的内容哈希。折叠的历史日志使用按需字体，展开后才需要读取专用字形。

外部脚本、共用样式和 CSS 中的字体地址均带内容哈希。栏目专用样式在构建时直接写入对应页面。字体由浏览器按页面用字加载。导航和投稿台复用基础字库，模板库使用同一字体的专属补充字库。更新字形时，先运行 `python3 -B scripts/build.py`，再在安装了 `fonttools[woff]` 的环境运行 `python3 -B scripts/build_fonts.py`，最后重新构建。生成文件在 `assets/fonts/`、`assets/font-faces.css` 和 `assets/submission-fonts.css`。日常页面构建仍只依赖 Python 标准库。原字体缓存在忽略的 `outputs/font-sources/` 中，字体许可证随站保留。

GitHub Pages 沿用 `main / (root)` 的分支发布；GitHub 自带发布流程会在推送后部署。`Check website content` 仅做一致性检查，不另行部署，避免两套发布流程相互覆盖。`dist/` 为本地构建产物，不提交到仓库。

检查命令：`python3 scripts/check.py`、`node scripts/test_metrics.cjs`。检查文章标识、微信 URL、文章完整性、所有站内文件/锚点、页面标题层级与外链安全属性，并验证 ICS 的 UTC / 日期编码、资源关联及指标解析样例。

浏览器在 2,073,600 像素、单边 8,192 像素以内计算 FMI-DCT、FMI-WAVELET、QCB、QCV。

如改动指标，请在安装 NumPy 和 Pillow 后运行 `python3 scripts/test_metric_parity.py`，将浏览器结果与独立复算得到的数值样本逐项对照。新增指标时可在本地用 `--update-from` 指定维护者保存的参考实现，只有所有对照通过才会更新样本文件。

TNO 样例的数值按场景、融合方式和计算模式区分。改动图像、模型、计算引擎或 `assets/metric-lab.js` 后，先构建计算引擎，再运行 `python3 scripts/test_metric_parity.py --refresh-samples`，通过对照后重新构建页面。再次运行无参数的核对命令，确认页面使用的数值与当前引擎一致。改动算法或输入时先核实独立参考结果，避免用当前引擎的输出充当参考。

更新内容后在浏览器检查受影响页面，至少查看手机和桌面宽度，验证搜索、分类、分页、收藏、日历下载、时区切换、图片计算与导出、会议期刊对比、投稿预览及外链目的地。

## Git 身份

使用 MMIFusion 身份：

```sh
git config user.name MMIFusion
git config user.email 276543646+MMIFusion@users.noreply.github.com
```

推送前确认 SSH 身份与仓库归属；不要使用其他 GitHub 账号。

## 公众号与交流微信二维码

`assets/qr/wechat-official.png` 和 `assets/qr/wechat-contact.png` 为用户提供的公众号及交流微信原图。公众号原文件实际为 BMP，已无损转为 PNG；微信图片保持原文件。不要重新生成二维码、改变颜色或删除识别白边。

首页与关于页的关注交流区由 `scripts/build.py` 的 `connect_section()` 生成。顶部关注入口、页脚入口及手机菜单可以打开扫码窗口；没有 JavaScript 时链接到关于页的同一区域。

`assets/portal.css` 仅通过显示窗口裁切装饰与空白，原图不变：公众号选取 `(77, 77, 454, 454)`；交流微信选取 `(80, 320, 660, 660)`，格式为左、上、宽、高，均保留完整码和四个模块以上的白边。显示宽高为 208 CSS 像素；更换图片时需按新图重新检查裁切边界及手机端可识别性。

保存 / 点开图片会使用未裁切原图。交流码是添加好友入口，文案为添加 `MMIFusion_` 后咨询入群，不表示扫码自动进入微信群。

公众号二维码中心用 `assets/community.css` 的 `.qr-center-avatar` 覆盖原有图标区域，显示圆形公众号头像；尺寸只覆盖原中心图标，不触碰识别定位块或白边。原 PNG 不改动，保存仍是原图。当前 208 px 页面截图经过识别核对，内容与原码一致。更新后重新测试桌面、手机和弹窗。


## 视觉主题与动效

`assets/experience.css` 定义当前深蓝 / 紫色视觉、完整字号调整与各宽度布局；`assets/experience.js` 处理融合主题切换、论文分类、滚动渐入、阅读进度和动效偏好。`scripts/design.py` 生成原创首屏和专题卡片；不要直接改构建后的 HTML。

正文通常为 16–18 px，论文标题为 18–20 px。手机表单输入保留至少 16 px；日期、来源等辅助信息一般不小于 13 px。少量纯装饰英文 / 概念图注使用更小字号，不用于承载论文标题或正文。避免恢复旧版的 8–12 px 正文样式。

动效默认开启，随系统的减少动态效果偏好实时切换。首屏脚本与共享脚本都忽略旧版单独保存的开关。滚动渐入只在元素进入视口时播放一次；内容不依赖动画完成才显示。保留无脚本浏览与键盘操作。

网页字体来自 Google Fonts 官方仓库的 Noto Sans SC 和 Space Grotesk，OFL 文本与字体一同放在 `assets/fonts/`。字体已按本站文本做 WOFF2 子集，日常构建无需依赖字体工具；新增汉字若未包含会使用系统字体回退。需要刷新字形时，安装 `fonttools[woff]` 并运行 `python scripts/build_fonts.py`，再重新构建网页。原字体缓存在忽略的 `outputs/font-sources/`。

首页数据集图来自原数据资源目录资料，原图保存在 `assets/datasets/`，只作资源预览。论文卡片封面和融合首屏为本站原创概念设计，不是论文模型图或真实融合结果。

所有文章列表共用 `scripts/build.py` 的统计面板和 `assets/article-stats.css`：仅悬停标题文字或键盘聚焦标题时显示“阅读量 → 点赞量 → 推荐 → 收藏”，其中推荐对应原表在看数。鼠标移出文字立即隐藏，标题周围空白、标签和统计面板均不触发悬停；鼠标点击留下的焦点不保持面板展开。仅展示有数据的项目，真实 0 正常显示；日期按每篇来源，星标收藏仍是本机标记。桌面浮层不改变列表行高，Escape 可关闭，手机通过“查看数据”按钮展开。标题始终直接跳转公众号。

配色模板的「论文字体试排」使用 `scripts/type_studio.py`、`assets/font-studio.js` 和 `assets/font-studio.css`，直接入口为 `palettes.html#font-studio`。输入仅用于浏览器内的字卡和白底校样。字卡共用自适应比例，校样使用选定的 CSS 磅值，B、I 为浏览器模拟效果。常见系统字面通过 `local()` 逐项验证，未检测到的选项不可选，绝不将系统字体打包到网站。

试排区提供 41 款站内常规字重样张，含 8 款中文、33 款西文。来源包括 [Google Fonts](https://github.com/google/fonts)、[霞鹜文楷](https://github.com/lxgw/LxgwWenKai/releases/tag/v1.530)、[小赖字体](https://github.com/lxgw/kose-font/releases/tag/v3.126)、[悠哉字体](https://github.com/lxgw/yozai-font/releases/tag/v0.868)、[CTAN 的 Computer Modern Unicode](https://ctan.org/pkg/cm-unicode) 和 [Matplotlib 的 DejaVu 字体](https://github.com/matplotlib/matplotlib/tree/v3.10.7/lib/matplotlib/mpl-data/fonts/ttf)。[霞鹜漫黑](https://github.com/lxgw/LxgwMarkerGothic) 采用 Google Fonts 字库中的版本。Comic Sans MS 只调用可用的本机字体，缺少时以 [Comic Relief](https://github.com/loudifier/Comic-Relief) 自己的名称展示。

`assets/typefaces/sources.json` 记录各原始字体文件的来源和 SHA-256。站内子集采用独立内部名称，保留版权信息。重制时按清单键名建立缓存子目录，放入对应 TTF 或 OTF 及许可文件。CMU 字体从 ZIP 中提取网址片段所指的 OTF，使用包内 `doc/OFL.txt`。DejaVu 两款使用 `LICENSE_DEJAVU`，在缓存目录中保存为 `LICENSE.txt`。其余使用各项目的 `OFL.txt`，Tinos 的许可来自 [上游项目](https://github.com/googlefonts/tinos/blob/main/OFL.txt)。在安装 fonttools[woff] 的环境运行 `python scripts/build_typefaces.py 缓存目录` 再构建网站。中文首包之外的常用字按需分包。日常构建直接使用已入库的 WOFF2。修改试排区域后运行 `scripts/test_palette_studio.cjs` 和 `scripts/test_palette_showcase.cjs`，核对固定、换组、白底校样、复制以及上方图廊。

首页四个精选阅读栏目共用 `scripts/cover_art.py` 与 `assets/reading-covers.css`。封面按文章 ID 保持固定的图形、配色与方法名称；已精选文章使用独立设计，其余条目按稳定 ID 选择主题图形。同一文章在不同栏目使用同一封面。阅读、点赞、转发数据直接取 `article-stats.json`，不计算或模拟新计数，并标明各篇统计日期。电脑悬停或键盘聚焦卡片时展示统计，触屏设备在封面进入可见区域后展示；离屏图形暂停动画，遵循系统减少动态效果设置。仅增加原创装饰图，不修改公众号标题、链接、数据或分类。

## 人气榜、访问统计与趣味互动

`scripts/community.py` 生成首页榜单、状态栏、广告合作与趣味日历；`assets/community.css` / `community.js` 管理样式和交互，`community-core.js` 只包含北京时间日期及确定性的日签规则。

- 榜单数据：`data/article-stats.json`。合并脚本同步更新文章和统计。旧表 J/K/N/O 对应阅读/点赞/在看/转发，新表 I/AC/AB/U 对应阅读次数/点赞/在看/分享次数；不用“阅读人数”替代“阅读次数”。本批合并后，197 篇保留 2026-10-28 快照，112 篇采用 2026-12-17 快照。每条记录带 `snapshotDate`，榜单卡片展示各篇统计日期。缺值不转成 0。按主指标、阅读数降序，再按 ID 升序取前 10。按用户后续要求，论文列表新增公众号收藏数：壹伴表 AA 列有值的 112 篇直接采用原值，其余 197 篇为 `null`，界面略去缺失项；新表的历史停供说明仍保留在原始工作簿中。`favoritesAvailable` 表示有至少一条记录，`favoritesComplete` 表示是否全部覆盖。网站星标按文章 ID 保存在当前浏览器中，转发不回写公众号计数。
- 网站 PV：使用官方不蒜子脚本，仅在 `mmifusion.github.io` 运行；本地预览与隔离测试不计数。通过隐藏返回节点读取真实总值后做数字动画，超时显示 `—` 并提供不可用状态。不能以浏览器 localStorage 或随机数冒充全站访问量。上线验证会产生少量真实访问，旧站访问不能追溯补齐。
- 日期统一使用 `Asia/Shanghai`，每秒更新；跨北京时间午夜刷新今日标识。趣味日签由日期字符串确定，没有接入传统黄历，也不预测录用。改文案可编辑 `community-core.js`，不要改真实会议数据来配合趣味内容。
- 好运数与检查清单仅存本机。好运使用 `mmifusion-luck-v1`，按北京时间每日归零。检查清单按项保存到 `mmifusion-submission-check-v2:`，未单独修改过的项目沿用 `mmifusion-submission-checks-v1` 中的勾选。动效遵循系统减少动态效果设置，键盘和关闭操作应保持可用。
- 验证：`node scripts/test_community.cjs` 检查跨年、午夜与闰年；浏览器检查导航跟随、四榜顺序、收藏同步、分享、日历翻月、好运领取与 QR 扫描。

状态栏使用深色背景与 16–18 px 文本，时钟 / 访问量为 29–35 px；窄屏通过分行保持字号。时钟只对变化的数字播放短动画，完整时间放在 time 的 aria-label 中，不逐秒朗读。状态栏光轨、呼吸光点、好运流光和悬停反馈均遵循系统减少动态效果设置，停用装饰动画时仍更新时钟。

### 投稿目录扩充（2026-11-12）

目录与筛选范围见 [VENUES.md](VENUES.md)。修改 `data/portal.json` 的 `venues`；每项维护 `focus`、分类与 PDF 页码、研究范围、条件性选刊思路、官方入口和资料日期。跨学科收录记入 `ccfListings`，每行包括 `area`、`rank`、`page`、`number`。目录独有条目使用 `catalogOnly` 标明来源。编辑标记 `recommendation` 可取「图像融合重点」或「视觉相关」，其他条目省略。新增侧重时同步 `venueFocusOrder`。不要把“相关方向”写成官方录用承诺，不要将未收录期刊归入 CCF。每页 30 项，搜索/筛选覆盖全部条目，对比跨页保留。新增汉字后重新生成字体子集。

## 性能维护

`assets/navigation-prefetch.json` 中的站内预取规则用于导航栏、页脚和非首页的站标。支持该能力的浏览器可在用户准备跳转时获取目标 HTML。触屏使用保守模式，启用节省流量时不注册规则。保留原生链接和前进、后退行为。

论文阅读、期刊推荐和配色模板使用 `assets/reader-actions.js` 中的 `focusPageStart` 统一翻页定位。这个文件与 `app.js` 一起构建到 `site.js`，正常访问不会单独下载。配色页若未收到共享脚本，会使用同一份带版本号的 `reader-actions.js` 恢复检索和复制。如两份脚本都无法加载，保留静态色卡和下载链接。修改后运行 `node scripts/test_document_links.cjs` 和 `node scripts/test_site_policy.cjs`。

站内锚点通过根元素的 `scroll-padding-top` 为两排置顶导航留出一次空间。普通卡片和段落只需按排版增加少量间距。

滚动进度仅更新进度条元素自己的 CSS 变量，不要写到 `html` / `body`，否则会使所有后代样式随滚动重算。日期文字只在北京时间日期变化时更新；时钟与原装饰动画保留。

`app.js` 从服务器生成的文章行读取标题、日期、分类，以及完整的 `data-article-topics` / `data-article-venue` 元数据，不再额外请求 `articles.json` 才启用检索。文章和配色分页仅挂载当前页，数据目录只挂载已显示条目；所有原始节点保存在内存索引中用于跨页筛选和深链接。配色详情和数据档案在需要显示时再挂载。禁用 JavaScript 时仍保留完整原始目录和可展开详情。复制按钮使用事件委托，按需挂载的颜色详情也可复制。

`python3 scripts/optimize_images.py`（需要 Pillow）生成轻量 WebP 预览及 `data/image-previews.json`。广告合作页的联盟头像和推荐公众号头像分别按最长边 360 和 288 像素生成预览，仅在文件变小时使用。预览名包含输出内容哈希，所有数据原图、头像、二维码和原图下载路径保持原样。新增图片后运行一次该脚本并检查预览，常规构建不重写原图。二维码接近视口或打开扫码窗口时才请求。

字体试排区靠近视口后等待滚动停稳，连续浏览时最多延后 900 毫秒开始准备。直接访问 `#font-studio` 时立即准备。只把字卡用到的本机字体加入文档。修改这部分时运行 `node scripts/test_palette_studio.cjs`，检查本机字体不可用、网络超时、重试以及横竖屏切换。

`scripts/performance.py` 按原顺序把公共样式和脚本合为 `assets/site.css` 与 `assets/site.js`。首页布局、融合示意图、文章封面和人气榜分别维护在 `home-layout.css`、`fusion-scene.css`、`reading-covers.css`、`ranking.css`，合并为 `home-reading.css`。栏目专用样式放在对应页面的样式文件中，论文列表与统计共用 `article-stats.css`，会议与期刊共用 `research.css`，团队和成员共用 `people.css`。投稿台使用专属的 `submission-workspace.css`、`submission-workspace.js`，数据资源使用 `dataset-reader.js`。请编辑 `PAGE_BUNDLES` 中列出的源文件，再运行常规构建。共用的 `site.css` 保留为全站缓存文件。`scripts/performance.py` 把模板中其余的样式链接展开为 `style[data-page-style]`，保留媒体条件，字体路径转换为相对页面的地址。`scripts/check_performance.py` 检查每组文件的内容、顺序、页面归属和重复加载。

默认进入评估页时，`assets/metric-preload.js` 在页面解析期间准备两张农场输入图。带查询参数、直接定位公式、后台打开或启用节省流量时跳过。使用与评估台相同的样例版本和路径，防止重复下载。用 `node scripts/test_metric_navigation.cjs` 验证请求次数和延迟加载。

滚动进入卡片的动画提前 24 像素启动，跳到已进入视口的内容时保留完整不透明度。运行 `node scripts/test_reader_state.cjs` 验证快速直达、正常进入和减少动态效果三种状态。

## 页面安全与投稿边界

所有发布页在首个脚本之前设置内容安全策略。允许执行的内联脚本来自仓库中的固定源码，构建时计算 SHA-256。页面不使用内联事件处理器。投稿台允许读取作者选择的 HTTPS 外链图片，普通页面仅允许本站网络请求和访问量接口。GitHub Pages 主站使用 HTML 元标签实施此策略，它不能代替托管方的 HTTP 响应头。导出的独立 HTML 文稿另行禁止脚本、表单提交和嵌入页面。

变更这些边界时可运行 `python3 -B scripts/test_public_destinations.py` 和 `node scripts/test_site_policy.cjs`。后者需要 Playwright 和 Chromium，除了校验生成的策略，也会打开全部页面、加载公式并测试脚本下载失败时的备用显示。投稿包与本机助手的文件额度、微信图片来源和数据处理见 [投稿台说明](SUBMISSIONS.md)。
