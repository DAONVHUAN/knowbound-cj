# 误区：match 未穷尽（cj.misconception.match-non-exhaustive）

- 主题：enum_match
- 根概念：cj.pattern-match.exhaustiveness
- 触发（编译诊断）：`non-exhaustive patterns`
- 说明：`match` 必须覆盖所有可能或提供通配分支；否则 cjc 报 non-exhaustive patterns。
- 提示阶梯：
  1. 编译器指出了哪一类模式没被覆盖？
  2. 回顾穷尽性与通配 `_` 的作用。
  3. 为缺失分支补上模式，或增加 `_ => ...`。
  4. 完整解析：未穷尽的 enum match 在 1.2.0 会直接编译失败，输出含 non-exhaustive patterns。
