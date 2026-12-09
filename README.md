# HeartLab 复刻版（无 AI 问询）

基于 `心电图 HeartLab Watch 解读.ipa` 的功能与界面复刻。原应用中的 AI 问询 / AI 聊天 / AI 分析入口、页面、付费解锁与 API 调用已全部移除，其余功能本地离线可用。

## 功能

- 心电图：记录列表、单导联波形、心率 / HRV / PAC / PVC、搏动形态分类、记录备注
- 分析：心脏评分、HRV 趋势、心律分布、分析阈值
- 记录：模拟单导联采集流程，可保存新记录
- 设置：阈值与网格调整、JSON 数据导出、清空本地数据
- 波形 / 视频导出：详情页可导出 WebM 视频或 SVG 波形图

所有数据保存在浏览器 `localStorage`，不发起任何网络请求，无账号、无订阅、无密钥。

## 已验证的构建产物

- `artifacts/HeartLab-Web.zip`：由 GitHub Actions 在 `ubuntu-latest` 上编译，下载解压后双击 `index.html` 即可离线使用。
- `ios/`：WKWebView 壳工程，使用 XcodeGen + Xcode 打包未签名 IPA。

## IPA 构建状态

当前 GitHub 账户的托管 macOS 运行器不可用：`macos-14` 直接报 `The configuration 'macos-14-arm64-us-default' is not supported`；`macos-latest` / `macos-13` 虽分配了 runner 但始终无法启动任务（Usage 显示 0s，日志停在 `Waiting for a runner to pick up this job`）。因此本仓库尚未产出 IPA。

如需 IPA，请在具备可用 macOS 运行器的账户中重新运行 `.github/workflows/build.yml`，或在本地 Mac 上执行：

```bash
cd ios
xcodegen generate
xcodebuild -project HeartLab.xcodeproj -scheme HeartLab -configuration Release \
  -destination 'generic/platform=iOS' -derivedDataPath build \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY='' build
```

未签名 IPA 需通过 AltStore / Sideloadly 等工具侧载。

## 源码

- `web/index.html`、`web/styles.css`、`web/app.js`：离线应用
- `ios/project.yml`、`ios/HeartLab/*.swift`：iOS 壳工程
- `.github/workflows/build.yml`：构建流程
