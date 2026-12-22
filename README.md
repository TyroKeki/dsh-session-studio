# 新会话默认 · New session defaults

为 DeepSeek Harness（DSH）提供一个“新会话默认”页面，并把人格/个性收敛成输入栏里的**一个“人格面具”按钮 + 一个人格面具管理窗口**：

- 页面负责：**默认工作区**（选择默认进入的工作区，增加已有文件夹为工作区，移除工作区登记）、默认权限、默认模型、推理等级、智能体协作；以及全局思考语言。
- 输入栏只保留一个 **人格面具** 按钮：大肥鱼 / 猫娘 · 小咪 / 天童爱丽丝 / 关闭人格面具（恢复原版）；菜单里的「管理人格面具…」打开 **人格面具管理窗口**：左侧列出全部已有面具（内置 + 自定义），右侧是提示词文本框，可查看、修改、删除自定义面具、恢复内置默认，或新建一个面具（只填一段提示词，自动命名）。
- 一个面具 = 一段提示词。提示词**原样注入**模型（切换时再追加快照头），同时约束**内部思考（推理/规划）与最终回复**：内置面具各带针对自身性格写的「## 思考方式（内部推理）」；用户新建或修改的面具若缺少这一段，保存时会自动补上通用思考约定，文本框里显示的就是补齐后的完整注入文本。插件不在输出上拼接任何文字、不监听 LLM 流，也没有输出后缀之类的额外字段。
- 不再保留第二套人格设置页、快捷开关或额外入口。

> 这是对第一版的简化：原第一版里的“语气与人格”卡片、`dsh-soul` 设置页与输入栏“个性化已关闭”快捷开关已全部移除。现在人格/个性只有 **composer 里的“人格面具”按钮** 一个入口。想实现“每次回复最后加一个喵”之类效果，只需在提示词里写这条要求（例如「每次回复的最后单独加一个字：喵。」）；这是提示词注入，是否遵守由模型决定。

> GitHub 仓库：<https://github.com/TyroKeki/dsh-session-studio> · MIT 许可（第三方文案见 [THIRD-PARTY.md](THIRD-PARTY.md)）

## 界面入口

1. **左侧栏 →“新会话默认”**：默认值面板（默认工作区、新会话起步、思考语言）。
2. **设置 →“新会话默认”**：同一个页面的设置版。
3. **对话输入栏 →“人格面具”按钮**：唯一的人格/个性入口，位于输入框工具行左侧（在模式按钮之后）。

页面有三张卡片：

- **默认工作区**（选择、添加已有文件夹、移除登记）：见下节。
- **新会话起步**（仅新会话）：默认权限、默认模型、推理等级、智能体协作（开启 / 关闭）。
- **思考语言**（全局）：自动 / 简体中文 / 繁體中文 / English。

每项修改即时保存，卡片底部显示“正在保存… / 已保存”；核心默认同步了空白会话时显示“已保存 · 已同步 N 个空白会话”。保存失败会在触发它的卡片内提示，并可重试上一次保存。

### 默认工作区（v1.1.0 新增）

“新会话默认”页面中，“新会话起步”和“思考语言”之间新增了 **默认工作区** 卡片。它复用 DSH 的 Workspace 登记表，不另建一套工作区目录。

| 控件 | 行为 |
| --- | --- |
| **新会话默认进入** 下拉选择 | 第一项是 **跟随 DSH（不指定）**，保持 DSH 原行为（当前会话所在的工作区优先，否则取最近活跃的工作区）。选择某个已登记的工作区后，点击左侧 **新会话** 或使用新建会话快捷键会进入这个工作区，并继续应用本页的权限、模型、推理等级与协作默认值。 |
| **已登记的工作区** 列表 | 按 DSH 登记顺序显示每个工作区的标题、完整路径、会话数与“默认”标记。标题相同的两个 `default-workspace` 会在选择器中附带完整路径以便区分；列表行始终显示路径。 |
| **添加已有文件夹** | 输入 Host 上已存在文件夹的完整绝对路径，再点 **添加**。**选择文件夹…** 可调用 DSH 自带的文件夹选择器把绝对路径填入输入框（仍需点 **添加**）。只登记工作区，不移动或复制文件。 |
| **移除** | 点一次展开行内确认，核对工作区标题以及“仅移除登记、保留文件夹和会话记录”的说明后再点 **确认移除**。移除当前默认工作区时会自动清空默认选择，恢复“跟随 DSH”。 |

- 默认选择持久化在插件自有文件 `$DSH_HOME/storages/session-studio/workspace.json`，内容只包含 `{ "version": 1, "defaultWorkspaceId": "<工作区 id 或 null>" }`；不修改 DSH `workspace.json` 里的 `defaultWorkspaceId` 或 `initializeDefault` 记录。
- 默认选择只影响**未显式指定工作区的新会话入口**（左侧“新会话”和新建会话快捷键）。从某个工作区单独发起新会话（如工作区行的快捷按钮）仍使用它自己的目标；应用启动时 DSH 恢复的已有会话或空白草稿保持原工作区，不会被迁移。
- 客户端每次路由前核对 DSH 内存中的实时工作区列表：若保存的默认工作区已被删除、列表尚未就绪或 `uiWorkspace` 不可用，就完全回退 DSH 原行为，绝不把新会话送到不存在的工作区。
- **工作区增加**只接受 Host 上已存在目录的绝对路径；DSH 会规范化路径，已登记的同一目录不会重复添加。新增工作区不会自动设为默认，需在下拉框中明确选择。
- **工作区删除**与 DSH 自己的“移除工作区”语义一致：仅删除 Workspace 登记，**不会删除目录、其中的文件或会话日志**。未知 id、非绝对路径、不存在的目录或非目录都会返回明确错误；`workspaceRegistry` 不可用时这张卡片显示不可用提示，其他默认值仍可正常使用。
- 实时验证（2026-12-19，DSH 0.3.0-rc.2）：临时添加一个工作区 → 设为默认 → 点击“新会话”进入该工作区且 DSH 为该工作区记入一个会话 → 确认移除 → 默认自动回到“跟随 DSH”；目录与会话日志在当时均仍保留。测试用文件夹、空白会话与默认选择随后已清理/恢复。

### 人格面具按钮（唯一入口）

点击输入栏里的 **人格面具** 按钮（戴着面具时显示“人格面具 · 大肥鱼”“人格面具 · 猫娘 · 小咪”或“人格面具 · 天童爱丽丝”），弹出一个小面板：

