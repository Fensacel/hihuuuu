import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Three uploads the entire allocated buffer unless an explicit range is set.
export function updateInstances(mesh: THREE.InstancedMesh, first = 0) {
  const attribute = mesh.instanceMatrix;
  attribute.clearUpdateRanges();
  if (mesh.count <= first) return;
  attribute.addUpdateRange(first * 16, (mesh.count - first) * 16);
  attribute.needsUpdate = true;
}

export class Parts {
  pieces: THREE.BufferGeometry[] = [];
  add(
    g: THREE.BufferGeometry,
    color: number,
    x: number,
    y: number,
    z: number,
    sheen = false,
  ) {
    const mesh = g.index ? g.toNonIndexed() : g;
    const p = mesh.getAttribute("position");
    const rgb = new THREE.Color(color);
    const colors = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const k = sheen ? Math.max(0.35, 1 + p.getY(i) * 1.16) : 1;
      colors.set([rgb.r * k, rgb.g * k, rgb.b * k], i * 3);
    }
    mesh.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    this.pieces.push(mesh.translate(x, y, z));
  }
  box(
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0,
  ) {
    this.add(
      r
        ? new RoundedBoxGeometry(w, h, d, 1, r)
        : new THREE.BoxGeometry(w, h, d),
      color,
      x,
      y,
      z,
      color === 0x24425d,
    );
  }
  disc(
    color: number,
    x: number,
    y: number,
    z: number,
    r: number,
    width: number,
    top = false,
    segments = 18,
  ) {
    const wheel = new THREE.CylinderGeometry(r, r, width, segments);
    if (!top) wheel.rotateZ(Math.PI / 2);
    this.add(wheel, color, x, y, z);
  }
  merge() {
    return mergeGeometries(this.pieces);
  }
}
