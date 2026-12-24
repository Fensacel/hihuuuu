import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ROAD_WIDTH, type MapThemeId } from "./gameConfig";

const edge = ROAD_WIDTH / 2;
const sides = [-1, 1];

// Bake the roadside details into vertex-colored meshes at construction time.
class Scenery {
  shapes: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, color: number, x: number, y: number, z: number) {
    const geometry = g.index ? g.toNonIndexed() : g;
    const rgb = new THREE.Color(color);
    const attr = new Float32Array(geometry.getAttribute("position").count * 3);
    for (let i = 0; i < attr.length; i += 3) rgb.toArray(attr, i);
    geometry.setAttribute("color", new THREE.BufferAttribute(attr, 3));
    geometry.deleteAttribute("uv");
    this.shapes.push(geometry.translate(x, y, z));
  }
  box(
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z);
  }
  beam(color: number, a: THREE.Vector3, b: THREE.Vector3, r: number) {
    const midpoint = a.clone().lerp(b, 0.5);
    const direction = b.clone().sub(a);
    const geo = new THREE.CylinderGeometry(r, r, direction.length(), 6);
    geo.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        direction.normalize(),
      ),
    );
    this.add(geo, color, midpoint.x, midpoint.y, midpoint.z);
  }
  build() {
    const mesh = new THREE.Mesh(
      mergeGeometries(this.shapes),
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.83,
        side: THREE.DoubleSide,
        flatShading: true,
      }),
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}

function palm(g: Scenery, x: number, z: number, height: number) {
  g.add(
    new THREE.CylinderGeometry(0.13, 0.24, height, 7),
    0x835233,
    x,
    height / 2,
    z,
  );
  for (let i = 0; i < 11; i++) {
    const wide = 0.54;
    const len = i % 2 ? 2.85 : 2.25;
    const lift = i % 2 ? 0.54 : 1.27;
    const tip = i % 2 ? -0.94 : 0.14;
    const frond = new THREE.BufferGeometry();
    const points = [
      0,
      0,
      0,
      len * 0.45,
      lift - 0.23,
      wide,
      len * 0.52,
      lift,
      0,
      0,
      0,
      0,
      len * 0.52,
      lift,
      0,
      len * 0.45,
      lift - 0.23,
      -wide,
      len * 0.45,
      lift - 0.23,
      wide,
      len,
      tip,
      0,
      len * 0.52,
      lift,
      0,
      len * 0.52,
      lift,
      0,
      len,
      tip,
      0,
      len * 0.45,
      lift - 0.23,
      -wide,
    ];
    frond.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    frond.computeVertexNormals();
    frond.rotateY((i * 2 * Math.PI) / 11 + x);
    g.add(frond, [0x15844f, 0x47ac50, 0x86c855, 0x178361][i % 4], x, height, z);
  }
}

function marketCart(g: Scenery, side: number, z: number, index: number) {
  const x = side * (edge + 1.86);
  const color = [0xf24e3b, 0x008676, 0xffab22, 0x2465da][index % 4];
  g.box(0x6d381e, x, 0.96, z, 1.61, 0.81, 2.54);
  g.box(0xffe4ad, x, 1.38, z, 1.81, 0.1, 2.72);
  for (const sign of sides) {
    g.box(0x58371f, x + sign * 0.69, 1.91, z, 0.085, 1.75, 0.085);
    for (const end of sides)
      g.add(
        new THREE.CylinderGeometry(0.36, 0.36, 0.13, 10).rotateZ(Math.PI / 2),
        0x19243b,
        x + sign * 0.78,
        0.62,
        z + end * 0.87,
      );
  }
  for (let i = 0; i < 9; i++) {
    const paint = i % 2 ? 0xfff4d2 : color;
    const offset = z + (i - 4) * 0.34;
    g.box(paint, x, 2.74, offset, 2.28, 0.17, 0.342);
    g.box(paint, x - side * 1.08, 2.56, offset, 0.12, 0.27, 0.342);
    for (let j = 0; j < 3; j++) {
      g.add(
        new THREE.IcosahedronGeometry(0.19, 0),
        [0x9aca37, 0xffb012, 0xec441a][Math.floor(i / 3)],
        x + (j - 1) * 0.39,
        1.55,
        z + (i - 4) * 0.28,
      );
    }
  }
}

