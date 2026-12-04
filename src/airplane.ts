import * as THREE from "three";
import type { Aircraft } from "../shared/aircraft";

function surface(
  points: number[][],
  material: THREE.Material,
  thickness = 0.12,
) {
  const shape = new THREE.Shape(
    points.map(([x, y]) => new THREE.Vector2(x, y)),
  );
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  return mesh;
}

export function createAirplane(data: Aircraft): THREE.Group {
  const plane = new THREE.Group();
  const length = data.length,
    radius = data.diameter / 2,
    span = data.span / 2;
  const large = data.id === "787-9";
  const height = large ? 5.9 : 3.65;
  const white = new THREE.MeshStandardMaterial({
    color: 0xe3e9eb,
    metalness: 0.3,
    roughness: 0.36,
  });
  const blue = new THREE.MeshStandardMaterial({
    color: 0x176f8e,
    metalness: 0.42,
    roughness: 0.3,
  });
  const dark = new THREE.MeshStandardMaterial({
    color: 0x111d29,
    metalness: 0.5,
    roughness: 0.4,
  });
  const silver = new THREE.MeshStandardMaterial({
    color: 0x8b9caa,
    metalness: 0.7,
    roughness: 0.3,
  });
  const rubber = new THREE.MeshStandardMaterial({
    color: 0x10151b,
    roughness: 0.95,
  });
  const points = [
    [0.04, -length / 2],
    [radius * 0.3, -length * 0.44],
    [radius * 0.75, -length * 0.35],
    [radius, -length * 0.24],
    [radius, length * 0.31],
    [radius * 0.95, length * 0.37],
    [radius * 0.65, length * 0.44],
    [radius * 0.3, length * 0.48],
    [0.02, length / 2],
  ].map(([r, z]) => new THREE.Vector2(r, z));
  const fuselage = new THREE.Mesh(new THREE.LatheGeometry(points, 40), white);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.position.y = height;
  fuselage.castShadow = true;
  plane.add(fuselage);
  const belly = new THREE.Mesh(
    new THREE.LatheGeometry(
      points.map((p) => new THREE.Vector2(p.x * 1.004, p.y)),
      32,
      -Math.PI / 2,
      Math.PI,
    ),
    blue,
  );
  belly.rotation.x = Math.PI / 2;
  belly.position.y = height;
  plane.add(belly);

  for (const side of [-1, 1]) {
    const wing = surface(
      [
        [side * radius * 0.7, length * 0.09],
        [side * span * 0.4, -length * 0.01],
        [side * span, -length * 0.21],
        [side * span * 0.96, -length * 0.25],
        [side * span * 0.4, -length * 0.14],
        [side * radius * 0.7, -length * 0.14],
      ],
      white,
      0.22,
    );
    wing.rotation.x = Math.PI / 2;
    wing.position.y = height - radius * 0.45;
    plane.add(wing);
    if (!large) {
      const winglet = surface(
        [
          [0, 0],
          [0.45, 2.2],
          [-0.25, 2.55],
          [-1.35, 0],
        ],
        blue,
        0.08,
      );
      winglet.rotation.y = Math.PI / 2;
      winglet.position.set(
        side * span * 0.98,
        height - radius * 0.45,
        -length * 0.22,
      );
      plane.add(winglet);
    }
    const stabilizer = surface(
      [
        [side * radius * 0.4, -length * 0.34],
        [side * span * 0.33, -length * 0.45],
        [side * span * 0.33, -length * 0.48],
        [side * radius * 0.4, -length * 0.43],
      ],
      white,
    );
    stabilizer.rotation.x = Math.PI / 2;
    stabilizer.position.y = height + radius * 0.2;
    plane.add(stabilizer);

    const er = large ? 1.55 : 1.05,
      el = large ? 4.7 : 3.1;
    const engine = new THREE.Group();
    engine.position.set(
      side * span * 0.35,
      height - radius * 1.15,
      length * 0.03,
    );
    const shell = new THREE.Mesh(
      new THREE.CylinderGeometry(er, er * 0.78, el, 32, 1, true),
      white,
    );
    shell.rotation.x = Math.PI / 2;
    shell.castShadow = true;
    engine.add(shell);
    const intake = new THREE.Mesh(
      new THREE.TorusGeometry(er * 0.96, er * 0.09, 8, 32),
      silver,
    );
    intake.position.z = el / 2;
    engine.add(intake);
    const fan = new THREE.Mesh(new THREE.CircleGeometry(er * 0.93, 32), dark);
    fan.position.z = el / 2 - 0.15;
    engine.add(fan);
    const spinner = new THREE.Mesh(
      new THREE.ConeGeometry(er * 0.22, er * 0.6, 16),
      silver,
    );
    spinner.rotation.x = Math.PI / 2;
    spinner.position.z = el / 2;
    engine.add(spinner);
    for (let i = 0; i < 16; i++) {
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(er * 0.08, er * 0.65, 0.04),
        silver,
      );
      const angle = (i / 16) * Math.PI * 2;
      blade.position.set(
        Math.sin(angle) * er * 0.54,
        Math.cos(angle) * er * 0.54,
        el / 2 - 0.1,
      );
      blade.rotation.z = -angle + 0.22;
      engine.add(blade);
    }
    const pylon = new THREE.Mesh(
      new THREE.BoxGeometry(0.35, radius * 0.22, el * 0.6),
      silver,
    );
    pylon.position.set(0, er + radius * 0.07, -el * 0.2);
    engine.add(pylon);
    plane.add(engine);

    // Instanced passenger windows keep draw calls low on mobile VR hardware.
    const count = large ? 48 : 34;
    const windows = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 6, 6),
      dark,
      count,
    );
    const transform = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      transform.position.set(
        side * radius * 0.96,
        height + radius * 0.25,
        length * 0.33 - (i * length * 0.61) / count,
      );
      transform.scale.set(0.055, large ? 0.22 : 0.16, large ? 0.17 : 0.14);
      transform.updateMatrix();
      windows.setMatrixAt(i, transform.matrix);
    }
    plane.add(windows);
    const cockpit = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), dark);
    cockpit.scale.set(radius * 0.44, radius * 0.15, length * 0.017);
    cockpit.position.set(
      side * radius * 0.49,
      height + radius * 0.54,
      length * 0.41,
    );
    cockpit.rotation.y = side * 0.42;
    plane.add(cockpit);
  }
  const fin = surface(
    [
      [-length * 0.28, 0],
      [-length * 0.41, large ? 10.7 : 8.5],
      [-length * 0.47, large ? 10.7 : 8.5],
      [-length * 0.46, 0],
    ],
    blue,
    0.22,
  );
  fin.rotation.y = -Math.PI / 2;
  fin.position.set(-0.11, height + radius * 0.35, 0);
  plane.add(fin);

  for (const [x, z, nose] of [
    [0, length * 0.34, 1],
    [-radius * 1.1, -length * 0.08, 0],
    [radius * 1.1, -length * 0.08, 0],
  ]) {
    const wheelRadius = nose ? 0.42 : 0.62;
    const strut = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.12, height - radius, 8),
      silver,
    );
    strut.position.set(x, (height - radius) / 2 + wheelRadius, z);
    plane.add(strut);
    for (const offset of [-0.25, 0.25]) {
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.25, 16),
        rubber,
      );
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x + offset, wheelRadius, z);
      wheel.castShadow = true;
      plane.add(wheel);
    }
  }
  return plane;
}

export function disposeGroup(group: THREE.Object3D) {
  const materials = new Set<THREE.Material>();
  group.traverse((object) => {
    if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
      object.geometry.dispose();
      const list = Array.isArray(object.material)
        ? object.material
        : [object.material];
      list.forEach((material: THREE.Material) => materials.add(material));
    }
  });
  materials.forEach((material) => material.dispose());
}