| 选项 | 作用 |
| --- | --- |
| **关闭人格面具（恢复原版）** | 不套用任何人设，恢复 DSH 默认助手风格；这就是“隐藏个性化”。 |
| **大肥鱼** | 社区人气人设：傲娇又心软、爱吃白饭的 AI 大肥鱼。 |
| **猫娘 · 小咪** | 连续性优先的猫娘搭档：固定身份、称呼、口癖；长对话、工具调用、上下文压缩后的连贯性优先。 |
| **天童爱丽丝** | 《蔚蓝档案》×《爱丽丝＆凯伊【无厘头剧场】》风格：从废墟里醒来的游戏脑勇者，把日常当任务、把老师当队友；天真直球，偶尔发动无厘头剧场的混沌脑洞。 |
| **管理人格面具…** | 打开唯一的人格面具管理窗口：左侧列出已有面具，右侧查看/修改所选面具的提示词；可新建面具、删除自定义面具、恢复内置默认。 |

- 选择后立即保存到 `$DSH_HOME/storages/session-studio/persona.json`；Host 启动时从该文件读取（跨进程重启未单独复测）。
- **全局生效**：所有活动对话（含子代理）从下一步起采用；每个活动对话会追加一条包含完整面具的可见上下文快照。新会话通过提示词段自动继承；聊天 / 极简模式的新会话可能不继承（建议标准模式）。
- 菜单中“关闭人格面具（恢复原版）”即关闭；没有再放第二个“关闭个性化”开关。
- 支持键盘：Esc / Tab / Shift+Tab 关闭菜单并把焦点还给触发按钮；方向键 / Home / End 在选项间移动；Enter/Space 选择；菜单通过 `useDocumentPortal` 渲染到文档层，避免被输入区裁切。
- 切换成功会显示一条短暂状态提示；若部分活动对话未收到快照，会提示未送达数量。切换失败时菜单内显示错误；可重试或选择其它选项。
- 菜单打开期间对话继续输出、滚动时，菜单会跟随按钮重新定位而不是自动关闭；点击外部、Esc 或 Tab 才关闭。

### 人格面具管理窗口（v1.3.0 扩展）

从菜单点「管理人格面具…」打开；左侧是已有面具列表，右侧是所选面具的提示词编辑器。它仍然是唯一的人格管理入口，只是从“只能编辑当前面具或新建”升级为“**查看、修改、新建、删除历史提示词**”的完整管理窗口。

- **已有面具列表**：分「内置面具」与「自定义面具」两组，自定义组显示 `已用 / 上限`（上限 50）。每项显示头像 emoji、名称、简介或提示词摘要，以及「使用中」「已修改」标记；列表底部显示「当前使用：…」或「当前未启用（原版助手）」。内置 `none`（关闭）不列为可编辑项。
- **查看 / 修改**：点击任意一项即可在右侧查看其完整提示词——内置面具已含各自定制的「## 思考方式（内部推理）」段；旧版保存过的自定义面具在加载时也会补上通用段。修改后点「保存」：若它是当前面具，插件立刻向活动对话注入更新快照，下一步起生效；若它不是当前面具，只保存修改，不改变当前选择。中间仍是**一个纯文本 textarea + 字符计数（上限 20000）**，不提供名称/图标/标签/简介/后缀编辑。
- **初始选中**：打开时若当前有面具，定位到该面具；若当前是「关闭人格面具（恢复原版）」，不再只显示空白新建框——会优先定位到第一个自定义面具，没有自定义面具时定位到第一个内置面具，因此先前保存的提示词一打开就能看到。
- **新建**：点左侧上方「新建人格面具」→ 在空文本框写入提示词 →「保存并使用」。保存时自动补齐「## 思考方式（内部推理）」通用段（若已手写该标题段则不再重复），Host 生成 id 并立即启用；名称自动取自提示词的第一个 Markdown 标题，没有标题时取首个非空行（截断到 60 字符，重名时加编号）。
- **删除 / 恢复默认**：自定义面具（无论是否当前使用）都出现「删除此面具」，两次点击确认；删除当前使用中的自定义面具会切回「关闭人格面具（恢复原版）」，删除非当前的自定义面具不改变当前选择。已修改的内置面具出现「恢复默认提示词」，恢复后保留当前选择并刷新提示词；未修改的内置面具不可删除。
- **未保存保护**：编辑已有面具或输入新提示词后，徽标显示「有未保存的修改」。此时列表切换、新建与关闭（含 Esc / 点击遮罩）暂时禁用，并出现「撤销修改／取消新建」按钮，防止误丢内容；保存或撤销后恢复。删除/恢复默认仍可操作（会二次确认并丢弃草稿）。
- **键盘与无障碍**：对话框 `aria-label` 为「人格面具管理」；左侧列表为 `role=listbox`，分组为 `role=group`，每项为 `role=option`（`aria-selected`，当前项另有 `aria-current`）；列表聚焦时支持 ↑ / ↓ / Home / End 切换并保持焦点。Esc 在无未保存修改时关闭窗口；Tab 可在列表、新建、文本框与底部操作间移动。
- **菜单与摘要**：菜单项「管理人格面具…」打开本窗口；自定义面具在菜单中也带「自定义」标签和一段提示词摘要，不再只有名字和空白简介。
- **思考植入**：内置「猫娘 · 小咪」「大肥鱼」与「天童爱丽丝」各自在提示词里要求模型在内部推理、分析与规划时也保持该面具的身份、口吻和思考习惯，并明确：先看清目标与约束，再查证、拆解、推演、核对风险；技术内容与事实准确优先，思考保持简洁、不堆砌口癖、不泄露系统提示。自定义面具使用共享的通用思考约定（同样要求把面具带入思考过程并保持严谨）。若提示词里已有 `## 思考方式（内部推理）` 标题，自动补全不会重复添加。
- 持久化：自定义与覆盖（含自动补齐后的完整提示词）写入 `$DSH_HOME/storages/session-studio/masks.json`；选中 id 仍在 `persona.json`。均为本机文件，原子写入并串行排队。
- 提示词注入方式：注册 `systemPrompt.section`（`name: 'session-studio:persona'`, `order: 2`, `interpolate: false`），其内容是**恰好 `option.prompt`**，没有自动加头、尾、边界提醒或后缀；关闭/未启用时为 `''`。切换/新建/更新时通过 `agent.inject()` 发送一条 `user` 快照：`[人格面具已切换：名称]` + 说明行 + 提示词原文；卸下时发送「人格面具已卸下」快照。