function gateway() {
  const g = new Scenery();
  for (const side of sides) {
    const base = side * (edge + 1.4);
    const peak = side * 5.2;
    g.beam(
      0xd9e7ec,
      new THREE.Vector3(base, -1, 0),
      new THREE.Vector3(peak, 16, 0),
      0.64,
    );
    g.box(0x1964ae, peak, 15.42, 0, 1.22, 1.54, 1.3);
    g.box(0xffbd30, peak, 16.25, 0, 1.2, 0.22, 1.3);
    for (let i = 1; i <= 8; i++) {
      for (const end of sides)
        g.beam(
          i % 2 ? 0xff7f32 : 0xffcd65,
          new THREE.Vector3(peak, 15.25 - i * 0.49, 0),
          new THREE.Vector3(side * (edge + 0.64), 0.72, end * (3.1 * i + 2)),
          0.074,
        );
    }
  }
  g.box(0xdae4f0, 0, 9.6, 0, 12.8, 0.81, 1.14);
  g.box(0xffaf35, 0, 9.3, 0, 12.85, 0.16, 1.18);
  return g.build();
}

function skyStation() {
  const g = new Scenery();
  for (const side of sides) {
    const x = side * (edge + 2.6);
    g.box(0x6d6785, x, -0.29, 0, 4.9, 0.84, 21.9);
    g.box(0x33354c, x, -7, 0, 1.6, 14, 4);
    g.box(0x393655, x, 2.54, 0, 4.1, 4.95, 20.6);
    for (let i = -5; i <= 5; i++) {
      const z = i * 1.85;
      g.box(
        i % 3 === 0 ? 0xffaf62 : 0x76c6cb,
        x - side * 2.08,
        2.81,
        z,
        0.08,
        2.85,
        1.64,
      );
      g.box(0xfff2c6, x - side * 2.15, 2.7, z, 0.06, 0.08, 1.8);
    }
    g.box(0xff7040, x, 4.72, 0, 4.52, 0.29, 21.21);
    g.box(0xf4eadc, x, 5.16, 0, 4.86, 0.64, 21.84);
    for (let i = -2; i <= 2; i++) {
      const z = i * 4.8;
      g.beam(
        0xefe5df,
        new THREE.Vector3(x, 5.1, z),
        new THREE.Vector3(0, 7.8, z),
        0.16,
      );
      g.beam(
        0xeff7ff,
        new THREE.Vector3(x, 5.1, z),
        new THREE.Vector3(0, 6.5, z),
        0.12,
      );
      g.beam(
        0xff6939,
        new THREE.Vector3(x / 2, 5.85, z),
        new THREE.Vector3(x / 2, 6.45, z),
        0.12,
      );
    }
  }
  g.box(0xff8351, 0, 7.81, 0, 0.39, 0.33, 20.2);
  return g.build();
}

function promenade(index: number) {
  const g = new Scenery();
  for (const s of sides) {
    const x = s * (edge + 3.36);
    g.box(0xd2dbe2, x, 0.55, -1.8, 0.95, 0.59, 9.75);
    for (let j = 0; j < 7; j++)
      g.add(
        new THREE.IcosahedronGeometry(0.78, 0),
        j % 2 ? 0x388e55 : 0x58ae57,
        x,
        0.81,
        -5.7 + j * 1.3,
      );
    palm(g, x, 7.54, 5.6 + ((index + s + 3) % 3) * 0.86);
    if (index % 2) palm(g, x, -4.72, 6.19);
    // Street-level colonnade and a shaded shopfront beneath the towers.
    const shop = s * (edge + 4.56);
    g.box(0x274863, shop, 1.84, 0, 0.44, 3.21, 15.16);
    g.box(0xd9e6ee, shop - s * 0.19, 3.64, 0, 2.03, 0.38, 15.51);
    for (let j = -3; j <= 3; j++)
      g.box(0xdbe7ed, shop - s * 0.58, 1.88, j * 2.45, 0.29, 3.24, 0.23);
  }
  return g.build();
}

