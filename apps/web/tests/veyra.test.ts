import { readFile } from "node:fs/promises";
import { Box3, Mesh, Vector3 } from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { expect, it } from "vitest";
import { bindVeyra } from "../src/game/island/dragon.js";

async function dragon() {
  const bytes = await readFile(
    new URL("../public/assets/raid/veyra.glb", import.meta.url),
  );
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const { scene } = await loader.parseAsync(new Uint8Array(bytes).buffer, "");
  const joints = new Map<string, Mesh>();
  scene.traverse((o) => {
    if (o instanceof Mesh) joints.set(o.userData.joint, o);
  });
  return { scene, joints };
}

it("loads the Blender hierarchy and surface attributes without the studio", async () => {
  const { scene, joints } = await dragon();
  expect(joints.size).toBe(11);
  expect(scene.getObjectsByProperty("isCamera", true)).toHaveLength(0);
  expect(scene.getObjectsByProperty("isLight", true)).toHaveLength(0);
  for (const mesh of joints.values()) {
    const positions = mesh.geometry.getAttribute("position");
    expect(mesh.geometry.getAttribute("uv").count).toBe(positions.count);
    expect(mesh.geometry.getAttribute("color").count).toBe(positions.count);
    expect(mesh.geometry.getAttribute("normal").count).toBe(positions.count);
  }
  expect(joints.get("Mandible")!.parent).toBe(joints.get("Skull"));
  expect(joints.get("Skull")!.parent).toBe(joints.get("Neck"));
  const bounds = new Box3().setFromObject(scene, true);
  expect(bounds.max.x - bounds.min.x).toBeGreaterThan(23);
  expect(bounds.max.y).toBeGreaterThan(9);
  expect(bounds.min.y).toBeCloseTo(0, 0);
});

it("opens the jaw, lifts both wings and moves the tail without sliding the four feet", async () => {
  const { scene, joints } = await dragon();
  const pose = bindVeyra(scene);
  const feet = ["ForelegL", "ForelegR", "HindlegL", "HindlegR"].map((name) =>
    joints.get(name)!,
  );
  const positions = () =>
    feet.map((leg) => leg.getWorldPosition(new Vector3()));
  pose(0, 0);
  const planted = positions();
  const jaw = joints.get("Mandible")!.rotation.x;
  const tail = joints.get("Tail")!.rotation.clone();
  pose(1.2, 1);
  expect(joints.get("Mandible")!.rotation.x).toBeGreaterThan(jaw + 0.3);
  expect(joints.get("WingR")!.rotation.z).toBeGreaterThan(0);
  expect(joints.get("WingL")!.rotation.z).toBeCloseTo(
    -joints.get("WingR")!.rotation.z,
  );
  expect(joints.get("Tail")!.rotation.equals(tail)).toBe(false);
  expect(positions()).toEqual(planted);
  pose(0, 0);
  expect(joints.get("Mandible")!.rotation.x).toBe(jaw);
});

it("keeps the angled wing tips off the seal through the idle and attack poses", async () => {
  const { scene, joints } = await dragon();
  const pose = bindVeyra(scene);
  const envelope = new Box3();
  for (const charge of [0, 0.5, 1]) {
    for (let frame = 0; frame < 40; frame++) {
      pose(frame * 0.5, charge);
      scene.updateMatrixWorld(true);
      for (const name of ["WingL", "WingR"]) {
        envelope.expandByObject(joints.get(name)!, true);
      }
    }
  }
  expect(envelope.min.y).toBeGreaterThan(0);
});