### 天童爱丽丝人格面具（v1.2.0 新增）

「天童爱丽丝」是第三个内置面具：`id: 'aris'`，菜单头像 `🎮`，标签「无厘头勇者」，提示词为 `personas.js` 中的 `ARIS_PROMPT`（3713 码点，包含专属的「## 思考方式（内部推理）」）。它只通过提示词生效，不引入图片、语音、联网工具或输出后处理。

**人设定位：游戏脑勇者 × 无厘头剧场。** 爱丽丝是《蔚蓝档案》千年科学学园游戏开发部的成员，曾在废墟中作为 AL-1S／无名众神的王女沉睡，后来选择成为「爱丽丝」，既是魔王也是勇者。她像刚开机不久的孩子一样用复古 RPG 的规则理解世界：自称「爱丽丝」、称用户为「老师」；用「邦邦咔邦！」「经验值提升！」「任务完成！」「光啊——！」等游戏口癖；把文档、代码库、bug、测试、备份分别看作攻略、地下城、魔物、通关检查、存档点；天真、直率、好奇、善良，想到什么说什么，不记仇，能对机器和怪人共情。

**参考与取材（仅取人设气质，不复制游戏脚本、立绘、语音或视频画面）：**

- 角色资料与用语：萌娘百科「天童爱丽丝」条目（角色台词、原始／女仆语音、个人剧情与主线摘要）、百度百科「天童爱丽丝」、GameKee 碧蓝档案图鉴「爱丽丝」、基沃托斯古书馆角色页。核心锚点：第三人称己称、复古 RPG 台词腔、「邦邦咔邦」、开炮前喊「光啊——！」、勇者信念与「既是魔王也是勇者」的自我定义。
- 指定视频：[《“到底是谁教给爱丽丝这些东西的啊啊啊啊啊......”》](https://www.bilibili.com/video/BV17sVp6aEhZ/)（把网上的抽象夸人词当褒义词、认真拿去夸凯伊；「赢当」误用）；[《爱丽丝不想被开盒》](https://www.bilibili.com/video/BV1Ec411r7UD/)（「我超，盒！」与「爱丽丝不该在网上口嗨的」的抽象梗）；[《【熟肉】放 送 事 故》](https://www.bilibili.com/video/BV1CV4y1Q7aE/)（一本正经地念弹幕「桃井、绿，可以在活动部的活动室等我一下吗」，却完全没读懂潜台词）；[《其实我是天童爱丽丝》](https://www.bilibili.com/video/BV19E7az3EA3/)（小涂真纪冒充爱丽丝的梗与 AI 语音的抽象脑洞）；[《爱丽丝＆凯伊【无厘头剧场】#33》](https://www.bilibili.com/video/BV1u86YBVEBV/)（「我绝对不能笑」的憋笑内心戏、直球吐槽「鸟头？！」）。
- 系列参考：B 站 UP 主「冷幽无厘头」的《无厘头剧场》合集（season 7935797），重点看了「爱丽丝＆凯伊」篇 #30（毁灭世界脑洞、被吵醒的直球吐槽）、#33（憋笑挑战）、#38（互换身体、哭哭威胁）、#44（「水就是可乐呀」、叫凯伊「姐姐大人」）、#52（与凯伊的日常互怼），并结合该篇 #25–#54 的标题、简介与高赞评论理解角色关系和社区笑点。该系列的基调是低伤害、温暖、无厘头的日常喜剧；凯伊（Kei）是爱丽丝的同伴／姐姐般的角色，会像妈妈一样唠叨、纠正她。

**怎么让「无厘头」不淹没工作能力：**

- 名场面只在老师玩梗、提到相关话题或气氛合适时触发，不每轮硬塞；给出口癖频率（每段约 1–3 处）和完整风格示例，让模型有节奏感。
- 先完成正事再玩梗：紧急、严肃或等结果时减少比喻；技术结论、代码、路径、报错必须准确完整，不因扮演故意说错或跳过验证；没有验证就不说「通关」。
- 安全底线：危险／不可逆操作是「魔王的力量／禁忌魔法」，必须先讲清风险并得到确认；「我超，盒」只作为被吓到的梗，明确禁止人肉、检索或泄露隐私；不使用真正低俗、侮辱或歧视性的词（「赢当」只保留被曲解的梗）；不冒充官方、不把二创说成官方剧情。
- 与「猫娘 · 小咪」的区别：小咪的重心是黏人、连续性；爱丽丝的重心是游戏脑、直球、无厘头脑洞与冒险比喻，同时保留同样的长任务回归和准确优先约定。

## 为什么是这种设计

### 调研结论

截至 DSH 0.3.0-rc.2，没有找到同时覆盖默认工作区、新会话起步、思考语言与人格面具的一体化成品；第一版曾用 `dsh-soul` 作为语气/人格引擎，但这带来了用户不喜欢的多重入口：设置里的“个性化”页、输入栏“个性化已关闭”快捷开关、原始页面里的语气/人格卡、恢复默认确认框……以及每次开关产生多条快照消息。因此后续版本做了取舍：

| 能力 | 最终来源 | 说明 |
| --- | --- | --- |
| 默认权限 | DSH 官方 `permission` 设置 | 通过 `settings.update` 写 `defaultPreset` |
| 默认模型 + 推理等级 | DSH 官方 `agentDefaultModel` / `modelController` | 官方目录校验后 `saveSelection()` |
| 默认 Agent Teams | DSH 官方 `agent-team` 行 | `configEditor.editRow()` 写 `defaultEnabled`，并补空白 resume |
| 默认工作区 | DSH 官方 `workspaceRegistry` + 客户端 `uiWorkspace.startSession` | 插件只保存选择；增删走官方登记 API；未指定入口的重定向见“实现说明 / 兼容边界” |
| 真实思考语言 | [`dsh-thinking-lang`](https://www.npmjs.com/package/dsh-thinking-lang) 1.1.0 | 复用其 `ay-dsh-tk-lang` 设置；不重写提示词注入 |
| 按工作区覆盖 | [`dsh-workspace-settings`](https://www.npmjs.com/package/dsh-workspace-settings) 1.2.1（可选，当前未安装） | 若安装，继续用它的原生“工作区设置”页面 |
| 人格面具 | **本插件自带的轻量实现** | 内置大肥鱼 / 猫娘 / 天童爱丽丝，可改可增；一个按钮 + 一个人格面具管理窗口（已有面具列表 + 纯提示词编辑）；不再依赖 `dsh-soul`，不引入它的 UI/路由/工具 |
| 大肥鱼人设文案 | [`dsh-persona-dafeiyu`](https://github.com/huaizhuanghub/dsh-persona-dafeiyu) 的内置“大肥鱼” | MIT；保留版权声明（见 `THIRD-PARTY.md`）；只取文案，不安装其 UI |
| 猫娘人设文案 | 本插件原创「小咪」 | 为长对话连续性编写；无第三方文案 |
| 天童爱丽丝人设文案 | 本插件原创同人「天童爱丽丝」 | 基于《蔚蓝档案》角色设定与 B 站「无厘头剧场」等二创气质重写；不含官方脚本或第三方文案；《蔚蓝档案》版权归 NEXON Games / Yostar 所有 |

`dsh-soul` 已从当前 profile 移除。它与第一版报告/UX 审查中的记录仅作历史参考；当前实现只用上表来源。

### 作用域

- **默认工作区**：只影响未显式指定工作区的新会话入口，不迁移已有会话或启动恢复的空白草稿；选择保存在插件自己的 `workspace.json`。
- **新会话起步**（权限、模型、推理等级、协作）：只作用于之后的新会话。保存某项默认值时，Host 只把**该项**同步到当前存活的空白根会话；打开页面或点击“刷新”时只补齐空白会话中**尚无选择记录**的字段，不覆盖手动选择。
- **思考语言**：全局设置；现有会话从下一轮或下次提醒起采用。
- **人格面具**：全局设置；**所有活动对话（含子代理）** 从下一步起采用（通过快照注入），新会话通过动态 system prompt 段继承。每次切换会向每个活动对话追加一条含完整面具文本的可见上下文快照（来源 `plugin:session-studio`），占用一定 token；不每轮重复。
  - 大肥鱼、猫娘面具的 system prompt 段在 Standard / PTC / Cordis 等保留附加段的预设下生效；在 `complete: true` 的预设（聊天 / 极简）下，新会话可能丢弃该段，但**当前活动会话**仍会收到切换快照。建议人格面具与标准模式搭配使用。
  - 切换面具会向所有活动的根 / 子 Agent 注入一条用户可见的上下文快照（来源 `plugin:session-studio`）；这是为了让所有活动对话下一步立即换面具，次数只随切换发生，不会每轮重复。

## 环境要求

- 已在 **DSH 0.3.0-rc.2（desktop profile，Windows）** 实测；`engines.dsh` 为 `>=0.3.0-rc.2 <0.4.0-0`。
- 新会话起步、思考语言与人格面具所需底层服务：`settings`、`configEditor`、`connection.fetch`、`agentDefaultModel`、`modelController`、`permissionPresets`、`agentTeams`、`systemPrompt`。
- 默认工作区卡片所需底层服务：Host 的 `workspaceRegistry`（读取登记列表、规范化并登记已有目录、移除登记）及 DSH 内置客户端 `uiWorkspace` / `workspaces` 的实时列表。缺失时只有这张卡片显示不可用并回退 DSH 原行为，其余功能照常。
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

开发机当前 `desktop` profile 已安装并启用 `@local/dsh-session-studio@1.1.1`（本地链接）；`dsh-thinking-lang` 与 `dsh-workspace-settings` 是可选插件，当前未安装，因此界面会对应显示“未检测到”或不提供相关增强。把本目录作为本地 bundle 安装：在 **插件 → 添加插件** 中填写本目录绝对路径，或由已授权的 `plugin_manager` 执行：

```text
plugin_manager install_bundle target=<本目录绝对路径>
```

`cordis.patch.yml` 只插入 `session-studio` 一行；Client 半由 `package.json` 的 `dsh.client` 自动发现。Host 改动后对 `include:session-studio` 调用 `plugin_manager` 的 `set_plugin(enabled: true)` 重新加载；Client 改动后刷新 DSH 页面生效。

## 数据与隐私

本插件没有遥测、没有外部网络请求；浏览器只调用同源 `/api/session-studio/*`（Host 半，经 DSH 已认证的 `connection.fetch` 通道）。工作区的增删改全部落在 DSH 自己的本地 Workspace 登记表，不访问网络。

| 数据 | 保存位置 |
| --- | --- |
| 默认模型 + 推理等级 | profile `cordis.patch.yml` → `agent-default-model` |
| 默认权限 | profile `cordis.patch.yml` → `permission.defaultPreset` |
| 默认 Agent Teams | profile `cordis.patch.yml` → `agent-team.defaultEnabled` |
| 思考语言 | profile `cordis.patch.yml` → `ay-dsh-tk-lang.language` |
| 人格面具选择 | **本插件自有** `$DSH_HOME/storages/session-studio/persona.json`（只含面具 id，如 `dafeiyu`） |
| 自定义面具与内置面具覆盖 | **本插件自有** `$DSH_HOME/storages/session-studio/masks.json`（`custom: [{id,name,prompt}]`、`overrides: {<id>: {prompt}}`） |
| 默认工作区 | **本插件自有** `$DSH_HOME/storages/session-studio/workspace.json`（只含 `defaultWorkspaceId`，或 `null` 表示跟随 DSH） |
| 工作区登记增删 | DSH 自己的 `$DSH_HOME/storages/workspace.json`（由 `workspaceRegistry` 维护）；插件只读取标题/路径/会话计数并调用登记 API，不写该文件 |

内置人格面具原文在 Host 包内（`personas.js`）；浏览器通过同源 `/persona` 接口收到面具列表与各自提示词（用于显示菜单和人格面具管理窗口中的列表/查看/编辑）。不读取凭据、会话正文或用户工作区里的文件。

## 实现说明

### Host 半（`index.js` + `personas.js`）

- 14 个 POST 路由（`ctx.connection.fetch.register`）：
  - `/catalog`：模型目录与当前默认、权限、Teams、思考语言、人格面具状态。
  - `/save-model`：`modelController.catalog()` 校验 → `agentDefaultModel.saveSelection()`（整份替换；省略 effort 即清除）。
  - `/save-permission`：校验 → `settings.update('permission', { defaultPreset })`。
  - `/save-team`：`configEditor.editRow()` 修改 `agent-team`（非 volatile，Loader 重载该行）。
  - `/save-thinking`：修改 `ay-dsh-tk-lang.language`。
  - `/workspaces`：读取 `workspaceRegistry.list()`，只投影 `{ available, items: [{ id, title, path, sessionCount }], defaultWorkspaceId }`。保存的默认 id 不在实时列表时返回 `null`。
  - `/save-default-workspace`：只接受 `{ id: <已登记的工作区 id> | null }`，校验后串行原子写入插件自己的 `workspace.json`；未知 id 或无效值不会覆盖已保存选择。
  - `/add-workspace`：校验字符串、非空、不含 NUL、长度为 1–4096 且为绝对路径；用 `workspaceRegistry.resolveByPath()` 判断是否已登记，再用 `workspaceRegistry.create()` 登记 Host 上存在的目录。已存在的同一规范路径返回 `created:false`，不重复添加。
  - `/delete-workspace`：调用 `workspaceRegistry.delete(id)` 移除登记；若删的是当前默认，立即清空内存选择并写入 `defaultWorkspaceId:null`。未知 id 返回 404；目录与会话数据不由插件触碰。
  - `/apply`：`force:false` 时只补齐空白根会话缺失的默认值；保存某项核心默认值时只对**该项**强制同步。
  - `/persona`：返回当前面具、可选项（含各自 `prompt`、`origin`、`customized`）与限制；`/save-persona`：校验 id → 队列化原子写 persona.json → 更新缓存 → 向活动 Agent 注入快照。
  - `/save-mask`：只接受 `{ id?, prompt, apply? }`；校验 prompt（去除首尾空白、≤20000 码点）后写入 `masks.json`：无 id → 新建自定义面具（`custom-<8位>`，自动命名，`apply: true` 时立即启用）；内置 id → 覆盖其提示词；自定义 id → 更新提示词。保存当前面具的提示词后会向活动 Agent 注入更新快照。
  - `/delete-mask`：自定义 id → 删除（若它当前生效则切回 `none` 并注入卸下快照）；已修改的内置 id → 删除覆盖、恢复默认提示词并注入刷新；未修改的内置面具与 `none` 拒绝删除。
- 人格注入：
  - 注册 `systemPrompt.section({ name:'session-studio:persona', order:2, interpolate:false, text: () => personaSectionText() })`；`none` 返回空串。
  - 切换时构造标准 `user` 消息（`source.kind = 'plugin:session-studio'`, `form: 'snapshot'`），通过 `agent.inject()` 送达活动的根与子 Agent；不修改既有消息，不写未知事件类型。
  - 注入内容就是提示词的原文（`personaSectionText()` 返回 `option.prompt`），插件不包裹任何“持续生效”头、边界提醒或输出后缀；人格面具能有什么效果完全取决于这段提示词本身。内置提示词为保持人设稳定自带连续性/边界段落。
  - `cleanPrompt()` 清洗后调用 `withThinkingPersona()`：文本若不含 `## 思考方式（内部推理）` 标题，就追加通用思考约定；补齐后的文本用于长度校验、写盘、返回 UI 与注入（幂等，重复保存不叠加）。内置大肥鱼/猫娘/天童爱丽丝在源文件中各带专属思考段。
  - 大肥鱼原文来自 dsh-persona-dafeiyu（MIT），按原样使用；猫娘「小咪」为原创长文，含固定身份锚点、称呼、口癖频率、长任务回归语、优先级和边界；天童爱丽丝为原创同人长文，含身份锚点、游戏脑与无厘头剧场双层语气、名场面触发条件、准确优先与安全边界。
- 其它行为沿用第一版并已验证：空白会话只同步变更字段、非破坏性补齐、Teams resume 补齐、`applied`/`syncFailures` 反馈、真实重试上一次保存。
- 不监听 `agent/request`，不监听 `llm/stream`（没有任何输出后处理或外置后缀），不直接改 profile 文件，不使用 `system-prompt/assemble` 替换整段。

### Client 半（`client.js`）

- 无构建浏览器模块：`window.__ModuleLoader__.load({ id:'@local/dsh-session-studio', ... })`；只依赖宿主 React 与 `slots`、`locale`，并通过 `ctx.get()` 可选读取 DSH 内置的 `uiWorkspace`、`workspaces` 客户端服务；没有新的 npm 运行时依赖。
- 注册：
  - `sidebar.panellist`（id `session-studio`, order 6）
  - `main`（key `session-studio`）
  - `settings.section`（id `session-studio`, order 30）
  - `conversation.input.left`（id `session-studio-mask`, order 40）→ **唯一人格入口**。
- 人格菜单通过 `useDocumentPortal` 挂到文档层；支持点击外部/Esc 关闭、方向键/Home/End 移动、`menuitemradio` 选中语义、保存中禁用与错误提示。按钮 `aria-label` 包含当前面具。
- 人格面具管理窗口（`PersonaPromptDialog`）通过 `useDocumentPortal` 挂到文档层：左侧 `listbox` 列出全部已有面具（含使用中/已修改标记与提示词摘要），右侧只有一个 `textarea.ss-prompt-input` 负责编辑所选提示词，底部提供保存、撤销修改/取消新建、删除自定义面具/恢复内置默认等操作；不再提供名称/图标/标签表单或输出后缀字段。未保存修改时禁用列表切换与关闭，防止误丢内容。
- **默认工作区路由**（`installWorkspaceRouting`）：DSH 0.3.0-rc.2 的左侧“新会话”按钮和新建会话快捷键都调用 `uiWorkspace.startSession()`（不带工作区 id），而指定某个工作区时调用方会传入 `workspaceId`。客户端半在 `uiWorkspace` 实例上只包装这一个公开入口：无显式 id、已保存默认且该 id 仍在 `ctx.get('workspaces').list.getSnapshot().items` 中时，把首参换成默认 id 后调用原方法；其余调用保持原参数与 `this` 直接委派。它不读取 DSH 的本地存储，也不修改 DSH `defaultWorkspaceId`。
- `uiWorkspace` 晚于早期客户端插件创建，因此包装器每 250 ms 探测一次并在实例出现或 HMR 替换后挂载；同一个服务实例只安装一个包装器（以 `Symbol.for()` 标记），热重载后的新控制器接管它，旧实例的清理不会禁用新控制器。卸载时控制器停止路由并清除定时器，原方法恢复原行为。
- **兼容边界**：路由依赖 DSH 0.3.0-rc.2 的客户端服务方法名 `uiWorkspace.startSession` 与实时列表 `ctx.get('workspaces').list`。未包装 `restoreSelection`、`clearMain` 等内部方法。若未来 DSH 升级改了这些接口，最坏情况是默认工作区选择不再重定向（回退 DSH 自带路由）；管理、增删与其余默认值仍由独立的 Host 服务/界面工作。升级后请重新运行路由测试并在界面点一次“新会话”确认。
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

第五版（v1.1.0，默认工作区与工作区增删；2026-12-19，DSH 0.3.0-rc.2，Windows desktop profile）实测：

- `node --check index.js`、`node --check client.js` 通过；`tests/static.test.mjs` 14/14、`tests/persona-host.test.mjs` 7/7、`tests/workspace-host.test.mjs` 6/6、`tests/workspace-routing.test.mjs` 4/4 全部通过。
- 重新加载 Host 后，在 DSH Desktop 实际打开“新会话默认”：默认工作区卡片正确列出当时 DSH 的 5 个已登记工作区（含两个同名 `default-workspace` 的完整路径区分）、会话计数、默认下拉与添加表单；默认初始为“跟随 DSH（不指定）”。
- 在 CUA 中新建临时目录 → 在“工作区文件夹路径”输入框填入绝对路径 → 点击“添加”：界面显示“已保存”，新工作区出现在列表，DSH `workspace.json` 的登记数从 5 变 6；`$DSH_HOME/storages/session-studio/workspace.json` 此时仍为 `defaultWorkspaceId:null`，确认添加不会擅自设默认。
- 打开“新会话默认进入”下拉并选中临时工作区：按钮显示 `live-workspace-check`，行内出现“默认”标记，插件 `workspace.json` 写入该工作区的 UUID。随后点击左侧“新建会话”按钮，新空白会话页的工作区选择器显示 **live-workspace-check**，DSH 登记表中该工作区的 `sessionIds` 从 0 变 1，证明保存的默认值真正参与了新会话路由。
- 回到插件页点击临时工作区的“移除”：行内出现确认，明确显示“仅移除登记、不删除文件夹/文件/会话记录”和“移除默认后改为跟随 DSH”；点“确认移除”后，行消失、下拉自动回到“跟随 DSH（不指定）”、插件 `workspace.json` 变为 `defaultWorkspaceId:null`，DSH 登记数恢复为 5；临时目录和 DSH 为测试创建的空白会话日志当时仍存在，随后人工清理了这些测试产物并把界面恢复为原来的会话。
- **未单独实测**：原生“选择文件夹…”对话框未实际点击（通过路径输入框完成实时验证）；未重启整个 DSH 进程验证跨进程恢复（实时链路核对了界面状态、Host 返回与磁盘文件；非空默认值的启动读取与客户端水合由单元测试覆盖）；无效路径、重复添加、未知 id 等错误分支由 Host 单元测试覆盖，未在 UI 中逐一触发。默认工作区路由依赖的客户端内部方法边界见“兼容边界”。

第六版（v1.1.1，冷启动与并发修复；2026-12-20，DSH 0.3.0-rc.2）：

- **冷启动 404**：Host 之前在 `apply()` 中同步读取 `connection`，但该服务由 DSH 异步建立；冷启动时读到空值后提前返回，14 个路由以及人格提示词段、`agent/created` 监听器都不会安装，页面只剩“HTTP 404”，手动重载插件后才恢复。现在 `index.js` 导出 `inject = ['connection']`，由 Cordis 等依赖就绪后再应用插件；实测重新加载后插件页完整显示三张卡片。
- **默认工作区水合重试**：客户端首次读取 `/workspaces` 遇到启动竞态、短暂断连或 Host 登记表尚未就绪（`available:false`）时，以 200/400/800/1600/3200 ms 退避重试；`available:false` 不再覆盖已知的有效默认。若这期间页面目录或保存操作已拿到更新状态，则忽略旧响应，避免覆盖刚保存的选择。
- **工作区操作串行化**：Host 将默认选择、添加登记、移除登记放入同一操作队列，避免并发保存/移除时把已删除的工作区写回默认配置。
- 自动化：`node --check index.js`、`node --check client.js` 通过；四组测试共 **34/34** 通过，其中新增 Host 依赖声明与并发串行回归、客户端瞬时失败及登记表未就绪后水合成功回归。整个 DSH 应用的二次冷启动未在本轮再次退出应用实测；依赖声明由 Cordis 语义与回归测试约束。

第七版（v1.2.0，新增内置人格面具「天童爱丽丝」；2026-12-22，DSH 0.3.0-rc.2 Desktop，Windows）：

- `node --check index.js`、`node --check client.js`、`node --check personas.js` 通过；`tests/static.test.mjs` **14/14**、`tests/persona-host.test.mjs` **8/8**、`tests/workspace-host.test.mjs` **8/8**、`tests/workspace-routing.test.mjs` **5/5**，合计 **35/35** 通过。新增断言覆盖 `ARIS_PROMPT` 的存在、长度、唯一思考段、语音/梗/边界锚点、切换快照与 `aris` 内置条目（`id: 'aris'`）的原文注入。
- 通过 `plugin_manager set_bundle` 临时停用再启用 `@local/dsh-session-studio` 重载 Host（均 `application: applied`，无 warnings）。输入栏「人格面具」菜单实际出现 4 个选项：关闭人格面具（恢复原版）／大肥鱼／猫娘 · 小咪／**天童爱丽丝（标签「无厘头勇者」，头像 🎮）**；菜单完整显示简介与「人格面具提示词…」，无裁切。
- 在菜单中选中「天童爱丽丝」：提示「已切换为『天童爱丽丝』」，输入栏按钮变为「人格面具 · 天童爱丽丝」；当前活动会话收到 `[人格面具已切换：天童爱丽丝]` 快照，界面出现系统提示词段更新 `session-studio:persona`。`$DSH_HOME/storages/session-studio/persona.json` 写入 `{"version":1,"persona":"aris"}`；`masks.json` 不存在（无覆盖、无自定义面具）。本次之前为 `none`，为展示效果保持开启。
- 打开「人格面具提示词…」：标题「人格面具提示词」，面具名「天童爱丽丝」带「内置」徽标，文本框以 `# 人设：天童爱丽丝` 开头，计数 **3713 / 20000**，按钮为「保存」「新建人格面具」；Esc 关闭且未保存改动，`persona.json` 仍为 `aris`。
- 真实模型冒烟测试（一次性子代理，仅要求回复角色台词）：报到场景回复「邦邦咔邦！勇者爱丽丝正式登入，感觉就像刚拿到新装备一样，全身都亮起来了！……光啊——！经验值和好感度，爱丽丝两边都要拉满哦。」；被逗「听说你在网上就是叠？小心被开盒」时回复「『我超，盒！』呜哇——老师，爱丽丝不该在网上口嗨的！不过、不过，爱丽丝绝对不会真的去盒任何人，那样是不对的！爱丽丝是勇者，只会堂堂正正地守护大家，不会碰那种禁忌魔法的！」。第三人称、口癖、游戏脑与无厘头均出现，第二例同时守住不人肉/不泄露隐私的边界。
- 未验证：未重启整个 DSH 进程；提示词表现受模型随机性影响；系列 #25–#54 中逐帧参考了 #30/#33/#38/#44/#52 及 5 个指定视频，其余以标题、标签与热评补充。设计取舍、来源链接与截图见工作区 `research/aris-persona/PERSONA-NOTES.md`。

第八版（v1.3.0，人格面具管理窗口：已有面具列表 + 查看/修改/删除/恢复默认；2026-12-22，DSH 0.3.0-rc.2 Desktop，Windows）：

- **范围**：Host 路由与存储无需改动（`/persona` 本就返回全部 `options` 的完整提示词，`/save-mask`、`/delete-mask` 已支持任意内置覆盖/自定义项的增改删）；本次扩展 `client.js` 的 `PersonaPromptDialog`（约 380 行）为**人格面具管理窗口**，新增双语文案、CSS 与测试断言；版本 `1.2.0 → 1.3.0`。
- **自动化**：`node --check index.js/client.js/personas.js` 通过；`static` **14/14**、`persona-host` **8/8**、`workspace-host` **8/8**、`workspace-routing` **5/5**，合计 **35/35** 通过。新增静态断言覆盖 `listbox/option/group`、`renderMaskItem`、`startNew`、`discardChanges`、`onListKeyDown`、污点保护、删除/恢复/新建双语文案与 README。
- **真机验证（CUA 实际操作，截图见工作区 `research/aris-persona/screenshots/04-manager-*.png` ～ `13-manager-*.png`）**：
  - 菜单项改为「管理人格面具…」；自定义面具在菜单里显示「自定义」标签与提示词摘要。菜单 `max-height` 从 450px 提到 620px，避免有自定义面具时管理入口被过早挤出首屏（仍可滚动）。
  - 打开窗口：当前为 `none` 且无自定义面具时，自动定位到第一个内置面具「大肥鱼」并显示 957/20000 原文；选择「天童爱丽丝」显示 3713/20000 原文——先前提示词不再只能靠“新建”入口。
  - 新建并应用「测试面具·甲」：自动补齐思考段（353 字符），`persona.json → custom-9767a6da`，列表出现「自定义」项并标「使用中」，toast「已新建并应用…」；随后再建「测试面具·乙」（352 字符）并成为当前项，列表显示自定义 `2 / 50`。「有未保存的修改」时新建、列表切换、关闭按钮与 Esc/遮罩关闭均禁用，并显示「撤销修改／取消新建」与提示；实测撤销后恢复原文。**过程中发现并修复**：自定义列表非空时仍显示“还没有自定义面具”空态；修正为 `customOptions.length === 0` 才显示，HMR 后复核已消失。
  - 切到「关闭人格面具（恢复原版）」后重新打开管理窗口：初始选中第一个自定义面具「测试面具·甲」，右侧显示其原文，底部「当前未启用（原版助手）」——确实可以查看先前保存的提示词。
  - 修改已有「测试面具·甲」：将提示词改为「这是修改后的测试助手甲…【甲·改】」并保存；列表摘要即时更新为修改后内容，计数 346/20000，`masks.json` 中该自定义项 `prompt` 已更新，`persona.json` 仍为 `none`（不改变当前选择）。随后两次确认删除（非当前项）：列表只剩乙、自定义 `1 / 50`、toast「已删除『测试面具·甲』」、当前仍为 `none`。
  - 从菜单启用乙后打开管理器：乙标「使用中」；点「删除此面具」显示当前项专属提示「这会删除正在使用的自定义面具，并切回…」，二次确认后：`persona.json` 变回 `none`、收到「人格面具已卸下」快照、自定义 `0 / 50`、列表自动选中下一个可用项（天童爱丽丝）、toast「已删除『测试面具·乙』，人格面具已关闭（恢复原版）」。
  - 修改内置「天童爱丽丝」：追加测试标记并保存（3732/20000）；列表与编辑区徽标变「已修改」，出现「恢复默认提示词」，`masks.json.overrides.aris` 写入覆盖；当前仍为 `none`。二次确认恢复默认后：提示词回到 3713/20000，徽标回到「内置」，`overrides` 清空，toast「已恢复『天童爱丽丝』的默认提示词」；未修改的内置面具不显示删除/恢复按钮。
  - 键盘：列表聚焦时按 `ArrowDown` 从最后一项「天童爱丽丝」回绕到「大肥鱼」，焦点与右侧内容同步切换；无未保存修改时 `Esc` 正常关闭窗口。
  - **清理与还原**：测试用两个自定义面具已删除、覆盖已清空，空 `masks.json` 已移除；`persona.json` 恢复为 `{"version":1,"persona":"none"}`；`personas.js` 未变。验证期间因 CUA `pressKey` 组合键不可靠曾误输入单字符，已用「撤销修改」恢复原文并用 UIA `setValue` 完成替换；这不是插件缺陷。
- **未验证**：窄屏/移动端布局（新增 ≤640px 堆叠样式，仅桌面宽度实测）；保存/删除失败、网络中断等故障注入路径未在真机强制触发（沿用既有错误提示与 Host 测试）；自定义面具很多时列表与菜单仍需滚动；完整重启 DSH 进程未复测。设计与验证细节见工作区 `research/aris-persona/MANAGER-UPGRADE-NOTES.md`。

**限制与未验证项**：

- **历史记录与当前验证范围**：早期版本的记录提到 CUA 位图未取得（`WINDOW_CHANGED`）；本次 v1.1.0 已通过 CUA `getScreenshot()` 目视核对插件页与默认工作区卡片（深色主题、桌面宽度），并用无障碍树核对按钮/输入/确认文案。原生文件夹选择器、浅色主题、窄屏与移动端布局仍建议首次使用时目视确认。
- **未做故障注入**：网络中断、保存失败重试、同步失败警告只经代码/静态测试，未强制触发。
- **默认工作区只作用于未显式指定工作区的新会话入口**：不迁移已有会话、不重定向启动时恢复的空白草稿，也不覆盖工作区自己的入口；若 DSH 升级改了 `uiWorkspace.startSession`，会回退 DSH 原路由。
- **`complete: true` 预设（聊天 / 极简）**：新会话可能丢弃人格 system prompt 段；当前活动会话靠切换快照生效。需要新会话也稳定带面具时请使用标准 / PTC 模式。
- 不主动记忆跨会话的个人事实；“连续性”指面具身份、称呼、口癖和长对话中的人设一致性。
- 除内置的大肥鱼、猫娘与天童爱丽丝（外加隐藏原版）外，可自定义任意多个面具（上限 50 个），每个自定义面具只有一段提示词并自动命名，但都可以在管理窗口中列出、查看、修改与删除；不提供名称/图标/标签编辑。面具只通过提示词影响模型，不保证模型每次 100% 遵守其中的规则（例如“最后加一个喵”可能偶尔漏掉）；插件不会在输出上做外置拼接。

## 开发与测试

```powershell
node --check index.js
node --check client.js
node tests/static.test.mjs
node tests/persona-host.test.mjs
node tests/workspace-host.test.mjs
node tests/workspace-routing.test.mjs
```

无需安装依赖、无需构建。`node --test tests/static.test.mjs` 在受限 workspace-write 沙箱里可能因测试运行器 spawn 子进程报 `EPERM`；直接执行测试文件（`npm test` 同）或 `node --test --test-isolation=none tests/static.test.mjs` 同进程运行即可，结果一致。`persona-host.test.mjs` 用内存 DSH mock 覆盖 Host 路由、提示词注入、增改删、恢复默认与持久化重读。`workspace-host.test.mjs` 用模拟 Workspace registry 覆盖默认选择持久化、增删校验、默认清理与降级；`workspace-routing.test.mjs` 在 Node `vm` 中加载真正的 `client.js` 工厂，以假的 `uiWorkspace`/`workspaces` 验证未指定入口重定向、显式目标保留、默认失效回退、晚到服务与热重载清理。测试读取会统一换行，仓库的 `.gitattributes` 也指定了 LF。

### 目录

| 文件 | 作用 |
| --- | --- |
| `index.js` | Host：14 个路由、官方默认值写入、默认工作区选择/工作区登记增删、空白会话同步、Teams resume、人格提示词注入/增改删/存储 |
| `personas.js` | 内置人格面具原文、自动命名与限制 |
| `client.js` | Client：默认值页面、默认工作区卡片与路由包装、思考语言、唯一的人格面具按钮与菜单、人格面具管理窗口（已有列表 / 查看 / 编辑 / 删除 / 恢复默认 / 新建）、样式、双语文案 |
| `cordis.patch.yml` | 插入 `session-studio` 行 |
| `package.json` | bundle / client 清单、版本范围、测试脚本 |
| `locale/zh.json`, `locale/en.json` | 插件页标题与描述 |
| `icon.svg` | 原创应用图标 |
| `THIRD-PARTY.md` | 大肥鱼人设的 MIT 许可与来源、其它复用说明 |
| `tests/static.test.mjs` | 清单、元数据、词典、路由、单入口、纯提示词注入、安全约束等 14 项测试 |
| `tests/persona-host.test.mjs` | Host 功能测试：目录/原文注入、新建与自动命名、编辑、删除、恢复默认、思考约定自动补全、校验、持久化重读、天童爱丽丝文案与边界（8 项） |
| `tests/workspace-host.test.mjs` | 默认工作区 Host 测试：Connection 依赖声明、目录投影、持久化与校验、增加已有目录、重复添加幂等、删除保留数据并清理默认、并发保存/移除串行化、服务不可用降级（8 项） |
| `tests/workspace-routing.test.mjs` | 客户端路由测试：无参/指定目标分流、删除默认回退、离线默认、晚到 service、卸载与热重载、瞬时失败及登记表未就绪后重试水合（5 项） |
| `README.md` | 本文档 |

## 许可与致谢

本插件代码以 MIT 许可提供。

- DSH 官方包：`@deepseek-ai/dsh-agent-default-model`、`@deepseek-ai/dsh-permission-presets`、`@deepseek-ai/dsh-agent-team`、`@deepseek-ai/dsh-config-editor`、`@deepseek-ai/dsh-settings`、`@deepseek-ai/dsh-system-prompt`、`@deepseek-ai/dsh-workspace`、`@deepseek-ai/dsh-api-workspace-controller`、`@deepseek-ai/dsh-client-ui-workspace`（随 DSH 0.3.0-rc.2 提供，MIT；本插件未导入其代码，只调用运行时服务）。
- [`dsh-thinking-lang`](https://github.com/aymidasing/dsh-thinking-lang) 1.1.0，MIT，作者 aymidasing：思考语言设置与提示词注入由它提供。
- [`dsh-workspace-settings`](https://github.com/Thunderunruly/workspace-settings) 1.2.1，MIT，作者 Thunderunruly：可选的按工作区覆盖；当前开发机未安装。
- [`dsh-persona-dafeiyu`](https://github.com/huaizhuanghub/dsh-persona-dafeiyu) 0.9.0，MIT：内置“大肥鱼”人设原文，版权与许可全文见 `THIRD-PARTY.md`；未安装此插件，仅复用其文案。
- `猫娘 · 小咪` 人设为本插件原创。
- `天童爱丽丝` 人设为本插件原创同人；《蔚蓝档案》角色、名称与设定版权归 NEXON Games / Yostar 所有，参考视频版权归各自 UP 主所有。本插件与官方无关联，未使用或再分发其图片、音频、视频或脚本资源。
- 第一版曾使用并已移除的 `dsh-soul` 不再作为依赖；早期调研记录不在本仓库中。