function market(index: number) {
  const g = new Scenery();
  for (const side of sides) {
    palm(g, side * (edge + 3.41), -3.78, 5 + ((index + side + 3) % 4) * 0.62);
    if (index % 6 !== 3 && !(side > 0 && index % 4 === 2))
      marketCart(g, side, 2.94, index + (side > 0 ? 1 : 0));
    const x = side * (edge + 4.62);
    g.box(0xc6c5b3, x, 0.49, -7.86, 1.2, 0.58, 5.38);
    for (let k = 0; k < 5; k++)
      g.add(
        new THREE.IcosahedronGeometry(0.82, 0),
        k % 2 ? 0x77b944 : 0x259557,
        x,
        0.94,
        -9.9 + k * 1.04,
      );
  }
  return g.build();
}

// Thick, broken highlights stay on the road plane without a reflection pass.
function lampTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  const gradient = ctx.createRadialGradient(128, 256, 0, 128, 256, 128);
  gradient.addColorStop(0, "#ffffff");
  gradient.addColorStop(0.3, "#ffffff88");
  gradient.addColorStop(1, "#ffffff00");
  ctx.translate(128, 256);
  ctx.scale(1, 2);
  ctx.translate(-128, -256);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 128, 256, 256);
  return new THREE.CanvasTexture(canvas);
}

export class StreetScenery {
  private foliage = [market(0), market(1), market(2), market(3)];
  private boulevard = [promenade(0), promenade(1)];
  private portal = gateway();
  private station = skyStation();
  private lights = new THREE.Group();
  private pools: THREE.MeshBasicMaterial[] = [];
  private glows: THREE.SpriteMaterial[] = [];
  private segments: {
    city: THREE.Mesh;
    suburb: THREE.Mesh;
    bridge?: THREE.Mesh;
    station?: THREE.Mesh;
    lamps: THREE.Group;
  }[] = [];
  constructor() {
    const texture = lampTexture();
    for (const side of sides) {
      const pool = new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const reflection = new THREE.Mesh(
        new THREE.PlaneGeometry(3.9, 15.8),
        pool,
      );
      reflection.rotation.x = -Math.PI / 2;
      reflection.position.set(side * (edge - 1.44), 0.038, 1.6);
      const glow = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const halo = new THREE.Sprite(glow);
      halo.position.set(side * (edge - 0.3), 5.3, 0.15);
      halo.scale.set(3.3, 2.55, 1);
      this.pools.push(pool);
      this.glows.push(glow);
      this.lights.add(reflection, halo);
    }
  }
  add(group: THREE.Group, i: number) {
    const city = this.boulevard[i % 2].clone();
    const suburb = this.foliage[i % 4].clone();
    const lamps = this.lights.clone();
    // One cable span, away from the overhead signs and station platforms.
    const bridge = i === 4 || i === 10 ? this.portal.clone() : undefined;
    const station = i === 3 || i === 9 ? this.station.clone() : undefined;
    if (station) group.add(station);
    group.add(city, suburb, lamps);
    if (bridge) group.add(bridge);
    this.segments.push({ city, suburb, lamps, bridge, station });
  }
  setTheme(theme: MapThemeId) {
    const night = theme === "night_neon",
      rain = theme === "becakayu_rain",
      sunset = theme === "skyway";
    for (const { city, suburb, lamps, bridge, station } of this.segments) {
      city.visible = theme === "sudirman" || night || theme === "endless";
      suburb.visible = theme === "pasar_minggu";
      lamps.visible = night || rain || sunset;
      if (bridge) bridge.visible = rain;
      if (station) station.visible = sunset;
    }
    for (const [i, pool] of this.pools.entries()) {
      const hue = night
        ? i
          ? 0x5ccfff
          : 0xff59c4
        : rain
          ? 0xffcc89
          : 0xff922e;
      pool.color.setHex(hue);
      pool.opacity = rain ? 0.48 : night ? 0.26 : 0.09;
      this.glows[i].color.setHex(hue);
      this.glows[i].opacity = rain ? 0.92 : 0.7;
    }
  }
}
