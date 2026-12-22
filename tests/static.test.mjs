import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (relative) => fs.readFileSync(path.join(ROOT, relative), 'utf8').replace(/\r\n?/g, '\n')
const exists = (relative) => fs.existsSync(path.join(ROOT, relative))
const pkg = JSON.parse(read('package.json'))
const client = read('client.js')
const host = read('index.js')
const patch = read('cordis.patch.yml')
const readme = read('README.md')

test('manifest describes a local DSH bundle and client entry', () => {
  assert.equal(pkg.name, '@local/dsh-session-studio')
  assert.equal(pkg.type, 'module')
  assert.match(pkg.engines.dsh, /0\.3\.0-rc\.2/)
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(pkg.dsh.client.platform, 'web')
  assert.ok(pkg.exports['.'])
  assert.ok(pkg.exports['./client'])
  assert.ok(pkg.exports['./locale/*.json'])
  assert.ok(pkg.exports['./icon'])
  for (const file of ['index.js', 'personas.js', 'client.js', 'cordis.patch.yml', 'icon.svg', 'README.md', 'THIRD-PARTY.md', 'locale/zh.json', 'locale/en.json', 'tests/static.test.mjs']) {
    assert.ok(exists(file), `missing ${file}`)
  }
  for (const entry of pkg.files) {
    assert.ok(!entry.startsWith('/') && !entry.includes('..'), `unsafe files entry ${entry}`)
  }
})

test('bundle patch inserts exactly the package row', () => {
  assert.match(patch, /insert:/)
  assert.match(patch, /id:\s*session-studio/)
  assert.match(patch, new RegExp(`name:\\s*["']${pkg.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']`))
  assert.doesNotMatch(patch, /disabled:\s*true/)
})

test('metadata is localized, non-empty and not template copy', () => {
  const zh = JSON.parse(read('locale/zh.json'))
  const en = JSON.parse(read('locale/en.json'))
  for (const [label, meta] of [['zh', zh.meta], ['en', en.meta]]) {
    assert.equal(typeof meta?.title, 'string', `${label} title`)
    assert.equal(typeof meta?.description, 'string', `${label} description`)
    assert.ok(meta.title.length >= 2 && meta.description.length >= 20, `${label} copy is empty`)
    assert.doesNotMatch(meta.title + meta.description, /My decoration|Draws a badge|TODO|template/i)
  }
  assert.notEqual(zh.meta.title, en.meta.title)
  assert.match(zh.meta.title, /新会话/)
  assert.match(zh.meta.description, /权限/)
  assert.match(en.meta.description, /permission/)
})

