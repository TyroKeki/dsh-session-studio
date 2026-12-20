import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import test from 'node:test'

const source = fs.readFileSync(new URL('../client.js', import.meta.url), 'utf8').replace(/\r\n?/g, '\n')
const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Load the real self-contained browser half with a tiny React stand-in. The
 * factory body only defines components; applying it wires services and slots.
 */
function loadClient({ workspaceState, fetchError = false, transientFailures = 0, unavailableResponses = 0 }) {
  let definition
  class Component {}
  const react = {
    Component,
    createElement() { return null },
    useCallback(fn) { return fn },
    useEffect() {},
    useMemo(fn) { return fn() },
    useRef(value) { return { current: value } },
    useState(value) { return [value, () => {}] },
  }
  const fetchCalls = []
  let failedRequests = 0
  let unavailableLeft = unavailableResponses
  const fetch = async (url, init) => {
    fetchCalls.push({ url, init })
    if (fetchError || failedRequests < transientFailures) {
      failedRequests += 1
      throw new Error('offline')
    }
    return {
      ok: true,
      status: 200,
      json: async () => {
        if (unavailableLeft > 0) {
          unavailableLeft -= 1
          return { ok: true, value: { available: false, items: [], defaultWorkspaceId: null } }
        }
        return { ok: true, value: typeof workspaceState === 'function' ? workspaceState() : workspaceState }
      },
    }
  }
  const sandbox = {
    console,
    fetch,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    document: {
      createElement() { return { dataset: {}, textContent: '', remove() {} } },
      head: { appendChild() {} },
    },
    requestAnimationFrame() {},
    cancelAnimationFrame() {},
  }
  sandbox.window = { __ModuleLoader__: { load(value) { definition = value } } }
  vm.runInNewContext(source, sandbox, { filename: 'client.js' })
  assert.equal(definition.id, '@local/dsh-session-studio')
  const api = definition.factory((name) => {
    if (name === 'react') return react
    throw new Error(`unexpected require: ${name}`)
  })
  return { api, fetchCalls }
}

function makeService() {
  const calls = []
  const service = {
    calls,
    startSession(...args) {
      calls.push({ self: this, args })
      return 'stock-result'
    },
  }
  return service
}

function mount({ api, service, liveItems }) {
  const disposers = []
  let currentService = service ?? null
  const ctx = {
    locale: {
      register() { return () => {} },
      subscribe() { return () => {} },
      getSnapshot() { return { active: 'zh' } },
    },
    slots: {
      inject() {},
      register() { return () => {} },
    },
    effect(effect) {
      const dispose = effect()
      if (typeof dispose === 'function') disposers.push(dispose)
      return () => {}
    },
    get(name) {
      if (name === 'uiWorkspace') return currentService ?? undefined
      if (name === 'workspaces') {
        return { list: { getSnapshot: () => ({ phase: 'ready', items: liveItems }) } }
      }
      return undefined
    },
  }
  api.apply(ctx)
  return {
    setService(next) { currentService = next },
    dispose() {
      while (disposers.length > 0) disposers.pop()()
    },
  }
}

const LIVE = [{ workspaceId: 'ws-a' }, { workspaceId: 'ws-b' }]
const stateWith = (defaultWorkspaceId, items = ['ws-a', 'ws-b']) => ({
  available: true,
  items: items.map((id) => ({ id, title: id, path: `C:/${id}`, sessionCount: 0 })),
  defaultWorkspaceId,
})

test('unqualified new-session calls use the saved default; explicit workspace and options are preserved', async () => {
  const { api, fetchCalls } = loadClient({ workspaceState: stateWith('ws-b') })
  const service = makeService()
  const mounted = mount({ api, service, liveItems: LIVE })
  try {
    await tick(5)
    assert.equal(fetchCalls[0].url, '/api/session-studio/workspaces')
    assert.equal(service.startSession(), 'stock-result')
    assert.equal(service.calls.at(-1).args[0], 'ws-b')
    assert.equal(service.calls.at(-1).self, service, 'the original method keeps its owning service as this')

    const options = { agentPreset: 'ptc', prompt: 'hello' }
    service.startSession(undefined, options)
    assert.deepEqual(service.calls.at(-1).args, ['ws-b', options])
    service.startSession(null)
    assert.equal(service.calls.at(-1).args[0], 'ws-b')

    service.startSession('ws-a', options)
    assert.deepEqual(service.calls.at(-1).args, ['ws-a', options], 'an explicit workspace target must not be overridden')
  } finally {
    mounted.dispose()
  }
})

