/**
 * Model-catalog lookup shared by the settings API and the preset tool half.
 *
 * DSH moved the live model catalog out of the Session controller in
 * `0.2.3-alpha.3`: `sessionController.modelCatalog()` is gone and the same
 * `ModelCatalog` value (provider `groups` plus `failures`) is now served by
 * the `modelController` service behind the `models` Remote namespace. Hosts
 * from `0.2.2-rc.5` through `0.2.3-alpha.2` only expose the old call, so both
 * paths stay here and the newer one wins when both exist.
 *
 * Neither service is injected: the preset half must keep activating on
 * profiles that mount no model service, and a hard inject would refuse the
 * whole tool row instead of degrading just the model list.
 *
+ * Maintenance marker (see docs/ARCHITECTURE.md §11): drop the
+ * `sessionController.modelCatalog()` fallback and its tests once the
+ * `engines.dsh` floor no longer accepts 0.2.x hosts.
+ *
 * @module dsh-miloco-bridge/model-catalog
 */

/**
 * Resolve one service without declaring an inject dependency.
 *
 * `ctx.get(name)` reads a service from the current scope chain; the property
 * form goes through the Cordis Reflect proxy and throws for services this
 * plugin did not inject, so both attempts are contained.
 *
 * @param {any} ctx - Cordis context.
 * @param {string} name - Service name.
 * @returns {any} The service, or undefined when this scope cannot see it.
 */
function resolveService(ctx, name) {
  try {
    const service = ctx.get?.(name)
    if (service) return service
  } catch {
    /* absent, or not readable through ctx.get in this scope */
  }
  try {
    return ctx[name]
  } catch {
    return undefined
  }
}

/**
 * Read the deployment's model catalog in the browser-facing shape.
 *
 * No "deployment default" pseudo-entry is exposed: an empty model selection
 * means "follow the conversation".
 *
 * @param {any} ctx - Cordis context.
 * @returns {Promise<{providers: any[], failures: any[]}>} Providers and failures.
 * @throws when the host exposes neither catalog interface.
 */
export async function readModelCatalog(ctx) {
  const models = resolveService(ctx, 'modelController')
  let value
  if (models && typeof models.catalog === 'function') {
    value = await models.catalog()
  } else {
    const sessions = resolveService(ctx, 'sessionController')
    if (!sessions || typeof sessions.modelCatalog !== 'function') {
      throw new Error(
        '当前 DSH 没有模型目录服务：modelController.catalog 与 sessionController.modelCatalog 均不可用',
      )
    }
    value = await sessions.modelCatalog()
  }
  return {
    providers: (value?.groups ?? []).map(group => ({
      id: group.id,
      name: group.name,
      models: (group.models ?? []).map(model => ({
        id: model.id,
        name: model.name,
        description: model.description,
        ...(model.reasoning ? { reasoning: model.reasoning } : {}),
      })),
    })),
    failures: value?.failures ?? [],
  }
}
