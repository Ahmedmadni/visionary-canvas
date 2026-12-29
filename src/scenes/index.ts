/**
 * Scene registry with lifecycle.
 *
 * Scene definitions are explicit values consumed by this registry. A
 * side-effect import alone is not reliable with package sideEffects:false
 * and previously disappeared from the optimized client bundle.
 * Keep the runtime components lazy-loaded by each definition.
 */
import { lazyWithRetry } from "@/lib/lazy";
import type { SceneDefinition, SceneId } from "@/types";
import { createScene01Definition } from "./scene-01/register";

const REGISTRY = new Map<SceneId, SceneDefinition>();

export function registerScene(def: SceneDefinition): void {
  if (REGISTRY.has(def.id)) {
    console.warn(`[scenes] Overwriting existing scene registration for "${def.id}"`);
  }
  REGISTRY.set(def.id, def);
}

// Named imports and consumed return values survive production tree-shaking.
// Each new shipped scene should add a definition here, without eagerly
// importing its scene component.
registerScene(createScene01Definition());

export function getSceneDefinition(id: SceneId): SceneDefinition | null {
  return REGISTRY.get(id) ?? null;
}

export function getSceneComponent(id: SceneId) {
  const def = REGISTRY.get(id);
  if (!def) return null;
  return lazyWithRetry(def.load);
}

/** Legacy alias for SceneManager wiring. */
export const getScene = getSceneComponent;

export function listScenes(): SceneDefinition[] {
  return [...REGISTRY.values()];
}
