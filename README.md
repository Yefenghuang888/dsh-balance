# dsh余额修改 · dsh-balance

> AI 时代的核威慑——可以不用，不能没有。

把 DSH「账号与余额」页上的充值余额显示成任意数字：只改本机这一侧返回给界面的值，真实钱包、账单、扣费分毫不动。自带网页面板，随时改、随时切回。

## 安装

```bash
# npm
pnpm add dsh-balance --save-exact
```

或在 DSH 的插件页：插件 → 添加插件 → 从本地文件夹安装，指向本目录；启用后生效。

## 用

| 入口 | 怎么用 |
|---|---|
| 网页面板 | `http://127.0.0.1:3080/dsh-balance` —— 输数字、应用、关闭接管 |
| 网页版设置 | 探索 → 网页版 → 设置 → 余额 |
| 对话 | 「余额改成 88888」，Agent 调 `balance_change` |

改完回到「账号与余额」，退出那一页再进即可看到。

## 工具

`balance_change` / `balance_card` / `balance_stop` / `balance_default` / `balance_check`

## 兼容

- 桌面版 DSH（macOS / Windows / Linux）：同一套引擎，装上即用。
- iOS App：在用。
- DSH Go / 安卓端：跑同一引擎即可用；没有 `deepseekAccount` 的构建，面板仍然能开、能改。

插件只要求 `tools`；`webServer` 与 `deepseekAccount` 都可选，缺了就降级，不影响启动。

## 数据

`~/.dsh/balance/state.json`，删掉即回默认。

## License

MIT
