# 办公预览 项目规范

## 项目定位与核心功能

Orca 桌面端的只读预览插件，同一插件里打开办公文档和 draw.io 图。无构建步骤，解析在编辑器 frame 里完成。

- 文档：WPS 自有格式，以及 Orca 没有默认预览的 `.doc` `.docm` `.xls` `.xlsx` `.xlsm` `.ppt` `.pptx` `.pptm`。不接 `.docx` 和 `.pdf`
- 绘图：`.drawio`
- 脑图：`.xmind` `.mm`
- 不调用本机 WPS、LibreOffice 或 draw.io，不写回文件

## 核心目录结构

```text
orca插件/
├── editor/          # 入口、格式识别和测试
├── vendor/          # office-engine 浏览器构建和许可，不要改字节
└── orca-plugin.json # 插件清单，Orca 按它加载
```

## 文档入口

- 用法和能力边界：`README.md`
- 进度：`ROADMAP.md`

## 约定与注意事项

- 工具与风格：TypeScript 由 Orca 直接加载，不引入打包步骤。`vendor/office-engine.embed.js` 是上游构建，升级时整文件替换并改 `vendor/SOURCE.txt` 里的版本
- 标杆与禁区：格式路由只在 `editor/sniff.ts`。预览失败必须停在说明文字，不要用空文档冒充打开成功
- 常见雷区：`.wps` 也可能是微软 Works。加密流和认不出的容器走失败说明

## 项目红线

- 不执行宏，不把文档发到网络，不要求用户安装办公软件
- 不把插件写成金山官方产品

## 常用命令与验证

安装与开发启动：

```bash
orca plugin dev load . --approve
```

日常局部改动（定向快验）：

```bash
orca plugin test .
orca plugin validate .
```

跨模块核心改动或发布前（全量校验）：

```bash
orca plugin check .
```
