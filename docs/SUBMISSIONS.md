# 公众号投稿台

投稿台在 GitHub Pages 上运行。读者的稿件和添加的图片保存在当前浏览器，可下载 ZIP 并通过编辑微信 MMIFusion_ 私下投递。其他浏览器、设备及编辑均可在「打开稿件」中重新导入。站内「推荐资源」继续用于提交公开的资源线索。

## 作者与编辑的操作

1. 在左栏输入 Markdown，或选择「公众号 HTML」后粘贴源码、复制的富文本。设置文章标题、署名与样式，在右栏检查标题、图表和公式。可直接添加 PNG、JPEG、WebP 或 GIF。
2. 点击「复制到公众号」，在微信图文编辑器正文区粘贴。默认复制正文，标题和署名可单独填入微信对应栏位。在「复制范围」也可选择「含标题与署名」。编辑器能读取 HTML 与纯文本剪贴板。浏览器限制自动复制时，页面提供手动选择后的复制方式。请在微信预览里检查图片和公式。
3. ZIP 适合交稿。包内有作者原稿、排版 HTML、Markdown、上传原图、已生成的公式 PNG 和清单。可读取的远程配图也会归档。遇到外部网站禁止读取原图时，导出会列出相应图片，作者可添加本地原图补齐。
4. 「保存 PDF」使用浏览器的打印排版，选择“另存为 PDF”即可得到可分页的稿件。标题、署名和正文进入打印版，工具栏不进入正文。

## 微信图片与草稿接口

站内预览、复制和微信后台最终保存是三个环节。预览使用统一排版，复制写入内联样式，公式转为可携带的图像。微信后台仍会处理粘贴的样式及图片。已有微信图文图片地址时，可在图片或公式的素材行关联地址。未经微信入库的图片若在粘贴后缺失，可以复制单图、从包内补图，或使用编辑助手生成带微信图片地址的复制稿。

微信的新增草稿接口要求正文图片来自其指定的上传接口，过滤正文里的外部图链。正文图片接口接受 JPEG、PNG，并对文件大小有限制。接口规则和手工粘贴的编辑器行为需分别验证。[新增草稿](https://developers.weixin.qq.com/doc/subscription/api/draftbox/draftmanage/api_draft_add.html) · [上传正文图片](https://developers.weixin.qq.com/doc/subscription/api/material/permanent/api_uploadimage.html) · [新增永久素材](https://developers.weixin.qq.com/doc/subscription/api/material/permanent/api_addmaterial.html)

在投稿页的微信草稿箱区域可下载本机编辑助手。助手使用公众号自己的 API 权限和出口 IP，通过本机页面接收稿件。密钥只在助手所在机器配置，不进入主站、ZIP 或前端脚本。编辑核对文章和封面后可以创建微信草稿。此操作没有群发步骤。微信账号的授权、IP 白名单或接口配额异常时，以助手返回的信息为准。

## 维护与验证

静态界面位于 scripts/submission.py，交互、草稿、排版、导出各自在 assets/submission*.js 中。本地托管的 Markdown、MathJax 和 JSZip 随相应许可提供。重新构建使用 scripts/build.py。普通页面只链接投稿入口，排版库在投稿页使用，公式和 ZIP 的组件按需加载。

在本机或 CI 运行 scripts/test_submission_zip.cjs、scripts/test_submission_browser.cjs 与 scripts/test_wechat_draft_assistant.py。后者以模拟微信响应验证接口请求、内容替换和失败处理。真实公众号的草稿回执必须由已授权账号获取。
