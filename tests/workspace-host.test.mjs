import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { apply, inject as requiredServices } from '../index.js'

test('host waits for its required Connection service before applying', () => {
  assert.deepEqual(requiredServices, ['connection'])
})

/** A small Host mock with an in-memory Workspace registry and the REST routes. */
function makeHarness({ storedDefault, withRegistry = true } = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-session-studio-workspaces-'))
  const storeDir = path.join(home, 'storages', 'session-studio')
  fs.mkdirSync(storeDir, { recursive: true })
  if (storedDefault !== undefined) {
    fs.writeFileSync(path.join(storeDir, 'workspace.json'), JSON.stringify({ version: 1, defaultWorkspaceId: storedDefault }), 'utf8')
  }
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  const dirA = path.join(home, 'alpha')
  const dirB = path.join(home, 'beta')
  const dirC = path.join(home, 'gamma')
  for (const dir of [dirA, dirB, dirC]) fs.mkdirSync(dir)
  const canonical = (value) => fs.realpathSync(value)

  let nextId = 0
  const workspaces = [
    { id: 'ws-a', title: 'alpha', path: canonical(dirA), sessionIds: ['session-existing'], createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
    { id: 'ws-b', title: 'beta', path: canonical(dirB), sessionIds: [], createdAt: '2026-01-02T00:00:00.000Z', updatedAt: '2026-01-02T00:00:00.000Z' },
  ]
  const registry = {
    list() { return [...workspaces] },
    get(id) { return workspaces.find((workspace) => workspace.id === id) },
    async resolveByPath(requested) {
      const real = canonical(requested)
      return workspaces.find((workspace) => workspace.path === real)
    },
    async create(requested, title) {
      const real = canonical(requested)
      if (!fs.statSync(real).isDirectory()) throw new Error('not a directory')
      const existing = workspaces.find((workspace) => workspace.path === real)
      if (existing !== undefined) return existing
      const created = {
        id: `ws-new-${++nextId}`,
        title: title ?? path.basename(real),
        path: real,
        sessionIds: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
      workspaces.unshift(created)
      return created
    },
    async delete(id) {
      const index = workspaces.findIndex((workspace) => workspace.id === id)
      if (index === -1) return false
      workspaces.splice(index, 1)
      return true
    },
  }

  const routes = new Map()
  const ctx = {
    logger: { warn() {}, info() {}, error() {} },
    get(name) {
      if (name === 'connection') {
        return { fetch: { register(route) { routes.set(route.path, route); return () => {} } } }
      }
      if (name === 'workspaceRegistry') return withRegistry ? registry : undefined
      return undefined
    },
    effect(fn) { fn() },
    inject() {},
    on() {},
  }
  apply(ctx)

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
  function storedDefaultId() {
    return JSON.parse(fs.readFileSync(path.join(storeDir, 'workspace.json'), 'utf8')).defaultWorkspaceId
  }
  function restore() {
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
    fs.rmSync(home, { recursive: true, force: true })
  }
  return { home, storeDir, dirA, dirB, dirC, workspaces, call, ok, storedDefaultId, restore }
}

test('workspace catalog projects live DSH workspaces and ignores a stale stored default', async () => {
  const h = makeHarness({ storedDefault: 'ws-b' })
  try {
    const state = await h.ok('workspaces')
    assert.equal(state.available, true)
    assert.equal(state.defaultWorkspaceId, 'ws-b')
    assert.deepEqual(state.items, [
      { id: 'ws-a', title: 'alpha', path: h.workspaces[0].path, sessionCount: 1 },
      { id: 'ws-b', title: 'beta', path: h.workspaces[1].path, sessionCount: 0 },
    ])
    const catalog = await h.ok('catalog')
    assert.deepEqual(catalog.workspace, state)
  } finally { h.restore() }

  const stale = makeHarness({ storedDefault: 'ws-gone' })
  try {
    const state = await stale.ok('workspaces')
    assert.equal(state.available, true)
    assert.equal(state.defaultWorkspaceId, null)
    assert.equal(state.items.length, 2)
  } finally { stale.restore() }
})

test('default workspace selection is validated, persisted atomically, and can be cleared', async () => {
  const h = makeHarness()
  try {
    assert.equal((await h.ok('workspaces')).defaultWorkspaceId, null)
    const chosen = await h.ok('save-default-workspace', { id: 'ws-b' })
    assert.equal(chosen.workspace.defaultWorkspaceId, 'ws-b')
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(h.storeDir, 'workspace.json'), 'utf8')), {
      version: 1,
      defaultWorkspaceId: 'ws-b',
    })
    assert.equal(h.storedDefaultId(), 'ws-b')

    const unknown = await h.call('save-default-workspace', { id: 'ws-missing' })
    assert.equal(unknown.status, 404)
    assert.equal(unknown.body.ok, false)
    assert.equal(unknown.body.error.code, 'unknown-workspace')
    assert.equal(h.storedDefaultId(), 'ws-b', 'a rejected choice must not overwrite the saved default')

    const missing = await h.call('save-default-workspace', {})
    assert.equal(missing.status, 400)
    assert.equal(missing.body.error.code, 'bad-default-workspace')
    const invalid = await h.call('save-default-workspace', { id: 42 })
    assert.equal(invalid.status, 400)
    assert.equal(h.storedDefaultId(), 'ws-b')

    const cleared = await h.ok('save-default-workspace', { id: null })
    assert.equal(cleared.workspace.defaultWorkspaceId, null)
    assert.equal(h.storedDefaultId(), null)
  } finally { h.restore() }
})

