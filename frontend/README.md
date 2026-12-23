# KnowBound-CJ 前端接入说明

## 本地运行

```powershell
cd C:\Users\lenovo\Desktop\knowbound-cj\frontend
npm install
npm run dev
```

默认访问地址为 `http://127.0.0.1:5173/`。

## 当前边界

- 当前页面使用 `src/data/demo.ts` 的演示适配器，数据来自仓库中的 `data/course_seed`。
- `src/data/types.ts` 定义了页面使用的类型化 `LearningService`、诊断结果、提示、学习记忆和教师记录。
- `scripts/prepare-seed.mjs` 只生成审核状态为 `approved` 的课程概念，并保留误区来源、工具链和复现状态。
- 修改后的代码不会在浏览器中伪造编译结果。演示适配器会返回“未执行编译”，并标记需要教师复核。
- 本地演示记忆与摘要授权保存在浏览器 `localStorage`。它们不代表真实权限、账号或教学记录。

## 待后端确认的契约

业务 API 和仓颉执行器尚未在本仓库提供，以下能力保留在 `LearningService` 接口中，接入前需要后端确认 URL、鉴权、错误码、幂等键和分页方式：

- 认证、学生/教师身份以及真正的权限边界
- 课程题目读取、提交保存、提交状态和历史版本
- 仓颉执行器的提交 ID、源码文件、`exit_code`、`stdout`、`stderr`、超时和资源限制
- AgentArts 发布 API 的转发地址和诊断 JSON，必须包含 `category`、`locations`、`concept_ids`、`root_cause`、`evidence`、`confidence`、`recommended_hint_level`、`hint_text`、`requires_teacher_review`
- 提示升级策略，尤其是第 4 级是否开放
- 记忆建议的确认、纠正、删除、审计和分享撤销
- 教师端正式作业、学生授权摘要、复核结果和样本门槛

AgentArts 密钥、云端凭据和执行器凭据不能放在浏览器源码、`VITE_*` 变量或 `localStorage` 中，应由后端转发。

## 检查

```powershell
npm run typecheck
npm test
npm run test:e2e
npm run build
```
