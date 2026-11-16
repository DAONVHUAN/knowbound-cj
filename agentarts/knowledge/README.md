# 知识库导出

AgentArts 知识库支持上传 doc/pdf/pptx/xlsx/csv 等。推荐流程：

1. 从参考库复制种子（勿改语义，只做格式导出）：
   - `ai-for-educations-wave1-knowledge/data/course_seed/cangjie_concepts.yaml`
   - `ai-for-educations-wave1-knowledge/data/course_seed/cangjie_misconceptions.yaml`
2. 只导出 `review_status: approved` 的误区与其根概念，转成 Markdown 放入 `export/`（可用脚本生成）。
3. 在 AgentArts 创建平台知识库 → 上传 → 启用 → 挂到单智能体。
4. 答辩时打开「查看来源」，展示命中了哪条误区文档。

`export/` 目录可先放 3～5 条样例误区用于打通；全量导入放在 Runner/API 可用之后。
