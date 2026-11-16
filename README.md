# 知界·仓颉学伴（KnowBound-CJ）

面向《仓颉语言设计》的可信概念误区诊断智能体。

**目标赛事：** 第十一届华为 ICT 大赛创新赛 · **赛题 2：华为云 AgentArts**

## 硬约束

- 诊断主链路必须运行在 **AgentArts**（知识库 + 插件 + 发布 API）
- 业务 API 与仓颉执行器用 **仓颉语言** 实现
- Web 前端可用 **React/TypeScript**（不强制仓颉）

## 目录

| 路径 | 说明 |
| --- | --- |
| `data/course_seed/` | 课程概念/误区种子（YAML + JSON） |
| `services/knowledge/` | **仓颉**知识图加载与 `seed check` |
| `agentarts/` | AgentArts 提示词、插件草案、知识库样例、开通清单 |
| `docs/01-赛题符合性对照表.md` | 资格验收勾选 |
| `docs/02-与其它赛事差异说明.md` | 合规切割说明 |
| `docs/03-复现手册.md` | 复现步骤 |

## 知识库（已迁仓颉）

```powershell
cd services\knowledge
.\build.ps1
.\target\bin\knowbound_knowledge.exe check --seed-dir ..\..\data\course_seed
```

详见 [`services/knowledge/README.md`](services/knowledge/README.md)。除 Web 前端外，业务代码均用仓颉。

## 本周行动（AgentArts）

见 [`agentarts/README.md`](agentarts/README.md)：开通 → 建单智能体 → 导入知识样例 → 挂插件 → 调试发布。

## License

MIT
