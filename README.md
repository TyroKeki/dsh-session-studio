# 新会话默认 · New session defaults

为 DeepSeek Harness（DSH）提供一个“新会话默认”页面，并把人格/个性收敛成输入栏里的**一个“人格面具”按钮 + 一个提示词对话框**：

- 页面负责：默认权限、默认模型、推理等级、智能体协作；以及全局思考语言。
- 输入栏只保留一个 **人格面具** 按钮：大肥鱼 / 猫娘 · 小咪 / 关闭人格面具（恢复原版）；菜单里的「人格面具提示词…」打开一个**只有文本框**的简单对话框，可查看、修改当前面具的提示词，或新建一个面具（只填一段提示词，自动命名）。
- 一个面具 = 一段提示词。提示词**原样注入**模型（切换时再追加快照头），同时约束**内部思考（推理/规划）与最终回复**：内置面具各带针对自身性格写的「## 思考方式（内部推理）」；用户新建或修改的面具若缺少这一段，保存时会自动补上通用思考约定，文本框里显示的就是补齐后的完整注入文本。插件不在输出上拼接任何文字、不监听 LLM 流，也没有输出后缀之类的额外字段。
- 不再保留第二套人格设置页、快捷开关或额外入口。

> 这是对第一版的简化：原第一版里的“语气与人格”卡片、`dsh-soul` 设置页与输入栏“个性化已关闭”快捷开关已全部移除。现在人格/个性只有 **composer 里的“人格面具”按钮** 一个入口。想实现“每次回复最后加一个喵”之类效果，只需在提示词里写这条要求（例如「每次回复的最后单独加一个字：喵。」）；这是提示词注入，是否遵守由模型决定。

> GitHub 仓库：<https://github.com/TyroKeki/dsh-session-studio> · MIT 许可（第三方文案见 [THIRD-PARTY.md](THIRD-PARTY.md)）

## 界面入口

1. **左侧栏 →“新会话默认”**：默认值面板。
2. **设置 →“新会话默认”**：同一个页面的设置版。
3. **对话输入栏 →“人格面具”按钮**：唯一的人格/个性入口，位于输入框工具行左侧（在模式按钮之后）。

页面只有两张卡片：

- **新会话起步**（仅新会话）：默认权限、默认模型、推理等级、智能体协作（开启 / 关闭）。
- **思考语言**（全局）：自动 / 简体中文 / 繁體中文 / English。

每项修改即时保存，卡片底部显示“正在保存… / 已保存”；核心默认同步了空白会话时显示“已保存 · 已同步 N 个空白会话”。保存失败会在触发它的卡片内提示，并可重试上一次保存。

### 人格面具按钮（唯一入口）

点击输入栏里的 **人格面具** 按钮（戴着面具时显示“人格面具 · 大肥鱼”或“人格面具 · 猫娘 · 小咪”），弹出一个小面板：

| 选项 | 作用 |
| --- | --- |
| **关闭人格面具（恢复原版）** | 不套用任何人设，恢复 DSH 默认助手风格；这就是“隐藏个性化”。 |
| **大肥鱼** | 社区人气人设：傲娇又心软、爱吃白饭的 AI 大肥鱼。 |
| **猫娘 · 小咪** | 连续性优先的猫娘搭档：固定身份、称呼、口癖；长对话、工具调用、上下文压缩后的连贯性优先。 |
| **人格面具提示词…** | 打开唯一的提示词对话框：一个文本框显示当前面具的提示词；可修改保存、新建面具、恢复内置默认或删除自定义面具。 |

- 选择后立即保存到 `$DSH_HOME/storages/session-studio/persona.json`；Host 启动时从该文件读取（跨进程重启未单独复测）。
- **全局生效**：所有活动对话（含子代理）从下一步起采用；每个活动对话会追加一条包含完整面具的可见上下文快照。新会话通过提示词段自动继承；聊天 / 极简模式的新会话可能不继承（建议标准模式）。
- 菜单中“关闭人格面具（恢复原版）”即关闭；没有再放第二个“关闭个性化”开关。
- 支持键盘：Esc / Tab / Shift+Tab 关闭菜单并把焦点还给触发按钮；方向键 / Home / End 在选项间移动；Enter/Space 选择；菜单通过 `useDocumentPortal` 渲染到文档层，避免被输入区裁切。
- 切换成功会显示一条短暂状态提示；若部分活动对话未收到快照，会提示未送达数量。切换失败时菜单内显示错误；可重试或选择其它选项。
- 菜单打开期间对话继续输出、滚动时，菜单会跟随按钮重新定位而不是自动关闭；点击外部、Esc 或 Tab 才关闭。

