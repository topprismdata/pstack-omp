---
description: Never state a result you have not observed. Speculative wording ("it should work now", "I think it passes") is a defect in the report, not a style choice — replace it with the command you ran and the output you saw.
condition: "(应该已经修复|应该可以运行|理论上可以运行|理论上没问题|应该没问题|大概(可以|能)运行|应该是修好的|should work now|should be fine now|probably works now|I think this (works|fixes|passes))"
scope: text
interruptMode: prose-only
repeatMode: after-gap
agents: main
---
[TTSR 规范拦截] 你在陈述一个没有观测依据的结果。

按 pstack 证据闭环：
1. 禁止"应该""理论上""大概"这类推测词；
2. 先用 bash 跑真实验证命令，并把实际输出贴出来；
3. 交付末尾附上【根因与复现命令】【运行输出对比】【未覆盖边界与风险】。

如果确实还没验证，就明确写"尚未验证"，并说明下一步要跑什么命令。
