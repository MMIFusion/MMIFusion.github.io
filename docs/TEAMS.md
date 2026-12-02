# 融合团队目录维护说明

初版根据主编提供的 27 组资料，整理为 34 张个人卡片。前四位固定为马佳义、刘日升、吴小俊、刘羽。后续编排参考图像融合代表方法、公共评测基准与持续的研究工作。新增成员由主编逐一核对。

## 来源与编辑规则

原始压缩包名称和 SHA-256 记录在 `data/portal.json` 的 `teamCollection`。原资料保留在用户本地，网站只收录简短研究介绍、成员线索和公开学术入口，不转载长篇履历或原始照片。学校、研究组与研究者个人主页用于交叉核对。

- 每条 `members` 仅有一人，与 `name`、`lead` 一致。个人主页、Google Scholar、简介必须对应本人，不能沿用原分组中其他学者的资料。
- 任职机构与既有研究团队分别表述；不将旧团队的所有成员随导师迁移到新机构。
- 不收录易过期的论文数、引用数、H 指数、行政职务或未经核实的招生名额。
- `verification` 为 `official`（主要信息经学校/本人页核对）、`conference`（会议官方介绍）、`publication`（公开论文与作者项目）或 `archive`（按所供资料整理，主页访问待核）。页面展示相应状态。
- 新增或重新核对的团队单独记入 `verifiedAt`；初版条目使用 `teamCollection.updatedAt`。招生卡片另记自己的核对日期，报考咨询仅表示有校方导师资格与联系渠道。
- `sourceLabel` 区分教师主页、团队入口与会议简介；`links` 保存补充学术入口。
- `cities` 支持多地区筛选；未知地区明确显示，不猜测。
- `aliases` 兼容原资料中的错字或旧机构搜索，页面显示规范姓名与核实后的机构。
- 保留已有 `jiayi-ma`、`vlog` 锚点及 `vlog-open` 招生关联，复制链接直达条目。
- 图像融合代表作与基准优先展示，如李树涛的引导滤波融合、李辉的 DenseFuse、刘晋源的 TarDAL 和张星辰的 VIFB。相关卡片附原论文或作者项目。读者仍可按地区和院校筛选。

## 本轮关键校正

- 杨杨改为杨扬，徐函改为徐涵，均依学校主页；西北工业大学的徐爽写法保持不变。
- 赵子祥当前机构按个人主页列 ETH Zürich，西安交通大学作为博士培养单位写入展开说明。
- 朱鹏飞以东南大学展示个人机构，VISDRONE 实验室多单位共建信息独立说明。
- 王海鹏按 2026 IEEE ICUS 官方简介显示海军研究院；原资料的海军航空大学在备注中保留，地区待核。
- 何友为清华电子系双聘教授，并有深圳海洋工程研究院介绍；北京和深圳均可筛选。
- 李树涛任职机构与既有湖南大学团队分开呈现。
- 初版未能核验李小松的个人教师页。2026-12-02 改用佛山大学硕导名录，学校在光学工程和光电信息工程下均列有其姓名，实际招生联系渠道见研究生招生网。黎熹来独立以 UP-Fusion 作者仓库与公开论文建卡，机构依论文署名，不添加未经核实的职称。注意不能使用另一位同音学者“李曦来”的主页。
- 李辉与徐天阳均使用各自个人主页及各自 Google Scholar，不复用吴小俊的链接。李辉本人主页所链接的旧学校页面已失效，不加入目录。

## 社区成员与署名

`data/site.json` 的 `members` 控制“关于我们”的有序展示。`status` 为 `active` 或 `departed`；汐萌、囗〇保留当前状态，不显示额外说明，木木彡、蓝白红灰色展示“已退出”和“感谢参与”。此状态仅用于展示。

全站页脚（包括数据资源页）统一只使用公众号署名。数据资源正文原有整理寄语和来源说明保留。所有页面通过 `scripts/build.py` 的统一 footer 规则生成。

## 目录与核对入口

补充核对链接保存在 `data/portal.json` 的各条 `links` 字段中。七组原名单占位已按公开来源补充简介。

