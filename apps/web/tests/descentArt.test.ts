import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { wizards } from "@obsidian/game-assets";
import { Descent } from "@obsidian/game-core";
import { Mesh, Object3D } from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { expect, it } from "vitest";
import { figure } from "../src/game/descent/actors.js";

async function load(name: string) {
  const bytes = await readFile(
    new URL("../public/assets/descent/" + name + ".glb", import.meta.url),
  );
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const model = await loader.parseAsync(new Uint8Array(bytes).buffer, "");
  return model.scene;
}

function joint(root: Object3D, name: string) {
  const mesh = root
    .getObjectsByProperty("isMesh", true)
    .find((obj) => obj.userData.joint === name);
  if (!(mesh instanceof Mesh)) throw Error("Missing joint " + name);
  return mesh;
}

it("decodes the seven class rigs with distinct hats, foci and embroidered trains", async () => {
  const roster = await load("arcanist");
  const models = Object.values(wizards).map(({ id }) =>
    roster.getObjectByName(id)!,
  );
  for (const name of ["Cowl", "FocusL", "Train"]) {
    const shapes = models.map((model) => {
      const geometry = joint(model, name).geometry;
      const p = geometry.getAttribute("position");
      expect(geometry.getAttribute("color").count).toBe(p.count);
      expect(geometry.getAttribute("uv").count).toBe(p.count);
      return createHash("sha256").update(p.array).digest("hex");
    });
    expect(new Set(shapes).size).toBe(models.length);
  }
});

it("poses every class and both enemies independently through movement, casting and defeat", async () => {
  const [roster, sentinel, overlord] = await Promise.all(
    ["arcanist", "sentinel", "overlord"].map(load),
  );
  const p = new Descent().world.party[0]!;
  const actors = Object.values(wizards).map(({ id }) =>
    figure(roster!.getObjectByName(id)!, id),
  );
  actors.push(figure(sentinel!, "guard"), figure(overlord!, "overlord"));
  for (const actor of actors) {
    actor.animate(p, 0, 0.05, false);
    const hand = joint(actor.root, "ShoulderR");
    const rest = hand.rotation.x;
    actor.animate({ ...p, moving: true, cast: 0.42 }, 0.1, 0.1, true);
    expect(hand.rotation.x).toBeGreaterThan(rest);
    actor.root.updateMatrixWorld(true);
    expect(
      joint(actor.root, "FocusL").matrixWorld.elements.every(Number.isFinite),
    ).toBe(true);
    actor.animate({ ...p, hp: 0 }, 0.2, 0.1, false);
    expect(actor.root.visible).toBe(false);
  }
  expect(
    joint(overlord!, "FocusL").geometry.getAttribute("position").count,
  ).not.toBe(
    joint(sentinel!, "FocusL").geometry.getAttribute("position").count,
  );
});