test('icon is an original, script-free SVG within size limits', () => {
  const icon = read('icon.svg')
  assert.match(icon, /^<svg[^>]+viewBox="0 0 36 36"/)
  assert.match(icon, /<\/svg>\s*$/)
  assert.ok(Buffer.byteLength(icon, 'utf8') < 256 * 1024)
  assert.doesNotMatch(icon, /<script|<foreignObject|<image|href=|url\(\s*['"]?https?:/i)
  for (const match of icon.matchAll(/url\(([^)]+)\)/g)) {
    assert.match(match[1], /^#[a-zA-Z0-9_-]+$/, 'only local gradient references are allowed')
  }
  assert.match(icon, /linearGradient/)
})

test('client and host dictionaries stay bilingual and complete', () => {
  const zhBlock = client.match(/const ZH = \{([\s\S]*?)\n    \}\n\n    const EN =/)?.[1]
  const enBlock = client.match(/const EN = \{([\s\S]*?)\n    \}\n\n    const PERMISSION_KEYS/)?.[1]
  assert.ok(zhBlock && enBlock, 'could not locate dictionaries')
  const keys = (block) => [...block.matchAll(/^\s{6}([a-zA-Z0-9_]+):/gm)].map((match) => match[1])
  const zhKeys = keys(zhBlock)
  const enKeys = keys(enBlock)
  assert.deepEqual([...zhKeys].sort(), [...enKeys].sort())
  assert.ok(zhKeys.length >= 70)
  for (const required of ['panel', 'nav', 'title', 'permission', 'model', 'effort', 'team', 'thinkingLabel', 'maskButton', 'maskButtonActive', 'maskTitle', 'maskSubtitle', 'maskFooter', 'maskSaved', 'maskLoadError', 'maskManagerTitle', 'maskManagerSub', 'maskListLabel', 'maskListBuiltin', 'maskListCustom', 'maskListEmpty', 'maskListCurrent', 'maskInUse', 'maskPromptUndo', 'maskPromptCancelNew', 'maskPromptUnsavedHint', 'maskPromptDeleteHintActive', 'maskDeletedActivePrompt', 'footerNote', 'saveFailed']) {
    assert.ok(zhKeys.includes(required), `missing key ${required}`)
  }
  for (const block of [zhBlock, enBlock]) {
    assert.doesNotMatch(block, /TODO|FIXME|lorem ipsum/i)
  }
})

test('client is a self-contained browser module that registers the four surfaces', () => {
  assert.match(client, /window\.__ModuleLoader__\.load\(\{\s*\n\s*id:\s*'@local\/dsh-session-studio'/)
  assert.ok(host.includes("export const name = 'dsh-session-studio'"))
  for (const surface of ['sidebar.panellist', 'main', 'settings.section', 'conversation.input.left']) {
    assert.ok(client.includes(`ctx.slots.inject('${surface}'`), `missing slot injection ${surface}`)
  }
  assert.match(client, /id:\s*PANEL_ID[\s\S]*order:\s*6/)
  assert.match(client, /name:\s*'main'[\s\S]*key:\s*PANEL_ID/)
  assert.match(client, /name:\s*'settings.section'[\s\S]*order:\s*30/)
  assert.match(client, /class ErrorBoundary extends React\.Component/)
  assert.match(client, /const PANEL_ID = 'session-studio'/)
  assert.match(client, /ctx\.locale\.register\(NS, \{ zh: ZH, en: EN \}\)/)
})

test('client uses theme tokens and no host internals or raw colors', () => {
  assert.doesNotMatch(client, /require\(['"]@deepseek-ai\//, 'client must not require host packages')
  assert.doesNotMatch(client, /@deepseek-ai\/dsh-client-ui-primitives/)
  assert.doesNotMatch(client, /document\.body|document\.querySelector|appendChild\([^)]*document\.body/)
  assert.ok(client.includes('--dsw-alias-label-primary'))
  assert.ok(client.includes('--dsw-alias-bg-layer-1'))
  assert.ok(client.includes('--dsw-alias-border-l1'))
  assert.ok(client.includes('--dsw-alias-brand-primary'))
  assert.ok(client.includes('--dsw-alias-state-error-primary'))
  const css = client.match(/const CSS = `([\s\S]*?)`\n\n    \/\* -+ \*\/\n    \/\* plugin entry/)?.[1]
  assert.ok(css, 'could not locate CSS block')
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b/, 'CSS should not hard-code hex colors')
  assert.doesNotMatch(css, /var\(--dsw-alias-[^)]+,\s*#/, 'CSS token fallbacks should not hard-code hex colors')
  assert.match(css, /@media \(prefers-reduced-motion:\s*reduce\)/)
  assert.match(css, /\.ss-menu\{position:fixed/)
})

test('host routes and client calls line up', () => {
  const hostRoutes = [...host.matchAll(/\{ method: '([^']+)', path: `/g)].map((match) => match[1])
  assert.deepEqual(hostRoutes.sort(), [
    'add-workspace', 'apply', 'catalog', 'delete-mask', 'delete-workspace', 'persona',
    'save-default-workspace', 'save-mask', 'save-model', 'save-permission', 'save-persona',
    'save-team', 'save-thinking', 'workspaces',
  ])
  const called = [...new Set([
    ...[...client.matchAll(/studioRequest\('([^']+)'/g)].map((match) => match[1]),
    ...[...client.matchAll(/studio\.save\('([^']+)'/g)].map((match) => match[1]),
  ])].sort()
  assert.deepEqual(called, [
    'add-workspace', 'apply', 'catalog', 'delete-mask', 'delete-workspace', 'persona',
    'save-default-workspace', 'save-mask', 'save-model', 'save-permission', 'save-persona',
    'save-team', 'save-thinking', 'workspaces',
  ])
  for (const method of hostRoutes) {
    assert.ok(client.includes(`'save-${method.replace(/^save-/, '')}'`) || called.includes(method))
  }
})

test('host delegates to DSH-owned services instead of reimplementing settings', () => {
  assert.match(host, /ctx\.get\('agentDefaultModel'\)/)
  assert.match(host, /saveSelection\(selection\)/)
  assert.match(host, /service\.update\(ns, patch, descriptor\.revision\)/)
  assert.match(host, /ctx\.get\('configEditor'\)/)
  assert.match(host, /editor\.editRow\(entry,/)
  assert.match(host, /ctx\.get\('permissionPresets'\)/)
  assert.match(host, /ctx\.get\('agentTeams'\)/)
  assert.match(host, /ctx\.get\('modelController'\)/)
  assert.match(host, /connection\.fetch\.register/)
  assert.match(host, /systemPrompt\.section/)
  assert.match(host, /agent\.inject\(personaInjectionMessage\(option\)\)/)
  assert.doesNotMatch(host, /agent\/request|system-prompt\/assemble/)
  assert.doesNotMatch(host, /appendFile|unlink|writeFileSync|writeFile\([^)]*cordis/)
  assert.match(host, /storages', 'session-studio', 'persona\.json'/)
  assert.doesNotMatch(host, /cordis\.patch\.yml/)
  assert.doesNotMatch(host, /'plugin'/, 'must not use the reserved plugin source kind')
})

test('host API is functional, bounded and does not trust arbitrary payloads', () => {
  assert.match(host, /const BODY_LIMIT = 64 \* 1024/)
  assert.match(host, /function readWebJson\(request\)/)
  assert.match(host, /methods: \['POST'\]/)
  assert.match(host, /requestBody: 'buffered'/)
  assert.match(host, /Unknown or unavailable model/)
  assert.match(host, /has no reasoning effort/)
  assert.match(host, /unknown-permission/)
  assert.match(host, /THINKING_LANGUAGES = new Set\(\['auto', 'zh-CN', 'zh-TW', 'en'\]\)/)
  assert.match(host, /function applyDefaultsToAgent/)
  assert.match(host, /session\.append\('model\/selection', model\.current\)/)
  assert.match(host, /teams\.setEnabled\(agent, team\.current, signal\)/)
  assert.match(host, /service\.set\(session, permission\.current\)/)
  assert.match(host, /ctx\.on\('agent\/created'/)
})

test('persona masks are one composer button backed by our own prompt store', () => {
  assert.doesNotMatch(client, /\/api\/soul|useSoul|SOUL_DEFAULTS|ConfirmDialog|soulReset/, 'dsh-soul UI/API must be gone')
  assert.match(client, /ctx\.slots\.inject\('conversation\.input\.left'/)
  assert.equal((client.match(/name:\s*'conversation\.input\.left'/g) ?? []).length, 1, 'only one persona entry point')
  assert.match(client, /id:\s*'session-studio-mask'/)
  assert.match(client, /useDocumentPortal/)
  assert.match(client, /role:\s*'menuitemradio'/)
  assert.match(client, /role:\s*'menu'/)
  assert.match(client, /studioRequest\('save-persona', \{ id \}\)/)
  assert.match(client, /studioRequest\('persona', \{\}\)/)
  assert.match(client, /ss-mask-btn/)
  assert.match(client, /maskSaved/)
  assert.match(client, /maskSavedNone/)
  assert.match(client, /maskPartial/)
  assert.match(client, /maskStale/)
  assert.match(client, /maskLimit/)
  assert.match(client, /event\.key === 'Tab'/)
  assert.match(client, /tabIndex: -1/)
  assert.match(client, /const placeMenu = useCallback/)
  assert.match(client, /onViewportChange = \(\) => placeMenu\(\)/)
  assert.doesNotMatch(client, /隐藏人格面具/, 'old ambiguous wording must be gone')

  const personas = read('personas.js')
  assert.match(personas, /export const DAFEIYU_PROMPT/)
  assert.match(personas, /export const CATGIRL_PROMPT/)
  assert.match(personas, /export const ARIS_PROMPT/)
  assert.match(personas, /大肥鱼/)
  assert.match(personas, /小咪/)
  assert.match(personas, /天童爱丽丝/)
  assert.match(personas, /无厘头剧场/)
  assert.match(personas, /id: 'none'/)
  assert.match(personas, /id: 'dafeiyu'/)
  assert.match(personas, /id: 'catgirl'/)
  assert.match(personas, /id: 'aris'/)
  assert.match(client, /maskOptAris/)
  assert.match(personas, /连续性/)
  assert.match(read('THIRD-PARTY.md'), /dsh-persona-dafeiyu contributors/)
  assert.match(read('THIRD-PARTY.md'), /MIT License/)

  assert.match(host, /PERSONA_SOURCE_KIND = 'plugin:session-studio'/)
  assert.match(host, /systemPrompt\.section\(\{[\s\S]*?name: PERSONA_SECTION/)
  assert.match(host, /interpolate: false/)
  assert.match(host, /text: \(\) => personaSectionText\(\)/)
  assert.match(host, /PERSONA_SOURCE_KIND/)
  assert.match(host, /await persistPersonaQueued\(id\)/)
  assert.match(host, /personaId = id/)
  assert.match(host, /if \(id === personaId\) return \{ persona: personaState\(\), injected: 0, failed: 0 \}/)
  assert.doesNotMatch(host, /dsh-soul|\/api\/soul/, 'no dependency on dsh-soul')
})

test('persona prompts are listed, viewed, edited, created and deleted in one manager dialog', () => {
  assert.match(client, /function PersonaPromptDialog\(/)
  assert.match(client, /studioRequest\('save-mask', payload\)/)
  assert.match(client, /studioRequest\('delete-mask', \{ id: target\.id \}\)/)
  assert.match(client, /maskPromptPlaceholder/)
  assert.match(client, /maskPromptSaveNew/)
  assert.match(client, /className: 'ss-prompt-input'/)
  assert.match(client, /ss-prompt-dialog/)
  assert.match(client, /role:\s*'menuitem'/)
  // Master-detail manager: existing masks are listed on the left and one plain
  // prompt textarea edits the selected mask on the right.
  assert.match(client, /className: 'ss-prompt-dialog ss-prompt-dialog--manager'/)
  assert.match(client, /role: 'listbox'/)
  assert.match(client, /role: 'option'/)
  assert.match(client, /role: 'group'/)
  assert.match(client, /const editableOptions = options\.filter\(\(option\) => option\.id !== 'none'\)/)
  assert.match(client, /onListKeyDown/)
  assert.match(client, /\[data-mask-id=/)
  assert.match(client, /const renderMaskItem = \(option\) =>/)
  assert.match(client, /const startNew = \(\) =>/)
  assert.match(client, /const discardChanges = \(\) =>/)
  assert.match(client, /maskListBuiltin/)
  assert.match(client, /maskListCustom/)
  assert.match(client, /maskListEmpty/)
  assert.match(client, /maskListCurrent/)
  assert.match(client, /maskInUse/)
  assert.match(client, /maskPromptUndo/)
  assert.match(client, /maskPromptCancelNew/)
  assert.match(client, /maskPromptUnsavedHint/)
  assert.match(client, /maskPromptDeleteHintActive/)
  assert.match(client, /maskDeletedActivePrompt/)
  assert.match(client, /maskCustomLimit/)
  assert.match(client, /maskManage: '管理人格面具…'/)
  // No mask metadata editors, tabs or output suffix; a mask stays pure prompt text.
  assert.equal((client.match(/className: 'ss-prompt-input'/g) ?? []).length, 1)
  assert.equal((client.match(/className: 'ss-prompt-item'/g) ?? []).length, 0, 'list item class is built with a state suffix')
  assert.doesNotMatch(client, /suffix|输出后缀|maskField|maskTab/i)

  const personas = read('personas.js')
  assert.match(personas, /export function derivePersonaName/)
  assert.match(personas, /export function withThinkingPersona/)
  assert.match(personas, /思考方式（内部推理）/)
  assert.match(personas, /聪明地动脑筋/)
  assert.match(client, /思考方式（内部推理）/)
  assert.match(personas, /PERSONA_LIMITS/)
  assert.match(personas, /customMasks: 50/)
  assert.match(personas, /prompt: persona\.prompt/)
  assert.doesNotMatch(personas, /suffix/i)

  assert.match(host, /async function saveMask\(payload\)/)
  assert.match(host, /async function deleteMask\(payload\)/)
  assert.match(host, /async function persistMasksQueued\(next\)/)
  assert.match(host, /storages', 'session-studio', 'masks\.json'/)
  assert.match(host, /function personaSectionText\(\)/)
  assert.match(host, /return option\.prompt/)
  assert.match(host, /const complete = withThinkingPersona\(cleaned\)/)
  assert.doesNotMatch(host, /llm\/stream|appendSuffix|【输出后缀】|suffix/i)

  // The prompt-only workflow still never introduces dsh-soul or a second persona slot.
  assert.equal((client.match(/name:\s*'conversation\.input\.left'/g) ?? []).length, 1)
  assert.doesNotMatch(host, /dsh-soul|\/api\/soul/)
})

test('README documents the persona manager and pure prompt injection', () => {
  assert.match(readme, /人格面具提示词/)
  assert.match(readme, /人格面具管理/)
  assert.match(readme, /已有面具/)
  assert.match(readme, /查看.*修改.*删除|查看、修改或删除/)
  assert.match(readme, /提示词注入/)
  assert.match(readme, /不监听 `llm\/stream`|不监听.*llm\/stream/)
  assert.match(readme, /不在输出上拼接任何文字/)
})

test('README records usage, reuse boundary and known limitations', () => {
  assert.match(readme, /新会话默认/)
  assert.match(readme, /dsh-workspace-settings/)
  assert.match(readme, /dsh-thinking-lang/)
  assert.match(readme, /大肥鱼/)
  assert.match(readme, /猫娘/)
  assert.match(readme, /天童爱丽丝/)
  assert.match(readme, /人格面具/)
  assert.match(readme, /dsh-persona-dafeiyu/)
  assert.match(readme, /dsh-soul/)
  assert.match(readme, /限制与未验证项/)
  assert.match(readme, /关闭人格面具/)
  assert.match(readme, /提示词/)
  assert.match(readme, /WINDOW_CHANGED|视觉验证限制/)
  assert.doesNotMatch(readme, /TODO|FIXME/)
})
