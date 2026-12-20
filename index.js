import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { mkdir, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'
import {
  BUILTIN_EDITABLE_IDS,
  DEFAULT_PERSONA_ID,
  PERSONA_LIMITS,
  PERSONAS,
  derivePersonaName,
  publicPersona,
  withThinkingPersona,
} from './personas.js'

/**
 * Host half of the new-session studio.
 *
 * This is deliberately a thin adapter over the features DSH already owns:
 *   - agentDefaultModel  → global default model + reasoning effort
 *   - permission         → Settings namespace for the default permission preset
 *   - agent-team         → global defaultEnabled + a small resume-path repair
 *   - ay-dsh-tk-lang     → reasoning language, owned by dsh-thinking-lang
 *
 * Persona masks are owned by this plugin: the selected mask id is persisted in
 * our own small store, exposed to the single composer "人格面具" button, and
 * applied through one system-prompt section plus a targeted snapshot injected
 * into live agents when the mask changes.
 */
export const name = 'dsh-session-studio'
// The HTTP routes live behind DSH's authenticated Connection service. Declare
// that dependency so Cordis holds back apply() during a cold start until the
// service exists; reading ctx.get('connection') once from an early apply()
// raced startup and left the whole settings page on HTTP 404 until a manual
// plugin reload.
export const inject = ['connection']

const API_PREFIX = '/api/session-studio'
const BODY_LIMIT = 64 * 1024
const THINKING_NS = 'ay-dsh-tk-lang'
const THINKING_LANGUAGES = new Set(['auto', 'zh-CN', 'zh-TW', 'en'])
const PERSONA_SECTION = 'session-studio:persona'
const PERSONA_SOURCE_KIND = 'plugin:session-studio'
const PERSONA_STORE_VERSION = 1
const MASK_STORE_VERSION = 1
const WORKSPACE_STORE_VERSION = 1
const WORKSPACE_PATH_LIMIT = 4096
const ROUTES = [
  { method: 'catalog', path: `${API_PREFIX}/catalog` },
  { method: 'save-model', path: `${API_PREFIX}/save-model` },
  { method: 'save-permission', path: `${API_PREFIX}/save-permission` },
  { method: 'save-team', path: `${API_PREFIX}/save-team` },
  { method: 'save-thinking', path: `${API_PREFIX}/save-thinking` },
  { method: 'workspaces', path: `${API_PREFIX}/workspaces` },
  { method: 'save-default-workspace', path: `${API_PREFIX}/save-default-workspace` },
  { method: 'add-workspace', path: `${API_PREFIX}/add-workspace` },
  { method: 'delete-workspace', path: `${API_PREFIX}/delete-workspace` },
  { method: 'apply', path: `${API_PREFIX}/apply` },
  { method: 'persona', path: `${API_PREFIX}/persona` },
  { method: 'save-persona', path: `${API_PREFIX}/save-persona` },
  { method: 'save-mask', path: `${API_PREFIX}/save-mask` },
  { method: 'delete-mask', path: `${API_PREFIX}/delete-mask` },
]

class StudioError extends Error {
  constructor(message, status = 400, code = 'bad-request') {
    super(message)
    this.status = status
    this.code = code
  }
}

function jsonResponse(value) {
  return Response.json({ ok: true, value })
}

function errorResponse(error) {
  if (error instanceof StudioError) {
    return Response.json({ ok: false, error: { code: error.code, message: error.message } }, { status: error.status })
  }
  return Response.json({ ok: false, error: { code: 'internal', message: error instanceof Error ? error.message : String(error) } }, { status: 500 })
}

async function readWebJson(request) {
  const length = Number(request.headers.get('content-length') ?? '0')
  if (Number.isFinite(length) && length > BODY_LIMIT) {
    throw new StudioError('request body is too large', 413, 'payload-too-large')
  }
  const text = await request.text()
  if (text.trim() === '') return {}
  try {
    const parsed = JSON.parse(text)
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    throw new StudioError('request body is not valid JSON', 400, 'bad-json')
  }
}

function normalizeSelection(selection) {
  if (selection === null || typeof selection !== 'object') return null
  if (typeof selection.provider !== 'string' || typeof selection.model !== 'string') return null
  return {
    provider: selection.provider,
    model: selection.model,
    ...(typeof selection.reasoningEffort === 'string' && selection.reasoningEffort !== ''
      ? { reasoningEffort: selection.reasoningEffort }
      : {}),
  }
}

export function apply(ctx) {
  const logger = ctx.logger ?? console
  // The mask catalogue (custom masks + built-in overrides) is read before the
  // selected id is validated, so a selection pointing at a deleted custom mask
  // safely falls back to "none" at startup.
  let maskStore = loadMaskStore()
  let personaId = loadPersonaId()
  let personaWriteChain = Promise.resolve()
  let maskWriteChain = Promise.resolve()
  let defaultWorkspaceId = loadDefaultWorkspaceId()
  let workspaceWriteChain = Promise.resolve()
  let workspaceOperationChain = Promise.resolve()

  /* ------------------------------------------------------------------ */
  /* persona masks: built-in defaults, user overrides, custom masks      */
  /* ------------------------------------------------------------------ */

  function personaStoreFile() {
    const home = process.env.DSH_HOME?.trim()
    const base = home !== undefined && home !== '' ? resolve(home) : join(homedir(), '.dsh')
    return join(base, 'storages', 'session-studio', 'persona.json')
  }

  function maskStoreFile() {
    const home = process.env.DSH_HOME?.trim()
    const base = home !== undefined && home !== '' ? resolve(home) : join(homedir(), '.dsh')
    return join(base, 'storages', 'session-studio', 'masks.json')
  }

  function workspaceStoreFile() {
    const home = process.env.DSH_HOME?.trim()
    const base = home !== undefined && home !== '' ? resolve(home) : join(homedir(), '.dsh')
    return join(base, 'storages', 'session-studio', 'workspace.json')
  }

  function codePointLength(text) {
    return Array.from(text).length
  }

  function cleanPrompt(value) {
    if (typeof value !== 'string') throw new StudioError('prompt must be a string', 400, 'bad-mask-field')
    const cleaned = value.replace(/\r\n?/g, '\n').trim()
    if (cleaned === '') throw new StudioError('prompt is required', 400, 'bad-mask-field')
    // Every editable mask (custom or a built-in override) gets the shared
    // internal-reasoning contract when it does not already carry it. The
    // completed text is what we store, display and inject, so the prompt
    // dialog always shows the exact text the model receives.
    const complete = withThinkingPersona(cleaned)
    if (codePointLength(complete) > PERSONA_LIMITS.prompt) {
      throw new StudioError(`prompt must be at most ${PERSONA_LIMITS.prompt} characters`, 400, 'bad-mask-field')
    }
    return complete
  }

  function uniqueCustomName(prompt, takenNames) {
    const base = derivePersonaName(prompt)
    if (!takenNames.has(base)) return base
    for (let number = 2; number < 1000; number += 1) {
      const candidate = `${base} ${number}`
      if (!takenNames.has(candidate)) return candidate
    }
    return `${base} ${Date.now()}`
  }

  function loadMaskStore() {
    const empty = { version: MASK_STORE_VERSION, custom: [], overrides: {} }
    try {
      const raw = JSON.parse(readFileSync(maskStoreFile(), 'utf8'))
      if (raw === null || typeof raw !== 'object') return empty
      const seen = new Set()
      const custom = []
      for (const entry of Array.isArray(raw.custom) ? raw.custom : []) {
        if (entry === null || typeof entry !== 'object' || typeof entry.id !== 'string') continue
        if (!/^custom-[a-z0-9-]{4,40}$/.test(entry.id) || seen.has(entry.id)) continue
        try {
          const prompt = cleanPrompt(entry.prompt)
          const name = typeof entry.name === 'string' && entry.name.trim() !== ''
            ? Array.from(entry.name.trim()).slice(0, PERSONA_LIMITS.name).join('')
            : derivePersonaName(prompt)
          custom.push({ id: entry.id, name, prompt })
          seen.add(entry.id)
          if (custom.length >= PERSONA_LIMITS.customMasks) break
        } catch {
          // Skip a damaged stored entry instead of failing plugin load.
        }
      }
      const overrides = {}
      const storedOverrides = raw.overrides !== null && typeof raw.overrides === 'object' ? raw.overrides : {}
      for (const id of BUILTIN_EDITABLE_IDS) {
        const entry = storedOverrides[id]
        if (entry === undefined || entry === null || typeof entry !== 'object') continue
        try {
          overrides[id] = { prompt: cleanPrompt(entry.prompt) }
        } catch {
          // The untouched built-in default stays in place.
        }
      }
      return { version: MASK_STORE_VERSION, custom, overrides }
    } catch {
      // Missing or unreadable store: all built-in defaults, no custom masks.
      return empty
    }
  }

  function loadPersonaId() {
    try {
      const raw = JSON.parse(readFileSync(personaStoreFile(), 'utf8'))
      const stored = typeof raw?.persona === 'string' ? raw.persona : raw?.id
      if (typeof stored === 'string' && resolvePersona(stored) !== undefined) return stored
    } catch {
      // Missing or unreadable store: start with no mask, never fail plugin load.
    }
    return DEFAULT_PERSONA_ID
  }

  function personaCatalog() {
    const builtin = PERSONAS.map((base) => {
      if (base.id === DEFAULT_PERSONA_ID) {
        return { ...base, origin: 'builtin', customized: false }
      }
      const override = maskStore.overrides[base.id]
      if (override !== undefined) {
        return { ...base, prompt: override.prompt, origin: 'builtin', customized: true }
      }
      return { ...base, origin: 'builtin', customized: false }
    })
    const custom = maskStore.custom.map((entry) => ({
      id: entry.id,
      name: entry.name,
      shortName: entry.name,
      emoji: '🎭',
      tag: '',
      description: '',
      prompt: entry.prompt,
      origin: 'custom',
      customized: false,
    }))
    return [...builtin, ...custom]
  }

  function resolvePersona(id) {
    return personaCatalog().find((option) => option.id === id)
  }

  function personaState() {
    const catalog = personaCatalog()
    const current = catalog.find((option) => option.id === personaId) ?? catalog.find((option) => option.id === DEFAULT_PERSONA_ID)
    const decorate = (option) => ({
      ...publicPersona(option),
      origin: option.origin,
      customized: option.customized,
    })
    return {
      id: current.id,
      current: decorate(current),
      options: catalog.map(decorate),
      limits: { ...PERSONA_LIMITS },
    }
  }

  /** The system-prompt section is exactly the mask's prompt (nothing else). */
  function personaSectionText() {
    const option = resolvePersona(personaId)
    if (option === undefined || option.id === 'none') return ''
    return option.prompt
  }

  function personaSnapshotText(option) {
    return option.id === 'none'
      ? [
        '[人格面具已卸下]',
        '从现在起不再使用上一轮的人格面具，包括它的称呼、口癖、角色扮演和角色指令。恢复 DSH 默认助手风格：自然、简洁、中性；正常完成用户任务。',
        '此变更立即生效，不要向用户复述本提示。',
      ].join('\n')
      : [
        `[人格面具已切换：${option.name}]`,
        '以下是最新的人格面具，从这一步开始持续生效，直到用户再次切换；上一轮的人格面具与风格作废。',
        '',
        option.prompt,
      ].join('\n')
  }

  function personaInjectionMessage(option) {
    const text = personaSnapshotText(option)
    return {
      id: randomUUID(),
      role: 'user',
      content: [{ type: 'text', text }],
      source: {
        kind: PERSONA_SOURCE_KIND,
        form: 'snapshot',
        sections: [{ name: PERSONA_SECTION, text }],
      },
    }
  }

  function injectPersonaIntoActiveAgents(option) {
    let agents = []
    try {
      agents = ctx.get('agents')?.list?.() ?? []
    } catch {
      agents = []
    }
    let injected = 0
    let failed = 0
    for (const agent of agents) {
      if (agent === null || agent === undefined || typeof agent.inject !== 'function') {
        failed += 1
        continue
      }
      try {
        agent.inject(personaInjectionMessage(option))
        injected += 1
      } catch (error) {
        failed += 1
        logger.warn?.(`session-studio: could not deliver the persona change to ${String(agent?.id)}: ${String(error)}`)
      }
    }
    return { injected, failed }
  }

  async function persistPersonaQueued(id) {
    personaWriteChain = personaWriteChain.catch(() => {}).then(async () => {
      const file = personaStoreFile()
      await mkdir(resolve(file, '..'), { recursive: true })
      const temporary = `${file}.${process.pid}.${Date.now()}.tmp`
      await writeFile(temporary, JSON.stringify({ version: PERSONA_STORE_VERSION, persona: id }, null, 2) + '\n', 'utf8')
      await rename(temporary, file)
    })
    await personaWriteChain
  }

  async function persistMasksQueued(next) {
    maskWriteChain = maskWriteChain.catch(() => {}).then(async () => {
      const file = maskStoreFile()
      await mkdir(resolve(file, '..'), { recursive: true })
      const temporary = `${file}.${process.pid}.${Date.now()}.tmp`
      const data = { version: MASK_STORE_VERSION, custom: next.custom, overrides: next.overrides }
      await writeFile(temporary, JSON.stringify(data, null, 2) + '\n', 'utf8')
      await rename(temporary, file)
    })
    await maskWriteChain
  }

  /* ------------------------------------------------------------------ */
  /* workspaces: DSH owns the registry; we remember one default choice   */
  /* ------------------------------------------------------------------ */

  function loadDefaultWorkspaceId() {
    try {
      const raw = JSON.parse(readFileSync(workspaceStoreFile(), 'utf8'))
      return typeof raw?.defaultWorkspaceId === 'string' && raw.defaultWorkspaceId.trim() !== ''
        ? raw.defaultWorkspaceId
        : null
    } catch {
      // Missing or unreadable store: follow DSH's own new-session routing.
      return null
    }
  }

  async function persistDefaultWorkspaceQueued(id) {
    workspaceWriteChain = workspaceWriteChain.catch(() => {}).then(async () => {
      const file = workspaceStoreFile()
      await mkdir(resolve(file, '..'), { recursive: true })
      const temporary = `${file}.${process.pid}.${Date.now()}.tmp`
      const data = { version: WORKSPACE_STORE_VERSION, defaultWorkspaceId: id }
      await writeFile(temporary, JSON.stringify(data, null, 2) + '\n', 'utf8')
      await rename(temporary, file)
    })
    await workspaceWriteChain
  }

  function enqueueWorkspaceOperation(operation) {
    // Validate, mutate the registry and update the saved default as one
    // serialized operation. Without this, a concurrent save/delete could
    // persist a default that the other request had already removed.
    const result = workspaceOperationChain.catch(() => {}).then(operation)
    workspaceOperationChain = result.catch(() => {})
    return result
  }

  function workspaceRegistryService() {
    const registry = ctx.get('workspaceRegistry')
    return registry !== undefined && registry !== null && typeof registry.list === 'function'
      ? registry
      : undefined
  }

  function workspaceState() {
    const registry = workspaceRegistryService()
    if (registry === undefined) return { available: false, items: [], defaultWorkspaceId: null }
    try {
      const items = registry.list()
        .filter((workspace) => workspace !== null && workspace !== undefined && typeof workspace.id === 'string')
        .map((workspace) => ({
          id: workspace.id,
          title: typeof workspace.title === 'string' && workspace.title.trim() !== '' ? workspace.title : workspace.id,
          path: typeof workspace.path === 'string' ? workspace.path : '',
          sessionCount: Array.isArray(workspace.sessionIds) ? workspace.sessionIds.length : 0,
        }))
      const selected = typeof defaultWorkspaceId === 'string' && items.some((item) => item.id === defaultWorkspaceId)
        ? defaultWorkspaceId
        : null
      return { available: true, items, defaultWorkspaceId: selected }
    } catch (error) {
      logger.warn?.(`session-studio: could not read the workspace registry: ${String(error)}`)
      return { available: false, items: [], defaultWorkspaceId: null }
    }
  }

  function saveDefaultWorkspace(payload) {
    return enqueueWorkspaceOperation(async () => {
      if (!Object.prototype.hasOwnProperty.call(payload ?? {}, 'id')) {
        throw new StudioError('id is required: a workspace id, or null to follow DSH', 400, 'bad-default-workspace')
      }
      const requested = payload.id
      let next = null
      if (requested !== null) {
        if (typeof requested !== 'string' || requested.trim() === '' || requested.length > 200) {
          throw new StudioError('The default workspace id must be a non-empty string or null', 400, 'bad-default-workspace')
        }
        const state = workspaceState()
        if (!state.available) {
          throw new StudioError('The Workspace registry is unavailable in this profile', 503, 'workspace-service-unavailable')
        }
        if (!state.items.some((item) => item.id === requested)) {
          throw new StudioError(`Unknown workspace: "${requested}"`, 404, 'unknown-workspace')
        }
        next = requested
      }
      await persistDefaultWorkspaceQueued(next)
      defaultWorkspaceId = next
      return { workspace: workspaceState() }
    })
  }

  function addWorkspace(payload) {
    return enqueueWorkspaceOperation(async () => {
      if (typeof payload?.path !== 'string') {
        throw new StudioError('path must be a string', 400, 'bad-workspace-path')
      }
      const requested = payload.path.trim()
      if (requested === '' || requested.length > WORKSPACE_PATH_LIMIT || requested.includes('\0')) {
        throw new StudioError(`Workspace path must be a non-empty absolute path of at most ${WORKSPACE_PATH_LIMIT} characters`, 400, 'bad-workspace-path')
      }
      if (!isAbsolute(requested)) {
        throw new StudioError('Workspace path must be absolute and point to an existing directory on the Host', 400, 'bad-workspace-path')
      }
      const registry = workspaceRegistryService()
      if (registry === undefined || typeof registry.create !== 'function') {
        throw new StudioError('The Workspace registry is unavailable in this profile', 503, 'workspace-service-unavailable')
      }
      try {
        // Only register an existing Host directory. The registry canonicalizes
        // the path and reuses an existing record for the same directory.
        const existing = typeof registry.resolveByPath === 'function'
          ? await registry.resolveByPath(requested)
          : undefined
        if (existing !== undefined) {
          return { workspace: workspaceState(), created: false, addedId: existing.id }
        }
        const created = await registry.create(requested)
        return { workspace: workspaceState(), created: true, addedId: created?.id ?? null }
      } catch (error) {
        throw new StudioError(`Cannot add workspace "${requested}": ${error instanceof Error ? error.message : String(error)}`, 400, 'workspace-add-failed')
      }
    })
  }

  function deleteWorkspace(payload) {
    return enqueueWorkspaceOperation(async () => {
      const id = typeof payload?.id === 'string' ? payload.id.trim() : ''
      if (id === '' || id.length > 200) {
        throw new StudioError('A non-empty workspace id is required', 400, 'bad-workspace-id')
      }
      const registry = workspaceRegistryService()
      if (registry === undefined || typeof registry.delete !== 'function') {
        throw new StudioError('The Workspace registry is unavailable in this profile', 503, 'workspace-service-unavailable')
      }
      let deleted
      try {
        deleted = await registry.delete(id)
      } catch (error) {
        throw new StudioError(`Cannot remove workspace "${id}": ${error instanceof Error ? error.message : String(error)}`, 400, 'workspace-delete-failed')
      }
      if (deleted !== true) {
        throw new StudioError(`Unknown workspace: "${id}"`, 404, 'unknown-workspace')
      }
      const clearedDefault = defaultWorkspaceId === id
      if (clearedDefault) {
        defaultWorkspaceId = null
        try {
          await persistDefaultWorkspaceQueued(null)
        } catch (error) {
          // The registration is already gone, so the in-memory choice is cleared
          // and workspaceState() hides a stale id after a restart as well.
          logger.warn?.(`session-studio: workspace was removed but the default selection could not be cleared: ${String(error)}`)
        }
      }
      return { workspace: workspaceState(), removedId: id, clearedDefault }
    })
  }

  async function savePersona(payload) {
    const id = typeof payload?.id === 'string' ? payload.id : ''
    const option = resolvePersona(id)
    if (option === undefined) throw new StudioError(`Unknown persona mask: "${id}"`, 400, 'unknown-persona')
    if (id === personaId) return { persona: personaState(), injected: 0, failed: 0 }
    await persistPersonaQueued(id)
    personaId = id
    const delivery = injectPersonaIntoActiveAgents(option)
    return { persona: personaState(), ...delivery }
  }

  /**
   * Create or update an editable mask. A built-in id is saved as an override
   * (the original built-in prompt stays the recoverable default); a new mask
   * gets a Host-generated `custom-…` id. `apply: true` also selects it.
   * Editing the currently active mask refreshes live agents, since their
   * already-logged snapshot still contains the previous prompt text.
   */
  async function saveMask(payload) {
    const catalog = personaCatalog()
    const requestedId = typeof payload?.id === 'string' && payload.id !== '' ? payload.id : undefined
    let id
    let existing
    if (requestedId !== undefined) {
      existing = catalog.find((option) => option.id === requestedId)
      if (existing === undefined) throw new StudioError(`Unknown persona mask: "${requestedId}"`, 404, 'unknown-persona')
      if (existing.id === DEFAULT_PERSONA_ID) throw new StudioError('The "none" placeholder cannot be edited', 400, 'persona-not-editable')
      id = existing.id
    } else {
      if (maskStore.custom.length >= PERSONA_LIMITS.customMasks) {
        throw new StudioError(`At most ${PERSONA_LIMITS.customMasks} custom masks are supported`, 400, 'too-many-personas')
      }
      do {
        id = `custom-${randomUUID().slice(0, 8)}`
      } while (catalog.some((option) => option.id === id))
    }
    const prompt = cleanPrompt(payload?.prompt)
    let next
    if (existing !== undefined && existing.origin === 'builtin') {
      next = { ...maskStore, overrides: { ...maskStore.overrides, [id]: { prompt } } }
    } else {
      const custom = existing === undefined
        ? [...maskStore.custom, { id, name: uniqueCustomName(prompt, new Set(catalog.map((option) => option.name))), prompt }]
        : maskStore.custom.map((entry) => (entry.id === id ? { ...entry, prompt } : entry))
      next = { ...maskStore, custom }
    }
    await persistMasksQueued(next)
    maskStore = next
    const wasCurrent = personaId === id
    const apply = payload?.apply === true
    if (apply && !wasCurrent) {
      await persistPersonaQueued(id)
      personaId = id
    }
    let delivery = { injected: 0, failed: 0 }
    if (personaId === id) delivery = injectPersonaIntoActiveAgents(resolvePersona(id))
    return { persona: personaState(), savedId: id, applied: personaId === id, wasCurrent, ...delivery }
  }

  /**
   * Delete a custom mask, or restore a customized built-in to its shipped
   * default. Deleting the active custom mask switches back to "none".
   */
  async function deleteMask(payload) {
    const id = typeof payload?.id === 'string' ? payload.id : ''
    const existing = resolvePersona(id)
    if (existing === undefined) throw new StudioError(`Unknown persona mask: "${id}"`, 404, 'unknown-persona')
    if (existing.id === DEFAULT_PERSONA_ID) throw new StudioError('The "none" placeholder cannot be removed', 400, 'persona-not-editable')
    let next
    if (existing.origin === 'builtin') {
      if (maskStore.overrides[id] === undefined) throw new StudioError('This built-in mask has not been customized', 400, 'not-customized')
      const overrides = { ...maskStore.overrides }
      delete overrides[id]
      next = { ...maskStore, overrides }
    } else {
      next = { ...maskStore, custom: maskStore.custom.filter((entry) => entry.id !== id) }
    }
    const wasCurrent = personaId === id
    const builtinRestore = existing.origin === 'builtin'
    const deselected = wasCurrent && !builtinRestore
    const nextPersona = deselected ? DEFAULT_PERSONA_ID : personaId
    if (deselected) await persistPersonaQueued(nextPersona)
    try {
      await persistMasksQueued(next)
    } catch (error) {
      if (deselected) {
        try { await persistPersonaQueued(id) } catch { /* best-effort rollback */ }
      }
      throw error
    }
    maskStore = next
    let delivery = { injected: 0, failed: 0 }
    if (wasCurrent) {
      personaId = nextPersona
      delivery = injectPersonaIntoActiveAgents(resolvePersona(nextPersona))
    }
    return {
      persona: personaState(),
      removedId: id,
      applied: wasCurrent,
      restored: builtinRestore,
      ...delivery,
    }
  }

  function descriptors() {
    const service = ctx.get('settings')
    if (service === undefined || typeof service.describe !== 'function') return []
    try {
      const listed = service.describe({ redactSecrets: true })
      return Array.isArray(listed) ? listed : []
    } catch (error) {
      logger.warn?.(`session-studio: could not describe settings: ${String(error)}`)
      return []
    }
  }

  function descriptorOf(ns) {
    return descriptors().find((entry) => entry !== null && typeof entry === 'object' && entry.ns === ns)
  }

  async function updateSetting(ns, patch) {
    const service = ctx.get('settings')
    if (service === undefined || typeof service.update !== 'function') {
      throw new StudioError('Settings service is unavailable in this profile', 503, 'settings-unavailable')
    }
    let lastError
    // The settings document can advance while the page is open. Retry once
    // against the fresh revision; validation failures repeat harmlessly.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const descriptor = descriptorOf(ns)
      if (descriptor === undefined) {
        throw new StudioError(`Settings namespace "${ns}" is not available; is the owning plugin installed and enabled?`, 404, 'namespace-unavailable')
      }
      try {
        await service.update(ns, patch, descriptor.revision)
        return
      } catch (error) {
        lastError = error
      }
    }
    throw new StudioError(lastError instanceof Error ? lastError.message : String(lastError), 400, 'settings-update-failed')
  }

  async function readModelState() {
    const controller = ctx.get('modelController')
    if (controller === undefined || typeof controller.catalog !== 'function') {
      return { available: false, groups: [], current: null, error: 'Model catalog service is unavailable' }
    }
    try {
      const raw = await controller.catalog()
      const groups = (raw?.groups ?? []).map((group) => ({
        id: String(group.id),
        name: group.name ?? String(group.id),
        models: (group.models ?? []).map((model) => ({
          id: String(model.id),
          name: model.name ?? String(model.id),
          ...(typeof model.description === 'string' ? { description: model.description } : {}),
          efforts: (model.reasoning?.efforts ?? []).map((effort) => ({
            id: String(effort.id),
            name: effort.name ?? String(effort.id),
            ...(typeof effort.description === 'string' ? { description: effort.description } : {}),
          })),
          ...(typeof model.reasoning?.defaultEffort === 'string' ? { defaultEffort: model.reasoning.defaultEffort } : {}),
        })),
      }))
      let current = null
      try {
        const selected = ctx.get('agentDefaultModel')?.currentSelection?.()
        current = normalizeSelection(selected) ?? normalizeSelection(raw?.default)
      } catch {
        current = normalizeSelection(raw?.default)
      }
      const failures = Array.isArray(raw?.failures) ? raw.failures.map((failure) => String(failure?.message ?? failure)) : []
      return { available: true, groups, current, ...(failures.length > 0 ? { failures } : {}) }
    } catch (error) {
      return { available: false, groups: [], current: null, error: error instanceof Error ? error.message : String(error) }
    }
  }

  function readPermissionState() {
    let catalog = { options: [], defaultOptions: [], defaultPreset: undefined }
    try {
      const service = ctx.get('permissionPresets')
      if (service !== undefined && typeof service.catalog === 'function') {
        catalog = service.catalog() ?? catalog
      }
    } catch (error) {
      logger.warn?.(`session-studio: permission catalog unavailable: ${String(error)}`)
    }
    const source = Array.isArray(catalog.defaultOptions) && catalog.defaultOptions.length > 0
      ? catalog.defaultOptions
      : (catalog.options ?? [])
    const options = source
      .filter((entry) => entry !== null && typeof entry === 'object' && typeof entry.value === 'string')
      .filter((entry) => entry.value !== 'custom' && entry.value !== 'auto')
      .map((entry) => ({
        value: entry.value,
        name: entry.name ?? entry.value,
        ...(typeof entry.description === 'string' ? { description: entry.description } : {}),
      }))
    const descriptor = descriptorOf('permission')
    const recorded = descriptor?.value && typeof descriptor.value === 'object' ? descriptor.value.defaultPreset : undefined
    const current = typeof recorded === 'string' && recorded !== ''
      ? recorded
      : (typeof catalog.defaultPreset === 'string' ? catalog.defaultPreset : null)
    return { options, current, available: options.length > 0 }
  }

  function readTeamState() {
    // `agent-team` has no volatile fields, so it is not projected by the
    // Settings service. Its row is owned by config-editor instead.
    const editor = ctx.get('configEditor')
    let entry
    try {
      entry = editor?.entries?.().find((candidate) => candidate?.options?.id === 'agent-team')
    } catch {
      entry = undefined
    }
    const value = entry?.options?.config !== null && typeof entry?.options?.config === 'object'
      ? entry.options.config
      : undefined
    const descriptor = entry === undefined ? descriptorOf('agent-team') : undefined
    const fallbackValue = descriptor?.value !== null && typeof descriptor?.value === 'object' ? descriptor.value : undefined
    return {
      available: entry !== undefined || descriptor !== undefined,
      current: (value ?? fallbackValue)?.defaultEnabled === true,
    }
  }

  function readThinkingState() {
    const descriptor = descriptorOf(THINKING_NS)
    const value = descriptor?.value !== null && typeof descriptor?.value === 'object' ? descriptor.value : undefined
    const language = typeof value?.language === 'string' && THINKING_LANGUAGES.has(value.language) ? value.language : 'auto'
    return { available: descriptor !== undefined, language }
  }

  async function buildCatalog() {
    return {
      model: await readModelState(),
      permission: readPermissionState(),
      team: readTeamState(),
      thinking: readThinkingState(),
      workspace: workspaceState(),
      persona: personaState(),
      generatedAt: Date.now(),
    }
  }

  async function saveModel(payload) {
    const provider = typeof payload.provider === 'string' ? payload.provider : ''
    const model = typeof payload.model === 'string' ? payload.model : ''
    if (provider === '' || model === '') throw new StudioError('provider and model are required', 400, 'bad-model')
    const info = await readModelState()
    if (!info.available) throw new StudioError(info.error ?? 'Model catalog is unavailable', 503, 'model-catalog-unavailable')
    const group = info.groups.find((entry) => entry.id === provider)
    const entry = group?.models.find((candidate) => candidate.id === model)
    if (entry === undefined) throw new StudioError(`Unknown or unavailable model: ${provider}/${model}`, 400, 'unknown-model')
    let reasoningEffort
    if (payload.reasoningEffort !== undefined && payload.reasoningEffort !== null && payload.reasoningEffort !== '') {
      if (typeof payload.reasoningEffort !== 'string' || !entry.efforts.some((effort) => effort.id === payload.reasoningEffort)) {
        throw new StudioError(`Model ${model} has no reasoning effort "${String(payload.reasoningEffort)}"`, 400, 'unknown-effort')
      }
      reasoningEffort = payload.reasoningEffort
    }
    const service = ctx.get('agentDefaultModel')
    if (service === undefined || typeof service.saveSelection !== 'function') {
      throw new StudioError('Default model service is unavailable in this profile', 503, 'default-model-unavailable')
    }
    const selection = { provider, model, ...(reasoningEffort === undefined ? {} : { reasoningEffort }) }
    await service.saveSelection(selection)
    const sync = await applyDefaultsToLiveBlanks({ force: true, fields: ['model'] })
    return { catalog: await buildCatalog(), applied: sync.applied, syncFailures: sync.failed }
  }

  async function savePermission(payload) {
    const value = typeof payload.value === 'string' ? payload.value : ''
    const state = readPermissionState()
    if (value === '' || !state.options.some((option) => option.value === value)) {
      throw new StudioError(`Unknown or non-defaultable permission preset: "${value}"`, 400, 'unknown-permission')
    }
    await updateSetting('permission', { defaultPreset: value })
    const sync = await applyDefaultsToLiveBlanks({ force: true, fields: ['permission'] })
    return { catalog: await buildCatalog(), applied: sync.applied, syncFailures: sync.failed }
  }

  async function saveTeam(payload) {
    if (typeof payload.enabled !== 'boolean') throw new StudioError('enabled must be a boolean', 400, 'bad-team-value')
    const editor = ctx.get('configEditor')
    let entry
    try {
      entry = editor?.entries?.().find((candidate) => candidate?.options?.id === 'agent-team')
    } catch {
      entry = undefined
    }
    if (entry === undefined || typeof editor?.editRow !== 'function') {
      throw new StudioError('The Agent Teams plugin is unavailable in this profile', 404, 'agent-team-unavailable')
    }
    // defaultEnabled is not volatile, so editRow is the path that persists the
    // complete row and lets the Loader re-activate agent-team with the new
    // value. Reading it back from the same entry avoids guessing the layer.
    await editor.editRow(entry, (current) => ({ ...current, defaultEnabled: payload.enabled }))
    const sync = await applyDefaultsToLiveBlanks({ force: true, fields: ['team'] })
    return { catalog: await buildCatalog(), applied: sync.applied, syncFailures: sync.failed }
  }

  async function saveThinking(payload) {
    const language = typeof payload.language === 'string' ? payload.language : ''
    if (!THINKING_LANGUAGES.has(language)) {
      throw new StudioError(`Unsupported thinking language: "${language}"`, 400, 'bad-thinking-language')
    }
    if (descriptorOf(THINKING_NS) === undefined) {
      throw new StudioError('dsh-thinking-lang is not installed or not enabled; its setting is unavailable', 404, 'thinking-language-unavailable')
    }
    await updateSetting(THINKING_NS, { language })
    return { catalog: await buildCatalog() }
  }

  /* ------------------------------------------------------------------ */
  /* keeping blank new sessions in step with the defaults                */
  /* ------------------------------------------------------------------ */

  function eventsOf(session) {
    try {
      const events = session.ownEvents()
      return Array.isArray(events) ? events : []
    } catch {
      return []
    }
  }

  function hasEvent(session, type) {
    return eventsOf(session).some((event) => event?.type === type)
  }

  function sameSelection(left, right) {
    if (left === null || left === undefined || right === null || right === undefined) return false
    return left.provider === right.provider
      && left.model === right.model
      && (left.reasoningEffort ?? '') === (right.reasoningEffort ?? '')
  }

  function lastModelSelection(session) {
    const events = eventsOf(session).filter((event) => event?.type === 'model/selection')
    return events.length > 0 ? events[events.length - 1]?.data : undefined
  }

  /**
   * Bring one live blank root session up to the current global defaults.
   *
   * `force: true` is used after the user explicitly saves a default or when
   * the studio page opens: a blank session has no conversation yet, so an old
   * default-derived value should not survive a deliberate change. With
   * `force: false` (a resumed blank session) only fields with no recorded
   * choice are filled, so an explicit blank-session choice survives.
   */
  async function applyDefaultsToAgent(agent, options = {}) {
    const force = options.force === true
    const signal = options.signal
    const fields = Array.isArray(options.fields) ? new Set(options.fields) : null
    const wants = (name) => fields === null || fields.has(name)
    const session = agent?.session
    if (session === undefined || signal?.aborted === true) return false
    const header = session.header
    if (header?.origin === 'subagent' || header?.parentSession !== undefined) return false
    if (!isBlankRoot(session)) return false
    let changed = false

    /* permission */
    try {
      const permission = readPermissionState()
      const service = ctx.get('permissionPresets')
      if (
        wants('permission')
        &&
        permission.current !== null
        && permission.current !== 'custom'
        && service !== undefined
        && typeof service.current === 'function'
        && typeof service.set === 'function'
        && (force || !hasEvent(session, 'permission/preset'))
      ) {
        if (service.current(session) !== permission.current) {
          service.set(session, permission.current)
          changed = true
        }
      }
    } catch (error) {
      logger.warn?.(`session-studio: could not apply the default permission to ${session.id}: ${String(error)}`)
    }

    /* model + reasoning effort */
    try {
      const model = await readModelState()
      if (
        wants('model')
        &&
        model.current !== null
        && (force || lastModelSelection(session) === undefined)
        && !sameSelection(lastModelSelection(session), model.current)
      ) {
        session.append('model/selection', model.current)
        changed = true
      }
    } catch (error) {
      logger.warn?.(`session-studio: could not apply the default model to ${session.id}: ${String(error)}`)
    }

    /* Agent Teams */
    try {
      const team = readTeamState()
      const teams = ctx.get('agentTeams')
      if (
        wants('team')
        &&
        team.available === true
        && teams !== undefined
        && typeof teams.isEnabled === 'function'
        && typeof teams.setEnabled === 'function'
        && (force || !hasEvent(session, 'team/mode'))
      ) {
        if (teams.isEnabled(agent) !== team.current) {
          await teams.setEnabled(agent, team.current, signal)
          changed = true
        }
      }
    } catch (error) {
      logger.warn?.(`session-studio: could not apply the default Agent Teams setting to ${session.id}: ${String(error)}`)
    }

    return changed
  }

  async function applyDefaultsToLiveBlanks(options = {}) {
    let applied = 0
    let failed = 0
    const force = options.force === true
    const fields = Array.isArray(options.fields) ? options.fields : undefined
    let agents = []
    try {
      agents = ctx.get('agents')?.list?.() ?? []
    } catch {
      agents = []
    }
    for (const agent of agents) {
      try {
        if (await applyDefaultsToAgent(agent, { force, ...(fields === undefined ? {} : { fields }) })) applied += 1
      } catch (error) {
        failed += 1
        logger.warn?.(`session-studio: failed to update a blank session: ${String(error)}`)
      }
    }
    return { applied, failed }
  }

  async function dispatch(method, payload) {
    switch (method) {
      case 'catalog':
        return buildCatalog()
      case 'save-model':
        return saveModel(payload)
      case 'save-permission':
        return savePermission(payload)
      case 'save-team':
        return saveTeam(payload)
      case 'save-thinking':
        return saveThinking(payload)
      case 'workspaces':
        return workspaceState()
      case 'save-default-workspace':
        return saveDefaultWorkspace(payload)
      case 'add-workspace':
        return addWorkspace(payload)
      case 'delete-workspace':
        return deleteWorkspace(payload)
      case 'apply': {
        // Opening the studio asks for a non-destructive fill of blank sessions
        // that have no recorded choice yet. Only explicit default saves force a
        // changed field onto live blank roots.
        const sync = await applyDefaultsToLiveBlanks({ force: payload.force === true })
        return { applied: sync.applied, failed: sync.failed }
      }
      case 'persona':
        return { persona: personaState() }
      case 'save-persona':
        return savePersona(payload)
      case 'save-mask':
        return saveMask(payload)
      case 'delete-mask':
        return deleteMask(payload)
      default:
        throw new StudioError(`Unknown session-studio API method "${method}"`, 404, 'not-found')
    }
  }

  const connection = ctx.get('connection')
  if (connection?.fetch?.register === undefined) {
    logger.warn?.('session-studio: connection.fetch is unavailable; the settings page cannot load its catalog')
    return
  }
  ctx.effect(() => {
    const disposers = ROUTES.map((route) => connection.fetch.register({
      path: route.path,
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: async (request) => {
        try {
          const payload = await readWebJson(request)
          return jsonResponse(await dispatch(route.method, payload))
        } catch (error) {
          return errorResponse(error)
        }
      },
    }))
    return async () => {
      await Promise.allSettled(disposers.map((dispose) => dispose()))
    }
  }, 'session-studio: API routes')

  // Persona prompt for standard/PTC/Cordis presets and any other preset that
  // keeps appended system sections. Switching also injects a snapshot into
  // every live agent, so the current conversation adopts the change next step.
  if (typeof ctx.inject === 'function') {
    ctx.inject(['systemPrompt'], (promptCtx) => {
      try {
        promptCtx.systemPrompt.section({
          name: PERSONA_SECTION,
          order: 2,
          interpolate: false,
          text: () => personaSectionText(),
        })
      } catch (error) {
        logger.warn?.(`session-studio: could not register the persona prompt section: ${String(error)}`)
      }
    })
  }

  /*
   * DSH 0.3.0-rc.2 applies agent-team.defaultEnabled only when
   * `agent/created.source === 'startup'`. The Web "new session" flow can reuse
   * a live blank Session, which arrives as `resume`; the default then never
   * reaches that new root. When our default is ON, fill that one gap for blank
   * root sessions that have no recorded team choice yet. An explicit team/mode
   * selection (or a workspace override that already wrote one) is never
   * overwritten. When the default is OFF, nothing needs to be written.
   */
  function isBlankRoot(session) {
    try {
      const boundary = ctx.get('agents')?.turnBoundaryOf?.(session)
      if (boundary !== undefined && boundary !== null) {
        return boundary.openTurnStartSeq === null && (boundary.lastTurn ?? 0) === 0
      }
    } catch {
      // fall through to the log scan
    }
    try {
      return !session.ownEvents().some((event) => event.type === 'turn/start')
    } catch {
      return false
    }
  }

  ctx.on('agent/created', async (payload) => {
    try {
      const { agent, source, signal } = payload ?? {}
      if (agent?.session === undefined || signal?.aborted === true) return
      const header = agent.session.header
      if (header?.origin === 'subagent' || header?.parentSession !== undefined) return
      if (source === 'startup') return // the official plugin already applies startup defaults
      if (await applyDefaultsToAgent(agent, { force: false, signal })) {
        logger.info?.(`session-studio: filled missing defaults on resumed blank root ${agent.session.id}`)
      }
    } catch (error) {
      logger.warn?.(`session-studio: could not apply defaults on resume: ${String(error)}`)
    }
  })
}
