import * as THREE from "three";
import { Parts } from "./vehicleParts";

const steel = 0xaab8c4, silver = 0xe5ebf1, ink = 0x192b3c, dark = 0x273848;
const scarlet = 0xe02132, amber = 0xffbc36, glass = 0x24425d;
function model(parts: Parts) {
  return new THREE.Mesh(parts.merge(), new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.63, metalness: 0.13,
  }));
}

// Metres, local -Z is the front. One draw per car type, including the bogies.
export function commuterCar(cab: boolean, platformSide = 0) {
  const p = new Parts();
  p.box(dark, 0, 0.94, 0, 2.72, 0.52, 19.5);
  p.box(silver, 0, 2.42, 0, 2.88, 2.95, 19.6, 0.22);
  p.box(steel, 0, 3.91, 0, 2.77, 0.23, 19.1, 0.1);
  p.box(ink, 0, 2.15, 9.86, 1.47, 2.6, 0.26);
  if (cab) {
    p.box(scarlet, 0, 2.42, -9.72, 2.91, 2.91, 0.37, 0.15);
    p.box(ink, 0, 2.96, -9.918, 2.71, 1.6, 0.065);
  }
  for (const z of [-7, 7]) {
    p.box(ink, 0, 0.61, z, 2.08, 0.54, 3.26);
    for (const side of [-1, 1]) {
      p.box(dark, side*1.09, 0.58, z, 0.24, 0.29, 2.98);
      for (const wheel of [-1.04, 1.04]) {
        p.disc(ink, side*0.56, 0.57, z+wheel, 0.43, 0.19);
        p.disc(steel, side*1.22, 0.57, z+wheel, 0.15, 0.05);
      }
    }
  }
  for (const s of [-1, 1]) {
    p.box(steel, s*1.441, 1.23, 0, 0.024, 0.24, 19.13);
    p.box(scarlet, s*1.449, 1.68, 0, 0.03, 0.32, 19.26);
    p.box(amber, s*1.45, 1.9, 0, 0.035, 0.063, 19.26);
    p.box(scarlet, s*1.45, 3.56, 0, 0.04, 0.15, 19.2);
    for (const z of [-6.87, -2.29, 2.29, 6.87]) {
      p.box(dark, 1.468*s, 2.31, z, 0.04, 2.19, 1.57);
      if (s === platformSide) continue;
      for (const sign of [-1, 1]) {
        p.box(steel, 1.493*s, 2.31, z+sign*0.37, 0.026, 2.09, 0.695);
        p.box(glass, 1.513*s, 2.68, z+sign*0.37, 0.035, 1.02, 0.54);
        p.box(scarlet, 1.516*s, 1.68, z+sign*0.37, 0.034, 0.32, 0.68);
      }
      p.box(amber, 1.48*s, 3.58, z, 0.055, 0.12, 0.28);
    }
    for (const z of [-8.53, -4.58, 0, 4.58, 8.53]) {
      const w = Math.abs(z)>8 ? 1.25 : 2.48;
      p.box(ink, s*1.455, 2.71, z, 0.06, 1.22, w);
      p.box(glass, s*1.49, 2.71, z, 0.03, 1.07, w-0.12);
      p.box(ink, s*1.51, 2.71, z, 0.042, 1.12, 0.06);
      p.box(0x7da1b6, s*1.51, 3.15, z, 0.025, 0.055, w-0.14);
    }
    p.box(steel, 0, 4.16, s*4.7, 1.99, 0.38, 3.46, 0.08);
    for (let j = -2; j <= 2; j++) p.box(dark, 0, 4.36, s*4.7+j*0.51, 1.5, 0.035, 0.2);
    if (cab) {
      p.box(glass, s*0.645, 2.82, -9.957, 1.225, 1.045, 0.06);
      p.box(0x7ca7bb, s*0.645, 3.28, -9.991, 1.22, 0.052, 0.02);
      p.box(silver, s*0.82, 1.94, -9.93, 1.14, 0.14, 0.06);
      p.box(dark, s*1.008, 1.59, -9.934, 0.59, 0.36, 0.09);
      p.box(0xfff4cd, s*1.008, 1.59, -9.986, 0.4, 0.19, 0.025);
    }
  }
  if (cab) {
    p.box(ink, 0, 0.95, -9.66, 2.53, 0.53, 0.55);
    for (let i=-5;i<=5;i++) p.box(amber, i*0.098, 3.54, -9.956, 0.073, 0.11, 0.026);
  } else {
    for (const s of [-1, 1]) {
      p.add(new THREE.BoxGeometry(0.05, 0.065, 1.72).rotateX(s*0.46), dark, s*0.32, 4.59, 0);
    }
    p.box(ink, 0, 5.01, 0, 1.69, 0.07, 0.12);
  }
  return model(p);
}

