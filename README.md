# 办公预览

在 Orca 桌面端的编辑器标签里只读打开两类文件：办公文档，以及 draw.io 图。

非金山官方，也不是 draw.io 官方插件。不安装 WPS、LibreOffice 或 draw.io。文件只留在这个标签页里，插件没有网络，也不会把文件交给系统里的其他程序。

需要 Orca 1.4.248 或更新的桌面版。浏览器里的 Orca 会提示这个编辑器需要桌面端。

源码：https://github.com/klzdy123/orca-office-preview

## 文档

视图切换里叫「文档」。打开 WPS 自有格式，以及微软三件套：

- Word：`.doc`、`.docm`。`.docx` 留给 Orca 已安装的 Word 预览
- Excel：`.xls`、`.xlsx`、`.xlsm`
- PowerPoint：`.ppt`、`.pptx`、`.pptm`
- WPS：`.wps`、`.wpt`、`.et`、`.ett`、`.dps`、`.dpt`

后缀只当提示。预览先看文件内部：

- OLE 复合文档里有 `WordDocument`、`Workbook` 或 `PowerPoint Document` 时，按 Word 97–2003、Excel 97–2003、PowerPoint 97–2003 排版。WPS 2005 之后的多数 `.wps`、`.et`、`.dps` 就是这种结构。
- ZIP 包里有 `word/document.xml`、`xl/workbook.xml` 或 `ppt/presentation.xml` 时，按对应的 Office Open XML 排版。
- `.doc`、`.xls`、`.ppt` 走对应的二进制预览。`.xlsx`、`.pptx`、`.docm` 等走 Office Open XML，宏不执行。`.docx` 和 `.pdf` 不在这里，Orca 已经有默认视图。

排版使用内置的 `@p10node/office-engine` 0.24.0，只读，不执行宏，不提供另存和下载。

## 脑图

视图切换里叫「脑图」。打开 `.xmind`（XMind Zen 的 content.json，或旧版 content.xml）和 FreeMind / Freeplane 的 `.mm`。画出主题和分支。主题里的图片、标签和样式不还原。

## 绘图

视图切换里叫「绘图」。打开 `.drawio`，用 draw.io 自带的只读查看器画出整张图，包括形状和嵌在图里的图片。图里引用的外部图标地址在这个沙箱里打不开。

下面这些不会被画成一份“已经完整打开”的文档：

- 加密文件
- 微软 Works 的 `.wps`（和金山同名，结构不同）
- 认不出文字、表格或演示结构的金山私有包
- 宏、以及渲染器自己排不出来的对象。排版失败时标签页会写明原因，不会用空白页代替正文

版式跟 WPS 自己打开同一文件不会逐像素相同。字体如果这台机器没有，换行和分页会差一截。

## 本地加载

```bash
orca plugin validate .
orca plugin test .
orca plugin dev load . --approve
```

`dev load` 打印的批准指纹需要按 Orca 的提示确认。加载后打开一个 `.wps`、`.et`、`.dps` 或 `.drawio`。要看原始内容，把标签页切回源码。文档视图叫「文档」，绘图视图叫「绘图」。

## 许可

插件自己的代码是 MITNC-1.1（`LicenseRef-MITNC-1.1`）。NC 指 No Capture，不是禁止商用。`vendor/office-engine.embed.js` 仍是 MIT，`vendor/drawio-viewer.js` 仍是 Apache-2.0，两份都未改字节。