test('adding a workspace registers an existing absolute folder and is idempotent', async () => {
  const h = makeHarness()
  try {
    const added = await h.ok('add-workspace', { path: `  ${h.dirC}  ` })
    assert.equal(added.created, true)
    assert.match(added.addedId, /^ws-new-/)
    assert.equal(added.workspace.defaultWorkspaceId, null, 'adding a workspace must not silently change the chosen default')
    const item = added.workspace.items.find((entry) => entry.id === added.addedId)
    assert.deepEqual(item, { id: added.addedId, title: 'gamma', path: fs.realpathSync(h.dirC), sessionCount: 0 })
    assert.equal(added.workspace.items.length, 3)

    const again = await h.ok('add-workspace', { path: h.dirC })
    assert.equal(again.created, false)
    assert.equal(again.addedId, added.addedId)
    assert.equal(again.workspace.items.length, 3)
  } finally { h.restore() }
})

test('add-workspace rejects bad input and nonexistent or non-directory paths', async () => {
  const h = makeHarness()
  try {
    const before = h.workspaces.length
    for (const payload of [{}, { path: 42 }, { path: '   ' }, { path: 'relative/folder' }, { path: path.join(h.home, 'bad\0path') }, { path: path.join(h.home, 'a'.repeat(4100)) }]) {
      const result = await h.call('add-workspace', payload)
      assert.equal(result.status, 400, JSON.stringify(payload).slice(0, 120))
      assert.equal(result.body.ok, false)
      assert.equal(result.body.error.code, 'bad-workspace-path')
    }
    const missing = await h.call('add-workspace', { path: path.join(h.home, 'does-not-exist') })
    assert.equal(missing.status, 400)
    assert.equal(missing.body.error.code, 'workspace-add-failed')
    const file = path.join(h.home, 'plain.txt')
    fs.writeFileSync(file, 'not a directory')
    const notDir = await h.call('add-workspace', { path: file })
    assert.equal(notDir.status, 400)
    assert.equal(notDir.body.error.code, 'workspace-add-failed')
    assert.equal(h.workspaces.length, before)
  } finally { h.restore() }
})

test('removing workspaces keeps files, clears only a matching default, and rejects unknown ids', async () => {
  const h = makeHarness({ storedDefault: 'ws-b' })
  try {
    const other = await h.ok('delete-workspace', { id: 'ws-a' })
    assert.equal(other.removedId, 'ws-a')
    assert.equal(other.clearedDefault, false)
    assert.equal(other.workspace.defaultWorkspaceId, 'ws-b')
    assert.equal(h.storedDefaultId(), 'ws-b')
    assert.equal(h.workspaces.length, 1)
    assert.equal(fs.existsSync(h.dirA), true, 'unregistering must not delete the folder')

    const chosen = await h.ok('delete-workspace', { id: 'ws-b' })
    assert.equal(chosen.removedId, 'ws-b')
    assert.equal(chosen.clearedDefault, true)
    assert.equal(chosen.workspace.defaultWorkspaceId, null)
    assert.deepEqual(chosen.workspace.items, [])
    assert.equal(h.storedDefaultId(), null)
    assert.equal(fs.existsSync(h.dirB), true, 'unregistering must not delete the folder')

    const unknown = await h.call('delete-workspace', { id: 'ws-b' })
    assert.equal(unknown.status, 404)
    assert.equal(unknown.body.ok, false)
    assert.equal(unknown.body.error.code, 'unknown-workspace')
    const missing = await h.call('delete-workspace', {})
    assert.equal(missing.status, 400)
    assert.equal(missing.body.error.code, 'bad-workspace-id')
  } finally { h.restore() }
})

test('concurrent default selection and workspace removal stay serialized', async () => {
  const h = makeHarness()
  try {
    const selecting = h.call('save-default-workspace', { id: 'ws-b' })
    const removing = h.call('delete-workspace', { id: 'ws-b' })
    const [selected, removed] = await Promise.all([selecting, removing])
    for (const result of [selected, removed]) {
      assert.ok(result.status === 200 || result.status === 404, `unexpected ${result.status}: ${JSON.stringify(result.body)}`)
    }
    assert.equal(removed.status, 200, 'the save must finish before the queued removal runs')
    assert.equal(removed.body.value.clearedDefault, true)
    assert.equal(h.workspaces.some((workspace) => workspace.id === 'ws-b'), false)
    assert.equal(h.storedDefaultId(), null, 'a removed workspace must never remain as the persisted default')
    assert.equal((await h.ok('workspaces')).defaultWorkspaceId, null)

    const reverse = h.call('delete-workspace', { id: 'ws-a' })
    const late = h.call('save-default-workspace', { id: 'ws-a' })
    const [removedFirst, savedLate] = await Promise.all([reverse, late])
    assert.equal(removedFirst.status, 200)
    assert.equal(savedLate.status, 404)
    assert.equal(savedLate.body.error.code, 'unknown-workspace')
    assert.equal(h.storedDefaultId(), null)
  } finally { h.restore() }
})

test('workspace routes fail cleanly when DSH has no Workspace registry', async () => {
  const h = makeHarness({ withRegistry: false })
  try {
    assert.deepEqual(await h.ok('workspaces'), { available: false, items: [], defaultWorkspaceId: null })
    assert.deepEqual((await h.ok('catalog')).workspace, { available: false, items: [], defaultWorkspaceId: null })
    for (const [method, payload] of [
      ['save-default-workspace', { id: 'ws-a' }],
      ['add-workspace', { path: h.dirC }],
      ['delete-workspace', { id: 'ws-a' }],
    ]) {
      const result = await h.call(method, payload)
      assert.equal(result.status, 503, method)
      assert.equal(result.body.error.code, 'workspace-service-unavailable')
    }
  } finally { h.restore() }
})