// Both door leaves slide in opposite directions on the platform side.
export function railDoor() {
  const p = new Parts();
  p.box(steel, 0, 2.31, 0, 0.026, 2.09, 0.695);
  p.box(glass, -0.02, 2.68, 0, 0.035, 1.02, 0.54);
  p.box(scarlet, -0.023, 1.68, 0, 0.034, 0.32, 0.68);
  return model(p);
}

// Repeated ten-metre sections follow the track tangent through curved platforms.
export function stationSection(open = false) {
  const p = new Parts();
  for (const side of [-1, 1]) {
    const x = side*6.29;
    p.box(0x7a8795, x, 0.56, 0, 4.86, 1.12, 10.06);
    p.box(0xd3dbe0, x, 1.16, 0, 4.9, 0.12, 10.06);
    p.box(amber, side*4.19, 1.235, 0, 0.33, 0.03, 10);
    for (const z of [-4, -2, 0, 2, 4])
      p.box(silver, x, 1.221, z, 4.22, 0.016, 0.042);
    p.box(ink, side*8.58, 1.86, 0, 0.1, 1.32, 10);
    p.box(steel, side*6.85, 1.66, 2.64, 0.59, 0.16, 2.78);
    for (const z of [1.62, 3.68]) p.box(dark, side*6.85, 1.43, z, 0.25, 0.46, 0.13);
    if (open) {
      p.box(ink, side*7.82, 3.31, -3.1, 0.13, 4.2, 0.13);
      p.box(dark, side*7.37, 5.44, -3.1, 1.12, 0.17, 0.5);
      p.box(0xffe7aa, side*7.37, 5.33, -3.1, 0.86, 0.08, 0.44);
      continue;
    }
    p.box(ink, side*7.31, 3.32, 0, 0.22, 4.2, 0.25);
    p.box(silver, side*7.31, 2.13, 0, 0.23, 1.83, 0.26);
    p.box(dark, x, 5.28, 0, 5.1, 0.24, 0.23);
    p.add(new THREE.BoxGeometry(5.34, 0.23, 10.08).rotateZ(side*0.095), 0x637c93, x, 5.61, 0);
    for (let i=-4; i<=4; i++)
      p.box(0x8ba2b4, x+side*i*0.55, 5.74+i*0.052, 0, 0.055, 0.067, 10);
    p.box(scarlet, side*3.67, 5.33, 0, 0.11, 0.32, 10.04);
    p.box(0xffefd1, side*4.3, 5.13, 0, 0.21, 0.1, 5.2);
    p.box(0x174482, side*5.12, 4.26, 0, 0.16, 0.78, 3.48);
    p.box(silver, side*5.01, 4.28, 0, 0.07, 0.11, 2.6);
    for (const z of [-1.17,1.17]) p.box(dark, side*5.12, 4.9, z, 0.065, 0.62, 0.065);
  }
  return model(p);
}

export function railSection() {
  const p = new Parts();
  p.box(0x616975, 0, 0.019, 0, 7.65, 0.038, 10.09);
  for (const x of [-2.06, 2.06]) {
    for (let i=0;i<14;i++) p.box(0x414d5b, x, 0.06, i*10/14-4.7, 2.17, 0.075, 0.23);
    for (const s of [-1,1]) p.box(0xbac3c7, x+s*0.535, 0.118, 0, 0.094, 0.09, 10.06);
  }
  return model(p);
}

// Contact wire meets the pantograph. Each span stays fixed to the track
// while the camera and the local rendering window move with the train.
export function overheadSpan() {
  const p = new Parts();
  for (const x of [-2.06, 2.06]) {
    p.box(0x514938, x, 5.065, 0, 0.043, 0.045, 10.09);
    p.box(dark, x, 5.87, 0, 0.04, 0.04, 10.09);
    p.box(steel, x, 5.47, 0, 0.028, 0.8, 0.028);
  }
  return model(p);
}

export function overheadMast() {
  const p = new Parts();
  p.box(0x909aa3, 3.53, 0.42, 0, 0.47, 0.84, 0.59);
  p.box(0x68778a, 3.53, 3.97, 0, 0.19, 7.02, 0.22);
  p.box(amber, 3.53, 1.72, 0, 0.21, 0.6, 0.24);
  p.box(ink, 3.53, 1.72, 0, 0.22, 0.16, 0.25);
  p.box(0x798ca1, 0.36, 6.52, 0, 6.62, 0.16, 0.19);
  p.add(new THREE.BoxGeometry(4.18,0.08,0.08).rotateZ(0.211), steel, 1.49, 6.97, 0);
  for (const x of [-2.06, 2.06]) {
    p.box(dark, x, 6.18, 0, 0.09, 0.62, 0.09);
    for (let i=0; i<4; i++) p.box(0x328585, x, 6.02+i*0.1, 0, 0.21, 0.055, 0.21);
  }
  return model(p);
}
