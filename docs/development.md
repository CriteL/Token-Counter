# 开发与发布

## 源码结构

| 路径 | 内容 |
| --- | --- |
| `plugins/codex-token-usage/` | 插件清单、统计读取、MCP 服务、界面、主题和翻译 |
| `.agents/plugins/marketplace.json` | Codex 本地插件市场清单 |
| `install.sh`、`install.ps1` | macOS、Windows 安装器 |
| `preview.mjs` | 本地预览与手机只读入口 |
| `scripts/` | 双平台打包与 Windows 启动清单 |
| `tests/` | 合成数据、统计、界面入口和访问限制测试 |

## 测试与预览

使用 Node.js 24 或更新版本运行。项目使用 Node.js 内置模块。

```sh
node --test
node preview.mjs
```

浏览器预览打印本地访问地址。页面路径包括 `/overview`、`/trends`、`/conversation`、`/appearance`，预览中的外观改动只用于当前页面。使用 `--codex-dir <路径>` 可以读取单独的数据目录。

## 源码安装与打包

macOS 可从源码运行 `sh ./install.sh`。Windows 源码安装先运行 `node scripts/package-release.mjs --platform Windows`，再解压生成的 ZIP 并运行其中的 `install.ps1`。

```sh
node scripts/package-release.mjs
```

脚本默认打包 macOS 和 Windows，可传入 `--platform macOS` 或 `--platform Windows` 单独构建。macOS 需要 `zip` 和 `unzip`，Windows 使用系统的 `tar.exe`。版本来自插件清单，生成的 ZIP 和校验文件保存在 `dist/`。发布 macOS 安装包时在 macOS 上构建以保留文件权限。

### 校验安装包

macOS 在下载目录中运行：

```sh
shasum -a 256 -c Token-Counter-v2.0-macOS.zip.sha256
```

Windows 在下载目录中运行：

```powershell
$expected = (Get-Content .\Token-Counter-v2.0-Windows.zip.sha256).Split(' ')[0]
(Get-FileHash .\Token-Counter-v2.0-Windows.zip -Algorithm SHA256).Hash -eq $expected
```

Windows 返回 `True` 即校验通过。
