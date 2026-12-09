# HeartLab 复刻版（无 AI 问询）

基于 `心电图 HeartLab Watch 解读.ipa` 的功能与界面复刻。原应用中的 AI 问询 / AI 聊天 / AI 分析入口、页面、付费解锁与 API 调用已全部移除，其余功能本地离线可用。

## 功能

- 心电图：记录列表、单导联波形、心率 / HRV / PAC / PVC、搏动形态分类、记录备注
- 分析：心脏评分、HRV 趋势、心律分布、分析阈值
- 记录：模拟单导联采集流程，可保存新记录
- 设置：阈值与网格调整、JSON 数据导出、清空本地数据
- 波形 / 视频导出：详情页可导出 WebM 视频或 SVG 波形图

所有数据保存在浏览器 `localStorage`，不发起任何网络请求，无账号、无订阅、无密钥。

## 构建产物（已验证）

- `artifacts/HeartLab-Replica.ipa`：macos-latest 上编译的未签名 IPA，已内置完整 web 资源（WKWebView 本地加载）。
- `artifacts/HeartLab-Web.zip`：ubuntu-latest 上编译的离线 Web 应用，下载解压后双击 `index.html` 即可离线使用。
- 成功构建记录：[Run #9](https://github.com/wxwqfzk/heartlab-replica-ios/actions/runs/48281434801)

未签名 IPA 需通过 AltStore / Sideloadly 等工具侧载；正式签名需提供 Apple 开发者证书和描述文件。

## 构建排查记录

早期 `macos-14` 报 `The configuration 'macos-14-arm64-us-default' is not supported`；`macos-latest` / `macos-13` 曾分配 runner 但任务未启动（Usage 0s）。重试后 `macos-latest` 正常启动。这不是仓库私有或额度不足：仓库为 public，公开仓库标准 runner 免费，账户当时 Actions 用量为 $0 / $12 包含额度。

随后修复两处打包问题：

1. `.app` 产物查找改为不限深度的 `find`
2. web 资源先复制进 `ios/HeartLab/web`，并在打包时校验 `web/index.html`

## 源码

- `web/index.html`、`web/styles.css`、`web/app.js`：离线应用
- `ios/project.yml`、`ios/HeartLab/*.swift`：iOS 壳工程
- `.github/workflows/build.yml`：构建流程
