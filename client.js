/* global window, document, fetch, setTimeout, clearTimeout, requestAnimationFrame, cancelAnimationFrame */
/**
 * Client half of the new-session studio.
 *
 * The page is a thin, themed control surface over settings-owned by others:
 *   - DSH's agent-default-model / permission / agent-team (via the Host half)
 *   - dsh-thinking-lang's ay-dsh-tk-lang language (via the Host half)
 *
 * Persona masks are reduced to one "人格面具" button in the composer tool row
 * and one prompt dialog: the prompt text shown there is the whole injected
 * persona. Switching, editing, creating, restoring and deleting masks all talk
 * only to this plugin's Host half; prompts and the persisted selection live
 * there. No separate personalization page exists.
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-session-studio',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React
    const NS = 'sessionStudio'
    const PANEL_ID = 'session-studio'
    const API = '/api/session-studio'

    const ZH = {
      panel: '新会话默认',
      nav: '新会话默认',
      title: '新会话默认',
      subtitle: '把新会话的起步方式一次调好：默认工作区、权限、模型、推理等级与协作，并管理思考语言。人格面具在对话输入栏的「人格面具」按钮里切换与编辑提示词。',
      scope: '即时保存',
      maskButton: '人格面具',
      maskButtonActive: '人格面具 · {name}',
      maskAria: '人格面具：{name}。点击切换',
      maskAriaNone: '人格面具：未启用（原版助手）。点击选择',
      maskTitle: '人格面具',
      maskSubtitle: '选一个面具后会持续生效，直到你再次切换。',
      maskFooter: '全局生效：所有活动对话（含子代理）从下一步起采用，新会话自动继承。每次切换或更新会在每个活动对话追加一条可见的人格面具快照。',
      maskLimit: '人格面具通过提示词生效；聊天 / 极简模式的新会话可能不继承，建议使用标准模式。',
      maskSaving: '正在保存…',
      maskPartial: '已保存，但有 {count} 个活动对话未收到切换快照；可重试或稍后再切换一次。',
      maskStale: '刷新面具列表失败，显示的是上次读取的值：{message}',
      maskLoading: '正在读取人格面具…',
      maskLoadError: '无法读取人格面具：{message}',
      maskSaveError: '切换人格面具失败：{message}',
      maskSaved: '已切换为「{name}」',
      maskSavedNone: '已关闭人格面具，恢复原版助手',
      maskActiveHint: '当前生效',
      maskRetry: '重试',
      maskOptNone: '关闭人格面具（恢复原版）',
      maskOptNoneDesc: '不套用任何人设，恢复 DSH 默认助手风格。',
      maskOptFish: '大肥鱼',
      maskOptFishDesc: '傲娇又心软的 AI 大肥鱼，爱吃白饭、偷偷加餐；社区高人气人设。',
      maskOptFishTag: '社区热门',
      maskOptCat: '猫娘 · 小咪',
      maskOptCatDesc: '黏人又可靠的猫娘搭档；固定身份与口癖，长对话连贯性优先。',
      maskOptCatTag: '连续性优先',
      maskOptAris: '天童爱丽丝',
      maskOptArisDesc: '从废墟里醒来的游戏脑勇者；把日常当任务、把老师当队友，天真直球，偶尔发动无厘头剧场的混沌脑洞。',
      maskOptArisTag: '无厘头勇者',
      maskManage: '管理人格面具…',
      maskManagerTitle: '人格面具管理',
      maskManagerSub: '查看、修改或删除已有面具的提示词，也可以新建一个面具。',
      maskPromptTitle: '人格面具提示词',
      maskPromptEditHint: '这段文本就是注入模型思考与回复的提示词（含思考方式约定）。保存后，现有对话从下一步起生效。',
      maskPromptNew: '新建人格面具',
      maskPromptNewHint: '写一段提示词并保存：它会成为一个新面具并立即启用，系统会自动补齐「思考方式（内部推理）」；名称取自首个标题或首行。',
      maskPromptPlaceholder: '在这里输入或粘贴人格面具提示词……',
      maskPromptSave: '保存',
      maskPromptSaveNew: '保存并使用',
      maskPromptCreate: '新建人格面具',
      maskPromptBack: '返回当前面具',
      maskPromptClose: '关闭',
      maskPromptDelete: '删除此面具',
      maskPromptReset: '恢复默认提示词',
      maskPromptConfirmDelete: '再点一次确认删除',
      maskPromptConfirmReset: '再点一次确认恢复默认',
      maskPromptCancel: '取消',
      maskPromptUndo: '撤销修改',
      maskPromptCancelNew: '取消新建',
      maskPromptDirty: '有未保存的修改',
      maskPromptUnsavedHint: '有未保存的修改：请先保存，或点「撤销修改／取消新建」后再切换面具。',
      maskPromptDeleteHint: '删除后会从列表中移除，无法恢复。',
      maskPromptDeleteHintActive: '这会删除正在使用的自定义面具，并切回「关闭人格面具（恢复原版）」。',
      maskNewBadge: '新面具',
      maskInUse: '使用中',
      maskListLabel: '已有面具',
      maskListBuiltin: '内置面具',
      maskListCustom: '自定义面具',
      maskListCustomCount: '{count} / {max}',
      maskListEmpty: '还没有自定义面具，点上方「新建人格面具」开始。',
      maskListCurrent: '当前使用：{name}',
      maskListCurrentNone: '当前未启用（原版助手）',
      maskCustomLimit: '自定义面具已达上限（{max} 个）',
      maskBuiltin: '内置',
      maskCustom: '自定义',
      maskModified: '已修改',
      maskSavedPrompt: '已保存「{name}」的提示词',
      maskSavedNew: '已新建并应用「{name}」',
      maskRestoredPrompt: '已恢复「{name}」的默认提示词',
      maskDeletedPrompt: '已删除「{name}」',
      maskDeletedActivePrompt: '已删除「{name}」，人格面具已关闭（恢复原版）',
      maskSavePromptError: '保存失败：{message}',
      maskPromptRequired: '请填写人格面具提示词。',
      maskPromptResetHint: '恢复默认提示词会丢弃你的修改。',
      maskCounter: '{count} / {max}',
      refresh: '刷新',
      refreshing: '刷新中…',
      loading: '正在读取当前默认值…',
      retry: '重试',
      saveFailed: '保存失败：{message}',
      refreshFailed: '刷新失败：{message}',
      statusIdle: '更改会立即保存',
      statusSaving: '正在保存…',
      statusSaved: '已保存',
      statusSavedSynced: '已保存 · 已同步 {count} 个空白会话',
      applyFailed: '无法同步空白新会话：{message}',
      syncPartial: '默认值已保存，但有 {count} 个空白会话未能同步，它们可能保留旧值；请重试或稍后再保存一次。',
      loadFailed: '无法读取新会话默认值',
      loadFailedHint: '请确认插件已正确加载；若问题持续，可在 设置 → 插件 中重新启用本插件。',
      coreTitle: '新会话起步',
      coreSubtitle: '仅影响之后的新会话：决定它们开始时使用的权限、模型、推理深度与协作方式；已经开始的对话不受影响。',
      coreSource: 'DSH 原生服务',
      permission: '默认权限',
      permissionHint: '新会话允许执行哪些操作，以及是否需要你的批准。',
      model: '默认模型',
      modelHint: '新会话第一次请求使用的模型；切换模型时会同时采用该模型的默认推理等级。',
      effort: '推理等级',
      effortHint: '推理越深，通常越慢、消耗也越高。',
      effortNeedsModel: '先选择可用模型',
      effortModelDefault: '模型默认',
      effortNone: '该模型没有可选推理档位',
      effortUnavailable: '模型目录不可用，暂时无法调整。',
      effortModelUnavailable: '模型目录不可用',
      permissionUnavailable: '权限目录不可用，暂时无法修改默认权限；其他默认值仍可调整。',
      teamUnavailable: 'Agent Teams 服务不可用，暂时无法修改协作默认值；其他默认值仍可调整。',
      modelUnavailable: '模型目录服务暂时不可用，其他默认值仍可调整。',
      team: '智能体协作',
      teamHint: '开启后，新会话会启用 Agent Teams 共享任务板，可委派队友分工；会增加 token 消耗。',
      teamOn: '开启',
      teamOff: '关闭',
      teamEffectOn: '之后的新会话默认开启智能体协作。',
      teamEffectOff: '之后的新会话默认关闭智能体协作；仍可在单个会话里随时打开。',
      thinkingTitle: '思考语言',
      thinkingSubtitle: '全局生效：让模型用中文或英文进行内部推理与规划；现有会话从下一轮或下次提醒起采用。',
      thinkingSource: 'dsh-thinking-lang',
      thinkingLabel: '推理与规划语言',
      thinkingHint: '这是对模型推理语言的提示词引导，不翻译已经生成的内容，也不保证模型每次都遵守。',
      thinkingAuto: '自动',
      thinkingZhCN: '简体中文',
      thinkingZhTW: '繁體中文',
      thinkingEn: 'English',
      thinkingNote: '由 dsh-thinking-lang 注入规则与提醒。选「自动」时先跟随系统语言，再跟随界面语言。使用聊天或极简模式时，该插件依赖提醒生效；完整选项在 设置 → 通用设置 → 思考语言。',
      thinkingUnavailable: '未检测到 dsh-thinking-lang，暂时无法切换真实推理语言。请在插件页安装并启用它。',
      workspaceTitle: '默认工作区',
      workspaceSubtitle: '选择新会话默认进入的工作区，也可以在这里把已有文件夹添加到 DSH，或移除不再需要的工作区登记。',
      workspaceSource: 'DSH Workspace',
      workspaceDefaultLabel: '新会话默认进入',
      workspaceDefaultHint: '选定后，左侧「新会话」和新建会话快捷键会进入这个工作区；从某个工作区单独打开新会话时仍使用那个工作区。未指定时保持 DSH 原有行为。',
      workspaceFollow: '跟随 DSH（不指定）',
      workspaceFollowDesc: '优先当前会话所在的工作区，没有时使用最近活跃的工作区。',
      workspaceUnavailable: '当前配置中无法使用 DSH 的 Workspace 登记服务，因此暂时不能选择、添加或移除工作区；其他默认值仍可调整。',
      workspaceEmpty: '还没有登记的工作区。可以在下面添加一个已有文件夹。',
      workspaceListLabel: '已登记的工作区',
      workspaceDefaultBadge: '默认',
      workspaceSessions: '{count} 个会话',
      workspaceAddLabel: '添加已有文件夹',
      workspacePathHint: '填写 Host 上已存在的文件夹完整路径。添加只会登记工作区，不会移动或复制文件；移除也不会删除文件夹或会话记录。',
      workspacePathLabel: '工作区文件夹路径',
      workspacePathPlaceholder: '例如 D:\\Projects\\my-app',
      workspacePick: '选择文件夹…',
      workspacePickUnavailable: '当前环境没有可用的文件夹选择器，请直接填写 Host 上的绝对路径。',
      workspacePickFailed: '无法打开文件夹选择器：{message}',
      workspaceAdd: '添加',
      workspacePathRequired: '请先填写要添加的文件夹绝对路径。',
      workspaceRemove: '移除',
      workspaceRemoveAria: '移除工作区 {title}',
      workspaceRemoveTitle: '移除工作区「{title}」？',
      workspaceRemoveDefaultNote: '它正被选为默认工作区；移除后，新会话会改为跟随 DSH。',
      workspaceRemoveNote: '只移除 DSH 中的工作区登记，不会删除文件夹、文件或会话记录。',
      workspaceRemoveConfirm: '确认移除',
      workspaceCancel: '取消',
      workspaceActionFailed: '操作失败：{message}',
      workspaceStatusIdle: '选择后立即生效',
      footerNote: '「新会话起步」只作用于之后的新会话；已经开始的对话保留原权限、模型、推理等级与协作设置。默认工作区只改变未指定工作区的「新会话」操作，不会迁移正在进行的对话或应用启动时恢复的空白草稿。思考语言是全局设置，现有会话也会从下一轮或下次提醒起生效。人格面具在对话输入栏的「人格面具」按钮中切换与编辑提示词。工作区设置中的覆盖值（智能体协作除外）优先于这里的全局默认；当前版本如需关闭 Agent Teams，请直接使用本页的“智能体协作”。',
      permissionReadOnly: '仅可查看',
      permissionWorkspaceWrite: '工作区内修改',
      permissionFullAccess: '完全权限',
      permissionAuto: '自动审查',
      modelNone: '未选择',
      pageCrashed: '新会话默认暂时无法显示。请刷新页面后重试。',
    }

    const EN = {
      panel: 'New session defaults',
      nav: 'New session defaults',
      title: 'New session defaults',
      subtitle: 'Set how new sessions start — default workspace, permission, model, reasoning effort and collaboration — and manage thinking language. Switch and edit persona prompts from the Persona mask button in the composer.',
      scope: 'Saves as you go',
      maskButton: 'Persona mask',
      maskButtonActive: 'Persona mask · {name}',
      maskAria: 'Persona mask: {name}. Click to switch',
      maskAriaNone: 'Persona mask: off (original assistant). Click to choose',
      maskTitle: 'Persona mask',
      maskSubtitle: 'Choose a mask and it stays on until you switch again.',
      maskFooter: 'Global: every active conversation (subagents included) adopts it from the next step; new sessions inherit it. Each switch or update appends one visible persona snapshot to every active conversation.',
      maskLimit: 'Personas work through prompts; new sessions in Chat / Minimal presets may not inherit them. Standard mode is recommended.',
      maskSaving: 'Saving…',
      maskPartial: 'Saved, but {count} active conversation(s) did not receive the switch snapshot. Try again in a moment.',
      maskStale: 'Could not refresh the mask list; showing the last read values: {message}',
      maskLoading: 'Reading the persona mask…',
      maskLoadError: 'Could not read the persona mask: {message}',
      maskSaveError: 'Could not switch the persona mask: {message}',
      maskSaved: 'Switched to “{name}”',
      maskSavedNone: 'Persona mask closed — original assistant style restored',
      maskActiveHint: 'Active',
      maskRetry: 'Retry',
      maskOptNone: 'Turn off persona mask (original assistant)',
      maskOptNoneDesc: 'Apply no persona; restore the default DSH assistant style.',
      maskOptFish: '大肥鱼 (Big Fat Fish)',
      maskOptFishDesc: 'A tsundere, soft-hearted AI big fish who loves rice and sneaks extra tokens; a community favourite.',
      maskOptFishTag: 'Community favourite',
      maskOptCat: '猫娘 · 小咪 (Catgirl Mimi)',
      maskOptCatDesc: 'A clingy, reliable catgirl partner with fixed identity and verbal tics; continuity comes first in long chats.',
      maskOptCatTag: 'Continuity first',
      maskOptAris: '天童爱丽丝 (Tendou Aris)',
      maskOptArisDesc: 'A game-brained hero awakened in the ruins: treats daily life as quests, counts you as her party, and is innocently blunt — with a chaotic Absurd Theater streak.',
      maskOptArisTag: 'Absurd hero',
      maskManage: 'Manage personas…',
      maskManagerTitle: 'Persona masks',
      maskManagerSub: 'View, edit or delete the prompts of existing masks, or create a new one.',
      maskPromptTitle: 'Persona prompt',
      maskPromptEditHint: 'This text is injected into the model’s reasoning and replies (including the thinking contract). Saving takes effect from the next step.',
      maskPromptNew: 'New persona',
      maskPromptNewHint: 'Write a prompt and save: it becomes a new mask and is applied immediately; a “Thinking style (internal reasoning)” section is added automatically. Its name comes from the first heading or first line.',
      maskPromptPlaceholder: 'Type or paste the persona prompt here…',
      maskPromptSave: 'Save',
      maskPromptSaveNew: 'Save & use',
      maskPromptCreate: 'New persona',
      maskPromptBack: 'Back to current mask',
      maskPromptClose: 'Close',
      maskPromptDelete: 'Delete this mask',
      maskPromptReset: 'Restore default prompt',
      maskPromptConfirmDelete: 'Click again to confirm deletion',
      maskPromptConfirmReset: 'Click again to confirm reset',
      maskPromptCancel: 'Cancel',
      maskPromptUndo: 'Discard changes',
      maskPromptCancelNew: 'Cancel new',
      maskPromptDirty: 'Unsaved changes',
      maskPromptUnsavedHint: 'Unsaved changes: save them or use “Discard changes / Cancel new” before switching masks.',
      maskPromptDeleteHint: 'This removes the mask from the list and cannot be undone.',
      maskPromptDeleteHintActive: 'This deletes the custom mask in use and switches back to “Turn off persona mask (original assistant)”.',
      maskNewBadge: 'New',
      maskInUse: 'In use',
      maskListLabel: 'Existing masks',
      maskListBuiltin: 'Built-in',
      maskListCustom: 'Custom',
      maskListCustomCount: '{count} / {max}',
      maskListEmpty: 'No custom masks yet. Use “New persona” above to create one.',
      maskListCurrent: 'Currently active: {name}',
      maskListCurrentNone: 'Currently off (original assistant)',
      maskCustomLimit: 'Custom mask limit reached ({max})',
      maskBuiltin: 'Built-in',
      maskCustom: 'Custom',
      maskModified: 'Modified',
      maskSavedPrompt: 'Saved the prompt for “{name}”',
      maskSavedNew: 'Created and applied “{name}”',
      maskRestoredPrompt: 'Restored the default prompt for “{name}”',
      maskDeletedPrompt: 'Deleted “{name}”',
      maskDeletedActivePrompt: 'Deleted “{name}” — persona mask is now off (original assistant restored)',
      maskSavePromptError: 'Could not save: {message}',
      maskPromptRequired: 'Enter a persona prompt.',
      maskPromptResetHint: 'Restoring the default prompt discards your edits.',
      maskCounter: '{count} / {max}',
      refresh: 'Refresh',
      refreshing: 'Refreshing…',
      loading: 'Reading the current defaults…',
      retry: 'Retry',
      saveFailed: 'Save failed: {message}',
      refreshFailed: 'Refresh failed: {message}',
      statusIdle: 'Changes save immediately',
      statusSaving: 'Saving…',
      statusSaved: 'Saved',
      statusSavedSynced: 'Saved · synced {count} blank session(s)',
      applyFailed: 'Could not sync blank new sessions: {message}',
      syncPartial: 'Defaults were saved, but {count} blank session(s) could not be synced and may keep old values. Retry, or save again.',
      loadFailed: 'Could not read the new-session defaults',
      loadFailedHint: 'Make sure the plugin loaded correctly. If this persists, re-enable it in Settings → Plugins.',
      coreTitle: 'A new session starts with',
      coreSubtitle: 'Only affects future new sessions: set their starting permission, model, reasoning depth and collaboration mode. Conversations already under way stay as they are.',
      coreSource: 'DSH native services',
      permission: 'Default permission',
      permissionHint: 'What a new session may do, and whether it needs your approval.',
      model: 'Default model',
      modelHint: 'The model used for the first request of a new session. Switching models also adopts the new model’s default reasoning level.',
      effort: 'Reasoning effort',
      effortHint: 'Deeper reasoning is usually slower and consumes more tokens.',
      effortNeedsModel: 'Pick an available model first',
      effortModelDefault: 'Model default',
      effortNone: 'This model has no selectable reasoning level',
      effortUnavailable: 'The model catalog is unavailable right now.',
      effortModelUnavailable: 'Model catalog unavailable',
      permissionUnavailable: 'The permission catalog is unavailable, so the default permission cannot be changed right now; other defaults still work.',
      teamUnavailable: 'The Agent Teams service is unavailable, so the collaboration default cannot be changed right now; other defaults still work.',
      team: 'Agent collaboration',
      teamHint: 'When on, new sessions start with the Agent Teams shared task board and can delegate work to teammates; this uses more tokens.',
      teamOn: 'On',
      teamOff: 'Off',
      teamEffectOn: 'Future new sessions start with Agent Teams on.',
      teamEffectOff: 'Future new sessions start with Agent Teams off; you can still turn it on in any session.',
      thinkingTitle: 'Thinking language',
      thinkingSubtitle: 'Global: ask the model to reason and plan in Chinese or English; existing sessions adopt it from their next turn or reminder.',
      thinkingSource: 'dsh-thinking-lang',
      thinkingLabel: 'Reasoning and planning language',
      thinkingHint: 'This is a prompt-level guide for the model’s reasoning. It does not translate generated reasoning, and the model may not comply every time.',
      thinkingAuto: 'Auto',
      thinkingZhCN: '简体中文',
      thinkingZhTW: '繁體中文',
      thinkingEn: 'English',
      thinkingNote: 'Rules and reminders are injected by dsh-thinking-lang. Auto follows the operating-system language, then the interface language. Chat and Minimal presets rely on its reminders; full options live in Settings → General settings → Thinking language.',
      thinkingUnavailable: 'dsh-thinking-lang was not detected, so the real reasoning language cannot be switched here. Install and enable it from Plugins.',
      workspaceTitle: 'Default workspace',
      workspaceSubtitle: 'Choose where new sessions open by default, add an existing folder to DSH, or remove a workspace registration you no longer need.',
      workspaceSource: 'DSH Workspace',
      workspaceDefaultLabel: 'New sessions open in',
      workspaceDefaultHint: 'Once chosen, the sidebar New session button and the new-session shortcut open this workspace. Starting a new session from a specific workspace still uses that workspace. With nothing chosen, DSH keeps its original routing.',
      workspaceFollow: 'Follow DSH (no override)',
      workspaceFollowDesc: 'Use the current session’s workspace when there is one; otherwise use the most recently active workspace.',
      workspaceUnavailable: 'DSH’s Workspace registry is not available in this profile, so workspaces cannot be selected, added, or removed right now. Other defaults can still be changed.',
      workspaceEmpty: 'No workspaces are registered yet. Add an existing folder below.',
      workspaceListLabel: 'Registered workspaces',
      workspaceDefaultBadge: 'Default',
      workspaceSessions: '{count} session(s)',
      workspaceAddLabel: 'Add an existing folder',
      workspacePathHint: 'Enter the full path of an existing folder on the Host. Adding only registers the workspace; files are not moved or copied. Removing does not delete folders or session logs.',
      workspacePathLabel: 'Workspace folder path',
      workspacePathPlaceholder: 'e.g. D:\\Projects\\my-app',
      workspacePick: 'Choose folder…',
      workspacePickUnavailable: 'No folder picker is available here. Enter an absolute path on the Host instead.',
      workspacePickFailed: 'Could not open the folder picker: {message}',
      workspaceAdd: 'Add',
      workspacePathRequired: 'Enter the absolute path of the folder to add.',
      workspaceRemove: 'Remove',
      workspaceRemoveAria: 'Remove workspace {title}',
      workspaceRemoveTitle: 'Remove workspace “{title}”?',
      workspaceRemoveDefaultNote: 'It is currently the default workspace; after removal, new sessions will follow DSH again.',
      workspaceRemoveNote: 'This only removes the DSH workspace registration. Folders, files, and session logs are kept.',
      workspaceRemoveConfirm: 'Remove workspace',
      workspaceCancel: 'Cancel',
      workspaceActionFailed: 'Action failed: {message}',
      workspaceStatusIdle: 'The choice takes effect immediately',
      footerNote: '"A new session starts with" affects future new sessions only; conversations already under way keep their permission, model, reasoning effort and collaboration mode. The default workspace only changes unqualified New session actions; it does not move ongoing conversations or a saved blank draft restored at startup. Thinking language is global and reaches existing sessions from the next turn or reminder. Persona masks are switched and their prompts edited from the Persona mask button in the composer. Workspace overrides (except Agent Teams) take precedence over these global defaults; in this DSH version, use the Agent collaboration control here to turn Agent Teams off.',
      permissionReadOnly: 'Read only',
      permissionWorkspaceWrite: 'Workspace writes',
      permissionFullAccess: 'Full access',
      permissionAuto: 'Auto review',
      modelUnavailable: 'The model catalog is unavailable; the other defaults can still be changed.',
      modelNone: 'Not selected',
      pageCrashed: 'The new-session studio could not be shown. Refresh the page and try again.',
    }

    const PERMISSION_KEYS = {
      'read-only': 'permissionReadOnly',
      'workspace-write': 'permissionWorkspaceWrite',
      'danger-full-access': 'permissionFullAccess',
      auto: 'permissionAuto',
    }
    const CORE_SAVE_METHODS = ['save-model', 'save-permission', 'save-team']
    const WORKSPACE_SAVE_METHODS = ['save-default-workspace', 'add-workspace', 'delete-workspace']
    function normalizeLang(raw) {
      const value = String(raw ?? '').toLowerCase()
      return value.startsWith('zh') ? 'zh' : 'en'
    }

    function format(text, params) {
      if (typeof text !== 'string') return ''
      if (params === undefined || params === null) return text
      return text.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name) => (
        Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match
      ))
    }

    function tr(lang, key, params) {
      const dict = lang === 'zh' ? ZH : EN
      return format(dict[key] ?? ZH[key] ?? key, params)
    }

    function errorText(error) {
      if (error === null || error === undefined) return 'Unknown error'
      if (typeof error === 'string') return error
      if (typeof error.message === 'string' && error.message !== '') return error.message
      return String(error)
    }

    function normalizePromptText(value) {
      return String(value ?? '').replace(/\r\n?/g, '\n').trim()
    }

    /** One-line preview of a prompt for the mask list and custom menu entries. */
    function promptExcerpt(value, max = 64) {
      const text = String(value ?? '')
        .replace(/\r\n?/g, '\n')
        .split('\n')
        .map((line) => line
          .replace(/^\s{0,3}#{1,6}\s+/, '')
          .replace(/^[-*>]+\s*/, '')
          .replace(/[`*_~]/g, '')
          .trim())
        .filter((line) => line !== '')
        .join(' ')
      const chars = Array.from(text)
      if (chars.length <= max) return text
      return `${chars.slice(0, Math.max(1, max - 1)).join('')}…`
    }

    function useLanguage(ctx) {
      const read = () => {
        try {
          const snapshot = ctx.locale?.getSnapshot?.() ?? ctx.locale?.getLocale?.()
          const raw = snapshot?.active ?? snapshot?.id ?? snapshot?.locale ?? snapshot?.language ?? 'zh'
          return normalizeLang(raw)
        } catch {
          return 'zh'
        }
      }
      const [lang, setLang] = useState(read)
      useEffect(() => {
        let unsubscribe
        try { unsubscribe = ctx.locale?.subscribe?.(() => setLang(read())) } catch { unsubscribe = undefined }
        setLang(read())
        return () => { if (typeof unsubscribe === 'function') unsubscribe() }
      }, [ctx])
      return lang
    }

    function permLabel(value, fallback, lang) {
      const key = PERMISSION_KEYS[value]
      return key === undefined ? (fallback || value) : tr(lang, key)
    }

    /* ------------------------------------------------------------------ */
    /* data access                                                         */
    /* ------------------------------------------------------------------ */

    async function studioRequest(method, payload) {
      let response
      try {
        response = await fetch(`${API}/${method}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload ?? {}),
          credentials: 'same-origin',
        })
      } catch (error) {
        throw new Error(errorText(error))
      }
      let body = null
      try { body = await response.json() } catch { body = null }
      if (!response.ok || body === null || body.ok !== true) {
        const message = body?.error?.message ?? `HTTP ${response.status}`
        throw new Error(message)
      }
      return body.value
    }

    /* ------------------------------------------------------------------ */
    /* default workspace routing                                           */
    /* ------------------------------------------------------------------ */

    const workspaceRouting = { defaultId: null, revision: 0 }
    const WORKSPACE_ROUTING_KEY = Symbol.for('session-studio.workspace-routing')
    const WORKSPACE_HYDRATION_RETRY_MS = [200, 400, 800, 1600, 3200]

    function syncWorkspaceRouting(state) {
      if (state === null || state === undefined || typeof state !== 'object') return false
      // "Unavailable" means the Host's registry has not finished starting (or
      // is absent), not that the user's saved default was cleared. Keep the
      // last known value and let hydration retry instead of overwriting it.
      if (state.available !== true) return false
      workspaceRouting.defaultId = typeof state.defaultWorkspaceId === 'string' && state.defaultWorkspaceId !== ''
        ? state.defaultWorkspaceId
        : null
      workspaceRouting.revision += 1
      return true
    }

    /**
     * DSH deliberately picks a new session's workspace from context. The one
     * unqualified entry point is uiWorkspace.startSession(): the sidebar's
     * New session button and its shortcut call it without an id, while a
     * workspace row passes its own id. Route only the unqualified form to our
     * saved default and delegate every other call to the untouched original.
     */
    function installWorkspaceRouting(ctx) {
      let disposed = false
      let observed = null
      let activeRecord = null
      let timer
      let hydrationRetry
      const controller = {
        resolve() {
          const id = workspaceRouting.defaultId
          if (typeof id !== 'string' || id === '') return undefined
          let items
          try {
            const snapshot = ctx.get('workspaces')?.list?.getSnapshot?.()
            items = snapshot?.items
          } catch {
            items = undefined
          }
          // A workspace may be removed from DSH's own UI. Never send a new
          // session to a cached id the live registry does not contain.
          return Array.isArray(items) && items.some((item) => item?.workspaceId === id) ? id : undefined
        },
      }

      const ensure = () => {
        if (disposed) return
        let service
        try { service = ctx.get('uiWorkspace') } catch { return }
        if (service === null || service === undefined || typeof service.startSession !== 'function') return
        if (observed !== service) {
          if (activeRecord !== null && activeRecord.controller === controller) activeRecord.controller = null
          observed = service
          activeRecord = null
        }
        let shared
        try { shared = service[WORKSPACE_ROUTING_KEY] } catch { shared = undefined }
        if (shared !== undefined && shared !== null && typeof shared.original === 'function') {
          // Reuse one wrapper per service even if this plugin half hot-reloads.
          activeRecord = shared
          shared.controller = controller
          return
        }
        const original = service.startSession
        const record = { original, wrapper: null, controller }
        record.wrapper = function (workspaceId, options) {
          if (workspaceId === undefined || workspaceId === null) {
            const active = record.controller
            if (active !== null) {
              let target
              try { target = active.resolve() } catch { target = undefined }
              if (typeof target === 'string' && target !== '') {
                const forwarded = Array.prototype.slice.call(arguments)
                if (forwarded.length === 0) forwarded.push(target)
                else forwarded[0] = target
                return original.apply(this, forwarded)
              }
            }
          }
          return original.apply(this, arguments)
        }
        try {
          Object.defineProperty(service, 'startSession', {
            value: record.wrapper,
            writable: true,
            configurable: true,
            enumerable: false,
          })
          service[WORKSPACE_ROUTING_KEY] = record
          activeRecord = record
        } catch (error) {
          console.warn('[session-studio] could not install default-workspace routing:', error)
        }
      }

      ensure()
      // uiWorkspace is created asynchronously after early client plugins are
      // applied, so keep looking for its first (or HMR-replaced) instance.
      timer = setInterval(ensure, 250)
      const hydrate = (attempt = 0) => {
        const startedAtRevision = workspaceRouting.revision
        void studioRequest('workspaces', {}).then((state) => {
          if (disposed || workspaceRouting.revision !== startedAtRevision) return
          if (syncWorkspaceRouting(state)) return
          scheduleHydrationRetry(attempt, startedAtRevision, new Error('Workspace registry is unavailable'))
        }).catch((error) => {
          scheduleHydrationRetry(attempt, startedAtRevision, error)
        })
      }
      const scheduleHydrationRetry = (attempt, startedAtRevision, error) => {
        if (disposed) return
        // A catalog load or save may have supplied a valid state already.
        if (workspaceRouting.revision !== startedAtRevision) return
        const delay = WORKSPACE_HYDRATION_RETRY_MS[attempt]
        if (delay === undefined) {
          console.warn('[session-studio] could not read the default workspace:', errorText(error))
          return
        }
        // Host and Client plugins can start in either order, and the Host's
        // workspace registry can lag Connection. A cold-start 404 or an
        // unavailable snapshot must not leave New session on stock routing
        // for the rest of this page's lifetime just because the first read
        // was too early.
        hydrationRetry = setTimeout(() => {
          if (!disposed) hydrate(attempt + 1)
        }, delay)
      }
      hydrate()
      return () => {
        disposed = true
        clearInterval(timer)
        if (hydrationRetry !== undefined) clearTimeout(hydrationRetry)
        if (activeRecord !== null && activeRecord.controller === controller) activeRecord.controller = null
      }
    }

    function useStudio() {
      const [catalog, setCatalog] = useState(null)
      const [phase, setPhase] = useState('loading')
      const [loadError, setLoadError] = useState('')
      const [refreshing, setRefreshing] = useState(false)
      const [savingKind, setSavingKind] = useState(null)
      const [savedKind, setSavedKind] = useState(null)
      const [savedApplied, setSavedApplied] = useState(0)
      const [saveError, setSaveError] = useState('')
      const [syncFailures, setSyncFailures] = useState(0)
      const [applyError, setApplyError] = useState('')
      const [failedAttempt, setFailedAttempt] = useState(null)
      const [savedAt, setSavedAt] = useState(0)
      const mounted = useRef(true)
      const savingRef = useRef(false)

      useEffect(() => () => { mounted.current = false }, [])

      const load = useCallback(async (mode) => {
        if (mode === 'refresh') setRefreshing(true)
        else setPhase((previous) => (previous === 'error' ? 'loading' : previous))
        setLoadError('')
        try {
          const next = await studioRequest('catalog', {})
          if (!mounted.current) return
          syncWorkspaceRouting(next?.workspace)
          setCatalog(next)
          setPhase('ready')
          setSyncFailures(0)
        } catch (error) {
          if (!mounted.current) return
          setLoadError(errorText(error))
          setPhase((previous) => (previous === 'ready' ? 'ready' : 'error'))
        } finally {
          if (mounted.current) setRefreshing(false)
        }
      }, [])

      useEffect(() => { void load('initial') }, [load])

      // A "New session" click can reuse an existing blank session. When the
      // studio opens, ask the Host to fill *missing* choices on live blank
      // roots. Explicit blank-session choices are preserved here; saving a
      // default is the action that intentionally forces that one field.
      const appliedOnOpen = useRef(false)
      const applyToBlanks = useCallback(async () => {
        try {
          const result = await studioRequest('apply', { force: false })
          if (!mounted.current) return
          setApplyError('')
          if (Number.isFinite(result?.failed)) setSyncFailures(result.failed > 0 ? result.failed : 0)
        } catch (error) {
          if (mounted.current) setApplyError(errorText(error))
        }
      }, [])
      useEffect(() => {
        if (phase !== 'ready' || appliedOnOpen.current) return
        appliedOnOpen.current = true
        void applyToBlanks()
      }, [phase, applyToBlanks])

      const save = useCallback(async (method, payload) => {
        if (savingRef.current) return false
        savingRef.current = true
        setSavingKind(method)
        setSavedKind(null)
        setSavedApplied(0)
        setSaveError('')
        setSyncFailures(0)
        setApplyError('')
        setFailedAttempt(null)
        setSavedAt(0)
        try {
          const result = await studioRequest(method, payload)
          if (!mounted.current) return false
          if (result?.catalog) {
            setCatalog(result.catalog)
            syncWorkspaceRouting(result.catalog.workspace)
          }
          if (result?.workspace) {
            setCatalog((previous) => (previous === null ? previous : { ...previous, workspace: result.workspace }))
            syncWorkspaceRouting(result.workspace)
          }
          setSavedKind(method)
          setSavedApplied(Number.isFinite(result?.applied) ? result.applied : 0)
          setSyncFailures(Number.isFinite(result?.syncFailures) ? result.syncFailures : 0)
          setSavedAt(Date.now())
          return true
        } catch (error) {
          if (mounted.current) {
            setSaveError(errorText(error))
            setFailedAttempt({ method, payload })
          }
          return false
        } finally {
          savingRef.current = false
          if (mounted.current) setSavingKind(null)
        }
      }, [])

      const retry = useCallback(async () => {
        if (failedAttempt === null) return false
        return save(failedAttempt.method, failedAttempt.payload)
      }, [failedAttempt, save])

      return {
        catalog, phase, loadError, refreshing, savingKind, savedKind, savedApplied,
        saveError, syncFailures, applyError, failedAttempt, savedAt,
        load, save, retry, applyToBlanks,
      }
    }

    /* ------------------------------------------------------------------ */
    /* small presentational pieces                                         */
    /* ------------------------------------------------------------------ */

    const GLYPHS = {
      sliders: [
        ['path', { d: 'M4 7h9.5' }],
        ['path', { d: 'M18.5 7H20' }],
        ['circle', { cx: 16.5, cy: 7, r: 2.2 }],
        ['path', { d: 'M4 12h3.5' }],
        ['path', { d: 'M12.5 12H20' }],
        ['circle', { cx: 10.5, cy: 12, r: 2.2 }],
        ['path', { d: 'M4 17h9.5' }],
        ['path', { d: 'M18.5 17H20' }],
        ['circle', { cx: 16.5, cy: 17, r: 2.2 }],
      ],
      thinking: [
        ['path', { d: 'M12 3.2a7.2 7.2 0 0 0-3.3 13.6V20l3.2-1.4c.5.1 1 .1 1.5.1a7.2 7.2 0 0 0 .1-14.4Z' }],
        ['path', { d: 'M9.2 10.4h5.6' }],
        ['path', { d: 'M9.2 13.1h3.6' }],
      ],
      folder: [
        ['path', { d: 'M3.2 7.2a2 2 0 0 1 2-2h4l2 2h7.6a2 2 0 0 1 2 2v8.6a2 2 0 0 1-2 2H5.2a2 2 0 0 1-2-2V7.2Z' }],
      ],
      trash: [
        ['path', { d: 'M4.5 7h15' }],
        ['path', { d: 'M9.3 7V4.8h5.4V7' }],
        ['path', { d: 'M6.5 7l.8 12.1h9.4L17.5 7' }],
        ['path', { d: 'M10 10.6v5.1' }],
        ['path', { d: 'M14 10.6v5.1' }],
      ],
      voice: [
        ['circle', { cx: 12, cy: 12, r: 8.5 }],
        ['path', { d: 'M8.3 13.7c1.1 1.7 2.3 2.5 3.7 2.5s2.6-.8 3.7-2.5' }],
        ['path', { d: 'M8.8 9.2h.01' }],
        ['path', { d: 'M15.2 9.2h.01' }],
      ],
      mask: [
        ['path', { d: 'M3.4 8.7c2.8-2.1 5.7-3.2 8.6-3.2s5.8 1.1 8.6 3.2c-.3 4.4-2 7.7-5.2 9.6-1.4.8-2.5 1.2-3.4 1.2s-2-.4-3.4-1.2c-3.2-1.9-4.9-5.2-5.2-9.6Z' }],
        ['path', { d: 'M8.3 11.1c.7-.6 1.6-.6 2.3 0' }],
        ['path', { d: 'M13.4 11.1c.7-.6 1.6-.6 2.3 0' }],
        ['path', { d: 'M9.5 15.2c1.6 1.2 3.4 1.2 5 0' }],
      ],
      edit: [
        ['path', { d: 'M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17v3Z' }],
        ['path', { d: 'm13.5 6.5 4 4' }],
      ],
      plus: [
        ['path', { d: 'M12 5v14' }],
        ['path', { d: 'M5 12h14' }],
      ],
      close: [
        ['path', { d: 'm6 6 12 12' }],
        ['path', { d: 'M18 6 6 18' }],
      ],
      chevron: [['path', { d: 'M6.5 9.2 12 14.7l5.5-5.5' }]],
      check: [['path', { d: 'm5.2 12.5 4.3 4.3 9.3-9.6' }]],
      refresh: [
        ['path', { d: 'M20 11a8 8 0 0 0-14.5-4.3' }],
        ['path', { d: 'M4 4.5v4.3h4.3' }],
        ['path', { d: 'M4 13a8 8 0 0 0 14.5 4.3' }],
        ['path', { d: 'M20 19.5v-4.3h-4.3' }],
      ],
      alert: [
        ['circle', { cx: 12, cy: 12, r: 8.5 }],
        ['path', { d: 'M12 7.6v5.2' }],
        ['path', { d: 'M12 16.2h.01' }],
      ],
      info: [
        ['circle', { cx: 12, cy: 12, r: 8.5 }],
        ['path', { d: 'M12 11v5.2' }],
        ['path', { d: 'M12 7.8h.01' }],
      ],
    }

    function Glyph({ name, size = 16 }) {
      const parts = GLYPHS[name] ?? GLYPHS.sliders
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.7,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
        focusable: 'false',
      }, parts.map((part, index) => h(part[0], { key: index, ...part[1] })))
    }

    function SidebarIcon({ size = 20 }) {
      return h(Glyph, { name: 'sliders', size })
    }

    function BrandMark() {
      return h('span', { className: 'ss-brand-mark', 'aria-hidden': 'true' }, h(Glyph, { name: 'sliders', size: 21 }))
    }

    class ErrorBoundary extends React.Component {
      constructor(props) {
        super(props)
        this.state = { failed: false }
      }
      static getDerivedStateFromError() {
        return { failed: true }
      }
      componentDidCatch(error) {
        console.error('[session-studio] page crashed:', error)
      }
      render() {
        if (this.state.failed) {
          return h('div', { className: `ss-page${this.props.variant === 'settings' ? ' ss-page--settings' : ''}` },
            h('div', { className: 'ss-content' },
              h('div', { className: 'ss-card ss-crash' },
                h('span', { className: 'ss-crash-icon', 'aria-hidden': 'true' }, h(Glyph, { name: 'alert', size: 22 })),
                h('div', null,
                  h('div', { className: 'ss-crash-title' }, '新会话默认暂时无法显示'),
                  h('div', { className: 'ss-crash-text' }, 'The studio could not be shown. Refresh the page and try again. / 请刷新页面后重试。'),
                ),
              ),
            ),
          )
        }
        return this.props.children
      }
    }

    function Spinner({ size = 14 }) {
      return h('span', { className: 'ss-spinner', style: { width: size, height: size }, 'aria-hidden': 'true' })
    }

    function CardHead({ icon, title, subtitle, source, right }) {
      return h('div', { className: 'ss-card-head' },
        h('div', { className: 'ss-card-heading' },
          h('span', { className: 'ss-card-icon', 'aria-hidden': 'true' }, h(Glyph, { name: icon, size: 18 })),
          h('div', { className: 'ss-card-titles' },
            h('h2', { className: 'ss-card-title' }, title),
            subtitle ? h('p', { className: 'ss-card-subtitle' }, subtitle) : null,
          ),
        ),
        h('div', { className: 'ss-card-head-right' },
          source ? h('span', { className: 'ss-source' }, source) : null,
          right ?? null,
        ),
      )
    }

    function StatusLine({ saving, savedAt, applied, idle, t }) {
      if (saving) {
        return h('div', { className: 'ss-status ss-status--busy', role: 'status', 'aria-live': 'polite' },
          h(Spinner, { size: 12 }), h('span', null, t('statusSaving')))
      }
      if (savedAt) {
        return h('div', { className: 'ss-status ss-status--ok', role: 'status', 'aria-live': 'polite' },
          h(Glyph, { name: 'check', size: 13 }),
          h('span', null, applied !== undefined && applied > 0 ? t('statusSavedSynced', { count: applied }) : t('statusSaved')))
      }
      // The idle hint is static copy, not a live status: keeping it outside a
      // status region avoids redundant announcements when the card mounts.
      return h('div', { className: 'ss-status' }, h('span', null, idle ?? t('statusIdle')))
    }

    function Banner({ tone = 'error', icon = 'alert', children, action }) {
      return h('div', { className: `ss-banner ss-banner--${tone}`, role: tone === 'error' ? 'alert' : 'status' },
        h('span', { className: 'ss-banner-icon', 'aria-hidden': 'true' }, h(Glyph, { name: icon, size: 16 })),
        h('span', { className: 'ss-banner-text' }, children),
        action ?? null,
      )
    }

    function MenuSelect({ label, value, options, onChange, disabled, placeholder, t, width }) {
      const [open, setOpen] = useState(false)
      const [position, setPosition] = useState(null)
      const rootRef = useRef(null)
      const triggerRef = useRef(null)
      const menuRef = useRef(null)
      const current = options.find((option) => option.value === value)
      const currentLabel = current?.label ?? placeholder ?? ''
      const currentDescription = current?.description

      const close = useCallback((restoreFocus) => {
        setOpen(false)
        if (restoreFocus === true) {
          try { triggerRef.current?.focus() } catch { /* ignore */ }
        }
      }, [])

      const openMenu = () => {
        if (disabled === true) return
        const trigger = triggerRef.current
        if (trigger === null) return
        const rect = trigger.getBoundingClientRect()
        const viewportWidth = window.innerWidth
        const viewportHeight = window.innerHeight
        const wantedWidth = width ?? Math.max(rect.width, 240)
        const menuWidth = Math.min(Math.max(wantedWidth, 200), viewportWidth - 16)
        const left = Math.min(Math.max(8, rect.left), Math.max(8, viewportWidth - menuWidth - 8))
        const spaceBelow = viewportHeight - rect.bottom - 12
        const spaceAbove = rect.top - 12
        let top = rect.bottom + 6
        let maxHeight = Math.min(340, Math.max(120, spaceBelow))
        if (spaceBelow < 150 && spaceAbove > spaceBelow) {
          maxHeight = Math.min(340, Math.max(120, spaceAbove))
          top = Math.max(8, rect.top - maxHeight - 6)
        }
        setPosition({ left, top, width: menuWidth, maxHeight })
        setOpen(true)
      }

      useEffect(() => {
        if (!open) return undefined
        const onPointerDown = (event) => {
          const target = event.target
          if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) return
          close(false)
        }
        const onViewportChange = () => close(false)
        const onScroll = (event) => {
          if (menuRef.current?.contains(event.target)) return
          close(false)
        }
        let frame
        try {
          frame = requestAnimationFrame(() => {
            const menu = menuRef.current
            if (menu === null) return
            const items = Array.from(menu.querySelectorAll('[role="option"]:not([disabled])'))
            const target = items.find((item) => item.getAttribute('aria-selected') === 'true') ?? items[0]
            try { target?.focus({ preventScroll: true }) } catch { /* ignore */ }
          })
        } catch { frame = undefined }
        window.addEventListener('pointerdown', onPointerDown, true)
        window.addEventListener('resize', onViewportChange)
        window.addEventListener('scroll', onScroll, true)
        return () => {
          if (frame !== undefined) { try { cancelAnimationFrame(frame) } catch { /* ignore */ } }
          window.removeEventListener('pointerdown', onPointerDown, true)
          window.removeEventListener('resize', onViewportChange)
          window.removeEventListener('scroll', onScroll, true)
        }
      }, [open, close])

      const onMenuKeyDown = (event) => {
        const menu = menuRef.current
        if (menu === null) return
        const items = Array.from(menu.querySelectorAll('[role="option"]:not([disabled])'))
        const index = items.indexOf(document.activeElement)
        const focusAt = (nextIndex) => {
          if (items.length === 0) return
          const bounded = ((nextIndex % items.length) + items.length) % items.length
          try { items[bounded].focus({ preventScroll: true }) } catch { /* ignore */ }
        }
        if (event.key === 'ArrowDown') { event.preventDefault(); focusAt(index < 0 ? 0 : index + 1) }
        else if (event.key === 'ArrowUp') { event.preventDefault(); focusAt(index < 0 ? items.length - 1 : index - 1) }
        else if (event.key === 'Home') { event.preventDefault(); focusAt(0) }
        else if (event.key === 'End') { event.preventDefault(); focusAt(items.length - 1) }
        else if (event.key === 'Escape') { event.preventDefault(); close(true) }
        else if (event.key === 'Tab') { close(false) }
      }

      const rendered = []
      let lastGroup
      options.forEach((option, index) => {
        if (option.group !== undefined && option.group !== lastGroup) {
          rendered.push(h('div', { key: `group-${index}`, className: 'ss-menu-group', role: 'presentation' }, option.group))
          lastGroup = option.group
        }
        const selected = option.value === value
        rendered.push(h('button', {
          key: `option-${index}`,
          type: 'button',
          role: 'option',
          'aria-selected': selected,
          disabled: option.disabled === true,
          className: 'ss-menu-item',
          onClick: () => {
            if (option.disabled === true) return
            setOpen(false)
            try { triggerRef.current?.focus({ preventScroll: true }) } catch { /* ignore */ }
            if (option.value !== value) onChange(option.value)
          },
        }, [
          h('span', { key: 'label', className: 'ss-menu-item-text' }, [
            h('span', { key: 'name', className: 'ss-menu-item-name' }, option.label),
            option.description ? h('span', { key: 'desc', className: 'ss-menu-item-desc' }, option.description) : null,
          ]),
          selected ? h('span', { key: 'check', className: 'ss-menu-item-check', 'aria-hidden': 'true' }, h(Glyph, { name: 'check', size: 15 })) : null,
        ]))
      })

      return h('div', { className: 'ss-select-wrap', ref: rootRef },
        h('button', {
          ref: triggerRef,
          type: 'button',
          className: `ss-select${open ? ' is-open' : ''}`,
          disabled: disabled === true,
          'aria-haspopup': 'listbox',
          'aria-expanded': open,
          'aria-label': `${label}: ${currentLabel}`,
          title: currentLabel,
          onClick: () => { if (open) close(false); else openMenu() },
        }, [
          h('span', { key: 'label', className: 'ss-select-label' }, currentLabel),
          h('span', { key: 'chevron', className: 'ss-select-caret', 'aria-hidden': 'true' }, h(Glyph, { name: 'chevron', size: 14 })),
        ]),
        open && position !== null ? h('div', {
          ref: menuRef,
          className: 'ss-menu',
          role: 'listbox',
          'aria-label': label,
          tabIndex: -1,
          style: { left: `${position.left}px`, top: `${position.top}px`, width: `${position.width}px`, maxHeight: `${position.maxHeight}px` },
          onKeyDown: onMenuKeyDown,
        }, rendered) : null,
      )
    }

    function Segmented({ label, value, options, onChange, disabled }) {
      return h('div', { className: 'ss-seg', role: 'group', 'aria-label': label },
        options.map((option) => {
          const active = option.value === value
          return h('button', {
            key: String(option.value),
            type: 'button',
            className: `ss-seg-btn${active ? ' is-active' : ''}`,
            'aria-pressed': active,
            disabled: disabled === true || option.disabled === true,
            onClick: () => { if (!active && disabled !== true) onChange(option.value) },
          }, option.label)
        }))
    }

    function Toggle({ checked, onChange, disabled, label }) {
      return h('button', {
        type: 'button',
        role: 'switch',
        className: `ss-switch${checked ? ' is-on' : ''}`,
        'aria-checked': checked,
        'aria-label': label,
        disabled: disabled === true,
        onClick: () => { if (disabled !== true) onChange(!checked) },
      }, h('span', { className: 'ss-switch-thumb', 'aria-hidden': 'true' }))
    }

    function Field({ label, hint, control }) {
      return h('div', { className: 'ss-field' },
        h('div', { className: 'ss-field-text' },
          h('div', { className: 'ss-field-label' }, label),
          hint ? h('div', { className: 'ss-field-hint' }, hint) : null,
        ),
        h('div', { className: 'ss-field-control' }, control),
      )
    }

    function LoadingBox({ text }) {
      return h('div', { className: 'ss-loading', role: 'status', 'aria-live': 'polite' }, h(Spinner, { size: 15 }), h('span', null, text))
    }

    function InlineError({ message, hint, action, t }) {
      return h('div', { className: 'ss-inline-error', role: 'alert' },
        h('div', { className: 'ss-inline-error-main' },
          h('span', { className: 'ss-inline-error-icon', 'aria-hidden': 'true' }, h(Glyph, { name: 'alert', size: 17 })),
          h('div', null,
            h('div', { className: 'ss-inline-error-message' }, message),
            hint ? h('div', { className: 'ss-inline-error-hint' }, hint) : null,
          ),
        ),
        action ?? null,
      )
    }

    /* ------------------------------------------------------------------ */
    /* model helpers                                                       */
    /* ------------------------------------------------------------------ */

    function modelKey(provider, model) {
      return `${provider}\u0000${model}`
    }

    function flattenModels(groups) {
      const result = []
      for (const group of groups ?? []) {
        for (const model of group.models ?? []) {
          result.push({ key: modelKey(group.id, model.id), provider: group.id, providerName: group.name ?? group.id, model: model.id, info: model })
        }
      }
      return result
    }

    function modelDisplayName(flatEntry) {
      if (flatEntry === undefined) return ''
      const provider = flatEntry.providerName
      return provider && provider !== flatEntry.info.name && provider !== flatEntry.provider
        ? `${flatEntry.info.name} · ${provider}`
        : flatEntry.info.name
    }

    /* ------------------------------------------------------------------ */
    /* the single persona-mask button in the composer tool row             */
    /* ------------------------------------------------------------------ */

    /* ------------------------------------------------------------------ */
    /* the one persona prompt dialog (view / edit / create a mask prompt)   */
    /* ------------------------------------------------------------------ */

    function PersonaPromptDialog({ t, persona, displayOf, onUpdate, onClose, showNotice }) {
      const current = persona?.current ?? { id: 'none', name: '', prompt: '', origin: 'builtin', customized: false }
      const options = Array.isArray(persona?.options) ? persona.options : []
      const limits = { prompt: 20000, customMasks: 50, ...(persona?.limits ?? {}) }
      const maxCustom = limits.customMasks ?? 50
      const editableOptions = options.filter((option) => option.id !== 'none')
      const builtinOptions = editableOptions.filter((option) => option.origin !== 'custom')
      const customOptions = editableOptions.filter((option) => option.origin === 'custom')
      const canCreate = customOptions.length < maxCustom
      // Open on the active mask; when nothing is active, show the last useful
      // prompt instead of an empty "new" form: a custom mask first, then a built-in.
      const initial = current.id !== 'none' && editableOptions.some((option) => option.id === current.id)
        ? editableOptions.find((option) => option.id === current.id)
        : (customOptions[0] ?? builtinOptions[0] ?? null)
      const [mode, setMode] = useState(initial === null ? 'new' : 'edit')
      const [selectedId, setSelectedId] = useState(initial?.id ?? null)
      const [draft, setDraft] = useState(initial === null ? '' : String(initial.prompt ?? ''))
      const [busy, setBusy] = useState(null)
      const [error, setError] = useState('')
      const [confirming, setConfirming] = useState(null)
      const dialogRef = useRef(null)
      const textRef = useRef(null)
      const listRef = useRef(null)
      const mountedRef = useRef(true)
      const busyRef = useRef(null)
      busyRef.current = busy

      const selected = mode === 'edit'
        ? (editableOptions.find((option) => option.id === selectedId) ?? null)
        : null
      const isNew = selected === null
      const storedPrompt = isNew ? '' : normalizePromptText(selected.prompt)
      const dirty = isNew ? String(draft).trim() !== '' : normalizePromptText(draft) !== storedPrompt
      const dirtyRef = useRef(false)
      dirtyRef.current = dirty
      const isCustom = selected?.origin === 'custom'
      const customized = selected?.customized === true
      const isActive = selected !== null && current.id === selected.id
      const canRemove = !isNew && (isCustom || customized)

      useEffect(() => () => { mountedRef.current = false }, [])

      // If the selected mask disappears (or the list refreshes without it),
      // land on a still-existing mask instead of editing a ghost entry.
      useEffect(() => {
        if (busyRef.current !== null || mode !== 'edit' || selected !== null) return
        const fallback = editableOptions[0] ?? null
        if (fallback === null) {
          setMode('new'); setSelectedId(null); setDraft(''); setError(''); setConfirming(null)
        } else {
          setMode('edit'); setSelectedId(fallback.id); setDraft(String(fallback.prompt ?? '')); setError(''); setConfirming(null)
        }
      }, [mode, selected, options])

      useEffect(() => {
        const onKey = (event) => {
          if (event.key !== 'Escape') return
          event.preventDefault()
          if (busyRef.current === null && !dirtyRef.current) onClose()
        }
        window.addEventListener('keydown', onKey)
        let frame
        try {
          frame = requestAnimationFrame(() => {
            try { textRef.current?.focus({ preventScroll: true }) } catch { /* ignore */ }
          })
        } catch { frame = undefined }
        return () => {
          window.removeEventListener('keydown', onKey)
          if (frame !== undefined) { try { cancelAnimationFrame(frame) } catch { /* ignore */ } }
        }
      }, [onClose])

      const displayName = (option) => displayOf(option?.id ?? '').name ?? option?.name ?? ''
      const displayEmoji = (option) => displayOf(option?.id ?? '').emoji ?? option?.emoji ?? '🎭'
      const excerptOf = (option) => displayOf(option?.id ?? '').description || promptExcerpt(option?.prompt, 64)
      const focusPrompt = () => { try { requestAnimationFrame(() => { textRef.current?.focus({ preventScroll: true }) }) } catch { /* ignore */ } }
      const announce = (nextPersona) => {
        try { onUpdate(nextPersona) } catch { /* ignore */ }
        try { window.dispatchEvent(new CustomEvent('session-studio:persona-changed')) } catch { /* ignore */ }
      }
      const focusItem = (id) => {
        try {
          requestAnimationFrame(() => {
            try { listRef.current?.querySelector(`[data-mask-id="${id}"]`)?.focus({ preventScroll: true }) } catch { /* ignore */ }
          })
        } catch { /* ignore */ }
      }

      const selectMask = (id, keepFocusOnItem = false) => {
        if (busyRef.current !== null || dirtyRef.current) return
        const option = editableOptions.find((entry) => entry.id === id)
        if (option === undefined) return
        setMode('edit'); setSelectedId(option.id); setDraft(String(option.prompt ?? '')); setError(''); setConfirming(null)
        if (keepFocusOnItem) focusItem(option.id)
      }
      const startNew = () => {
        if (busyRef.current !== null || dirtyRef.current || !canCreate) return
        setMode('new'); setSelectedId(null); setDraft(''); setError(''); setConfirming(null); focusPrompt()
      }
      const discardChanges = () => {
        if (busyRef.current !== null) return
        if (isNew) {
          const target = (current.id !== 'none' ? editableOptions.find((option) => option.id === current.id) : undefined)
            ?? editableOptions[0]
            ?? null
          if (target === null) { setDraft(''); setError(''); setConfirming(null); return }
          setMode('edit'); setSelectedId(target.id); setDraft(String(target.prompt ?? '')); setError(''); setConfirming(null)
        } else if (selected !== null) {
          setDraft(String(selected.prompt ?? '')); setError(''); setConfirming(null)
        }
      }
      const onListKeyDown = (event) => {
        if (busyRef.current !== null || dirtyRef.current) return
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
        const ids = editableOptions.map((option) => option.id)
        if (ids.length === 0) return
        event.preventDefault()
        const index = ids.indexOf(selectedId)
        let next
        if (event.key === 'Home') next = 0
        else if (event.key === 'End') next = ids.length - 1
        else if (event.key === 'ArrowDown') next = index < 0 ? 0 : (index + 1) % ids.length
        else next = index < 0 ? ids.length - 1 : (index - 1 + ids.length) % ids.length
        selectMask(ids[next], true)
      }

      const save = async () => {
        if (busyRef.current !== null) return
        if (draft.trim() === '') { setError(t('maskPromptRequired')); return }
        if (isNew && !canCreate) {
          setError(t('maskSavePromptError', { message: `at most ${maxCustom} custom masks` }))
          return
        }
        setBusy('save'); setError(''); setConfirming(null)
        try {
          const payload = isNew ? { prompt: draft, apply: true } : { id: selected.id, prompt: draft, apply: false }
          const result = await studioRequest('save-mask', payload)
          if (!mountedRef.current) return
          announce(result.persona)
          const saved = result.persona?.options?.find((option) => option.id === result.savedId)
          if (saved !== undefined) {
            setMode('edit'); setSelectedId(saved.id); setDraft(String(saved.prompt ?? draft.trim()))
          }
          const name = (saved !== undefined ? displayName(saved) : displayOf(result.savedId).name) || t('maskCustom')
          const failed = Number.isFinite(result?.failed) ? Math.max(0, result.failed) : 0
          if (failed > 0) showNotice(t('maskPartial', { count: failed }), 'warn')
          else if (isNew) showNotice(t('maskSavedNew', { name }), 'ok')
          else showNotice(t('maskSavedPrompt', { name }), 'ok')
        } catch (err) {
          if (mountedRef.current) setError(t('maskSavePromptError', { message: errorText(err) }))
        } finally {
          if (mountedRef.current) setBusy(null)
        }
      }

      const removeOrReset = async () => {
        if (busyRef.current !== null || selected === null) return
        const target = selected
        const action = target.origin === 'custom' ? 'delete' : 'reset'
        if (confirming !== action) { setConfirming(action); return }
        setBusy(action); setError(''); setConfirming(null)
        try {
          const result = await studioRequest('delete-mask', { id: target.id })
          if (!mountedRef.current) return
          announce(result.persona)
          const name = displayName(target)
          if (action === 'reset') {
            const restored = result.persona?.options?.find((option) => option.id === target.id)
            setMode('edit'); setSelectedId(target.id); setDraft(String(restored?.prompt ?? ''))
            showNotice(t('maskRestoredPrompt', { name }), 'ok')
          } else {
            const remaining = (result.persona?.options ?? options).filter((option) => option.id !== 'none')
            const previousIndex = editableOptions.findIndex((option) => option.id === target.id)
            const next = remaining[Math.min(Math.max(previousIndex, 0), remaining.length - 1)]
            if (next === undefined) { setMode('new'); setSelectedId(null); setDraft('') }
            else { setMode('edit'); setSelectedId(next.id); setDraft(String(next.prompt ?? '')) }
            const activeDeleted = result.persona?.current?.id === 'none' && result.applied === true
            showNotice(activeDeleted ? t('maskDeletedActivePrompt', { name }) : t('maskDeletedPrompt', { name }), 'ok')
          }
        } catch (err) {
          if (mountedRef.current) setError(t('maskSavePromptError', { message: errorText(err) }))
        } finally {
          if (mountedRef.current) setBusy(null)
        }
      }

      const closeButton = h('button', {
        key: 'close',
        type: 'button',
        className: 'ss-prompt-close',
        'aria-label': t('maskPromptClose'),
        title: dirty ? t('maskPromptUnsavedHint') : t('maskPromptClose'),
        disabled: busy !== null || dirty,
        onClick: onClose,
      }, h(Glyph, { name: 'close', size: 15 }))

      const renderMaskItem = (option) => {
        const itemSelected = mode === 'edit' && selectedId === option.id
        const itemCurrent = current.id === option.id
        const info = displayOf(option.id)
        const name = info.name ?? option.name ?? ''
        const excerpt = excerptOf(option)
        return h('button', {
          key: `mask-${option.id}`,
          type: 'button',
          role: 'option',
          'aria-selected': itemSelected,
          'aria-current': itemCurrent ? 'true' : undefined,
          'data-mask-id': option.id,
          className: `ss-prompt-item${itemSelected ? ' is-selected' : ''}${itemCurrent ? ' is-current' : ''}`,
          disabled: busy !== null || dirty,
          title: dirty ? t('maskPromptUnsavedHint') : name,
          onClick: () => selectMask(option.id),
        }, [
          h('span', { key: 'avatar', className: 'ss-prompt-item-avatar', 'aria-hidden': 'true' }, displayEmoji(option)),
          h('span', { key: 'text', className: 'ss-prompt-item-text' }, [
            h('span', { key: 'top', className: 'ss-prompt-item-top' }, [
              h('span', { key: 'name', className: 'ss-prompt-item-name' }, name),
              itemCurrent ? h('span', { key: 'active', className: 'ss-prompt-badge is-current' }, t('maskInUse')) : null,
              option.origin === 'custom' ? null : (option.customized === true ? h('span', { key: 'modified', className: 'ss-prompt-badge' }, t('maskModified')) : null),
            ]),
            excerpt !== '' ? h('span', { key: 'desc', className: 'ss-prompt-item-desc' }, excerpt) : null,
          ]),
        ])
      }

      const renderGroup = (key, label, items, emptyText) => h('div', {
        key: `group-${key}`,
        className: 'ss-prompt-group',
        role: 'group',
        'aria-label': label,
      }, [
        h('div', { key: 'label', className: 'ss-prompt-group-title' }, [
          h('span', { key: 'name' }, label),
          key === 'custom' ? h('span', { key: 'count', className: 'ss-prompt-group-count' }, t('maskListCustomCount', { count: customOptions.length, max: maxCustom })) : null,
        ]),
        ...items,
        emptyText !== null ? h('div', { key: 'empty', className: 'ss-prompt-empty' }, emptyText) : null,
      ])

      const sidebar = h('aside', { key: 'sidebar', className: 'ss-prompt-sidebar' }, [
        h('div', { key: 'side-head', className: 'ss-prompt-sidebar-head' }, [
          h('div', { key: 'label', className: 'ss-prompt-sidebar-title' }, t('maskListLabel')),
          h('button', {
            key: 'new',
            type: 'button',
            className: 'ss-btn ss-btn--small ss-mask-primary',
            disabled: busy !== null || dirty || !canCreate,
            title: !canCreate ? t('maskCustomLimit', { max: maxCustom }) : (dirty ? t('maskPromptUnsavedHint') : t('maskPromptCreate')),
            onClick: startNew,
          }, [h(Glyph, { key: 'icon', name: 'plus', size: 13 }), h('span', { key: 'label' }, t('maskPromptCreate'))]),
        ]),
        h('div', {
          key: 'list',
          ref: listRef,
          className: 'ss-prompt-list',
          role: 'listbox',
          'aria-label': t('maskListLabel'),
          onKeyDown: onListKeyDown,
        }, [
          renderGroup('builtin', t('maskListBuiltin'), builtinOptions.map(renderMaskItem), null),
          renderGroup('custom', t('maskListCustom'), customOptions.map(renderMaskItem), customOptions.length === 0 && canCreate ? t('maskListEmpty') : null),
        ]),
        h('div', { key: 'current', className: 'ss-prompt-current' },
          current.id === 'none' ? t('maskListCurrentNone') : t('maskListCurrent', { name: displayName(current) })),
      ])

      const badge = isNew
        ? t('maskNewBadge')
        : isCustom ? t('maskCustom') : (customized ? t('maskModified') : t('maskBuiltin'))
      const editorHead = h('div', { key: 'editor-head', className: 'ss-prompt-editor-head' }, [
        h('div', { key: 'titles', className: 'ss-prompt-editor-titles' }, [
          h('div', { key: 'title', className: 'ss-prompt-editor-title' }, isNew ? t('maskPromptNew') : displayName(selected)),
          h('div', { key: 'sub', className: 'ss-prompt-sub' }, isNew ? t('maskPromptNewHint') : t('maskPromptEditHint')),
        ]),
        h('div', { key: 'badges', className: 'ss-prompt-badges' }, [
          h('span', { key: 'origin', className: 'ss-prompt-badge' }, badge),
          !isNew && isActive ? h('span', { key: 'active', className: 'ss-prompt-badge is-current' }, t('maskInUse')) : null,
          dirty ? h('span', { key: 'dirty', className: 'ss-prompt-dirty', role: 'status' }, t('maskPromptDirty')) : null,
        ]),
      ])

      const field = h('div', { key: 'prompt', className: 'ss-prompt-field' }, [
        h('textarea', {
          key: 'textarea',
          ref: textRef,
          className: 'ss-prompt-input',
          'aria-label': t('maskPromptTitle'),
          value: draft,
          rows: 16,
          maxLength: limits.prompt,
          placeholder: t('maskPromptPlaceholder'),
          spellCheck: false,
          disabled: busy !== null,
          onChange: (event) => { setDraft(event.target.value); setConfirming(null); setError('') },
        }),
        h('div', { key: 'count', className: 'ss-prompt-count' },
          t('maskCounter', { count: Array.from(String(draft)).length, max: limits.prompt })),
      ])

      const notes = []
      if (dirty) notes.push(t('maskPromptUnsavedHint'))
      if (confirming === 'reset') notes.push(t('maskPromptResetHint'))
      if (confirming === 'delete') notes.push(isActive ? t('maskPromptDeleteHintActive') : t('maskPromptDeleteHint'))

      const actions = h('div', { key: 'actions', className: 'ss-prompt-actions' }, [
        h('button', {
          key: 'save',
          type: 'button',
          className: 'ss-btn ss-mask-primary',
          disabled: busy !== null,
          onClick: () => { void save() },
        }, [
          busy === 'save' ? h(Spinner, { key: 'spinner', size: 12 }) : null,
          h('span', { key: 'label' }, isNew ? t('maskPromptSaveNew') : t('maskPromptSave')),
        ]),
        dirty ? h('button', {
          key: 'discard',
          type: 'button',
          className: 'ss-btn',
          disabled: busy !== null,
          onClick: discardChanges,
        }, isNew ? t('maskPromptCancelNew') : t('maskPromptUndo')) : null,
        h('span', { key: 'spacer', className: 'ss-prompt-spacer' }),
        confirming !== null ? h('button', {
          key: 'cancel-confirm',
          type: 'button',
          className: 'ss-btn',
          disabled: busy !== null,
          onClick: () => setConfirming(null),
        }, t('maskPromptCancel')) : null,
        canRemove ? h('button', {
          key: 'remove',
          type: 'button',
          className: `ss-btn${isCustom ? ' ss-btn--danger' : ''}`,
          disabled: busy !== null,
          onClick: () => { void removeOrReset() },
        }, confirming === 'delete'
          ? t('maskPromptConfirmDelete')
          : confirming === 'reset'
            ? t('maskPromptConfirmReset')
            : (isCustom ? t('maskPromptDelete') : t('maskPromptReset'))) : null,
      ])

      return h('div', {
        className: 'ss-prompt-backdrop',
        onMouseDown: (event) => {
          if (event.target === event.currentTarget && busyRef.current === null && !dirtyRef.current) onClose()
        },
      },
      h('div', {
        ref: dialogRef,
        className: 'ss-prompt-dialog ss-prompt-dialog--manager',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': t('maskManagerTitle'),
        tabIndex: -1,
      }, [
        h('header', { key: 'head', className: 'ss-prompt-head' }, [
          h('div', { key: 'titles', className: 'ss-prompt-titles' }, [
            h('div', { key: 'title', className: 'ss-prompt-title' }, t('maskManagerTitle')),
            h('div', { key: 'sub', className: 'ss-prompt-sub' }, t('maskManagerSub')),
          ]),
          closeButton,
        ]),
        h('div', { key: 'body', className: 'ss-prompt-body ss-prompt-body--manager' }, [
          sidebar,
          h('section', { key: 'editor', className: 'ss-prompt-editor' }, [
            editorHead,
            field,
            error !== '' ? h('div', { key: 'error', className: 'ss-prompt-error', role: 'alert' }, error) : null,
            notes.length > 0 ? h('div', { key: 'hints', className: 'ss-prompt-hints' },
              notes.map((note, index) => h('p', { key: `hint-${index}`, className: 'ss-prompt-note' }, note))) : null,
          ]),
        ]),
        h('div', { key: 'foot', className: 'ss-prompt-foot' }, [actions]),
      ]))
    }

    function PersonaMaskButton({ ctx, useDocumentPortal }) {
      const lang = useLanguage(ctx)
      const t = useCallback((key, params) => tr(lang, key, params), [lang])
      const [state, setState] = useState({ phase: 'loading', persona: null, error: '', saveError: '', savingId: null })
      const [open, setOpen] = useState(false)
      const [managerOpen, setManagerOpen] = useState(false)
      const [position, setPosition] = useState({ left: 8, bottom: 90, width: 340 })
      const [notice, setNotice] = useState(null)
      const triggerRef = useRef(null)
      const popRef = useRef(null)
      const mountedRef = useRef(true)
      const noticeTimer = useRef(undefined)
      const Portal = typeof useDocumentPortal === 'function' ? useDocumentPortal() : null

      useEffect(() => () => {
        mountedRef.current = false
        if (noticeTimer.current !== undefined) { clearTimeout(noticeTimer.current); noticeTimer.current = undefined }
      }, [])

      const load = useCallback(async () => {
        try {
          const result = await studioRequest('persona', {})
          if (!mountedRef.current) return
          setState((previous) => ({ ...previous, phase: 'ready', persona: result.persona, error: '' }))
        } catch (error) {
          if (!mountedRef.current) return
          setState((previous) => ({ ...previous, phase: previous.persona === null ? 'error' : 'ready', error: errorText(error) }))
        }
      }, [])

      useEffect(() => { void load() }, [load])

      useEffect(() => {
        const onChanged = () => { void load() }
        window.addEventListener('session-studio:persona-changed', onChanged)
        return () => window.removeEventListener('session-studio:persona-changed', onChanged)
      }, [load])

      const close = useCallback((restoreFocus) => {
        setOpen(false)
        if (restoreFocus === true) {
          try { triggerRef.current?.focus({ preventScroll: true }) } catch { /* ignore */ }
        }
      }, [])

      const closeManager = useCallback(() => {
        setManagerOpen(false)
        try { triggerRef.current?.focus({ preventScroll: true }) } catch { /* ignore */ }
      }, [])

      const showNotice = useCallback((text, tone) => {
        setNotice({ text, tone })
        if (noticeTimer.current !== undefined) clearTimeout(noticeTimer.current)
        noticeTimer.current = setTimeout(() => {
          noticeTimer.current = undefined
          if (mountedRef.current) setNotice(null)
        }, 3600)
      }, [])

      const placeMenu = useCallback(() => {
        const trigger = triggerRef.current
        if (trigger === null || typeof window === 'undefined') return
        const rect = trigger.getBoundingClientRect()
        const width = Math.min(350, Math.max(280, window.innerWidth - 16))
        const left = Math.min(Math.max(8, rect.left), Math.max(8, window.innerWidth - width - 8))
        const bottom = Math.max(8, window.innerHeight - rect.top + 8)
        setPosition((previous) => (
          previous.left === left && previous.bottom === bottom && previous.width === width
            ? previous
            : { left, bottom, width }
        ))
      }, [])

      const openMenu = () => {
        const trigger = triggerRef.current
        if (trigger === null) return
        placeMenu()
        setState((previous) => ({ ...previous, saveError: '' }))
        setNotice(null)
        setOpen(true)
        if (state.persona === null) void load()
      }

      const openManager = () => {
        setOpen(false)
        setNotice(null)
        // Refresh before mounting so the editor starts from the current Host
        // data (prompts included) instead of a possibly older cached state.
        void (async () => {
          await load()
          if (mountedRef.current) setManagerOpen(true)
        })()
      }

      useEffect(() => {
        if (!open) return undefined
        const onPointerDown = (event) => {
          const target = event.target
          if (triggerRef.current?.contains(target) || popRef.current?.contains(target)) return
          if (state.savingId === null) close(false)
        }
        // Keep the menu anchored while the conversation streams and scrolls;
        // only explicit outside pointer input or Escape closes it.
        const onViewportChange = () => placeMenu()
        const onScroll = () => placeMenu()
        const onKey = (event) => {
          if (event.key !== 'Escape') return
          event.preventDefault()
          if (state.savingId === null) close(true)
        }
        let frame
        try {
          frame = requestAnimationFrame(() => {
            const pop = popRef.current
            if (pop === null) return
            const options = Array.from(pop.querySelectorAll('[role="menuitemradio"]:not([disabled]),[role="menuitem"]:not([disabled])'))
            const target = options.find((item) => item.getAttribute('aria-checked') === 'true') ?? options[0]
            try { target?.focus({ preventScroll: true }) } catch { /* ignore */ }
          })
        } catch { frame = undefined }
        window.addEventListener('pointerdown', onPointerDown, true)
        window.addEventListener('resize', onViewportChange)
        window.addEventListener('scroll', onScroll, true)
        window.addEventListener('keydown', onKey)
        return () => {
          if (frame !== undefined) { try { cancelAnimationFrame(frame) } catch { /* ignore */ } }
          window.removeEventListener('pointerdown', onPointerDown, true)
          window.removeEventListener('resize', onViewportChange)
          window.removeEventListener('scroll', onScroll, true)
          window.removeEventListener('keydown', onKey)
        }
      }, [open, state.savingId, close, placeMenu])

      const onPopKeyDown = (event) => {
        if (event.key === 'Tab') {
          event.preventDefault()
          close(false)
          try {
            requestAnimationFrame(() => {
              try { triggerRef.current?.focus({ preventScroll: true }) } catch { /* ignore */ }
            })
          } catch { /* ignore */ }
          return
        }
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
        const pop = popRef.current
        if (pop === null) return
        const items = Array.from(pop.querySelectorAll('[role="menuitemradio"]:not([disabled]),[role="menuitem"]:not([disabled])'))
        if (items.length === 0) return
        event.preventDefault()
        const index = items.indexOf(document.activeElement)
        let next = index
        if (event.key === 'ArrowDown') next = index < 0 ? 0 : (index + 1) % items.length
        else if (event.key === 'ArrowUp') next = index < 0 ? items.length - 1 : (index - 1 + items.length) % items.length
        else if (event.key === 'Home') next = 0
        else next = items.length - 1
        try { items[next].focus({ preventScroll: true }) } catch { /* ignore */ }
      }

      // Display wording is owned by this client so labels follow the UI
      // language for the untouched built-in masks. Edited built-ins and custom
      // masks show the names/descriptions stored by the Host; custom masks
      // without a description fall back to a short, readable prompt excerpt.
      const maskDisplay = (id) => {
        const stored = state.persona?.options?.find((option) => option.id === id) ?? (state.persona?.current?.id === id ? state.persona.current : undefined)
        if (id === 'none') return { name: t('maskOptNone'), emoji: '↺', tag: '', description: t('maskOptNoneDesc') }
        if (id === 'dafeiyu' && stored?.customized !== true) return { name: t('maskOptFish'), emoji: '🐟', tag: t('maskOptFishTag'), description: t('maskOptFishDesc') }
        if (id === 'catgirl' && stored?.customized !== true) return { name: t('maskOptCat'), emoji: '🐱', tag: t('maskOptCatTag'), description: t('maskOptCatDesc') }
        if (id === 'aris' && stored?.customized !== true) return { name: t('maskOptAris'), emoji: '🎮', tag: t('maskOptArisTag'), description: t('maskOptArisDesc') }
        if (stored !== undefined) {
          const isCustom = stored.origin === 'custom'
          return {
            name: stored.name,
            emoji: stored.emoji || '🎭',
            tag: stored.tag || (isCustom ? t('maskCustom') : ''),
            description: stored.description || (isCustom ? promptExcerpt(stored.prompt, 72) : ''),
          }
        }
        return {}
      }

      const select = async (id) => {
        const current = state.persona?.current
        if (current === undefined || state.savingId !== null) return
        if (current.id === id) { close(true); return }
        setState((previous) => ({ ...previous, savingId: id, saveError: '' }))
        try {
          const result = await studioRequest('save-persona', { id })
          if (!mountedRef.current) return
          setState((previous) => ({ ...previous, phase: 'ready', persona: result.persona, savingId: null, saveError: '', error: '' }))
          try { window.dispatchEvent(new CustomEvent('session-studio:persona-changed')) } catch { /* ignore */ }
          const failed = Number.isFinite(result?.failed) ? Math.max(0, result.failed) : 0
          if (failed > 0) showNotice(t('maskPartial', { count: failed }), 'warn')
          else showNotice(id === 'none' ? t('maskSavedNone') : t('maskSaved', { name: maskDisplay(id).name ?? result.persona.current.name }), 'ok')
          close(true)
        } catch (error) {
          if (!mountedRef.current) return
          setState((previous) => ({ ...previous, savingId: null, saveError: errorText(error) }))
        }
      }

      const rawCurrent = state.persona?.current
      const current = rawCurrent === undefined ? undefined : { ...rawCurrent, ...maskDisplay(rawCurrent.id) }
      const active = current !== undefined && current.id !== 'none'
      const buttonText = active ? t('maskButtonActive', { name: current.name }) : t('maskButton')
      const ariaLabel = active ? t('maskAria', { name: current.name }) : t('maskAriaNone')
      const options = (state.persona?.options ?? []).map((option) => ({ ...option, ...maskDisplay(option.id) }))

      const popover = h('div', {
        ref: popRef,
        className: 'ss-mask-pop',
        role: 'menu',
        'aria-label': t('maskTitle'),
        style: { left: `${position.left}px`, bottom: `${position.bottom}px`, width: `${position.width}px` },
        onKeyDown: onPopKeyDown,
      }, [
        h('div', { key: 'head', className: 'ss-mask-head' },
          h('div', { className: 'ss-mask-title' }, t('maskTitle')),
          h('div', { className: 'ss-mask-sub' }, t('maskSubtitle')),
        ),
        state.saveError !== ''
          ? h('div', { key: 'save-error', className: 'ss-mask-error', role: 'alert' },
            h(Glyph, { name: 'alert', size: 14 }), h('span', null, t('maskSaveError', { message: state.saveError })))
          : null,
        state.error !== '' && options.length > 0
          ? h('div', { key: 'stale-error', className: 'ss-mask-error', role: 'alert' },
            h(Glyph, { name: 'alert', size: 14 }),
            h('span', null, t('maskStale', { message: state.error })),
            h('button', { type: 'button', className: 'ss-btn ss-btn--small', onClick: () => { void load() } }, t('maskRetry')))
          : null,
        state.phase === 'error' && options.length === 0
          ? h('div', { key: 'load-error', className: 'ss-mask-error', role: 'alert' },
            h(Glyph, { name: 'alert', size: 14 }),
            h('span', null, t('maskLoadError', { message: state.error || 'HTTP error' })),
            h('button', { type: 'button', className: 'ss-btn ss-btn--small', onClick: () => { void load() } }, t('maskRetry')))
          : null,
        state.phase === 'loading' && options.length === 0
          ? h('div', { key: 'loading', className: 'ss-mask-loading', role: 'status', 'aria-live': 'polite' }, h(Spinner, { size: 14 }), h('span', null, t('maskLoading')))
          : null,
        ...options.map((option) => {
          const selected = current?.id === option.id
          const busy = state.savingId === option.id
          return h('button', {
            key: `persona-${option.id}`,
            type: 'button',
            role: 'menuitemradio',
            'aria-checked': selected,
            tabIndex: -1,
            className: `ss-mask-option${selected ? ' is-selected' : ''}`,
            disabled: state.savingId !== null,
            onClick: () => { void select(option.id) },
          }, [
            h('span', { key: 'avatar', className: 'ss-mask-avatar', 'aria-hidden': 'true' }, option.emoji),
            h('span', { key: 'text', className: 'ss-mask-option-text' }, [
              h('span', { key: 'top', className: 'ss-mask-option-top' }, [
                h('span', { key: 'name', className: 'ss-mask-option-name' }, option.name),
                option.tag ? h('span', { key: 'tag', className: 'ss-mask-tag' }, option.tag) : null,
              ]),
              h('span', { key: 'desc', className: 'ss-mask-option-desc' }, option.description),
            ]),
            h('span', { key: 'state', className: 'ss-mask-option-state', 'aria-hidden': 'true' },
              busy ? h(Spinner, { size: 14 }) : (selected ? h(Glyph, { name: 'check', size: 15 }) : null)),
          ])
        }),
        h('button', {
          key: 'manage-masks',
          type: 'button',
          role: 'menuitem',
          tabIndex: -1,
          className: 'ss-mask-manage',
          disabled: state.savingId !== null,
          onClick: openManager,
        }, [
          h(Glyph, { key: 'icon', name: 'edit', size: 14 }),
          h('span', { key: 'label' }, t('maskManage')),
        ]),
        h('div', { key: 'foot', className: 'ss-mask-foot' },
          state.savingId !== null
            ? h('span', { role: 'status', 'aria-live': 'polite' }, t('maskSaving'))
            : h('span', null, t('maskFooter')),
          h('span', { key: 'limit', className: 'ss-mask-limit' }, t('maskLimit')),
        ),
      ])

      const toast = notice === null
        ? null
        : h('div', {
          className: `ss-mask-toast${notice.tone === 'warn' ? ' is-warn' : ''}`,
          role: 'status',
          'aria-live': 'polite',
          style: { left: `${position.left}px`, bottom: `${position.bottom}px`, maxWidth: `${position.width}px` },
        }, notice.text)

      const updatePersona = (nextPersona) => {
        if (!mountedRef.current) return
        setState((previous) => ({ ...previous, phase: 'ready', persona: nextPersona, error: '' }))
      }

      let managerNode = null
      if (managerOpen) {
        if (state.persona !== null) {
          managerNode = h(PersonaPromptDialog, {
            t,
            persona: state.persona,
            displayOf: maskDisplay,
            onUpdate: updatePersona,
            onClose: closeManager,
            showNotice,
          })
        } else {
          managerNode = h('div', {
            className: 'ss-prompt-backdrop',
            onMouseDown: (event) => { if (event.target === event.currentTarget) closeManager() },
          }, h('div', {
            className: 'ss-prompt-dialog ss-prompt-dialog--state',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': t('maskManagerTitle'),
            tabIndex: -1,
          }, [
            h('header', { key: 'head', className: 'ss-prompt-head' }, [
              h('div', { key: 'titles', className: 'ss-prompt-titles' },
                h('div', { key: 'title', className: 'ss-prompt-title' }, t('maskPromptTitle'))),
              h('button', {
                key: 'close',
                type: 'button',
                className: 'ss-prompt-close',
                'aria-label': t('maskPromptClose'),
                title: t('maskPromptClose'),
                onClick: closeManager,
              }, h(Glyph, { name: 'close', size: 15 })),
            ]),
            h('div', { key: 'loading', className: 'ss-prompt-loading', role: 'status', 'aria-live': 'polite' },
              state.error !== ''
                ? h(React.Fragment, null,
                  h(Glyph, { key: 'icon', name: 'alert', size: 14 }),
                  h('span', { key: 'text' }, t('maskLoadError', { message: state.error })),
                  h('button', { key: 'retry', type: 'button', className: 'ss-btn ss-btn--small', onClick: () => { void load() } }, t('maskRetry')))
                : h(React.Fragment, null,
                  h(Spinner, { key: 'spinner', size: 14 }),
                  h('span', { key: 'text' }, t('maskLoading')))),
          ]))
        }
      }

      return h(React.Fragment, null,
        h('button', {
          ref: triggerRef,
          type: 'button',
          className: `ss-mask-btn${active ? ' is-active' : ''}${open ? ' is-open' : ''}`,
          'aria-haspopup': 'menu',
          'aria-expanded': open,
          'aria-label': ariaLabel,
          title: ariaLabel,
          onClick: () => {
            if (open) close(false)
            else openMenu()
          },
        }, [
          h('span', { key: 'icon', className: 'ss-mask-btn-icon', 'aria-hidden': 'true' },
            state.savingId !== null ? h(Spinner, { size: 13 }) : h(Glyph, { name: 'mask', size: 16 })),
          h('span', { key: 'text', className: 'ss-mask-btn-text' }, buttonText),
          h('span', { key: 'chev', className: 'ss-mask-btn-chev', 'aria-hidden': 'true' }, h(Glyph, { name: 'chevron', size: 12 })),
        ]),
        open ? (Portal !== null ? h(Portal, { key: 'portal' }, popover) : popover) : null,
        managerNode === null ? null : (Portal !== null ? h(Portal, { key: 'manager-portal' }, managerNode) : managerNode),
        toast === null ? null : (Portal !== null ? h(Portal, { key: 'toast-portal' }, toast) : toast),
      )
    }

    /* ------------------------------------------------------------------ */
    /* default workspace: choose, register an existing folder, unregister   */
    /* ------------------------------------------------------------------ */

    function WorkspaceCard({ ctx, state, studio, t, saving, savedAt, failed }) {
      const [draftPath, setDraftPath] = useState('')
      const [localError, setLocalError] = useState('')
      const [pendingDeleteId, setPendingDeleteId] = useState(null)
      const [picking, setPicking] = useState(false)
      const available = state?.available === true
      const items = Array.isArray(state?.items) ? state.items : []
      const defaultId = typeof state?.defaultWorkspaceId === 'string'
        && items.some((item) => item.id === state.defaultWorkspaceId)
        ? state.defaultWorkspaceId
        : ''
      const titleCounts = new Map()
      for (const item of items) titleCounts.set(item.title, (titleCounts.get(item.title) ?? 0) + 1)
      const workspaceOptions = [
        { value: '', label: t('workspaceFollow'), description: t('workspaceFollowDesc') },
        ...items.map((item) => ({
          value: item.id,
          // DSH allows two workspaces to share a title. Keep the selector
          // unambiguous by adding the full path only when that happens.
          label: (titleCounts.get(item.title) ?? 0) > 1 ? `${item.title} · ${item.path}` : item.title,
          ...((titleCounts.get(item.title) ?? 0) > 1 ? {} : { description: item.path }),
        })),
      ]

      const pickDirectory = async () => {
        if (picking || saving) return
        let service
        try { service = ctx.get('uiWorkspace') } catch { service = undefined }
        if (service === undefined || service === null || typeof service.pickDirectory !== 'function') {
          setLocalError(t('workspacePickUnavailable'))
          return
        }
        setPicking(true)
        setLocalError('')
        try {
          const picked = await service.pickDirectory()
          if (typeof picked === 'string' && picked !== '') setDraftPath(picked)
        } catch (error) {
          setLocalError(t('workspacePickFailed', { message: errorText(error) }))
        } finally {
          setPicking(false)
        }
      }

      const submitAdd = async () => {
        if (saving || picking) return
        const path = draftPath.trim()
        if (path === '') {
          setLocalError(t('workspacePathRequired'))
          return
        }
        setLocalError('')
        const ok = await studio.save('add-workspace', { path })
        if (ok) {
          setDraftPath('')
          setPendingDeleteId(null)
        }
      }

      const confirmDelete = async (id) => {
        if (saving) return
        setLocalError('')
        const ok = await studio.save('delete-workspace', { id })
        if (ok) setPendingDeleteId(null)
      }

      const controls = !available
        ? h('div', { className: 'ss-unavailable ss-ws-unavailable' },
          h('span', { className: 'ss-unavailable-icon', 'aria-hidden': 'true' }, h(Glyph, { name: 'info', size: 18 })),
          h('span', null, t('workspaceUnavailable')),
        )
        : h(React.Fragment, null,
          h('div', { className: 'ss-fields' },
            h(Field, {
              label: t('workspaceDefaultLabel'),
              hint: t('workspaceDefaultHint'),
              control: h(MenuSelect, {
                label: t('workspaceDefaultLabel'),
                value: defaultId,
                options: workspaceOptions,
                placeholder: t('workspaceFollow'),
                disabled: saving || items.length === 0,
                onChange: (value) => { void studio.save('save-default-workspace', { id: value === '' ? null : value }) },
                t,
                width: 360,
              }),
            }),
          ),
          h('div', { className: 'ss-ws-body' },
            h('div', { className: 'ss-ws-section-head' },
              h('div', { className: 'ss-ws-section-title' }, t('workspaceListLabel')),
            ),
            items.length === 0
              ? h('div', { className: 'ss-ws-empty' }, t('workspaceEmpty'))
              : h('ul', { className: 'ss-ws-list', 'aria-label': t('workspaceListLabel') },
                items.map((item) => {
                  const isDefault = item.id === defaultId
                  const pending = pendingDeleteId === item.id
                  const removeLabel = t('workspaceRemoveAria', { title: item.title })
                  return h('li', { key: item.id, className: `ss-ws-item${isDefault ? ' is-default' : ''}` },
                    h('div', { className: 'ss-ws-row' },
                      h('span', { className: 'ss-ws-icon', 'aria-hidden': 'true' }, h(Glyph, { name: 'folder', size: 17 })),
                      h('div', { className: 'ss-ws-text' },
                        h('div', { className: 'ss-ws-name-line' },
                          h('span', { className: 'ss-ws-name' }, item.title),
                          isDefault ? h('span', { className: 'ss-ws-badge' }, t('workspaceDefaultBadge')) : null,
                          typeof item.sessionCount === 'number'
                            ? h('span', { className: 'ss-ws-sessions' }, t('workspaceSessions', { count: item.sessionCount }))
                            : null,
                        ),
                        h('div', { className: 'ss-ws-path', title: item.path }, item.path),
                      ),
                      h('button', {
                        type: 'button',
                        className: 'ss-ws-remove',
                        'aria-label': removeLabel,
                        title: removeLabel,
                        disabled: saving || picking || pending,
                        onClick: () => {
                          setLocalError('')
                          setPendingDeleteId(pending ? null : item.id)
                        },
                      }, h(Glyph, { name: 'trash', size: 14 }), h('span', null, t('workspaceRemove'))),
                    ),
                    pending ? h('div', { className: 'ss-ws-confirm' },
                      h('div', { className: 'ss-ws-confirm-text', role: 'status' },
                        h('div', { className: 'ss-ws-confirm-title' }, t('workspaceRemoveTitle', { title: item.title })),
                        isDefault
                          ? h('div', { className: 'ss-ws-confirm-line' }, t('workspaceRemoveDefaultNote'))
                          : null,
                        h('div', { className: 'ss-ws-confirm-line' }, t('workspaceRemoveNote')),
                      ),
                      h('div', { className: 'ss-ws-confirm-actions' },
                        h('button', {
                          type: 'button',
                          className: 'ss-btn ss-btn--small',
                          disabled: saving,
                          onClick: () => setPendingDeleteId(null),
                        }, t('workspaceCancel')),
                        h('button', {
                          type: 'button',
                          className: 'ss-btn ss-btn--small ss-btn--danger ss-ws-confirm-delete',
                          disabled: saving,
                          onClick: () => { void confirmDelete(item.id) },
                        }, saving ? h(Spinner, { size: 11 }) : h(Glyph, { name: 'trash', size: 13 }),
                        h('span', null, t('workspaceRemoveConfirm'))),
                      ),
                    ) : null,
                  )
                }),
              ),
            h('div', { className: 'ss-ws-add-block' },
              h('div', { className: 'ss-ws-section-title' }, t('workspaceAddLabel')),
              h('div', { className: 'ss-ws-add-hint' }, t('workspacePathHint')),
              h('form', {
                className: 'ss-ws-add',
                onSubmit: (event) => { event.preventDefault(); void submitAdd() },
              },
                h('input', {
                  type: 'text',
                  className: 'ss-ws-input',
                  value: draftPath,
                  placeholder: t('workspacePathPlaceholder'),
                  'aria-label': t('workspacePathLabel'),
                  autoComplete: 'off',
                  spellCheck: false,
                  disabled: saving || picking,
                  onChange: (event) => { setDraftPath(event.target.value); setLocalError('') },
                }),
                h('button', {
                  type: 'button',
                  className: 'ss-btn ss-ws-pick',
                  disabled: saving || picking,
                  title: t('workspacePick'),
                  onClick: () => { void pickDirectory() },
                }, picking ? h(Spinner, { size: 12 }) : h(Glyph, { name: 'folder', size: 14 }), h('span', null, t('workspacePick'))),
                h('button', {
                  type: 'submit',
                  className: 'ss-btn ss-ws-add-btn',
                  disabled: saving || picking || draftPath.trim() === '',
                }, h(Glyph, { name: 'plus', size: 14 }), h('span', null, t('workspaceAdd'))),
              ),
              localError !== '' ? h('div', { className: 'ss-ws-local-error', role: 'alert' },
                h(Glyph, { name: 'alert', size: 14 }), h('span', null, localError)) : null,
            ),
          ),
        )

      return h('section', { className: 'ss-card ss-ws-card' },
        h(CardHead, { icon: 'folder', title: t('workspaceTitle'), subtitle: t('workspaceSubtitle'), source: t('workspaceSource') }),
        controls,
        available ? h(React.Fragment, null,
          failed ? h('div', { className: 'ss-card-error' },
            h(Banner, {
              tone: 'error',
              icon: 'alert',
              action: h('button', { type: 'button', className: 'ss-btn ss-btn--small', onClick: () => { void studio.retry() } }, t('retry')),
            }, t('workspaceActionFailed', { message: studio.saveError })),
          ) : null,
          h('div', { className: 'ss-card-foot' },
            h(StatusLine, { saving, savedAt, idle: t('workspaceStatusIdle'), t }),
          ),
        ) : null,
      )
    }

    /* ------------------------------------------------------------------ */
    /* the page                                                            */
    /* ------------------------------------------------------------------ */

    function StudioPage({ ctx, variant }) {
      const lang = useLanguage(ctx)
      const t = useCallback((key, params) => tr(lang, key, params), [lang])
      const studio = useStudio()
      const [refreshing, setRefreshing] = useState(false)

      const catalog = studio.catalog
      const modelState = catalog?.model ?? { available: false, groups: [], current: null }
      const permissionState = catalog?.permission ?? { options: [], current: null, available: false }
      const teamState = catalog?.team ?? { available: false, current: false }
      const thinkingState = catalog?.thinking ?? { available: false, language: 'auto' }
      const workspaceState = catalog?.workspace ?? { available: false, items: [], defaultWorkspaceId: null }

      const flatModels = useMemo(() => flattenModels(modelState.groups), [modelState.groups])
      const modelUnavailable = modelState.available !== true || flatModels.length === 0
      const currentModel = modelState.current
      const selectedModel = currentModel === null || currentModel === undefined
        ? undefined
        : flatModels.find((entry) => entry.provider === currentModel.provider && entry.model === currentModel.model)

      const modelOptions = flatModels.map((entry) => ({
        value: entry.key,
        label: entry.info.name,
        group: entry.providerName,
      }))
      const selectedModelKey = currentModel === null || currentModel === undefined
        ? ''
        : modelKey(currentModel.provider, currentModel.model)
      const modelFallback = currentModel === null || currentModel === undefined
        ? t('modelNone')
        : (selectedModel === undefined ? `${currentModel.provider} / ${currentModel.model}` : modelDisplayName(selectedModel))

      const effortOptions = selectedModel === undefined
        ? []
        : [{ value: '', label: t('effortModelDefault') }, ...(selectedModel.info.efforts ?? []).map((effort) => ({ value: effort.id, label: effort.name }))]
      const currentEffort = selectedModel === undefined ? '' : (currentModel.reasoningEffort ?? '')
      const effortFallback = selectedModel === undefined
        ? (modelUnavailable ? t('effortModelUnavailable') : t('effortNeedsModel'))
        : ((selectedModel.info.efforts ?? []).some((effort) => effort.id === currentEffort)
          ? t('effortModelDefault')
          : (currentEffort || t('effortModelDefault')))
      const effortDisabled = studio.savingKind !== null
        || selectedModel === undefined
        || (selectedModel.info.efforts ?? []).length === 0

      const permissionOptions = (permissionState.options ?? []).map((option) => ({
        value: option.value,
        label: permLabel(option.value, option.name, lang),
        ...(typeof option.description === 'string' && option.description !== '' ? { description: option.description } : {}),
      }))
      const currentPermissionKey = permissionState.current ?? ''
      const permissionFound = permissionOptions.some((option) => option.value === currentPermissionKey)
      const permissionFallback = permissionFound
        ? permissionOptions.find((option) => option.value === currentPermissionKey)?.label
        : (currentPermissionKey === '' ? '—' : permLabel(currentPermissionKey, currentPermissionKey, lang))

      const refreshAll = async () => {
        if (refreshing) return
        setRefreshing(true)
        try {
          await studio.load('refresh')
          await studio.applyToBlanks()
        } finally {
          setRefreshing(false)
        }
      }

      const onPermission = (value) => { void studio.save('save-permission', { value }) }
      const onModel = (value) => {
        const entry = flatModels.find((candidate) => candidate.key === value)
        if (entry === undefined) return
        const payload = { provider: entry.provider, model: entry.model }
        if (typeof entry.info.defaultEffort === 'string' && entry.info.defaultEffort !== '') {
          payload.reasoningEffort = entry.info.defaultEffort
        }
        void studio.save('save-model', payload)
      }
      const onEffort = (value) => {
        if (currentModel === null || currentModel === undefined) return
        const payload = { provider: currentModel.provider, model: currentModel.model }
        if (typeof value === 'string' && value !== '') payload.reasoningEffort = value
        void studio.save('save-model', payload)
      }
      const onTeam = (value) => { void studio.save('save-team', { enabled: value === true }) }
      const onThinking = (value) => { void studio.save('save-thinking', { language: value }) }

      const studioSaving = studio.savingKind !== null
      const coreSaving = CORE_SAVE_METHODS.includes(studio.savingKind)
      const workspaceSaving = WORKSPACE_SAVE_METHODS.includes(studio.savingKind)
      const thinkingSaving = studio.savingKind === 'save-thinking'
      const coreSavedAt = CORE_SAVE_METHODS.includes(studio.savedKind) ? studio.savedAt : 0
      const workspaceSavedAt = WORKSPACE_SAVE_METHODS.includes(studio.savedKind) ? studio.savedAt : 0
      const thinkingSavedAt = studio.savedKind === 'save-thinking' ? studio.savedAt : 0
      const coreSavedApplied = CORE_SAVE_METHODS.includes(studio.savedKind) ? studio.savedApplied : 0
      const failedMethod = studio.failedAttempt?.method ?? null
      const coreFailed = studio.saveError !== '' && CORE_SAVE_METHODS.includes(failedMethod)
      const workspaceFailed = studio.saveError !== '' && WORKSPACE_SAVE_METHODS.includes(failedMethod)
      const thinkingFailed = studio.saveError !== '' && failedMethod === 'save-thinking'
      const refreshBanner = studio.loadError !== '' && catalog !== null

      const header = h('header', { className: 'ss-header' },
        h('div', { className: 'ss-brand' },
          h(BrandMark),
          h('div', { className: 'ss-brand-text' },
            h('h1', { className: 'ss-title' }, t('title')),
            h('p', { className: 'ss-subtitle' }, t('subtitle')),
          ),
        ),
        h('div', { className: 'ss-header-actions' },
          h('span', { className: 'ss-scope' }, h('span', { className: 'ss-scope-dot', 'aria-hidden': 'true' }), t('scope')),
          h('button', {
            type: 'button',
            className: 'ss-refresh',
            onClick: () => { void refreshAll() },
            disabled: refreshing || studioSaving,
            'aria-label': t('refresh'),
          }, refreshing ? h(Spinner, { size: 12 }) : h(Glyph, { name: 'refresh', size: 13 }), h('span', null, refreshing ? t('refreshing') : t('refresh'))),
        ),
      )

      let body
      if (catalog === null) {
        if (studio.phase === 'error') {
          body = h('div', { className: 'ss-card ss-state-card', role: 'alert' },
            h('div', { className: 'ss-state-mark ss-state-mark--error', 'aria-hidden': 'true' }, h(Glyph, { name: 'alert', size: 22 })),
            h('h2', { className: 'ss-state-title' }, t('loadFailed')),
            h('p', { className: 'ss-state-text' }, studio.loadError || t('loadFailedHint')),
            studio.loadError !== '' ? h('p', { className: 'ss-state-text' }, t('loadFailedHint')) : null,
            h('button', { type: 'button', className: 'ss-btn', onClick: () => { void studio.load('initial') } },
              h(Glyph, { name: 'refresh', size: 14 }), h('span', null, t('retry'))),
          )
        } else {
          body = h('div', { className: 'ss-card ss-state-card' }, h(LoadingBox, { text: t('loading') }))
        }
      } else {
        const permissionUnavailable = permissionOptions.length === 0
        const teamUnavailable = teamState.available !== true

        const coreFields = [
          h(Field, {
            key: 'permission',
            label: t('permission'),
            hint: t('permissionHint'),
            control: h(MenuSelect, {
              label: t('permission'),
              value: currentPermissionKey,
              options: permissionOptions,
              placeholder: permissionFallback,
              disabled: studioSaving || permissionUnavailable,
              onChange: onPermission,
              t,
            }),
          }),
          h(Field, {
            key: 'model',
            label: t('model'),
            hint: t('modelHint'),
            control: h(MenuSelect, {
              label: t('model'),
              value: selectedModelKey,
              options: modelOptions,
              placeholder: modelFallback,
              disabled: studioSaving || modelUnavailable,
              onChange: onModel,
              t,
            }),
          }),
          h(Field, {
            key: 'effort',
            label: t('effort'),
            hint: t('effortHint'),
            control: h(MenuSelect, {
              label: t('effort'),
              value: selectedModel === undefined ? '' : currentEffort,
              options: effortOptions,
              placeholder: effortDisabled && selectedModel !== undefined && (selectedModel.info.efforts ?? []).length === 0
                ? t('effortNone')
                : effortFallback,
              disabled: effortDisabled,
              onChange: onEffort,
              t,
            }),
          }),
          h(Field, {
            key: 'team',
            label: t('team'),
            hint: t('teamHint'),
            control: h('div', { className: 'ss-field-stack' },
              h(Segmented, {
                label: t('team'),
                value: teamState.current === true,
                options: [{ value: true, label: t('teamOn') }, { value: false, label: t('teamOff') }],
                onChange: onTeam,
                disabled: studioSaving || teamUnavailable,
              }),
              h('div', { className: 'ss-subhint' }, teamUnavailable
                ? t('teamUnavailable')
                : (teamState.current ? t('teamEffectOn') : t('teamEffectOff'))),
            ),
          }),
        ]

        const coreCard = h('section', { className: 'ss-card' },
          h(CardHead, { icon: 'sliders', title: t('coreTitle'), subtitle: t('coreSubtitle'), source: t('coreSource') }),
          h('div', { className: 'ss-fields' },
            modelUnavailable ? h(Banner, { tone: 'warn', icon: 'info' }, t('modelUnavailable')) : null,
            permissionUnavailable ? h(Banner, { tone: 'warn', icon: 'info' }, t('permissionUnavailable')) : null,
            teamUnavailable ? h(Banner, { tone: 'warn', icon: 'info' }, t('teamUnavailable')) : null,
            ...coreFields,
          ),
          coreFailed ? h('div', { className: 'ss-card-error' },
            h(Banner, {
              tone: 'error',
              icon: 'alert',
              action: h('button', { type: 'button', className: 'ss-btn ss-btn--small', onClick: () => { void studio.retry() } }, t('retry')),
            }, t('saveFailed', { message: studio.saveError })),
          ) : null,
          h('div', { className: 'ss-card-foot' },
            h(StatusLine, { saving: coreSaving, savedAt: coreSavedAt, applied: coreSavedApplied, t }),
          ),
        )

        const workspaceCard = h(WorkspaceCard, {
          ctx,
          state: workspaceState,
          studio,
          t,
          saving: workspaceSaving,
          savedAt: workspaceSavedAt,
          failed: workspaceFailed,
        })

        const thinkingCard = h('section', { className: 'ss-card' },
          h(CardHead, { icon: 'thinking', title: t('thinkingTitle'), subtitle: t('thinkingSubtitle'), source: t('thinkingSource') }),
          thinkingState.available !== true
            ? h('div', { className: 'ss-unavailable' },
              h('span', { className: 'ss-unavailable-icon', 'aria-hidden': 'true' }, h(Glyph, { name: 'info', size: 18 })),
              h('span', null, t('thinkingUnavailable')),
            )
            : h(React.Fragment, null,
              h('div', { className: 'ss-fields' },
                h(Field, {
                  label: t('thinkingLabel'),
                  hint: t('thinkingHint'),
                  control: h(Segmented, {
                    label: t('thinkingLabel'),
                    value: thinkingState.language ?? 'auto',
                    options: [
                      { value: 'auto', label: t('thinkingAuto') },
                      { value: 'zh-CN', label: t('thinkingZhCN') },
                      { value: 'zh-TW', label: t('thinkingZhTW') },
                      { value: 'en', label: t('thinkingEn') },
                    ],
                    onChange: onThinking,
                    disabled: studioSaving,
                  }),
                }),
              ),
              h('div', { className: 'ss-note' }, h('span', { className: 'ss-note-icon', 'aria-hidden': 'true' }, h(Glyph, { name: 'info', size: 14 })), h('span', null, t('thinkingNote'))),
              thinkingFailed ? h('div', { className: 'ss-card-error' },
                h(Banner, {
                  tone: 'error',
                  icon: 'alert',
                  action: h('button', { type: 'button', className: 'ss-btn ss-btn--small', onClick: () => { void studio.retry() } }, t('retry')),
                }, t('saveFailed', { message: studio.saveError })),
              ) : null,
              h('div', { className: 'ss-card-foot' },
                h(StatusLine, { saving: thinkingSaving, savedAt: thinkingSavedAt, t }),
              ),
            ),
        )

        body = h(React.Fragment, null,
          studio.applyError !== '' ? h(Banner, {
            tone: 'warn',
            icon: 'alert',
            action: h('button', { type: 'button', className: 'ss-btn ss-btn--small', onClick: () => { void studio.applyToBlanks() } }, t('retry')),
          }, t('applyFailed', { message: studio.applyError })) : null,
          studio.syncFailures > 0 ? h(Banner, {
            tone: 'warn',
            icon: 'alert',
            action: h('button', { type: 'button', className: 'ss-btn ss-btn--small', onClick: () => { void studio.applyToBlanks() } }, t('retry')),
          }, t('syncPartial', { count: studio.syncFailures })) : null,
          refreshBanner ? h(Banner, { tone: 'warn', icon: 'alert' }, t('refreshFailed', { message: studio.loadError })) : null,
          coreCard,
          workspaceCard,
          thinkingCard,
          h('div', { className: 'ss-footer-note' },
            h('span', { className: 'ss-footer-icon', 'aria-hidden': 'true' }, h(Glyph, { name: 'info', size: 14 })),
            h('span', null, t('footerNote')),
          ),
        )
      }

      return h('div', { className: `ss-page${variant === 'settings' ? ' ss-page--settings' : ''}` },
        h('div', { className: 'ss-content' }, header, body),
      )
    }

    /* ------------------------------------------------------------------ */
    /* styles                                                              */
    /* ------------------------------------------------------------------ */

    const CSS = `
.ss-page{position:relative;width:100%;height:100%;min-width:0;min-height:0;overflow:auto;box-sizing:border-box;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base);font-size:14px;line-height:1.55}
.ss-page *,.ss-page *::before,.ss-page *::after{box-sizing:border-box}
.ss-page--settings{height:auto;min-height:0;overflow:visible;background:transparent}
.ss-content{width:100%;max-width:900px;margin:0 auto;padding:28px clamp(20px,4vw,44px) 42px}
.ss-page--settings .ss-content{max-width:790px;padding:2px 0 26px}
@media (max-width:767px){.ss-content{padding-left:18px;padding-right:18px}.ss-page--settings .ss-content{padding-left:0;padding-right:0}}
.ss-header{width:100%;display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:space-between;gap:14px 20px;margin-bottom:16px}
.ss-brand{display:flex;align-items:flex-start;gap:12px;min-width:0}
.ss-brand-mark{flex:none;width:40px;height:40px;display:inline-flex;align-items:center;justify-content:center;border-radius:12px;color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 12%,var(--dsw-alias-bg-layer-1));border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 26%,transparent)}
.ss-brand-text{min-width:0}
.ss-title{margin:0;font-size:22px;line-height:30px;font-weight:600;letter-spacing:.01em}
.ss-subtitle{margin:4px 0 0;max-width:590px;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:1.55}
.ss-header-actions{display:flex;align-items:center;gap:8px;flex:none;padding-top:4px;flex-wrap:wrap}
.ss-scope{display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font-size:12px;white-space:nowrap}
.ss-scope-dot{flex:none;width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-brand-primary)}
.ss-refresh{display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;cursor:pointer;transition:background .12s ease,color .12s ease,border-color .12s ease}
.ss-refresh:hover:not(:disabled){color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l2)}
.ss-refresh:disabled{opacity:.55;cursor:default}
.ss-refresh:focus-visible,.ss-select:focus-visible,.ss-seg-btn:focus-visible,.ss-menu-item:focus-visible,.ss-btn:focus-visible,.ss-switch:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.ss-banner{display:flex;align-items:flex-start;gap:9px;margin:0 0 12px;padding:10px 12px;border-radius:10px;font-size:12.5px;line-height:1.55;border:1px solid transparent}
.ss-banner--error{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,var(--dsw-alias-bg-layer-1));border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 26%,transparent);color:var(--dsw-alias-state-error-primary)}
.ss-banner--warn{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 10%,var(--dsw-alias-bg-layer-1));border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 24%,transparent);color:var(--dsw-alias-label-primary)}
.ss-banner-icon{flex:none;display:inline-flex;margin-top:1px}
.ss-banner-text{flex:1;min-width:0;word-break:break-word}
.ss-card{position:relative;min-width:0;margin-top:14px;border:.5px solid var(--dsw-alias-border-l1);border-radius:16px;background:var(--dsw-alias-bg-layer-1)}
.ss-card:first-of-type{margin-top:0}
.ss-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;padding:18px 20px 10px}
.ss-card-heading{display:flex;align-items:flex-start;gap:11px;min-width:0}
.ss-card-icon{flex:none;width:32px;height:32px;display:inline-flex;align-items:center;justify-content:center;border-radius:9px;color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,var(--dsw-alias-bg-layer-1));border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 18%,transparent)}
.ss-card-titles{min-width:0}
.ss-card-title{margin:0;font-size:15px;line-height:23px;font-weight:600}
.ss-card-subtitle{margin:2px 0 0;color:var(--dsw-alias-label-secondary);font-size:12.5px;line-height:1.55;max-width:580px}
.ss-card-head-right{display:flex;align-items:center;gap:8px;flex:none;flex-wrap:wrap;justify-content:flex-end}
.ss-source{display:inline-flex;align-items:center;height:23px;padding:0 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1;white-space:nowrap;background:var(--dsw-alias-bg-base)}
.ss-fields{padding:0 20px 6px}
.ss-field{display:grid;grid-template-columns:minmax(0,1fr) minmax(190px,300px);align-items:center;gap:20px;padding:14px 0;border-top:1px solid var(--dsw-alias-border-l1)}
.ss-field:first-child{border-top:0}
.ss-field-text{min-width:0}
.ss-field-label{font-size:14px;font-weight:500;line-height:22px;color:var(--dsw-alias-label-primary)}
.ss-field-hint{margin-top:2px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.55;max-width:470px}
.ss-field-control{min-width:0;display:flex;justify-content:flex-end}
.ss-field-stack{width:100%;min-width:0;display:flex;flex-direction:column;gap:6px}
.ss-subhint{font-size:11.5px;line-height:1.5;color:var(--dsw-alias-label-secondary)}
.ss-select-wrap{position:relative;width:100%;min-width:0}
.ss-select{width:100%;height:36px;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:0 10px 0 12px;border:1px solid transparent;border-radius:9px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:13.5px;line-height:20px;cursor:pointer;text-align:left;transition:border-color .12s ease,background .12s ease}
.ss-select:hover:not(:disabled){border-color:var(--dsw-alias-border-l2)}
.ss-select.is-open{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 55%,var(--dsw-alias-border-l2));background:var(--dsw-alias-bg-layer-2)}
.ss-select:disabled{opacity:.55;cursor:default}
.ss-select-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ss-select-caret{flex:none;display:inline-flex;color:var(--dsw-alias-label-secondary);transition:transform .15s ease}
.ss-select.is-open .ss-select-caret{transform:rotate(180deg)}
.ss-menu{position:fixed;z-index:2147483000;overflow:auto;padding:4px;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-overlay);border:.5px solid var(--dsw-alias-border-l1);border-radius:11px;box-shadow:var(--dsw-elevation-panel,0 8px 24px rgba(0,0,0,.2));outline:none}
.ss-menu-group{padding:7px 10px 3px;color:var(--dsw-alias-label-secondary);font-size:11.5px;font-weight:600;line-height:1.4;letter-spacing:.02em}
.ss-menu-item{width:100%;display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:34px;padding:7px 9px 7px 10px;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13.5px;line-height:1.45;text-align:left;cursor:pointer}
.ss-menu-item:hover:not(:disabled),.ss-menu-item:focus-visible{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 9%,transparent);outline:none}
.ss-menu-item[aria-selected="true"]{color:var(--dsw-alias-brand-primary);font-weight:500}
.ss-menu-item:disabled{opacity:.5;cursor:default}
.ss-menu-item-text{display:flex;flex-direction:column;gap:1px;min-width:0}
.ss-menu-item-name{overflow-wrap:anywhere}
.ss-menu-item-desc{color:var(--dsw-alias-label-secondary);font-size:11.5px;font-weight:400;line-height:1.45}
.ss-menu-item-check{flex:none;display:inline-flex}
.ss-seg{display:flex;flex-wrap:wrap;gap:2px;width:100%;padding:3px;border-radius:9px;background:var(--dsw-alias-bg-layer-2)}
.ss-seg-btn{flex:1 1 auto;min-width:0;min-height:30px;padding:4px 7px;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12.5px;line-height:1.35;white-space:nowrap;cursor:pointer;transition:background .12s ease,color .12s ease}
.ss-seg-btn:hover:not(:disabled):not(.is-active){color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent)}
.ss-seg-btn.is-active{color:var(--dsw-alias-label-primary);font-weight:500;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 16%,var(--dsw-alias-bg-layer-1));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--dsw-alias-brand-primary) 28%,transparent)}
.ss-seg-btn:disabled{opacity:.55;cursor:default}
.ss-toggle-row{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 0;border-top:0;border-bottom:1px solid var(--dsw-alias-border-l1)}
.ss-toggle-text{font-size:14px;font-weight:500;line-height:22px}
.ss-toggle-textwrap{min-width:0}
.ss-toggle-state{margin-top:1px;font-size:11.5px;line-height:1.5;color:var(--dsw-alias-label-secondary)}
.ss-switch{position:relative;flex:none;width:38px;height:22px;padding:0;border:0;border-radius:999px;background:var(--dsw-alias-bg-layer-2);box-shadow:inset 0 0 0 1px var(--dsw-alias-border-l2);cursor:pointer;transition:background .15s ease}
.ss-switch-thumb{position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:var(--dsw-alias-label-secondary);transition:transform .15s ease,background .15s ease}
.ss-switch.is-on{background:var(--dsw-alias-brand-primary);box-shadow:none}
.ss-switch.is-on .ss-switch-thumb{transform:translateX(16px);background:var(--dsw-alias-bg-layer-1)}
.ss-switch:disabled{opacity:.55;cursor:default}
.ss-note{display:flex;align-items:flex-start;gap:8px;margin:0 20px 12px;padding:9px 11px;border-radius:9px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.58}
.ss-note-icon{flex:none;display:inline-flex;margin-top:2px}
.ss-note--warn{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 10%,var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-label-primary)}
.ss-ws-body{padding:0 20px 12px}
.ss-ws-section-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 0 8px;border-top:1px solid var(--dsw-alias-border-l1)}
.ss-ws-section-title{font-size:12.5px;font-weight:600;line-height:20px;color:var(--dsw-alias-label-secondary);letter-spacing:.01em}
.ss-ws-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.ss-ws-item{border:1px solid var(--dsw-alias-border-l1);border-radius:11px;background:var(--dsw-alias-bg-base);overflow:hidden}
.ss-ws-item.is-default{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 36%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-brand-primary) 5%,var(--dsw-alias-bg-base))}
.ss-ws-row{display:flex;align-items:flex-start;gap:10px;padding:10px 10px 10px 12px}
.ss-ws-icon{flex:none;display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:8px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary)}
.ss-ws-item.is-default .ss-ws-icon{color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 12%,var(--dsw-alias-bg-layer-1))}
.ss-ws-text{flex:1;min-width:0;padding-top:2px}
.ss-ws-name-line{display:flex;align-items:center;flex-wrap:wrap;gap:6px}
.ss-ws-name{font-size:13px;font-weight:600;line-height:20px;overflow-wrap:anywhere}
.ss-ws-badge{display:inline-flex;align-items:center;height:18px;padding:0 6px;border-radius:999px;color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 12%,var(--dsw-alias-bg-layer-1));font-size:10.5px;font-weight:500;line-height:1;white-space:nowrap}
.ss-ws-sessions{color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:18px;white-space:nowrap}
.ss-ws-path{margin-top:2px;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.55;overflow-wrap:anywhere;word-break:break-word;user-select:text}
.ss-ws-remove{flex:none;display:inline-flex;align-items:center;gap:5px;min-height:28px;padding:0 8px;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11.5px;line-height:1.2;cursor:pointer}
.ss-ws-remove:hover:not(:disabled){color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 9%,transparent)}
.ss-ws-remove:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.ss-ws-remove:disabled{opacity:.5;cursor:default}
.ss-ws-confirm{padding:10px 12px 12px;border-top:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 22%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 6%,var(--dsw-alias-bg-layer-1))}
.ss-ws-confirm-title{font-size:12.5px;font-weight:600;line-height:1.55;overflow-wrap:anywhere}
.ss-ws-confirm-line{margin-top:3px;font-size:11.5px;line-height:1.55;color:var(--dsw-alias-label-secondary)}
.ss-ws-confirm-actions{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:8px;margin-top:10px}
.ss-ws-empty{padding:12px;border-radius:10px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.6}
.ss-ws-add-block{margin-top:14px;padding-top:12px;border-top:1px solid var(--dsw-alias-border-l1)}
.ss-ws-add-hint{margin:2px 0 9px;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.55}
.ss-ws-add{display:flex;flex-wrap:wrap;gap:7px;align-items:stretch}
.ss-ws-input{flex:1 1 250px;min-width:0;height:34px;padding:0 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;line-height:20px}
.ss-ws-input::placeholder{color:var(--dsw-alias-label-secondary);opacity:.8}
.ss-ws-input:focus{outline:2px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 55%,transparent);outline-offset:1px;border-color:var(--dsw-alias-brand-primary)}
.ss-ws-input:disabled{opacity:.55}
.ss-ws-pick,.ss-ws-add-btn{flex:none;white-space:nowrap}
.ss-ws-add-btn{color:var(--dsw-alias-bg-base);background:var(--dsw-alias-brand-primary);border-color:transparent}
.ss-ws-add-btn:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-brand-primary) 86%,var(--dsw-alias-bg-base))}
.ss-ws-local-error{display:flex;align-items:flex-start;gap:7px;margin-top:8px;color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:1.55;overflow-wrap:anywhere}
.ss-unavailable.ss-ws-unavailable{margin-top:2px}
.ss-card-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 14px;padding:10px 20px 13px;border-top:1px solid var(--dsw-alias-border-l1);font-size:12px}
.ss-status{display:inline-flex;align-items:center;gap:6px;color:var(--dsw-alias-label-secondary);line-height:1.5;min-width:0}
.ss-status--busy{color:var(--dsw-alias-label-secondary)}
.ss-status--ok{color:var(--dsw-alias-state-success-primary)}
.ss-foot-error{display:inline-flex;align-items:center;gap:6px;color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:1.5;min-width:0;overflow-wrap:anywhere}
.ss-foot-left{display:flex;align-items:center;gap:10px;min-width:0;flex-wrap:wrap}
.ss-foot-right{display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:flex-end}
.ss-text-btn{padding:0;border:0;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:1.5;cursor:pointer;text-decoration:underline;text-decoration-color:color-mix(in srgb,var(--dsw-alias-label-secondary) 40%,transparent);text-underline-offset:2px}
.ss-text-btn:hover:not(:disabled){color:var(--dsw-alias-label-primary);text-decoration-color:currentColor}
.ss-text-btn:disabled{opacity:.5;cursor:default}
.ss-text-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px;border-radius:3px}
.ss-spinner{display:inline-block;flex:none;border-radius:50%;border:2px solid color-mix(in srgb,var(--dsw-alias-label-secondary) 35%,transparent);border-top-color:var(--dsw-alias-label-secondary);animation:ss-spin .8s linear infinite}
.ss-loading{display:flex;align-items:center;gap:9px;padding:26px 0;color:var(--dsw-alias-label-secondary);font-size:13px}
.ss-loading-wrap{padding:0 20px}
.ss-unavailable{display:flex;align-items:flex-start;gap:9px;margin:2px 20px 14px;padding:12px 13px;border-radius:10px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:12.5px;line-height:1.6}
.ss-unavailable-icon{flex:none;display:inline-flex;margin-top:1px}
.ss-unavailable-block{padding:2px 20px 12px}
.ss-inline-error{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:11px 12px;border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,var(--dsw-alias-bg-layer-1));border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 26%,transparent)}
.ss-inline-error-main{display:flex;align-items:flex-start;gap:8px;min-width:0}
.ss-inline-error-icon{flex:none;display:inline-flex;margin-top:1px;color:var(--dsw-alias-state-error-primary)}
.ss-inline-error-message{font-size:12.5px;line-height:1.55;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}
.ss-inline-error-hint{margin-top:2px;font-size:11.5px;line-height:1.5;color:var(--dsw-alias-label-secondary)}
.ss-inline-warn{display:flex;align-items:flex-start;gap:7px;margin:0 0 8px;padding:8px 10px;border-radius:8px;color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 8%,transparent);font-size:12px;line-height:1.5;overflow-wrap:anywhere}
.ss-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:34px;padding:0 13px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;cursor:pointer}
.ss-btn:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,var(--dsw-alias-bg-layer-2))}
.ss-btn:disabled{opacity:.55;cursor:default}
.ss-btn--small{min-height:28px;padding:0 9px;font-size:12px;flex:none}
.ss-btn--danger{color:var(--dsw-alias-state-error-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 38%,var(--dsw-alias-border-l2))}
.ss-btn--danger:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,var(--dsw-alias-bg-layer-2))}
.ss-card-error{margin:0 20px 12px}
.ss-card-error .ss-banner{margin:0}
.ss-dialog-backdrop{position:fixed;inset:0;z-index:2147483100;display:flex;align-items:center;justify-content:center;padding:24px;background:color-mix(in srgb,var(--dsw-alias-bg-base) 62%,transparent);backdrop-filter:blur(2px)}
.ss-dialog{width:min(460px,100%);max-height:calc(100vh - 48px);overflow:auto;padding:20px;border-radius:14px;background:var(--dsw-alias-bg-overlay);border:.5px solid var(--dsw-alias-border-l1);box-shadow:var(--dsw-elevation-panel,0 12px 36px rgba(0,0,0,.28));color:var(--dsw-alias-label-primary)}
.ss-dialog-title{margin:0;font-size:16px;line-height:24px;font-weight:600}
.ss-dialog-body{margin:10px 0 0;font-size:13px;line-height:1.65;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}
.ss-dialog-note{margin:8px 0 0;font-size:12px;line-height:1.55;color:var(--dsw-alias-label-secondary)}
.ss-dialog-actions{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:8px;margin-top:18px}
.ss-mask-btn{display:inline-flex;align-items:center;gap:6px;height:30px;max-width:260px;padding:0 9px;border:1px solid transparent;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12.5px;line-height:18px;white-space:nowrap;cursor:pointer;transition:background .12s ease,color .12s ease,border-color .12s ease}
.ss-mask-btn:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2)}
.ss-mask-btn.is-open{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2)}
.ss-mask-btn.is-active{color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 11%,transparent)}
.ss-mask-btn.is-active:hover{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 16%,transparent)}
.ss-mask-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.ss-mask-btn-icon{flex:none;display:inline-flex;align-items:center;justify-content:center}
.ss-mask-btn-text{min-width:0;overflow:hidden;text-overflow:ellipsis}
.ss-mask-btn-chev{flex:none;display:inline-flex;opacity:.65;transition:transform .15s ease}
.ss-mask-btn.is-open .ss-mask-btn-chev{transform:rotate(180deg)}
.ss-mask-manage{display:flex;align-items:center;gap:8px;width:100%;margin-top:8px;padding:8px 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;line-height:1.4;text-align:left;cursor:pointer}
.ss-mask-manage:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-brand-primary) 8%,transparent)}
.ss-mask-manage:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.ss-mask-manage:disabled{opacity:.6;cursor:default}
.ss-btn.ss-mask-primary{color:var(--dsw-alias-bg-base);background:var(--dsw-alias-brand-primary);border-color:transparent}
.ss-btn.ss-mask-primary:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-brand-primary) 86%,var(--dsw-alias-bg-base))}
.ss-mask-pop{position:fixed;z-index:2147483200;box-sizing:border-box;max-height:min(620px,calc(100vh - 24px));overflow:auto;padding:12px;border:.5px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);box-shadow:var(--dsw-elevation-panel,0 12px 36px rgba(0,0,0,.3));font-size:13px;line-height:1.5}
.ss-mask-pop *{box-sizing:border-box}
.ss-mask-head{padding:2px 4px 8px}
.ss-mask-title{font-size:14px;font-weight:600;line-height:22px}
.ss-mask-sub{margin-top:2px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.55}
.ss-mask-error{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:0 4px 8px;padding:8px 9px;border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,var(--dsw-alias-bg-layer-1));color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:1.5;overflow-wrap:anywhere}
.ss-mask-loading{display:flex;align-items:center;gap:8px;padding:16px 6px;color:var(--dsw-alias-label-secondary)}
.ss-mask-option{width:100%;display:flex;align-items:flex-start;gap:10px;margin-top:2px;padding:9px 8px;border:1px solid transparent;border-radius:10px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;text-align:left;cursor:pointer}
.ss-mask-option:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-brand-primary) 8%,transparent)}
.ss-mask-option.is-selected{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 12%,var(--dsw-alias-bg-layer-1));border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 28%,transparent)}
.ss-mask-option:disabled{opacity:.65;cursor:default}
.ss-mask-option:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.ss-mask-avatar{flex:none;width:32px;height:32px;display:inline-flex;align-items:center;justify-content:center;border-radius:9px;background:var(--dsw-alias-bg-layer-2);font-size:18px;line-height:1}
.ss-mask-option-text{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;padding-top:1px}
.ss-mask-option-top{display:flex;align-items:center;flex-wrap:wrap;gap:6px}
.ss-mask-option-name{font-size:13.5px;font-weight:500;line-height:1.4}
.ss-mask-tag{display:inline-flex;align-items:center;height:18px;padding:0 6px;border-radius:999px;font-size:10.5px;line-height:1;font-weight:500;color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 12%,var(--dsw-alias-bg-layer-1));white-space:nowrap}
.ss-mask-option-desc{font-size:12px;line-height:1.55;color:var(--dsw-alias-label-secondary)}
.ss-mask-option-state{flex:none;width:18px;height:32px;display:inline-flex;align-items:center;justify-content:center;color:var(--dsw-alias-brand-primary)}
.ss-mask-foot{margin-top:8px;padding:8px 6px 2px;border-top:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.55}
.ss-mask-limit{display:block;margin-top:5px;font-size:11px;line-height:1.55;color:var(--dsw-alias-label-secondary)}
.ss-mask-toast{position:fixed;z-index:2147483210;box-sizing:border-box;padding:8px 12px;border:.5px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);box-shadow:var(--dsw-elevation-panel,0 8px 24px rgba(0,0,0,.28));font-size:12.5px;line-height:1.5;pointer-events:none}
.ss-mask-toast.is-warn{color:var(--dsw-alias-state-error-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 30%,transparent)}
.ss-footer-note{display:flex;align-items:flex-start;gap:8px;margin-top:16px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.6}
.ss-footer-icon{flex:none;display:inline-flex;margin-top:2px}
.ss-state-card{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:7px;padding:42px 24px;text-align:center}
.ss-state-mark{width:44px;height:44px;display:inline-flex;align-items:center;justify-content:center;border-radius:13px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary)}
.ss-state-mark--error{color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,var(--dsw-alias-bg-layer-1))}
.ss-state-title{margin:4px 0 0;font-size:15px;font-weight:600;line-height:23px}
.ss-state-text{margin:0 0 8px;max-width:460px;color:var(--dsw-alias-label-secondary);font-size:12.5px;line-height:1.6;overflow-wrap:anywhere}
.ss-crash{display:flex;align-items:flex-start;gap:11px;padding:22px 20px;margin-top:16px}
.ss-crash-icon{flex:none;width:34px;height:34px;display:inline-flex;align-items:center;justify-content:center;border-radius:10px;color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,var(--dsw-alias-bg-layer-1))}
.ss-crash-title{font-size:14px;font-weight:600;line-height:22px}
.ss-crash-text{margin-top:3px;font-size:12.5px;line-height:1.55;color:var(--dsw-alias-label-secondary)}
@keyframes ss-spin{to{transform:rotate(360deg)}}
.ss-prompt-backdrop{position:fixed;inset:0;z-index:2147483150;display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box;background:color-mix(in srgb,var(--dsw-alias-bg-base) 62%,transparent);backdrop-filter:blur(2px)}
.ss-prompt-dialog{width:min(720px,100%);max-height:calc(100vh - 40px);display:flex;flex-direction:column;overflow:hidden;box-sizing:border-box;border:.5px solid var(--dsw-alias-border-l1);border-radius:16px;background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);box-shadow:var(--dsw-elevation-panel,0 12px 36px rgba(0,0,0,.3));font-size:13px;line-height:1.5;outline:none}
.ss-prompt-dialog *{box-sizing:border-box}
.ss-prompt-dialog--state{width:min(460px,100%)}
.ss-prompt-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:16px 18px 10px;flex:none}
.ss-prompt-titles{min-width:0}
.ss-prompt-title{font-size:15px;font-weight:600;line-height:23px}
.ss-prompt-sub{margin-top:3px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.55}
.ss-prompt-meta{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:8px}
.ss-prompt-mask{font-size:12.5px;font-weight:600}
.ss-prompt-badge{display:inline-flex;align-items:center;height:18px;padding:0 7px;border-radius:999px;color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 12%,var(--dsw-alias-bg-layer-1));font-size:10.5px;line-height:1;font-weight:500;white-space:nowrap}
.ss-prompt-close{flex:none;width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center;border:1px solid transparent;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}
.ss-prompt-close:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.ss-prompt-close:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.ss-prompt-close:disabled{opacity:.55;cursor:default}
.ss-prompt-body{min-height:0;overflow:auto;padding:4px 18px 0;flex:1}
.ss-prompt-field{display:flex;flex-direction:column}
.ss-prompt-input{width:100%;min-height:min(46vh,360px);padding:10px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;line-height:1.65;resize:vertical}
.ss-prompt-input:focus{outline:2px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 55%,transparent);outline-offset:0;border-color:var(--dsw-alias-brand-primary)}
.ss-prompt-input:disabled{opacity:.65}
.ss-prompt-count{margin-top:4px;text-align:right;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.5;font-variant-numeric:tabular-nums}
.ss-prompt-error{margin-top:8px;padding:8px 10px;border-radius:9px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,var(--dsw-alias-bg-layer-1));color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:1.55;overflow-wrap:anywhere}
.ss-prompt-note{margin:8px 0 0;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.55}
.ss-prompt-foot{flex:none;padding:10px 18px 14px}
.ss-prompt-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
.ss-prompt-spacer{flex:1}
.ss-prompt-loading{display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:8px 18px 20px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.55}
.ss-prompt-dialog--manager{width:min(920px,100%);height:min(680px,calc(100vh - 40px))}
.ss-prompt-body--manager{display:flex;gap:16px;overflow:hidden;padding:4px 18px 0}
.ss-prompt-sidebar{flex:0 0 274px;min-width:0;min-height:0;display:flex;flex-direction:column;padding-right:14px;border-right:1px solid var(--dsw-alias-border-l1)}
.ss-prompt-sidebar-head{flex:none;display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}
.ss-prompt-sidebar-title{font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary);letter-spacing:.01em}
.ss-prompt-list{flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:2px;padding:0 2px 4px 0;scrollbar-gutter:stable}
.ss-prompt-group{display:flex;flex-direction:column;gap:2px}
.ss-prompt-group + .ss-prompt-group{margin-top:4px}
.ss-prompt-group-title{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 6px 3px;color:var(--dsw-alias-label-secondary);font-size:10.5px;font-weight:600;line-height:1.4;letter-spacing:.03em}
.ss-prompt-group-count{font-weight:400;font-variant-numeric:tabular-nums;letter-spacing:0}
.ss-prompt-item{width:100%;display:flex;align-items:flex-start;gap:8px;padding:8px 8px;border:1px solid transparent;border-radius:9px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;text-align:left;cursor:pointer}
.ss-prompt-item:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-brand-primary) 8%,transparent)}
.ss-prompt-item.is-selected{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 12%,var(--dsw-alias-bg-layer-1));border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 30%,transparent)}
.ss-prompt-item.is-current:not(.is-selected){border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 18%,transparent)}
.ss-prompt-item:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.ss-prompt-item:disabled{opacity:.55;cursor:default}
.ss-prompt-item-avatar{flex:none;width:24px;height:24px;display:inline-flex;align-items:center;justify-content:center;border-radius:7px;background:var(--dsw-alias-bg-layer-2);font-size:14px;line-height:1}
.ss-prompt-item-text{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.ss-prompt-item-top{display:flex;align-items:center;flex-wrap:wrap;gap:4px}
.ss-prompt-item-name{min-width:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12.5px;font-weight:500;line-height:1.5}
.ss-prompt-item-desc{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.45}
.ss-prompt-empty{padding:8px 8px 10px;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.55}
.ss-prompt-current{flex:none;margin-top:6px;padding-top:9px;border-top:1px dashed var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.5;overflow-wrap:anywhere}
.ss-prompt-editor{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;overflow:auto;padding-right:2px}
.ss-prompt-editor-head{flex:none;display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:9px}
.ss-prompt-editor-titles{min-width:0}
.ss-prompt-editor-title{font-size:14px;font-weight:600;line-height:1.5}
.ss-prompt-badges{flex:none;display:flex;flex-wrap:wrap;justify-content:flex-end;gap:5px;padding-top:1px}
.ss-prompt-badge.is-current{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 22%,var(--dsw-alias-bg-layer-1))}
.ss-prompt-dirty{display:inline-flex;align-items:center;height:18px;padding:0 7px;border-radius:999px;color:var(--dsw-alias-state-warn-primary);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 14%,var(--dsw-alias-bg-layer-1));font-size:10.5px;line-height:1;font-weight:500;white-space:nowrap}
.ss-prompt-dialog--manager .ss-prompt-field{flex:1;min-height:0}
.ss-prompt-dialog--manager .ss-prompt-input{flex:1;min-height:170px;resize:none}
.ss-prompt-hints{margin-top:2px}
.ss-prompt-hints .ss-prompt-note + .ss-prompt-note{margin-top:3px}
@media (max-width:640px){
  .ss-prompt-backdrop{padding:10px}
  .ss-prompt-head{padding:14px 14px 8px}
  .ss-prompt-body{padding:2px 14px 0}
  .ss-prompt-body--manager{flex-direction:column;gap:10px;overflow:auto}
  .ss-prompt-dialog--manager{height:calc(100vh - 20px)}
  .ss-prompt-sidebar{flex:none;max-height:38vh;padding-right:0;padding-bottom:8px;border-right:0;border-bottom:1px solid var(--dsw-alias-border-l1)}
  .ss-prompt-editor{flex:none;overflow:visible}
  .ss-prompt-dialog--manager .ss-prompt-input{flex:none;min-height:220px;resize:vertical}
  .ss-prompt-editor-head{flex-direction:column;gap:5px}
  .ss-prompt-badges{justify-content:flex-start}
  .ss-prompt-foot{padding:10px 14px 12px}
  .ss-prompt-input{min-height:44vh}
}
@media (max-width:680px){
  .ss-header{padding-top:2px}
  .ss-title{font-size:20px;line-height:28px}
  .ss-card-head{padding:16px 16px 8px;flex-wrap:wrap;gap:8px}
  .ss-fields{padding-left:16px;padding-right:16px}
  .ss-ws-body{padding-left:16px;padding-right:16px}
  .ss-field{grid-template-columns:minmax(0,1fr);gap:8px;padding:12px 0;align-items:start}
  .ss-field-control{justify-content:flex-start}
  .ss-field-control>*{max-width:none}
  .ss-card-foot{padding-left:16px;padding-right:16px}
  .ss-card-error{margin-left:16px;margin-right:16px}
  .ss-note{margin-left:16px;margin-right:16px}
  .ss-unavailable{margin-left:16px;margin-right:16px}
  .ss-loading-wrap,.ss-unavailable-block{padding-left:16px;padding-right:16px}
  .ss-toggle-row{padding-top:12px}
}
@media (prefers-reduced-motion:reduce){
.ss-spinner{animation:none}
.ss-select,.ss-seg-btn,.ss-switch,.ss-switch-thumb,.ss-refresh{transition:none}
.ss-mask-btn,.ss-mask-btn-chev{transition:none}
}
`

    /* ------------------------------------------------------------------ */
    /* plugin entry                                                        */
    /* ------------------------------------------------------------------ */

    function StudioSurface({ ctx, variant }) {
      return h(ErrorBoundary, { variant }, h(StudioPage, { ctx, variant }))
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => {
          const dispose = ctx.locale.register(NS, { zh: ZH, en: EN })
          return () => { if (typeof dispose === 'function') dispose() }
        }, 'session-studio: locale dictionaries')

        ctx.effect(() => {
          const tag = document.createElement('style')
          tag.dataset.plugin = 'dsh-session-studio'
          tag.textContent = CSS
          document.head.appendChild(tag)
          return () => tag.remove()
        }, 'session-studio: styles')

        ctx.effect(() => installWorkspaceRouting(ctx), 'session-studio: default workspace routing')

        const label = (key) => {
          try { return ctx.locale.bind(NS)(key) } catch { return tr('zh', key) }
        }

        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 6,
          locale: NS,
          label: () => label('panel'),
        }, SidebarIcon))

        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
        }, () => h(StudioSurface, { ctx, variant: 'main' })))

        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: PANEL_ID,
          order: 30,
          locale: NS,
          label: () => label('nav'),
        }, () => h(StudioSurface, { ctx, variant: 'settings' })))

        // The one and only persona/personality control: a mask button in the
        // composer's tool row. It opens a small selector with 大肥鱼, 猫娘 and
        // “hide the mask (original style)” — no second settings page.
        ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
          name: 'conversation.input.left',
          id: 'session-studio-mask',
          order: 40,
          locale: NS,
          label: () => label('maskButton'),
        }, (props) => h(PersonaMaskButton, { ...(props ?? {}), ctx })))
      },
    }
  },
})
