# dsh-model-allowance

[English](README.md)

在 DeepSeek Harness 会话中直接查看余额或剩余额度、切换模型。部分厂商还支持查看服务状态。

正在生效的用量活动会在列表里对应模型旁标出一枚小倍率徽章；鼠标移到徽章上
即可读到厂商的一句话说明。活动只在生效时段内展示——夜间优惠只在夜间出现。
智谱的活动随插件声明；千问 Token Plan 的活动从其公开模型目录活读，无需凭据。

## 使用

![使用演示](docs/screenshots/demo.gif)

打开输入框旁的卡片，即可查看当前模型及其余额或剩余额度。点击控制台链接旁的按钮即可切换模型。

使用 **OpenAI Codex** 时，插件会复用你在 DSH 中的登录信息，显示各用量周期的剩余额度和重置时间。
从 v2.1.0 起，卡片还会显示 [OpenAI 全站服务状态](https://status.openai.com/)（并非仅限 Codex），
控制台链接可直达 [ChatGPT 用量概览](https://chatgpt.com/settings/usage?tab=overview)。

## 配置凭据

打开 **设置 → Model Allowance**，即可录入余额查询所需的厂商凭据（例如千问
Token Plan 用量查询用的阿里云 AccessKey ID/Secret）。可测试的凭据在保存前会
先经过厂商自己的接口验证，通过后才会落库；已保存的凭据支持修改和删除。密钥
保存在 DSH 的凭据存储中：不写入配置文件、不会回显，也不会发往除厂商查询接口
外的任何地方。获取 AccessKey 的步骤见
[配置指南](docs/qwen-token-plen-cn/README.md)。

## 支持

- DeepSeek
- OpenAI Codex（ChatGPT 订阅）
- MiniMax Coding Plan
- 智谱 Coding Plan
- Kimi for Coding
- OpenCode Go
- Xiaomi MiMo（按量付费余额与 Token Plan）
- 千问 Token Plan（国内个人版；需在 **设置 → Model Allowance** 配置阿里云 AccessKey）

已配置的厂商如果没有余额接口，卡片会提示无法查询余额，但仍可切换模型。

## 安装

### 从 npm 安装（推荐）

1. 打开 DSH 侧边栏的 **Plugins（插件）** 页面。
2. 点击 **Install（安装）**，填入：

   ```
   dsh-model-allowance@2.1.0
   ```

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