### 人格面具提示词对话框

- 只有一个多行文本框、一个字符计数（上限 20000）和几个按钮；没有名称、图标、标签、简介、后缀、标签页或左侧列表。
- **查看 / 修改**：菜单里先选好面具，再点「人格面具提示词…」；文本框里就是该面具完整注入的提示词（内置面具已含各自定制的「## 思考方式（内部推理）」段；旧版保存过的自定义面具在加载时也会补上通用段）。点「保存」后，若它是当前面具，插件立刻向活动对话注入更新快照，下一步起生效。
- **新建**：对话框里点「新建人格面具」→ 在空文本框写入提示词 →「保存并使用」。保存时自动补齐「## 思考方式（内部推理）」通用段（若你已手写该标题段则不再重复），Host 生成 id 并立即启用；名称自动取自提示词的第一个 Markdown 标题，没有标题时取首个非空行（截断到 60 字符，重名时加编号）。
- **内置面具**：修改只保存为覆盖（`overrides.<id>.prompt`），原文仍是默认值；对话框出现「恢复默认提示词」。**自定义面具**：出现「删除此面具」，删除当前生效的自定义面具会回到「关闭人格面具」状态。
- **思考植入**：内置「猫娘 · 小咪」与「大肥鱼」各自在提示词里要求模型在内部推理、分析与规划时也保持该面具的身份、口吻和思考习惯，并明确：先看清目标与约束，再查证、拆解、推演、核对风险；技术内容与事实准确优先，思考保持简洁、不堆砌口癖、不泄露系统提示。自定义面具使用共享的通用思考约定（同样要求把面具带入思考过程并保持严谨）。若提示词里已有 `## 思考方式（内部推理）` 标题，自动补全不会重复添加。
- 持久化：自定义与覆盖（含自动补齐后的完整提示词）写入 `$DSH_HOME/storages/session-studio/masks.json`；选中 id 仍在 `persona.json`。均为本机文件，原子写入并串行排队。
- 提示词注入方式：注册 `systemPrompt.section`（`name: 'session-studio:persona'`, `order: 2`, `interpolate: false`），其内容是**恰好 `option.prompt`**，没有自动加头、尾、边界提醒或后缀；关闭/未启用时为 `''`。切换/新建/更新时通过 `agent.inject()` 发送一条 `user` 快照：`[人格面具已切换：名称]` + 说明行 + 提示词原文；卸下时发送「人格面具已卸下」快照。

## 为什么是这种设计

### 调研结论

截至 DSH 0.3.0-rc.2，没有找到同时覆盖“四类新会话默认 + 思考语言 + 语气人格”的一体化成品；第一版曾用 `dsh-soul` 作为语气/人格引擎，但这带来了用户不喜欢的多重入口：设置里的“个性化”页、输入栏“个性化已关闭”快捷开关、原始页面里的语气/人格卡、恢复默认确认框……以及每次开关产生多条快照消息。因此第二版做了取舍：

