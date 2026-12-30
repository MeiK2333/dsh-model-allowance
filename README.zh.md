# dsh-model-allowance

[English](README.md)

显示当前会话所用模型对应厂商的余额或剩余额度。

卡片同时负责切换：控制台链接旁边的按钮会列出该厂商的模型，选中哪一个，
会话就切到哪一个。

正在生效的用量活动会在列表里对应模型旁标出一枚小倍率徽章；鼠标移到徽章上
即可读到厂商的一句话说明。活动只在生效时段内展示——夜间优惠只在夜间出现。
智谱的活动随插件声明；千问 Token Plan 的活动从其公开模型目录活读，无需凭据。

## 使用

![使用演示](docs/screenshots/demo.gif)

卡片显示厂商的余额或剩余额度，以及当前会话所用的模型，位于输入框旁。

## 配置凭据

打开 **设置 → Model Allowance**，即可录入余额查询所需的厂商凭据（例如千问
Token Plan 用量查询用的阿里云 AccessKey ID/Secret）。可测试的凭据在保存前会
先经过厂商自己的接口验证，通过后才会落库；已保存的凭据支持修改和删除。密钥
保存在 DSH 的凭据存储中：不写入配置文件、不会回显，也不会发往除厂商查询接口
外的任何地方。获取 AccessKey 的步骤见
[配置指南](docs/qwen-token-plen-cn/README.md)。

## 支持

- DeepSeek
- MiniMax Coding Plan
- 智谱 Coding Plan
- Kimi for Coding
- OpenCode Go
- Xiaomi MiMo（按量付费余额与 Token Plan）
- 千问 Token Plan（国内个人版；需在 **设置 → Model Allowance** 配置阿里云 AccessKey）

### 不支持

以下厂商没有余额接口，但只要本地配置了它们，它们依然会出现在卡片里：
面板会提示“目前无余额接口”，模型列表照常可以切换。

## 安装

### 从 npm 安装（推荐）

1. 打开 DSH 侧边栏的 **Plugins（插件）** 页面。
2. 点击 **Install（安装）**，填入：

   ```
    dsh-model-allowance@2.0.1
   ```

   在 v2.1.0 发布到 npm 之前，请使用下方的 GitHub 标签安装该版本。
3. 确认安装。如果 DSH 提示需要重启，重启 DSH；否则刷新页面即可。

通过 npm 安装的版本可以在 Plugin Manager 中使用 **Update** 更新。

### 从 GitHub 安装

```
git+https://github.com/MeiK2333/dsh-model-allowance.git#v2.1.0
```

Git 安装不受 Plugin Manager 的 **Update** 管理；更新时需要先移除旧版本，
再安装新的 tag。

## 兼容性

DeepSeek Harness `>=0.2.1-rc.5 <0.5.0`（含 `0.3.0-rc.1`、`0.4.0-rc.1`）。

## 许可

[MIT](LICENSE)。各厂商图标为其所有者的商标，仅用于标识对应厂商。
