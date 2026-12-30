# dsh-model-allowance

[中文](README.zh.md)

Check your balance or remaining quota, see provider status where available,
and switch models without leaving the DeepSeek Harness conversation.

A model covered by a running usage promotion carries a small multiplier
badge in that list; hovering the badge reads the vendor's one-line
announcement. Offers show only while they run — a night offer badges only
at night. Zhipu's offers are declared with the plugin; Qwen Token Plan's
are read live from its public model catalog, no credential needed.

## Usage

![Usage demo](docs/screenshots/demo.gif)

Open the card next to the input box to check your current model and remaining
balance or quota. Use the button next to the console link to switch models.

For **OpenAI Codex**, the card uses your existing DSH sign-in to show the
remaining quota and reset time for each usage window. Since v2.1.0, it also
shows [OpenAI’s overall service status](https://status.openai.com/), not just
Codex availability. The console link opens the [ChatGPT usage overview](https://chatgpt.com/settings/usage?tab=overview).

## Configure credentials

Open **Settings → Model Allowance** to store the vendor credentials the
balance queries need, such as the Alibaba Cloud AccessKey ID/Secret behind
Qwen Token Plan readings. A testable pair is verified against the vendor's
own endpoints before it is saved; stored values can be edited or removed
later. Values live in DSH's credential store: they are never written into
configuration, never shown back, and reach nothing but the vendor's own
query endpoint. The guide under
[docs/qwen-token-plen-cn](docs/qwen-token-plen-cn/README.md) walks obtaining
the AccessKey pair.

## Supported

- DeepSeek
- OpenAI Codex (ChatGPT subscription)
- MiniMax Coding Plan
- Zhipu Coding Plan
- Kimi for Coding
- OpenCode Go
- Xiaomi MiMo (pay-as-you-go balance and Token Plan)
- Qwen Token Plan (CN personal plan; needs the Alibaba Cloud AccessKey pair
  from **Settings → Model Allowance**)

For configured providers without a balance API, you can still switch models
from the card even though no balance is shown.

## Installation

### Install from npm (recommended)

1. Open the **Plugins** page in the DSH sidebar.
2. Choose **Install** and enter:

   ```
   dsh-model-allowance@2.1.0
   ```

3. Confirm the installation. If DSH reports **restart required**, restart
   DSH; otherwise refresh the page.

The npm installation is eligible for the Plugin Manager's **Update** action.

### Install from GitHub

```
git+https://github.com/MeiK2333/dsh-model-allowance.git#v2.1.0
```

Git installations are not covered by the Plugin Manager's **Update** action;
updating means removing the old version first, then installing the new tag.

## Compatibility

DeepSeek Harness `>=0.2.1-rc.5 <0.5.0` (including `0.3.0-rc.1` and `0.4.0-rc.1`).

## Development

Dependencies are managed with pnpm (`pnpm install --frozen-lockfile`).

## License

[MIT](LICENSE). Provider icons are trademarks of their respective owners,
used only to identify them.
