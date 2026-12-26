# 手机屏幕插件

插件标识为 `@local/dsh-phone-screen`。需要 DSH 桌面端及 Android Platform Tools。手机端和桌面端分别编号。

## 配置 ADB

启动 DSH 前设置环境变量 `DSH_PHONE_SCREEN_ADB` 指向 adb.exe 完整路径，或设置 `ANDROID_HOME` 或 `ANDROID_SDK_ROOT`。插件也会检查用户目录下的默认 SDK 路径、自动构建工具缓存和 PATH。建议只连接一台已授权设备。

## 安装或更新

- 首次安装时，在 desktop 目录运行 `npm pack --ignore-scripts` 生成插件包。在支持本地安装的 DSH 版本中加载该包并启用「手机屏幕」。具体入口取决于桌面端版本。
- 若已安装兼容的旧版插件，完全退出 DSH 后，从源码目录运行 `install.cmd`。该脚本只替换已知版本的 client.js 和 index.js，并保存首次备份。若版本不符，请保留原文件并检查差异。
- 回退时退出 DSH，运行 `restore.cmd`。仅适用于已有升级备份的安装。

## 使用

手机开启共享，电脑输入配对码。配对后按需开启 ADB 控制。单击点按，按住至少半秒后松开长按，拖动后松开执行滑动。滚轮在指针所在列滑动。

隐藏面板或切换标签时仍会继续共享。请在手机上结束共享。退出 DSH 或使用「断开 USB」后，重新连接需输入新配对码。
