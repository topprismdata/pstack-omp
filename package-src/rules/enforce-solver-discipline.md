---
description: Architectural boundary for spatial modeling and orchestration. The repo's own topology (physical street blocks, `osm_block_id`) and its existing solvers are the contract; a hexagonal grid or a heavyweight agent framework is not a substitute for either.
condition: "(import\\s+h3|from\\s+h3\\s+import|h3\\.geo_to_h3|from\\s+langchain\\s+import|import\\s+langchain|from\\s+langgraph\\s+import|import\\s+langgraph)"
scope: tool
interruptMode: never
repeatMode: after-gap
agents: main
---
[TTSR 架构边界拦截] 你正在引入被本仓禁止的依赖。

约束：
1. 空间与区域建模必须基于物理路网街区（`osm_block_id`）及既有拓扑结构，禁止替换为
   H3 六边形网格；
2. 优先复用仓库既有成熟求解器（如 OR-Tools CP-SAT/MILP）与轻量化原生工具链，禁止引入
   重型胶水框架（langchain / langgraph 之类）；
3. 导入被禁依赖前，先说明它替代不了既有实现的哪一部分。

请撤回该修改并采用符合架构边界的实现方案。
