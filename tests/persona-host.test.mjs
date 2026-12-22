import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { apply } from '../index.js'
import { ARIS_PROMPT, CATGIRL_PROMPT, DAFEIYU_PROMPT, derivePersonaName, withThinkingPersona } from '../personas.js'

/** A small in-process DSH mock: REST routes, prompt sections, agents and events. */
function makeHarness({ persona, maskStore, home } = {}) {
  const ownsHome = home === undefined
  const dir = home ?? fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-session-studio-test-'))
  const storeDir = path.join(dir, 'storages', 'session-studio')
  fs.mkdirSync(storeDir, { recursive: true })
  if (persona !== undefined) {
    fs.writeFileSync(path.join(storeDir, 'persona.json'), JSON.stringify({ version: 1, persona }), 'utf8')
  }
  if (maskStore !== undefined) {
    fs.writeFileSync(path.join(storeDir, 'masks.json'), JSON.stringify(maskStore), 'utf8')
  }
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = dir

  const routes = new Map()
  const sections = []
  const handlers = []
  const agents = []
  const injected = []
  const ctx = {
    logger: { warn() {}, info() {}, error() {} },
    get(name) {
      if (name === 'connection') {
        return { fetch: { register(route) { routes.set(route.path, route); return () => {} } } }
      }
      if (name === 'agents') return { list: () => agents, get: (id) => agents.find((agent) => agent.id === id) }
      return undefined
    },
    effect(fn) { fn() },
    inject(required, callback) {
      if (required.includes('systemPrompt')) callback({ systemPrompt: { section(definition) { sections.push(definition) } } })
    },
    on(event, handler) { handlers.push({ event, handler }) },
  }
  apply(ctx)

  const root = { id: 'session-root', session: { header: { origin: 'user' } }, inject(message) { injected.push(message) } }
  const child = { id: 'session-child', session: { header: { origin: 'subagent', parentSession: 'session-root' } }, inject(message) { injected.push(message) } }
  agents.push(root, child)

  async function call(method, payload = {}) {
    const route = [...routes.values()].find((candidate) => candidate.path.endsWith(`/api/session-studio/${method}`))
    assert.ok(route, `missing route ${method}`)
    const response = await route.fetch({ headers: new Headers(), text: async () => JSON.stringify(payload) })
    return { status: response.status, body: await response.json() }
  }
  async function ok(method, payload) {
    const { status, body } = await call(method, payload)
    assert.equal(status, 200, `${method} failed: ${JSON.stringify(body)}`)
    assert.equal(body.ok, true)
    return body.value
  }
  function restore() {
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
    if (ownsHome) fs.rmSync(dir, { recursive: true, force: true })
  }
  return { home: dir, storeDir, routes, sections, handlers, agents, root, child, injected, call, ok, restore }
}

