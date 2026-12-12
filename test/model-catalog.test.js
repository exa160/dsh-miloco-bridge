import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { readModelCatalog } from '../lib/model-catalog.js'

// Legacy-host cases below are tied to docs/ARCHITECTURE.md §11: delete the
// sessionController.modelCatalog() fallback cases once engines.dsh no longer
// accepts 0.2.x hosts.

/** Catalog value shared by the stubs below. */
const VALUE = {
  groups: [{
    id: 'prov',
    name: 'Provider',
    models: [{
      id: 'm1',
      name: 'Model 1',
      description: 'first',
      reasoning: { defaultEffort: 'low', efforts: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }] },
    }],
  }],
  failures: [],
}

/** The normalized browser-facing shape. */
const EXPECTED = {
  providers: [{
    id: 'prov',
    name: 'Provider',
    models: [{ id: 'm1', name: 'Model 1', description: 'first', reasoning: VALUE.groups[0].models[0].reasoning }],
  }],
  failures: [],
}

describe('model catalog lookup', () => {
  it('reads modelController.catalog() on hosts that expose the new service', async () => {
    const ctx = {
      get(name) {
        return name === 'modelController' ? { catalog: async () => VALUE } : undefined
      },
    }
    assert.deepEqual(await readModelCatalog(ctx), EXPECTED)
  })

  it('falls back to sessionController.modelCatalog() on older hosts', async () => {
    const ctx = {
      get() { return undefined },
      sessionController: { modelCatalog: async () => VALUE },
    }
    assert.deepEqual(await readModelCatalog(ctx), EXPECTED)
  })

  it('prefers modelController even when the old call is still mounted', async () => {
    let called = ''
    const ctx = {
      get(name) { return name === 'modelController' ? { catalog: async () => { called = 'new'; return VALUE } } : undefined },
      sessionController: { modelCatalog: async () => { called = 'old'; return { groups: [], failures: [] } } },
    }
    assert.deepEqual(await readModelCatalog(ctx), EXPECTED)
    assert.equal(called, 'new')
  })

  it('falls back when modelController exists without a catalog() method', async () => {
    const ctx = {
      get(name) { return name === 'modelController' ? {} : undefined },
      sessionController: { modelCatalog: async () => VALUE },
    }
    assert.deepEqual(await readModelCatalog(ctx), EXPECTED)
  })

  it('reads services through the plain property form when ctx.get cannot see them', async () => {
    const ctx = {
      get() { throw new Error('service is not injected here') },
      modelController: { catalog: async () => VALUE },
    }
    assert.deepEqual(await readModelCatalog(ctx), EXPECTED)
  })

  it('throws a descriptive error when the host exposes no catalog', async () => {
    const ctx = { get() { return undefined }, sessionController: {} }
    await assert.rejects(() => readModelCatalog(ctx), /没有模型目录服务/)
  })
})