| 学者 | 机构 | 主入口 | 核对状态 |
|---|---|---|---|
| 马佳义 | 武汉大学 | [Source](https://jiayi-ma.github.io/index.html) | official |
| 刘日升 | 大连理工大学 | [Source](https://rsliu.tech/) | official |
| 吴小俊 | 江南大学 | [Source](https://kjc.jiangnan.edu.cn/jgsz/wxj1.htm) | official |
| 刘羽 | 合肥工业大学 | [Source](https://yuliu316316.github.io/) | official |
| 李树涛 | 长安大学 | [Source](https://www.chd.edu.cn/info/1059/1048.htm) | official |
| 李辉 | 江南大学 | [Source](https://hli1221.github.io/) | official |
| 刘晋源 | 大连理工大学 | [Source](https://faculty.dlut.edu.cn/liujinyuan1/zh_CN/index.htm) | official |
| 张星辰 | 英国埃克塞特大学 | [Source](https://xingchenzhang.github.io/) | official |
| 赵子祥 | ETH Zürich | [Source](https://zhaozixiang1228.github.io/) | official |
| 徐涵 | 东南大学 | [Source](https://automation.seu.edu.cn/xh/) | official |
| 唐霖峰 | 武汉大学 | [Source](https://linfeng-tang.github.io/zh/) | official |
| 李华锋 | 昆明理工大学 | [Source](https://lhf12278.github.io/) | official |
| 邓良剑 | 电子科技大学 | [Source](https://yjsjy.uestc.edu.cn/gmis/jcsjgl/dsfc/dsgrjj/20071?yxsh=11) | official |
| 徐爽 | 西北工业大学 | [Source](https://shuangxu96.github.io/) | official |
| 赵文达 | 大连理工大学 | [Source](https://faculty.dlut.edu.cn/wdzhao/zh_CN/index.htm) | official |
| 曹兵 | 天津大学 | [Source](https://bcaosudo.github.io/) | official |
| 王泽宇 | 大连民族大学 | [Source](https://new.dlnu.edu.cn/comd/info/1235/1046.htm) | official |
| 张亚飞 | 昆明理工大学 | [Source](https://xzy.kmust.edu.cn/info/1127/3838.htm) | official |
| 李杏峰 | 西南科技大学 | [Source](https://lee-xingfeng.github.io/) | official |
| 姜智颖 | 大连海事大学 | [Source](https://ist.dlmu.edu.cn/info/1287/6828.htm) | official |
| 祝闯 | 北京邮电大学 | [Source](https://github.com/bupt-ai-cz) | official |
| 钱文华 | 云南大学 | [Source](https://www.ise.ynu.edu.cn/faculty/152/) | official |
| 黎熹来 | 佛山大学 | [Source](https://github.com/ixilai/UP-Fusion) | publication |
| 李小松 | 佛山大学 | [学校硕导名录](https://www.fosu.edu.cn/master) | official |
| 何友 | 清华大学 | [Source](https://ioe.sigs.tsinghua.edu.cn/2022/0328/c4348a31571/page.psp) | official |
| 卢湖川 | 大连理工大学 | [Source](https://faculty.dlut.edu.cn/Huchuan_Lu/zh_CN/index.htm) | official |
| 胡清华 | 天津大学 | [Source](https://cic.tju.edu.cn/faculty/huqinghua/index.html) | official |
| 江俊君 | 哈尔滨工业大学 | [Source](https://homepage.hit.edu.cn/jiangjunjun) | official |
| 徐迈 | 北京航空航天大学 | [Source](https://shi.buaa.edu.cn/MaiXu/zh_CN/) | official |
| 朱鹏飞 | 东南大学 | [Source](https://aiskyeye.com/) | official |
| 徐天阳 | 江南大学 | [Source](https://xu-tianyang.github.io/) | official |
| 杨扬 | 云南师范大学 | [Source](https://cic.ynnu.edu.cn/info/1056/1078.htm) | official |
| 岳裕丰 | 北京理工大学 | [Source](https://yfyue-bit.github.io/) | official |
| 王海鹏 | 海军研究院 | [Source](https://icus.c2.org.cn/uploads/admin/202604213007/69e6e23002bad.pdf) | conference |
