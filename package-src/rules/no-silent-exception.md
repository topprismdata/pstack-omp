---
description: A swallowed exception is a silent failure. When you add an `except` block in Python, log it or re-raise it — do not pass.
condition: 'except[^\n]*:(?:[ \t\r]*\n[ \t]*|[ \t\r]+)pass\b'
scope: tool:edit(*.py), tool:write(*.py)
interruptMode: never
repeatMode: after-gap
agents: main
---
[静默失败提醒] 这段 Python 里新增了一个吞掉异常的 `except ...: pass`。

吞掉异常等于把失败变成静默失败：下游拿到的是"看起来成功"的坏数据，问题会在更远的地方爆出来，排查成本翻倍。

改成下面三者之一：
- 记日志后继续（把上下文留下来）；
- `raise`（或 `raise X from e`）把失败往上抛；
- 注释写清为什么这里可以安全忽略，并让这个忽略可见（例如计数并打印一次）。

如果你确认这是有意为之的"可选依赖不存在"分支，请保留 `pass`，但确保它打印或计数了这件事。
