# Token Counter

在 Codex 中查看当前聊天每一轮的 Token 用量，以及本机所有聊天的今日统计、历史累计和用量趋势。

## 下载与安装

在 [v2.0 发布页](https://github.com/CriteL/Token-Counter/releases/tag/v2.0) 下载对应的 ZIP，并将整个压缩包解压到准备长期保留的目录。

| 平台 | 安装包 | 支持状态 |
| --- | --- | --- |
| macOS | `Token-Counter-v2.0-macOS.zip` | 桌面插件，已在 macOS 验证 |
| Windows | `Token-Counter-v2.0-Windows.zip` | 原生安装包，桌面界面待实机验证 |
| Android | [只读网页接入](docs/android.md) | 通过桌面主机查看，手机实机待验证 |

### macOS

安装支持插件的 ChatGPT 桌面版，在解压目录中打开终端并运行以下命令。安装器会使用终端里的 Codex CLI，或使用安装在「应用程序」里的 ChatGPT 随附的 CLI。

```sh
sh ./install.sh
```

### Windows

安装支持插件的 ChatGPT 桌面版、[Codex CLI](https://learn.chatgpt.com/docs/cli) 和 [Node.js 24 LTS](https://nodejs.org/en/download)。重新打开 PowerShell，进入解压目录，运行：

```powershell
node --version
codex --version
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\install.ps1
```

如果 PowerShell 提示该下载脚本来自远程，先按[校验指南](docs/development.md#校验安装包)检查 ZIP，再运行 `Unblock-File -LiteralPath .\install.ps1` 并重试。Windows 版使用原生 Node.js。

### 打开插件

安装后重启 Codex。

- **总览** 从左侧栏打开 **Token 用量**。如果左栏没有显示，在左栏的自定义菜单里固定该入口。
- **单轮用量** 在聊天右侧打开侧栏，从 **＋** 菜单选择 **对话用量**。若面板未绑定当前聊天，可选近期聊天或粘贴聊天链接。
- **用量趋势** 从总览打开 **用量趋势**，切换近 7 天或 30 天，按模型筛选。选中日期后可进入聊天并展开单轮明细。
- **外观** 在总览打开 **外观**，切换语言、主题、磨砂卡片和自定义颜色。更改即时生效并保存到本机。

## 数据范围

插件从当前设备的 Codex 日志和会话索引读取用量。输入包含缓存，输出包含推理。今日总量和趋势按日志发生日期统计，历史累计同时计入索引保存的会话总量。数字反映日志中记录的 Token，可用于查看用量变化。

桌面插件和本地预览在本机处理数据。启用 Android 网页接入后，已授权的设备可以读取统计、聊天标题和 ID，聊天正文及原始日志保留在主机上。

## 文档

- [使用、数据口径与故障排查](docs/usage.md)
- [Android 只读接入](docs/android.md)
- [源码、测试与打包](docs/development.md)
- [更新日志](CHANGELOG.md)

## 特别鸣谢

感谢@Shadows204的提及，同时为其优秀的工作表示欣慰与十足的感谢！