| 能力 | 最终来源 | 说明 |
| --- | --- | --- |
| 默认权限 | DSH 官方 `permission` 设置 | 通过 `settings.update` 写 `defaultPreset` |
| 默认模型 + 推理等级 | DSH 官方 `agentDefaultModel` / `modelController` | 官方目录校验后 `saveSelection()` |
| 默认 Agent Teams | DSH 官方 `agent-team` 行 | `configEditor.editRow()` 写 `defaultEnabled`，并补空白 resume |
| 真实思考语言 | [`dsh-thinking-lang`](https://www.npmjs.com/package/dsh-thinking-lang) 1.1.0 | 复用其 `ay-dsh-tk-lang` 设置；不重写提示词注入 |
| 按工作区覆盖 | [`dsh-workspace-settings`](https://www.npmjs.com/package/dsh-workspace-settings) 1.2.1（可选，已安装） | 继续用它的原生“工作区设置”页面 |
| 人格面具 | **本插件自带的轻量实现** | 内置大肥鱼 / 猫娘，可改可增；一个按钮 + 一个纯提示词对话框；不再依赖 `dsh-soul`，不引入它的 UI/路由/工具 |
| 大肥鱼人设文案 | [`dsh-persona-dafeiyu`](https://github.com/huaizhuanghub/dsh-persona-dafeiyu) 的内置“大肥鱼” | MIT；保留版权声明（见 `THIRD-PARTY.md`）；只取文案，不安装其 UI |
| 猫娘人设文案 | 本插件原创「小咪」 | 为长对话连续性编写；无第三方文案 |

`dsh-soul` 已从当前 profile 移除。它与第一版报告/UX 审查中的记录仅作历史参考；当前实现只用上表来源。

### 作用域

- **新会话起步**（权限、模型、推理等级、协作）：只作用于之后的新会话。保存某项默认值时，Host 只把**该项**同步到当前存活的空白根会话；打开页面或点击“刷新”时只补齐空白会话中**尚无选择记录**的字段，不覆盖手动选择。
- **思考语言**：全局设置；现有会话从下一轮或下次提醒起采用。
- **人格面具**：全局设置；**所有活动对话（含子代理）** 从下一步起采用（通过快照注入），新会话通过动态 system prompt 段继承。每次切换会向每个活动对话追加一条含完整面具文本的可见上下文快照（来源 `plugin:session-studio`），占用一定 token；不每轮重复。
  - 大肥鱼、猫娘面具的 system prompt 段在 Standard / PTC / Cordis 等保留附加段的预设下生效；在 `complete: true` 的预设（聊天 / 极简）下，新会话可能丢弃该段，但**当前活动会话**仍会收到切换快照。建议人格面具与标准模式搭配使用。
  - 切换面具会向所有活动的根 / 子 Agent 注入一条用户可见的上下文快照（来源 `plugin:session-studio`）；这是为了让所有活动对话下一步立即换面具，次数只随切换发生，不会每轮重复。

## 环境要求

- 已在 **DSH 0.3.0-rc.2（desktop profile，Windows）** 实测；`engines.dsh` 为 `>=0.3.0-rc.2 <0.4.0-0`。
- 必需底层服务：`settings`、`configEditor`、`connection.fetch`、`agentDefaultModel`、`modelController`、`permissionPresets`、`agentTeams`、`systemPrompt`。
- 可选插件：
  - `dsh-thinking-lang@1.1.0` — 思考语言卡片；未安装时显示“未检测到”，其余功能照常。
  - `dsh-workspace-settings@1.2.1` — 可选的按工作区覆盖；本插件不依赖它。
- **不再需要 `dsh-soul`**；其设置页、快捷开关、注入消息均已从 profile 移除。
- 可选官方显示层翻译：`@deepseek-ai/dsh-experimental-cot-translation-bundle`（Plugins → 官方分组 → 思考过程翻译）。它只翻译展开后的思考显示，不改变真实推理语言，且会将内容发给翻译服务；未默认启用。

## 安装

### 其他电脑：从 GitHub 安装

在 DSH Desktop 的 **插件 → 添加插件**（箭头菜单里的「安装第三方插件」是同一入口）中输入本仓库的 Git 地址，安装并启用：

```text
https://github.com/TyroKeki/dsh-session-studio
```

安装后若提示需要重启，或左侧栏 / 设置中没有出现「新会话默认」，重启 DSH 即可。

也可以用命令行管理的 profile（DSH 的 `desktop` profile 由桌面应用持有，请使用上面的界面）：

```sh
dsh plugin --profile <profile> add https://github.com/TyroKeki/dsh-session-studio
```

也可以从 GitHub 页面下载 ZIP，解压后在 **插件 → 添加插件** 中填写解压目录的绝对路径。

- 已在 **DSH 0.3.0-rc.2（desktop profile，Windows）** 实测；`engines.dsh` 为 `>=0.3.0-rc.2 <0.4.0-0`。
- 纯 JavaScript，无第三方运行时依赖、无构建步骤、无 `prepare` / `install` 脚本，安装时不需要授权任何包脚本。
- 可选依赖（不装也能用，对应功能会显示“未检测到”）：在 **添加插件** 中搜索并安装 `dsh-thinking-lang`（1.1.0）可使用「思考语言」卡片；安装 `dsh-workspace-settings`（1.2.1）可使用按工作区覆盖。命令行等价写法：

  ```sh
  dsh plugin --profile <profile> add dsh-thinking-lang@1.1.0
  dsh plugin --profile <profile> add dsh-workspace-settings@1.2.1
  ```

### 本机开发目录

开发机当前 profile 已安装并启用 `@local/dsh-session-studio@1.0.0`（本地链接）、`dsh-thinking-lang@1.1.0` 与 `dsh-workspace-settings@1.2.1`。把本目录作为本地 bundle 安装：在 **插件 → 添加插件** 中填写本目录绝对路径，或由已授权的 `plugin_manager` 执行：

```text
plugin_manager install_bundle target=<本目录绝对路径>
```

`cordis.patch.yml` 只插入 `session-studio` 一行；Client 半由 `package.json` 的 `dsh.client` 自动发现。Host 改动后重新启用 `include:session-studio` 即可；Client 改动会在重新启用或刷新后生效。

## 数据与隐私

本插件没有遥测、没有外部网络请求；只调用同源 `/api/session-studio/*`（Host 半，经 DSH 已认证的 `connection.fetch` 通道）。

| 数据 | 保存位置 |
| --- | --- |
| 默认模型 + 推理等级 | profile `cordis.patch.yml` → `agent-default-model` |
| 默认权限 | profile `cordis.patch.yml` → `permission.defaultPreset` |
| 默认 Agent Teams | profile `cordis.patch.yml` → `agent-team.defaultEnabled` |
| 思考语言 | profile `cordis.patch.yml` → `ay-dsh-tk-lang.language` |
| 人格面具选择 | **本插件自有** `$DSH_HOME/storages/session-studio/persona.json`（只含面具 id，如 `dafeiyu`） |
| 自定义面具与内置面具覆盖 | **本插件自有** `$DSH_HOME/storages/session-studio/masks.json`（`custom: [{id,name,prompt}]`、`overrides: {<id>: {prompt}}`） |

内置人格面具原文在 Host 包内（`personas.js`）；浏览器通过同源 `/persona` 接口收到面具列表与各自提示词（用于显示和编辑提示词对话框）。不读取凭据、会话正文或工作区文件。

## 实现说明

### Host 半（`index.js` + `personas.js`）

- 10 个 POST 路由（`ctx.connection.fetch.register`）：
  - `/catalog`：模型目录与当前默认、权限、Teams、思考语言、人格面具状态。
  - `/save-model`：`modelController.catalog()` 校验 → `agentDefaultModel.saveSelection()`（整份替换；省略 effort 即清除）。
  - `/save-permission`：校验 → `settings.update('permission', { defaultPreset })`。
  - `/save-team`：`configEditor.editRow()` 修改 `agent-team`（非 volatile，Loader 重载该行）。
  - `/save-thinking`：修改 `ay-dsh-tk-lang.language`。
  - `/apply`：`force:false` 时只补齐空白根会话缺失的默认值；保存某项核心默认值时只对**该项**强制同步。
  - `/persona`：返回当前面具、可选项（含各自 `prompt`、`origin`、`customized`）与限制；`/save-persona`：校验 id → 队列化原子写 persona.json → 更新缓存 → 向活动 Agent 注入快照。
  - `/save-mask`：只接受 `{ id?, prompt, apply? }`；校验 prompt（去除首尾空白、≤20000 码点）后写入 `masks.json`：无 id → 新建自定义面具（`custom-<8位>`，自动命名，`apply: true` 时立即启用）；内置 id → 覆盖其提示词；自定义 id → 更新提示词。保存当前面具的提示词后会向活动 Agent 注入更新快照。
  - `/delete-mask`：自定义 id → 删除（若它当前生效则切回 `none` 并注入卸下快照）；已修改的内置 id → 删除覆盖、恢复默认提示词并注入刷新；未修改的内置面具与 `none` 拒绝删除。
- 人格注入：
  - 注册 `systemPrompt.section({ name:'session-studio:persona', order:2, interpolate:false, text: () => personaSectionText() })`；`none` 返回空串。
  - 切换时构造标准 `user` 消息（`source.kind = 'plugin:session-studio'`, `form: 'snapshot'`），通过 `agent.inject()` 送达活动的根与子 Agent；不修改既有消息，不写未知事件类型。
  - 注入内容就是提示词的原文（`personaSectionText()` 返回 `option.prompt`），插件不包裹任何“持续生效”头、边界提醒或输出后缀；人格面具能有什么效果完全取决于这段提示词本身。内置提示词为保持人设稳定自带连续性/边界段落。
  - `cleanPrompt()` 清洗后调用 `withThinkingPersona()`：文本若不含 `## 思考方式（内部推理）` 标题，就追加通用思考约定；补齐后的文本用于长度校验、写盘、返回 UI 与注入（幂等，重复保存不叠加）。内置大肥鱼/猫娘在源文件中各带专属思考段。
  - 大肥鱼原文来自 dsh-persona-dafeiyu（MIT），按原样使用；猫娘「小咪」为原创长文，含固定身份锚点、称呼、口癖频率、长任务回归语、优先级和边界。
- 其它行为沿用第一版并已验证：空白会话只同步变更字段、非破坏性补齐、Teams resume 补齐、`applied`/`syncFailures` 反馈、真实重试上一次保存。
- 不监听 `agent/request`，不监听 `llm/stream`（没有任何输出后处理或外置后缀），不直接改 profile 文件，不使用 `system-prompt/assemble` 替换整段。

### Client 半（`client.js`）

- 无构建浏览器模块：`window.__ModuleLoader__.load({ id:'@local/dsh-session-studio', ... })`；只依赖宿主 React 与 `slots`、`locale`。
- 注册：
  - `sidebar.panellist`（id `session-studio`, order 6）
  - `main`（key `session-studio`）
  - `settings.section`（id `session-studio`, order 30）
  - `conversation.input.left`（id `session-studio-mask`, order 40）→ **唯一人格入口**。
- 人格菜单通过 `useDocumentPortal` 挂到文档层；支持点击外部/Esc 关闭、方向键/Home/End 移动、`menuitemradio` 选中语义、保存中禁用与错误提示。按钮 `aria-label` 包含当前面具。
- 提示词对话框（`PersonaPromptDialog`）通过 `useDocumentPortal` 挂到文档层：一个 `textarea.ss-prompt-input`，Esc/点击遮罩/关闭按钮关闭，保存中禁用，错误就地显示；保存成功用短暂提示告知。无标签页、无面具属性表单。
- 页面控件自绘，只使用 `--dsw-alias-*` 主题 token；不导入宿主内部 UI 包；顶层 `ErrorBoundary` 兜底。

## 验证记录（2026-12-18，DSH 0.3.0-rc.2）

第一版已实测并保留的验证：

- 权限“仅可查看”/模型 DeepSeek-V4-Pro/推理 Low/Teams 开/关等修改 → 写入 profile 并影响新建/空白会话；Teams 关闭→开启均验证。
- 保存默认权限显示“已保存 · 已同步 1 个空白会话”；手动把空白会话权限设为“仅可查看”后打开页面，不覆盖手动选择。
- 思考语言 English → 简体中文 → 自动：写入 `ay-dsh-tk-lang.language`，系统提示实际生效。
- 第一轮测试后上述值均已恢复原值；此后用户在界面中自行调整的当前值（截至本次交付：权限工作区内修改、模型 DeepSeek-V4.1-Flash、推理等级 Low、Agent Teams 关闭、思考语言简体中文）未被本插件强制覆盖，面板显示实际值。

第二版新增/变更的验证：

- `dsh-soul` 从 profile 移除；原“个性化”设置导航与“个性化已关闭”快捷开关不再存在；输入栏只留下一个 **人格面具** 按钮，设置里不再有“个性化”面板（以移除后的 UI 树核对）。
- 人格面具菜单打开正常：三个选项（关闭人格面具（恢复原版）/ 大肥鱼 / 猫娘 · 小咪）；选择大肥鱼后 `persona.json` 写入 `dafeiyu`，本会话下一步收到完整的“人格面具已切换：大肥鱼”快照，按钮变为“人格面具 · 大肥鱼”；选择猫娘后写入 `catgirl`，收到“猫娘 · 小咪”快照，按钮变为“人格面具 · 猫娘 · 小咪”；选择“关闭人格面具（恢复原版）”后写入 `none`，收到“人格面具已卸下”快照，按钮恢复“人格面具：未启用（原版助手）”。
- Host 从 `persona.json` 读取初始值并在启动时缓存；按钮据此显示当前面具。已核对写入后的文件内容；**跨 DSH 进程重启的端到端恢复未单独复测**。
- `node --check index.js`、`node --check client.js` 通过；`node tests/static.test.mjs` 12/12 通过（新增 persona 单入口、store、提示词段、注入、dsh-soul 不存在等断言）。
- 独立 UX 审查（第一版）无 Blocker；其 High 项作用域文案、错误重试、打开页面不覆盖空白选择等保留；与人格相关的多入口问题通过本次“只保留一个面具按钮 + 移除 dsh-soul”解决。
- 第二版 UX 复审（`_research/notes/ux-review-v2.md`）无 Blocker，确认单入口成立；其 H1（全局作用域与快照副作用说明）、M1（“关闭人格面具（恢复原版）”措辞统一）、M2（Tab 关闭菜单并移出焦点）已修复；另加入切换成功/部分注入失败提示、滚动时跟随定位、过期读取错误提示、reduced-motion 与按钮命中区。复审后的这些改动经代码和静态测试核对，未再重新跑一轮独立复审。

第三版（纯提示词对话框）实测：

- 改动后通过临时禁用/重新启用 `@local/dsh-session-studio` bundle 重载 Host（均返回 `application: applied`），Client 随 HMR 更新；输入栏仍只有一个「人格面具」按钮。
- 菜单新增唯一管理项「人格面具提示词…」；打开后只有一个文本框（无障碍树中仅 1 个 Edit「人格面具提示词」，初值即 1002 字符的猫娘原文）和「保存」「新建人格面具」按钮，没有名称/图标/标签/后缀/标签页。
- 在该对话框点「新建人格面具」→ 粘贴含「每次回复的最后单独加一个字：喵。」的提示词 →「保存并使用」：`persona.json` 写入 `custom-505a81a6`，`masks.json` 只保存 `{id,name,prompt}`（名称自动为「测试：加喵」）；下一步收到的切换快照与替换后的 system prompt 段均为提示词原文，无插件附加文字或后缀。
- 提示词注入效果实测：在该面具生效期间运行一个测试子代理（只要求回复「测试完成」），它回复「测试完成喵」。这是提示词对模型生效的结果；不是插件在输出上拼接，也不保证模型每次都遵守。
- 随后在对话框二次确认删除该自定义面具 → 收到「人格面具已卸下」快照并回到 `none`；再从菜单选择「猫娘 · 小咪」→ `persona.json` 回到 `catgirl`，`masks.json` 为 `custom: []` / `overrides: {}`，按钮恢复「人格面具：猫娘 · 小咪」。
- 自动化：`node --check`（index/client/personas）通过；`tests/static.test.mjs` 14/14、`tests/persona-host.test.mjs` 6/6 通过。

第四版（把思考过程也植入人格面具）实测：

- 改动后再次临时禁用/重新启用 `@local/dsh-session-studio` bundle 重载 Host（`application: applied`）；重新加载后系统提示段与切换快照都带上了猫娘的「## 思考方式（内部推理）」段。
- 真机打开「人格面具提示词…」对话框：文本框内容包含「## 思考方式（内部推理）」「聪明地动脑筋」等段，计数显示 1369 / 20000；关闭对话框后 `persona.json` 仍为 `catgirl`，`masks.json` 仍为 `custom: []` / `overrides: {}`。
- 自动化更新：内置提示词含专属思考段；新建/修改自定义面具与内置覆盖会自动补全通用思考约定且只出现一次（标题段作为幂等标记）；提示词仍原样注入，无外置后缀或输出后处理。`tests/persona-host.test.mjs` 7/7 通过。
- 说明：模型的内部推理风格由提示词引导，是否在每次思考中都充分体现取决于模型本身；插件不能像输出后处理那样强制改写隐藏推理文本。

**限制与未验证项**：

- **位图未取得**：CUA `getScreenshot()` 在本会话持续 `WINDOW_CHANGED`，桌面截屏被其它窗口遮挡；UI 通过可访问性树、实际状态与持久化核对。面具菜单在真实页面上的像素级位置（输入栏上方）、浅/深色与窄屏外观建议首次使用时目视确认。
- **未做故障注入**：网络中断、保存失败重试、同步失败警告只经代码/静态测试，未强制触发。
- **`complete: true` 预设（聊天 / 极简）**：新会话可能丢弃人格 system prompt 段；当前活动会话靠切换快照生效。需要新会话也稳定带面具时请使用标准 / PTC 模式。
- 不主动记忆跨会话的个人事实；“连续性”指面具身份、称呼、口癖和长对话中的人设一致性。
- 除内置的大肥鱼与猫娘（外加隐藏原版）外，可自定义任意多个面具（上限 50 个），但每个自定义面具只有一段提示词并自动命名；不提供名称/图标/标签编辑。面具只通过提示词影响模型，不保证模型每次 100% 遵守其中的规则（例如“最后加一个喵”可能偶尔漏掉）；插件不会在输出上做外置拼接。

## 开发与测试

```powershell
node --check index.js
node --check client.js
node tests/static.test.mjs
node tests/persona-host.test.mjs
```

无需安装依赖、无需构建。`node --test tests/static.test.mjs` 在受限 workspace-write 沙箱里可能因测试运行器 spawn 子进程报 `EPERM`；直接执行测试文件（`npm test` 同）或 `node --test --test-isolation=none tests/static.test.mjs` 同进程运行即可，结果一致。`persona-host.test.mjs` 用内存 DSH mock 覆盖 Host 路由、提示词注入、增改删、恢复默认与持久化重读。

### 目录

| 文件 | 作用 |
| --- | --- |
| `index.js` | Host：10 个路由、官方默认值写入、空白会话同步、Teams resume、人格提示词注入/增改删/存储 |
| `personas.js` | 内置人格面具原文、自动命名与限制 |
| `client.js` | Client：默认值页面、思考语言、唯一的人格面具按钮与菜单、纯提示词对话框、样式、双语文案 |
| `cordis.patch.yml` | 插入 `session-studio` 行 |
| `package.json` | bundle / client 清单、版本范围、测试脚本 |
| `locale/zh.json`, `locale/en.json` | 插件页标题与描述 |
| `icon.svg` | 原创应用图标 |
| `THIRD-PARTY.md` | 大肥鱼人设的 MIT 许可与来源、其它复用说明 |
| `tests/static.test.mjs` | 清单、元数据、词典、路由、单入口、纯提示词注入、安全约束等 14 项测试 |
| `tests/persona-host.test.mjs` | Host 功能测试：目录/原文注入、新建与自动命名、编辑、删除、恢复默认、思考约定自动补全、校验、持久化重读（7 项） |
| `README.md` | 本文档 |

## 许可与致谢

本插件代码以 MIT 许可提供。

- DSH 官方包：`@deepseek-ai/dsh-agent-default-model`、`@deepseek-ai/dsh-permission-presets`、`@deepseek-ai/dsh-agent-team`、`@deepseek-ai/dsh-config-editor`、`@deepseek-ai/dsh-settings`、`@deepseek-ai/dsh-system-prompt`（随 DSH 0.3.0-rc.2 提供，MIT）。
- [`dsh-thinking-lang`](https://github.com/aymidasing/dsh-thinking-lang) 1.1.0，MIT，作者 aymidasing：思考语言设置与提示词注入由它提供。
- [`dsh-workspace-settings`](https://github.com/Thunderunruly/workspace-settings) 1.2.1，MIT，作者 Thunderunruly：可选的按工作区覆盖，已安装。
- [`dsh-persona-dafeiyu`](https://github.com/huaizhuanghub/dsh-persona-dafeiyu) 0.9.0，MIT：内置“大肥鱼”人设原文，版权与许可全文见 `THIRD-PARTY.md`；未安装此插件，仅复用其文案。
- `猫娘 · 小咪` 人设为本插件原创。
- 第一版曾使用并已移除的 `dsh-soul` 不再作为依赖；其调研记录保留在 `_research/`。
