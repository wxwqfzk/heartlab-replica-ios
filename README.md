# HeartLab 复刻版（无 AI 问询）

基于 `心电图 HeartLab Watch 解读.ipa` 的功能与界面复刻，去除全部 AI 问询 / AI 聊天 / AI 分析能力，其余功能本地离线可用。

## 功能

- 心电图列表与详情：心率、HRV、PAC/PVC、单导联波形、形态分类
- 分析：心脏评分、HRV 趋势、心律分布、分析阈值
- 记录：本地模拟采集流程，可保存为新的心电图记录
- 设置：阈值调整、网格显示、数据导出、清空数据
- 波形/视频导出、JSON 数据导出

所有数据保存在浏览器 `localStorage`，不发起任何网络请求，无账号、无订阅、无 AI 接口。

## 构建

GitHub Actions（`.github/workflows/build.yml`）在 macOS 运行器上：

1. 使用 XcodeGen 生成 Xcode 工程
2. 以 `CODE_SIGNING_ALLOWED=NO` 编译未签名 App
3. 打包为 `HeartLab-Replica.ipa` 并提交到 `artifacts/`

下载：`artifacts/HeartLab-Replica.ipa`（raw 链接可直接下载）。

> 未签名 IPA 需要使用 AltStore / Sideloadly / 企业签名等工具侧载到 iOS 设备。若你有 Apple 开发者证书和描述文件，可把 `CODE_SIGNING_ALLOWED` 改为 `YES` 并配置 secrets 后重新构建。
