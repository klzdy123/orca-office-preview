# ROADMAP

## 当前状态

插件对外名称是「办公预览」。只补 Orca 自己不会默认打开的类型：WPS 六种后缀、`.doc` `.docm`、Excel、PowerPoint、`.drawio`、`.xmind`、`.mm`。`.pdf` 和 `.docx` 已交出。只读，不写回文件。

## 下一步

- 用真实 `.wps` `.et` `.dps` 核对正文、表格和幻灯片是否缺页
- 确认桌面端隔离 frame 能载入 `vendor/office-engine.embed.js`

## 最近完成

- 2026-12-30 11:55 建立 `wps-preview`：六种后缀、只读、不依赖本机办公软件。验证只有格式路由单测，没有真实文档渲染

## 最近验证

- 2026-12-30 16:57 自有代码改为 MITNC-1.1，版本 0.1.1。内置 office-engine 和 draw.io 查看器许可不动。`v0.1.0` 标签仍是 MIT
- 2026-12-30 16:49 按「Orca 已有默认就移除」删掉 PDF 预览和 `.docx`。清单里不再注册这两类。`orca plugin check`、8 个路由测试、`dev reload` 通过。没有再打开真实文件核对画面
- 2026-12-30 16:40 加上 `.xmind`、`.mm` 和 `.pdf`。样例脑图画了「支付流程 / 小程序支付 / 码牌扫码 / 返回结果」。样例 PDF 在 Orca 里截了图。随后 PDF 已移除
- 2026-12-30 16:10 文档视图加上 Word、Excel、PowerPoint 的 `.doc` `.docx` `.xls` `.xlsx` `.ppt` `.pptx` 及含宏后缀。路由测试通过，插件已重新加载。没有逐个打开真实的 docx、xlsx、pptx
- 2026-12-30 15:50 `.drawio` 单独作为文本预览。`上线和线下支付流程.drawio` 在 Orca 里画出了「小程序支付」和「码牌扫码支付」两段流程图
