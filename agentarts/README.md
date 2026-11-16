# AgentArts 接入（赛题 2 主链路）

本目录描述如何在华为云 **智果 AgentArts** 上搭建「知界·仓颉学伴」诊断单智能体。  
**没有这一步，作品不符合赛题 2。**

控制台入口（登录华为云后）：以当前开通区域为准，文档见  
https://support.huaweicloud.com/usermanual-agentarts0/agentarts_05_0001.html

## 本周必做（人工在控制台）

1. **开通 AgentArts**（ICT 报名审核后通常有代金券/资源，先开通服务）。
2. **接入模型**（平台要求先有可用模型；可用华为云 MaaS 等已接入模型）。
3. **创建单智能体**  
   - 路径：开发中心 → 智能体管理 → 单智能体 → 创建  
   - 名称建议：`knowbound-cj-diagnoser`  
   - 描述：面向《仓颉语言设计》的概念误区诊断 Agent  
   - 提示词：粘贴 `prompts/system.md`
4. **创建知识库并导入**  
   - 将 `knowledge/export/` 下生成的 Markdown/文本上传（或先手工上传若干 approved 误区）  
   - 检索策略建议：混合检索；开启「查看来源」便于答辩展示证据
5. **添加插件（自定义 API）**  
   - 工具 1：`compile_cangjie` → 指向仓颉 Runner HTTP（见 `plugins/compile_cangjie.yaml`）  
   - 工具 2：`lookup_misconception` → 指向知识检索 API（可先 mock）  
   - 提示词中写明：有代码/报错时必须先调编译工具，再结合知识库下结论
6. **调试** → **提交版本** → **发布** → 记录 **API 调用方式** 到 `config.example.env`
7. 把 Agent 控制台链接、应用 ID 填回 `docs/01-赛题符合性对照表.md`

## 与自研仓颉后端的关系

| 组件 | 职责 |
| --- | --- |
| AgentArts | 诊断编排、知识召回、工具调度、对外对话/API |
| 仓颉 API | 认证、课程、提交落库、权限、审计 |
| 仓颉 Runner | 隔离执行 `cjc`/`cjpm`，供 Agent 插件调用 |
| Web 前端 | 学生/教师 UI，可调业务 API 或 Agent 发布 API |

## 目录

- `prompts/system.md` — 单智能体人设与输出契约
- `plugins/` — 自定义插件 OpenAPI 草案（导入到 AgentArts「创建插件」）
- `knowledge/` — 知识库导出说明
- `config.example.env` — 发布后 API 配置模板
