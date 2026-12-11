# scujj-coursework

四川大学锦江学院 · 课程项目资产总仓库。

## 目录

| 文件夹 | 内容 |
|---|---|
| `分析云平台/analysis-cloud-kit` | 用友分析云「故事板/看板」Skill + MCP Server 套件，用于《财务大数据分析与决策》课程的可视化看板自动化建设 |
| `runner-task-answer` | 「数智实践教学平台」（runner_web）实训任务 Skill：查标准答案、核对判错原因、取应填数值与操作步骤 |

## analysis-cloud-kit 简介

- **Skill**（`skills/analysis-cloud-storyboard/`）：分析云故事板操作的技能契约、API 接口实测记录、35 类图表字段映射参考
- **MCP Server**（`mcp-server/`）：基于 stdio 的 MCP 服务，提供 16 个工具（目录管理、看板 CRUD、图表字段读写等）

会话凭证通过环境变量 `AC_BASE_URL` / `AC_SESSION_ID` 注入，代码中不含任何凭据。