test('no saved default, an unavailable service, or a deleted workspace falls back to stock behavior', async () => {
  const unset = loadClient({ workspaceState: stateWith(null) })
  const stockService = makeService()
  const m1 = mount({ api: unset.api, service: stockService, liveItems: LIVE })
  try {
    await tick(5)
    stockService.startSession()
    assert.deepEqual(stockService.calls.at(-1).args, [])
  } finally { m1.dispose() }

  const chosen = loadClient({ workspaceState: stateWith('ws-b') })
  const deletedService = makeService()
  const live = [{ workspaceId: 'ws-a' }]
  const m2 = mount({ api: chosen.api, service: deletedService, liveItems: live })
  try {
    await tick(5)
    deletedService.startSession()
    assert.deepEqual(deletedService.calls.at(-1).args, [], 'a cached default deleted in DSH must never be targeted')
    // The live DSH workspace list may change without reloading this plugin.
    live.push({ workspaceId: 'ws-b' })
    deletedService.startSession()
    assert.equal(deletedService.calls.at(-1).args[0], 'ws-b')
  } finally { m2.dispose() }

  const offline = loadClient({ workspaceState: stateWith('ws-b'), fetchError: true })
  const offlineService = makeService()
  const m3 = mount({ api: offline.api, service: offlineService, liveItems: LIVE })
  try {
    await tick(5)
    offlineService.startSession()
    assert.deepEqual(offlineService.calls.at(-1).args, [])
  } finally { m3.dispose() }
})

test('routing waits for a late uiWorkspace and stops routing when disposed', async () => {
  const { api } = loadClient({ workspaceState: stateWith('ws-b') })
  const service = makeService()
  const mounted = mount({ api, service: null, liveItems: LIVE })
  try {
    await tick(5)
    mounted.setService(service)
    await tick(300)
    service.startSession()
    assert.equal(service.calls.at(-1).args[0], 'ws-b', 'the wrapper installs once uiWorkspace becomes available')
    mounted.dispose()
    assert.equal(service.startSession(), 'stock-result')
    assert.deepEqual(service.calls.at(-1).args, [], 'after disposal the original stock routing is back')
  } finally {
    mounted.dispose()
  }
})

test('routing retries initial hydration after transient startup failures and unavailable snapshots', async () => {
  const { api, fetchCalls } = loadClient({ workspaceState: stateWith('ws-b'), transientFailures: 1, unavailableResponses: 1 })
  const service = makeService()
  const mounted = mount({ api, service, liveItems: LIVE })
  try {
    await tick(20)
    assert.equal(fetchCalls.length, 1, 'the first read fails during host startup')
    service.startSession()
    assert.deepEqual(service.calls.at(-1).args, [], 'stock routing stays in place until the saved default is known')
    await tick(1000)
    assert.equal(fetchCalls.length, 3, 'an HTTP failure and an unavailable registry snapshot are both retried with backoff')
    service.startSession()
    assert.equal(service.calls.at(-1).args[0], 'ws-b', 'the saved default is applied without opening the studio page')
  } finally {
    mounted.dispose()
  }
})

test('a hot-reloaded client instance reuses the single wrapper and old cleanup does not disable the new policy', async () => {
  const first = loadClient({ workspaceState: stateWith('ws-b') })
  const second = loadClient({ workspaceState: stateWith('ws-b') })
  const service = makeService()
  const m1 = mount({ api: first.api, service, liveItems: LIVE })
  await tick(5)
  const m2 = mount({ api: second.api, service, liveItems: LIVE })
  try {
    await tick(5)
    m1.dispose()
    service.startSession()
    assert.deepEqual(service.calls.at(-1).args, ['ws-b'], 'new controller survives cleanup of the previous half')
    m2.dispose()
    service.startSession()
    assert.deepEqual(service.calls.at(-1).args, [], 'active controller is cleared on final cleanup')
  } finally {
    m1.dispose()
    m2.dispose()
  }
})
