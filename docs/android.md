# Android 只读接入

通过 Android 浏览器查看一台桌面主机的用量。支持今日用量、模型、7／30 天趋势以及从日期到聊天和单轮的明细。主机需要保持开机联网。手机与主机的时区不同时，页面按主机时区统计。

## 连接

1. 在电脑与 Android 手机上安装 [Tailscale](https://tailscale.com/download)，将两台设备加入同一个私有网络。以下步骤用手机的 Tailscale 登录名做访问校验。
2. 在电脑上用 Node.js 24 或更新版本进入解压目录，运行命令。把 `you@example.com` 换成手机上显示的 Tailscale 登录名。

   ```sh
   node preview.mjs --mobile-user you@example.com --port 8787
   ```

3. 保持上一个窗口运行。另开一个终端，使用 [Tailscale Serve](https://tailscale.com/docs/features/tailscale-serve)：

   ```sh
   tailscale serve 8787
   ```

   Windows 请在管理员 PowerShell 中运行 Serve。如果 CLI 提示启用 HTTPS，按提示启用后重试。
4. 在 Android 上保持 Tailscale 处于连接状态，用浏览器打开 Serve 打印的 `https://…ts.net` 地址。停止访问时，在两个终端分别按 `Ctrl+C`。

网页进程只监听主机回环地址。Serve 通过 HTTPS 提供网页，根据配置的单个登录名放行。页面传输用量统计、聊天标题和 ID。聊天正文、原始日志及归档文件保留在主机上。

如果返回 403，检查手机的登录名是否与 `--mobile-user` 一致，并通过 Serve 的 HTTPS 地址访问。带设备标签的客户端可能没有身份头。若端口已被占用，在两个命令中改用同一个空闲端口。

ChatGPT 的 [Codex 远程连接](https://learn.chatgpt.com/docs/remote-connections) 也能连接 macOS 或 Windows 主机。本插件的手机原生入口待验证。
