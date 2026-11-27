# 语隅 iPhone 工程

这是使用 Capacitor 8 官方 iOS 模板与 Swift Package Manager 的 Xcode 工程，最低系统版本为 iOS 16。双语词典、俚语词库、双语例句和常见搭配从安装包内读取。查词无需 API 密钥。英文和普通话由 iPhone 原生语音引擎播放。

## 在 Mac 上打开

1. 在 macOS 上用 Xcode 26 或更新版本打开 `ios/App/App.xcodeproj`，等待 SwiftPM 下载 Capacitor 8.0.0。
2. 选择 **App** 方案。可先在 iPhone 模拟器运行。安装到真机或归档时，在 **Signing & Capabilities** 选择你的开发者团队，并把预览用的 `local.yuyi.preview` 换成你在 App Store Connect 登记的 Bundle ID。
3. 真机验证英文、普通话播放和静音开关表现，并用飞行模式验证本地查词。App Store 提交需要签名归档以及 App Store Connect 中的审核资料。

导出的工程包含 `ios/App/App/public/` 的网页资源，首次在 Xcode 打开时无需重新生成这些文件。工程预览在 Windows 上完成了静态验证，Swift 编译和实机运行要在 macOS 环境验证。

## GitHub Actions

推送到 `main` 时，iPhone simulator 工作流会在 macOS 上验证离线资源、编译 Xcode 工程并安装到 iPhone 模拟器。成功启动后会在该次运行中保存截图。也可以从 Actions 页面手动运行该工作流。

## 更新网页资源

准备语隅最新的站点构建目录，使用 Node.js 22 或更新版本在工程根目录执行以下命令。

```sh
node scripts/stage-web.mjs /path/to/yuyi-site/dist
node scripts/verify.mjs
```

程序将本地词库、俚语词库、常见搭配、双语例句、图标和翻译资源放入 iPhone 工程。更新 Bundle ID 时也同步修改根目录的 `capacitor.config.json`。原生发音接口由 `YuyiSpeechPlugin.swift` 提供。

- `window.Capacitor.Plugins.YuyiSpeech.speak({ word, language })` 在完成播放后返回。中断或错误会拒绝请求。语言使用 `en` 或 `zh`。
- `window.Capacitor.Plugins.YuyiSpeech.stop({})` 停止当前播放。

Capacitor 模板许可见 `CAPACITOR-TEMPLATE-LICENSE.txt`。
