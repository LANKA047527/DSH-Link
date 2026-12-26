# DSH Link

在 DeepSeek Harness（DSH）的右侧栏查看和控制一台通过 USB 连接的 Android 手机。项目包含 Android 应用和 DSH 桌面插件，使用 Android 系统录屏授权和 ADB，无需 Root。

## 能做什么

- **投屏**　手机用 MediaProjection 捕获屏幕并编码为 H.264，插件通过 ADB 转发接收视频。编码目标为 720 × 1280、30 FPS，实际尺寸和帧率随设备及画面变化。
- **控制**　配对后可选择开启 ADB 控制，支持点击、长按、拖动、滚轮、返回、主页、最近任务和音量键。
- **切换侧栏**　连接由插件持有。隐藏或关闭面板后仍会接收视频，并保留最新一帧、上次分享的文字和 ADB 开关状态。
- **分享文字**　从手机分享纯文本到 DSH Link，核对后手动确认发送。接收内容显示在插件内，不会自动提交到对话。
- **截图模式**　缺少兼容解码器时可切换为 ADB 截图。此模式可能唤醒手机，不提供视频模式的控制工具。

## 快速开始

1. 准备 Windows x64、Node.js 18 或更新版本、DSH 桌面端、Android SDK Platform Tools 和 Android 8.0 或更新版本的手机。
2. 构建手机应用并安装 APK。通过 USB 连接一台手机，在手机上允许这台电脑调试。可运行 `adb devices` 确认连接状态为 `device`。
3. 按[桌面插件说明](desktop/README.md)安装或更新插件，启动 DSH。
4. 在手机上点击「开始共享」，确认系统录屏授权。在 DSH 的「手机屏幕」输入手机当前显示的 8 位配对码，点击「连接」。
5. 如需操作手机，点击「开启 ADB 控制」。如触控方向不正确，请固定方向后重新开始共享。

**结束共享**　点击「断开 USB」可结束电脑端连接，手机仍可能等待配对。请在手机应用或常驻通知中停止共享。退出 DSH、切换截图模式或断开 USB 后需要重新配对。

## 构建与安装

| 方式 | 前提与操作 |
| --- | --- |
| Gradle | JDK 17、Gradle 8.9、Android SDK 35。项目根目录运行 `gradle :app:assembleDebug`，输出位于 `app/build/outputs/apk/debug/`。 |
| Windows 自动准备 | 运行 `build.cmd`。按需下载构建工具并缓存到用户目录下的 `.dsh-link-build`，需要网络。请自行查看 SDK 许可提示。 |
| Windows 离线构建 | 设置 `JAVA_HOME` 和 `ANDROID_HOME`，准备 JDK 17、Android SDK 36、Build Tools 36.0.0 和标准 Android 调试密钥。运行 `build-offline.cmd`。 |

两种 Windows 脚本在根目录生成 `DSH-Link-debug.apk`。运行 `install-apk.cmd`，核对设备和文件，再确认安装。调试包只用于测试。项目不含签名密钥、ADB 可执行文件或预编译 APK。

## 测试

在项目根目录执行以下命令。最后一项需要支持 lavfi 和 libx264 的 FFmpeg，可在命令末尾指定其完整路径。

```powershell
node tests/link.cjs
node tests/controls.cjs
node tests/latency.cjs
node tests/video.cjs
```

测试覆盖分包、配对、控制指令、解码积压、切换侧栏和合成视频。侧栏切换使用模拟测试。面板的电脑端耗时不含手机采集编码、USB 传输和显示器刷新时间。各机型的低延迟表现、长期后台运行和横竖屏变化仍需实机验证。

## 隐私与限制

屏幕共享会展示通知、草稿等可见内容。请只在可信电脑上授权 USB 调试，避免共享敏感页面。截图模式直接使用已有的 ADB 授权，不经过视频配对。手机端不申请互联网权限，不自动读取聊天记录。受保护画面可能显示黑屏。ADB 触控依赖系统返回的默认显示器尺寸，部分设备可能不支持。
