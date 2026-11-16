# knowbound_knowledge（仓颉）

课程知识图谱种子加载与校验：对应 Wave1 Python `app.knowledge.seed check`。

## 职责

- 读取 `data/course_seed/cangjie_*.json`
- 校验 ID / topic / review_status / source / hint_ladder
- 构建图：重复 ID、未知节点、边端点类型、`prerequisite` 无环
- 输出覆盖统计 JSON 报告

## 构建

本机 `cjpm` 会崩溃，使用 `cjc`：

```powershell
.\build.ps1
```

依赖：`cjc 1.2.0`、本机已安装的 `cangjie-stdx`（`stdx.encoding.json`）。

## 运行

```powershell
$stdx = "$env:USERPROFILE\.cangjie\stdx\cangjie-stdx-windows-x64-1.2.0-beta.02.1\dynamic\stdx"
$env:PATH = "$stdx;$env:CANGJIE_HOME\runtime\lib\windows_x86_64_cjnative;$env:PATH"
.\target\bin\knowbound_knowledge.exe check --seed-dir ..\..\data\course_seed
```

成功时退出码 `0`，报告含 `concept_count` / `misconception_count` / `edge_counts` 等。