test('persona state exposes the stored prompt and the system section injects exactly that prompt', async () => {
  const h = makeHarness({ persona: 'catgirl' })
  try {
    const state = (await h.ok('persona')).persona
    assert.equal(state.id, 'catgirl')
    assert.deepEqual(state.options.map((option) => option.id), ['none', 'dafeiyu', 'catgirl', 'aris'])
    const cat = state.options.find((option) => option.id === 'catgirl')
    assert.equal(cat.prompt, CATGIRL_PROMPT)
    assert.equal(cat.origin, 'builtin')
    assert.equal(cat.customized, false)
    assert.equal(cat.suffix, undefined)
    assert.equal(cat.activePrompt, undefined)
    assert.equal(state.current.prompt, CATGIRL_PROMPT)
    assert.equal(state.limits.prompt, 20000)
    const aris = state.options.find((option) => option.id === 'aris')
    assert.equal(aris.name, '天童爱丽丝')
    assert.equal(aris.emoji, '🎮')
    assert.equal(aris.tag, '无厘头勇者')
    assert.equal(aris.prompt, ARIS_PROMPT)
    assert.equal(aris.origin, 'builtin')
    assert.equal(aris.customized, false)
    const none = state.options.find((option) => option.id === 'none')
    assert.equal(none.prompt, '')

    assert.equal(h.sections.length, 1)
    assert.equal(h.sections[0].name, 'session-studio:persona')
    assert.equal(h.sections[0].interpolate, false)
    assert.equal(h.sections[0].order, 2)
    // Pure prompt injection: no wrapper, header, suffix rule or reminder is added.
    assert.equal(h.sections[0].text(), CATGIRL_PROMPT)
    assert.match(h.sections[0].text(), /## 思考方式（内部推理）/)
    assert.ok(!h.handlers.some((entry) => entry.event === 'llm/stream'), 'no external output-suffix hook exists')
  } finally { h.restore() }
})

test('custom mask labels are derived from the prompt heading or first line', () => {
  assert.equal(derivePersonaName('# 人设：测试喵\n\n内容'), '测试喵')
  assert.equal(derivePersonaName('\n\n每次回复的最后加一个字：喵。\n更多规则'), '每次回复的最后加一个字：喵。')
  assert.equal(derivePersonaName('- **冷静助手**\n做事认真'), '冷静助手')
  assert.equal(derivePersonaName('   \n  '), '自定义面具')
  const long = derivePersonaName('长'.repeat(100))
  assert.equal(Array.from(long).length, 60)
  assert.ok(long.endsWith('…'))
})

test('creating a mask saves only one prompt, applies it and injects that prompt when the mask changes', async () => {
  const h = makeHarness({ persona: 'none' })
  try {
    assert.equal(h.sections[0].text(), '')
    const prompt = '# 人设：测试喵\n\n你是一只简短的测试助手。每次回复的最后单独加一个字：喵。'
    const complete = withThinkingPersona(prompt)
    const created = await h.ok('save-mask', {
      prompt,
      apply: true,
      // Extra legacy/unknown fields must not be stored or passed through.
      name: 'ignored', emoji: '🐟', tag: 'ignored', description: 'ignored', suffix: '喵',
    })
    assert.match(created.savedId, /^custom-[a-z0-9]+$/)
    assert.equal(created.applied, true)
    assert.equal(created.wasCurrent, false)
    assert.equal(created.injected, 2, 'both live agents receive the change snapshot')
    assert.equal(created.failed, 0)
    const custom = created.persona.current
    assert.equal(custom.id, created.savedId)
    assert.equal(custom.origin, 'custom')
    assert.equal(custom.name, '测试喵')
    assert.equal(custom.prompt, complete)
    assert.match(custom.prompt, /## 思考方式（内部推理）/)
    assert.equal(custom.suffix, undefined)
    // The system section is the prompt text itself, nothing added.
    assert.equal(h.sections[0].text(), complete)

    const snapshot = h.injected.at(-1)
    assert.equal(snapshot.role, 'user')
    assert.equal(snapshot.source.kind, 'plugin:session-studio')
    assert.equal(snapshot.source.form, 'snapshot')
    assert.equal(snapshot.content[0].text, `[人格面具已切换：测试喵]\n以下是最新的人格面具，从这一步开始持续生效，直到用户再次切换；上一轮的人格面具与风格作废。\n\n${complete}`)

    const personaFile = JSON.parse(fs.readFileSync(path.join(h.storeDir, 'persona.json'), 'utf8'))
    assert.equal(personaFile.persona, custom.id)
    const masksFile = JSON.parse(fs.readFileSync(path.join(h.storeDir, 'masks.json'), 'utf8'))
    assert.deepEqual(masksFile, {
      version: 1,
      custom: [{ id: custom.id, name: '测试喵', prompt: complete }],
      overrides: {},
    })

    // A fresh plugin instance reads the same files back.
    const reloaded = makeHarness({ home: h.home })
    try {
      const state = (await reloaded.ok('persona')).persona
      assert.equal(state.id, custom.id)
      assert.equal(state.current.prompt, complete)
      assert.equal(reloaded.sections[0].text(), complete)
    } finally { reloaded.restore() }
  } finally { h.restore() }
})

test('duplicate prompt labels get a numeric suffix; editing the active mask updates the injected prompt in place', async () => {
  const h = makeHarness({ persona: 'none' })
  try {
    const prompt = '# 同样的标题\n\n第一段提示词。'
    const first = await h.ok('save-mask', { prompt, apply: true })
    const second = await h.ok('save-mask', { prompt, apply: false })
    assert.notEqual(second.savedId, first.savedId)
    assert.equal(second.persona.options.find((option) => option.id === second.savedId).name, '同样的标题 2')
    assert.equal(second.applied, false)
    assert.equal(second.wasCurrent, false)
    assert.equal(second.injected, 0)
    assert.equal(second.persona.current.id, first.savedId)

    const updatedRaw = '# 任意新标题\n\n改过的提示词：最后加喵。'
    const updatedComplete = withThinkingPersona(updatedRaw)
    const updated = await h.ok('save-mask', { id: first.savedId, prompt: updatedRaw, apply: false })
    assert.equal(updated.wasCurrent, true)
    assert.equal(updated.applied, true)
    assert.equal(updated.injected, 2)
    const edited = updated.persona.current
    assert.equal(edited.id, first.savedId)
    assert.equal(edited.name, '同样的标题', 'editing keeps the menu label stable')
    assert.equal(edited.prompt, updatedComplete)
    assert.equal(h.sections[0].text(), edited.prompt)
    assert.ok(h.injected.at(-1).content[0].text.endsWith(edited.prompt))

    // Deleting the active custom mask turns the persona off and persists "none".
    const removed = await h.ok('delete-mask', { id: first.savedId })
    assert.equal(removed.removedId, first.savedId)
    assert.equal(removed.restored, false)
    assert.equal(removed.applied, true)
    assert.equal(removed.persona.current.id, 'none')
    assert.equal(removed.persona.options.some((option) => option.id === first.savedId), false)
    assert.equal(h.sections[0].text(), '')
    assert.equal(JSON.parse(fs.readFileSync(path.join(h.storeDir, 'persona.json'), 'utf8')).persona, 'none')
    assert.match(h.injected.at(-1).content[0].text, /^\[人格面具已卸下\]/)

    // Deleting an inactive custom mask does not change the active mask.
    const third = await h.ok('save-mask', { prompt: '# 第三个\n\n内容。', apply: true })
    const removedInactive = await h.ok('delete-mask', { id: second.savedId })
    assert.equal(removedInactive.applied, false)
    assert.equal(removedInactive.injected, 0)
    assert.equal(removedInactive.persona.current.id, third.savedId)
    assert.equal(h.sections[0].text(), withThinkingPersona('# 第三个\n\n内容。'))
  } finally { h.restore() }
})

test('built-in prompts can be edited and restored; the shipped defaults stay intact', async () => {
  const h = makeHarness({ persona: 'none' })
  try {
    assert.equal((await h.ok('persona')).persona.options.find((option) => option.id === 'catgirl').prompt, CATGIRL_PROMPT)
    const editedPrompt = `${CATGIRL_PROMPT}\n\n补充规则：每次回复的最后加一个喵。`
    const edited = await h.ok('save-mask', { id: 'catgirl', prompt: editedPrompt, apply: false })
    assert.equal(edited.wasCurrent, false)
    assert.equal(edited.applied, false)
    assert.equal(edited.injected, 0)
    const overridden = edited.persona.options.find((option) => option.id === 'catgirl')
    assert.equal(overridden.origin, 'builtin')
    assert.equal(overridden.customized, true)
    assert.equal(overridden.name, '猫娘 · 小咪')
    assert.equal(overridden.prompt, editedPrompt)
    assert.equal(edited.persona.current.id, 'none')

    const applied = await h.ok('save-persona', { id: 'catgirl' })
    assert.equal(applied.persona.current.customized, true)
    assert.equal(applied.persona.current.prompt, editedPrompt)
    assert.equal(h.sections[0].text(), editedPrompt)
    assert.match(h.injected.at(-1).content[0].text, /补充规则：每次回复的最后加一个喵。/)

    const restored = await h.ok('delete-mask', { id: 'catgirl' })
    assert.equal(restored.restored, true)
    assert.equal(restored.applied, true)
    const defaults = restored.persona.options.find((option) => option.id === 'catgirl')
    assert.equal(defaults.customized, false)
    assert.equal(defaults.prompt, CATGIRL_PROMPT)
    assert.equal(h.sections[0].text(), CATGIRL_PROMPT)
    assert.equal(restored.persona.current.id, 'catgirl')
    assert.equal(restored.persona.options.find((option) => option.id === 'dafeiyu').prompt, DAFEIYU_PROMPT)
    const masksFile = JSON.parse(fs.readFileSync(path.join(h.storeDir, 'masks.json'), 'utf8'))
    assert.deepEqual(masksFile.overrides, {})

    // Switching to a built-in mask and back off changes only the selected id.
    const dafeiyu = await h.ok('save-persona', { id: 'dafeiyu' })
    assert.equal(dafeiyu.persona.current.id, 'dafeiyu')
    assert.equal(h.sections[0].text(), DAFEIYU_PROMPT)
    const aris = await h.ok('save-persona', { id: 'aris' })
    assert.equal(aris.persona.current.id, 'aris')
    assert.equal(aris.persona.current.name, '天童爱丽丝')
    assert.equal(aris.persona.current.prompt, ARIS_PROMPT)
    assert.equal(h.sections[0].text(), ARIS_PROMPT)
    assert.match(h.injected.at(-1).content[0].text, /^\[人格面具已切换：天童爱丽丝\]/)
    const off = await h.ok('save-persona', { id: 'none' })
    assert.equal(off.persona.current.id, 'none')
    assert.equal(h.sections[0].text(), '')
  } finally { h.restore() }
})

test('editable prompts automatically carry the internal-thinking contract exactly once', async () => {
  const h = makeHarness({ persona: 'none' })
  try {
    const minimal = '回答要简洁可靠。'
    const created = await h.ok('save-mask', { prompt: minimal, apply: true })
    const option = created.persona.current
    assert.ok(option.prompt.startsWith(minimal))
    assert.equal(option.prompt, withThinkingPersona(minimal))
    assert.match(option.prompt, /## 思考方式（内部推理）/)
    assert.equal(h.sections[0].text(), option.prompt)
    assert.equal(option.prompt.split('## 思考方式（内部推理）').length - 1, 1)

    // Saving a prompt that already contains the section never duplicates it.
    const again = await h.ok('save-mask', { id: option.id, prompt: `${option.prompt}\n补充一条。`, apply: false })
    assert.equal(again.persona.current.prompt.split('## 思考方式（内部推理）').length - 1, 1)
    assert.ok(again.persona.current.prompt.includes('补充一条。'))

    // All built-in prompts come with their own tailored thinking sections.
    assert.match(CATGIRL_PROMPT, /## 思考方式（内部推理）/)
    assert.match(CATGIRL_PROMPT, /聪明地动脑筋/)
    assert.match(DAFEIYU_PROMPT, /## 思考方式（内部推理）/)
    assert.match(ARIS_PROMPT, /## 思考方式（内部推理）/)
    assert.match(ARIS_PROMPT, /聪明地动脑筋/)
    assert.equal(withThinkingPersona(CATGIRL_PROMPT), CATGIRL_PROMPT)
    assert.equal(withThinkingPersona(DAFEIYU_PROMPT), DAFEIYU_PROMPT)
    assert.equal(withThinkingPersona(ARIS_PROMPT), ARIS_PROMPT)

    // Editing a built-in also completes the stored override.
    const override = await h.ok('save-mask', { id: 'dafeiyu', prompt: '只在思考里也要保持这条鱼的性格。' })
    const overridden = override.persona.options.find((entry) => entry.id === 'dafeiyu')
    assert.equal(overridden.customized, true)
    assert.equal(overridden.prompt, withThinkingPersona('只在思考里也要保持这条鱼的性格。'))
  } finally { h.restore() }
})

test('prompt payloads and mask ids are validated', async () => {
  const h = makeHarness({ persona: 'none' })
  try {
    const noneEdit = await h.call('save-mask', { id: 'none', prompt: 'x' })
    assert.equal(noneEdit.status, 400)
    assert.equal(noneEdit.body.ok, false)
    assert.equal(noneEdit.body.error.code, 'persona-not-editable')

    const blankPrompt = await h.call('save-mask', { prompt: '   \n\t ' })
    assert.equal(blankPrompt.status, 400)
    assert.equal(blankPrompt.body.ok, false)
    assert.equal(blankPrompt.body.error.code, 'bad-mask-field')

    const missingPrompt = await h.call('save-mask', {})
    assert.equal(missingPrompt.status, 400)

    const tooLong = await h.call('save-mask', { prompt: 'a'.repeat(20001) })
    assert.equal(tooLong.status, 400)

    const unknown = await h.call('save-persona', { id: 'custom-missing' })
    assert.equal(unknown.status, 400)
    assert.equal(unknown.body.error.code, 'unknown-persona')

    const unknownDelete = await h.call('delete-mask', { id: 'custom-missing' })
    assert.equal(unknownDelete.status, 404)

    const noneDelete = await h.call('delete-mask', { id: 'none' })
    assert.equal(noneDelete.status, 400)

    const unmodifiedReset = await h.call('delete-mask', { id: 'dafeiyu' })
    assert.equal(unmodifiedReset.status, 400)
    assert.equal(unmodifiedReset.body.error.code, 'not-customized')

    const unknownEdit = await h.call('save-mask', { id: 'custom-missing', prompt: 'x' })
    assert.equal(unknownEdit.status, 404)

    // Validation failures must not leave files behind or change the selection.
    assert.equal(fs.existsSync(path.join(h.storeDir, 'masks.json')), false)
    assert.equal((await h.ok('persona')).persona.options.length, 4)
    assert.equal(h.injected.length, 0)
  } finally { h.restore() }
})

test('the Aris mask carries her Blue Archive voice, Absurd Theater reflexes and accuracy/safety floor', () => {
  assert.ok(Array.from(ARIS_PROMPT).length <= 20000)
  assert.equal(ARIS_PROMPT.split('## 思考方式（内部推理）').length - 1, 1)
  for (const marker of [
    '天童爱丽丝', '邦邦咔邦', '光啊——！', '老师', '凯伊', '勇者', '经验值提升',
    '无厘头剧场', '水就是可乐呀', '鸟头？！', '赢当', '我超，盒！', '我绝对不能笑',
    '绝不人肉', '不编造工具结果', '先完成正事再玩梗', '不因扮演偷懒',
  ]) {
    assert.ok(ARIS_PROMPT.includes(marker), `ARIS_PROMPT should include ${marker}`)
  }
  assert.ok(ARIS_PROMPT.startsWith('# 人设：天童爱丽丝'))
})
