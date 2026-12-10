import { Registry, type Provider } from '../integration/index.ts';
export const pluginApiVersion = 1 as const;
export type ProviderPlugin = { id: string; apiVersion: 1; capabilities: readonly ['provider']; create: () => Provider };
// Explicit registration of trusted in-process code; NOT an isolation boundary.
export class PluginHost {
  #ids = new Set<string>();
  constructor(privateRegistry: Registry) { this.registry = privateRegistry; }
  readonly registry: Registry;
  register(plugin: ProviderPlugin, allowedIds: readonly string[]) {
    if (!plugin || typeof plugin.id !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/.test(plugin.id) || plugin.apiVersion !== 1 || !Array.isArray(plugin.capabilities) || plugin.capabilities.length !== 1 || plugin.capabilities[0] !== 'provider' || typeof plugin.create !== 'function') throw new Error('Invalid plugin manifest');
    if (!allowedIds.includes(plugin.id)) throw new Error('Plugin not authorized');
    if (this.#ids.has(plugin.id)) throw new Error('Duplicate plugin');
    const provider = plugin.create();
    if (!provider || provider.id !== plugin.id || !Array.isArray(provider.models) || typeof provider.stream !== 'function') throw new Error('Invalid plugin provider');
    this.registry.register(provider); this.#ids.add(plugin.id);
    return plugin.id;
  }
  list(): string[] { return [...this.#ids].sort(); }
}
