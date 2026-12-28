/**
 * Scene 01 — explicit registry definition.
 *
 * The app-level registry consumes the returned value. This avoids circular
 * self-registration and side-effect-only imports being discarded by the
 * production optimizer. Keep the scene's runtime chunk a dynamic import.
 */
import type { SceneDefinition } from "@/types";
import { registerScene01Cameras, scene01PresetId } from "./cameras";
import { SCENE_01_ID } from "./config";

export function createScene01Definition(): SceneDefinition {
  registerScene01Cameras();
  return {
    id: SCENE_01_ID,
    label: "The Monolith",
    load: () => import("./Scene01"),
    // No blind fetch: the in-scene AssetManager validates and hot-loads
    // optional production assets instead.
    assets: [],
    camera: scene01PresetId("hero"),
  };
}
