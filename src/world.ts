import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { createAirplane, disposeGroup } from "./airplane";
import type { Aircraft, StopId } from "../shared/aircraft";

export type WorldAction =
  "previous" | "next" | "listen" | "ask" | "switch" | "exit";
export class Hangar {
  private scene = new THREE.Scene();
  private renderer: THREE.WebGLRenderer;
  private camera = new THREE.PerspectiveCamera(44, 1, 0.1, 500);
  private rig = new THREE.Group();
  private controls: OrbitControls;
  private model = new THREE.Group();
  private markers = new THREE.Group();
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private aircraft: Aircraft;
  private targetPosition = new THREE.Vector3();
  private targetLook = new THREE.Vector3();
  private transitioning = false;
  private panelCanvas = document.createElement("canvas");
  private panelTexture: THREE.CanvasTexture;
  private panel: THREE.Mesh;
  private panelTitle = "";
  private panelText = "";
  private panelStatus = "Select a stop or listen to the guide.";
  private controllers: THREE.Group[] = [];
  private desktopPosition = new THREE.Vector3();
  private desktopTarget = new THREE.Vector3();
  private stop: StopId = "overview";
  private frameTime = 0;
  onStop: (stop: StopId) => void = () => {};
  onAction: (action: WorldAction) => void = () => {};
  onSession: (immersive: boolean) => void = () => {};
  onError: (message: string) => void = () => {};

  constructor(
    private container: HTMLElement,
    initial: Aircraft,
  ) {
    this.aircraft = initial;
    this.scene.background = new THREE.Color(0x101e29);
    this.scene.fog = new THREE.Fog(0x101e29, 130, 280);
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.renderer.xr.enabled = true;
    this.renderer.xr.setReferenceSpaceType("local-floor");
    this.renderer.xr.setFramebufferScaleFactor(1);
    this.renderer.domElement.setAttribute(
      "aria-label",
      "Interactive three-dimensional aircraft exhibit. Drag to orbit; scroll to zoom.",
    );
    this.container.append(this.renderer.domElement);
    this.rig.add(this.camera);
    this.scene.add(this.rig);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 9;
    this.controls.maxDistance = 155;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.025;
    this.controls.addEventListener("start", () => {
      this.transitioning = false;
    });
    this.buildHangar();
    this.scene.add(this.markers);

    this.panelCanvas.width = 1200;
    this.panelCanvas.height = 760;
    this.panelTexture = new THREE.CanvasTexture(this.panelCanvas);
    this.panelTexture.colorSpace = THREE.SRGBColorSpace;
    this.panel = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 1.52),
      new THREE.MeshBasicMaterial({
        map: this.panelTexture,
        side: THREE.DoubleSide,
      }),
    );
    this.panel.position.set(0, 1.45, -2.9);
    this.panel.visible = false;
    this.rig.add(this.panel);
    for (let i = 0; i < 2; i++) {
      const controller = this.renderer.xr.getController(i);
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(),
          new THREE.Vector3(0, 0, -1),
        ]),
        new THREE.LineBasicMaterial({ color: 0xb1efd3 }),
      );
      line.scale.z = 8;
      controller.add(line);
      controller.addEventListener("selectstart", () =>
        this.selectController(controller),
      );
      this.rig.add(controller);
      this.controllers.push(controller);
    }
    let downX = 0,
      downY = 0;
    this.renderer.domElement.addEventListener("pointerdown", (event) => {
      downX = event.clientX;
      downY = event.clientY;
    });
    this.renderer.domElement.addEventListener("pointerup", (event) => {
      if (
        Math.hypot(event.clientX - downX, event.clientY - downY) > 5 ||
        this.immersive
      )
        return;
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.pointer.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        (-(event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hit = this.raycaster.intersectObjects(
        this.markers.children,
        false,
      )[0];
      if (hit) this.onStop(hit.object.userData.stop);
    });
    this.renderer.domElement.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      this.onError(
        "The 3D renderer paused. Reload the page to restore the exhibit.",
      );
    });
    this.renderer.xr.addEventListener("sessionstart", () => {
      this.desktopPosition.copy(this.camera.position);
      this.desktopTarget.copy(this.controls.target);
      this.controls.enabled = false;
      this.transitioning = false;
      this.camera.position.set(0, 0, 0);
      this.camera.quaternion.identity();
      this.panel.visible = true;
      this.teleport(this.stop);
      this.renderer.shadowMap.enabled = false;
      this.onSession(true);
    });
    this.renderer.xr.addEventListener("sessionend", () => {
      this.rig.position.set(0, 0, 0);
      this.rig.rotation.set(0, 0, 0);
      this.camera.position.copy(this.desktopPosition);
      this.controls.target.copy(this.desktopTarget);
      this.panel.visible = false;
      this.controls.enabled = true;
      this.renderer.shadowMap.enabled = true;
      this.onSession(false);
      this.resize();
    });
    new ResizeObserver(() => this.resize()).observe(container);
    this.setAircraft(initial);
    this.camera.position.copy(this.targetPosition);
    this.controls.target.copy(this.targetLook);
    this.resize();
    this.renderer.setAnimationLoop((time) => this.animate(time));
  }

  get immersive() {
    return this.renderer.xr.isPresenting;
  }

  private buildHangar() {
    this.scene.add(new THREE.HemisphereLight(0xc3e8ff, 0x28343a, 3.0));
    const sunlight = new THREE.DirectionalLight(0xffedd8, 4);
    sunlight.position.set(45, 75, 50);
    sunlight.castShadow = true;
    sunlight.shadow.mapSize.set(2048, 2048);
    Object.assign(sunlight.shadow.camera, {
      left: -70,
      right: 70,
      top: 70,
      bottom: -70,
      far: 230,
    });
    sunlight.shadow.bias = -0.001;
    this.scene.add(sunlight);
    const rim = new THREE.DirectionalLight(0x7abedb, 2);
    rim.position.set(-50, 20, -40);
    this.scene.add(rim);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(350, 350),
      new THREE.MeshStandardMaterial({
        color: 0x24343e,
        roughness: 0.78,
        metalness: 0.2,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);
    const grid = new THREE.GridHelper(260, 52, 0x50616b, 0x30434f);
    grid.position.y = 0.012;
    this.scene.add(grid);
    const structure = new THREE.MeshStandardMaterial({
      color: 0x263b49,
      metalness: 0.5,
      roughness: 0.6,
    });
    for (let z = -100; z <= 60; z += 20) {
      for (const x of [-85, 85]) {
        const column = new THREE.Mesh(
          new THREE.BoxGeometry(1.2, 44, 1.2),
          structure,
        );
        column.position.set(x, 22, z);
        this.scene.add(column);
      }
      const beam = new THREE.Mesh(
        new THREE.BoxGeometry(171, 0.8, 0.8),
        structure,
      );
      beam.position.set(0, 44, z);
      this.scene.add(beam);
      const light = new THREE.Mesh(
        new THREE.BoxGeometry(25, 0.06, 0.4),
        new THREE.MeshBasicMaterial({ color: 0xb6d7e0 }),
      );
      light.position.set(0, 43.5, z);
      this.scene.add(light);
    }
    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry(170, 44),
      new THREE.MeshStandardMaterial({ color: 0x1c303e, roughness: 0.9 }),
    );
    wall.position.set(0, 22, -101);
    this.scene.add(wall);
    for (let x = -80; x <= 80; x += 10) {
      const strip = new THREE.Mesh(
        new THREE.PlaneGeometry(0.09, 44),
        new THREE.MeshBasicMaterial({ color: 0x3c5561 }),
      );
      strip.position.set(x, 22, -100.8);
      this.scene.add(strip);
    }
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(42, 42.12, 128),
      new THREE.MeshBasicMaterial({ color: 0xa18c5f, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.018;
    this.scene.add(ring);
    const line = new THREE.Mesh(
      new THREE.PlaneGeometry(0.13, 180),
      new THREE.MeshBasicMaterial({ color: 0xb8a575 }),
    );
    line.rotation.x = -Math.PI / 2;
    line.position.set(0, 0.02, 0);
    this.scene.add(line);
  }

  setAircraft(data: Aircraft) {
    this.aircraft = data;
    this.scene.remove(this.model);
    disposeGroup(this.model);
    this.model = createAirplane(data);
    this.scene.add(this.model);
    disposeGroup(this.markers);
    this.markers.clear();
    const l = data.length,
      s = data.span,
      y = data.id === "787-9" ? 5.9 : 3.65;
    const points: [StopId, number, number, number][] = [
      ["overview", 0, y + 3, l * 0.39],
      ["wing", s * 0.3, y + 1.4, -l * 0.1],
      ["engine", s * 0.175, y, l * 0.08],
      ["tail", 0, y + 9, -l * 0.43],
    ];
    for (const [stop, x, height, z] of points) {
      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(0.62, 16, 12),
        new THREE.MeshBasicMaterial({
          color: 0xb2f4d7,
          transparent: true,
          opacity: 0.9,
          depthTest: false,
        }),
      );
      marker.position.set(x, height, z);
      marker.userData.stop = stop;
      marker.renderOrder = 2;
      this.markers.add(marker);
      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(0.92, 12, 8),
        new THREE.MeshBasicMaterial({
          color: 0xb2f4d7,
          wireframe: true,
          transparent: true,
          opacity: 0.2,
          depthTest: false,
        }),
      );
      marker.add(halo);
    }
    this.focus("overview");
  }

  focus(stop: StopId) {
    this.stop = stop;
    const l = this.aircraft.length,
      s = this.aircraft.span;
    const positions: Record<StopId, number[]> = {
      overview: [l * 1.1, l * 0.59, l * 1.12],
      wing: [s * 0.7, 17, l * 0.22],
      engine: [s * 0.35, 6, l * 0.31],
      tail: [l * 0.5, 21, -l * 0.68],
    };
    const targets: Record<StopId, number[]> = {
      overview: [0, 4, 0],
      wing: [s * 0.2, 4, -l * 0.06],
      engine: [s * 0.175, 3, l * 0.04],
      tail: [0, 9, -l * 0.38],
    };
    this.targetPosition.fromArray(positions[stop]);
    this.targetLook.fromArray(targets[stop]);
    this.transitioning = true;
    if (this.immersive) this.teleport(stop);
    for (const marker of this.markers.children) {
      (
        marker as THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>
      ).material.color.set(marker.userData.stop === stop ? 0xf3c580 : 0xb2f4d7);
    }
  }

  private teleport(stop: StopId) {
    const l = this.aircraft.length,
      s = this.aircraft.span;
    const positions: Record<StopId, number[]> = {
      overview: [s * 0.62, 0, l * 0.55],
      wing: [s * 0.6, 0, -l * 0.02],
      engine: [s * 0.26, 0, l * 0.22],
      tail: [s * 0.3, 0, -l * 0.58],
    };
    this.rig.position.fromArray(positions[stop]);
    const target = this.targetLook;
    this.rig.rotation.y = Math.atan2(
      this.rig.position.x - target.x,
      this.rig.position.z - target.z,
    );
  }

  updatePanel(title: string, text: string, status?: string) {
    this.panelTitle = title;
    this.panelText = text;
    if (status) this.panelStatus = status;
    this.drawPanel();
  }

  private drawPanel() {
    const ctx = this.panelCanvas.getContext("2d")!;
    ctx.fillStyle = "#10232f";
    ctx.fillRect(0, 0, 1200, 760);
    ctx.strokeStyle = "#78b69f";
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, 1196, 756);
    ctx.fillStyle = "#aef0d1";
    ctx.font = "24px sans-serif";
    ctx.fillText("ALTERNATE WORLDS  /  AVIATION", 44, 46);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 42px sans-serif";
    ctx.fillText(this.panelTitle, 44, 108);
    ctx.fillStyle = "#cfdae1";
    ctx.font = "28px sans-serif";
    const words = this.panelText.split(/\s+/);
    let line = "",
      y = 165;
    for (const word of words) {
      if (ctx.measureText(line + word).width > 1100) {
        ctx.fillText(line, 44, y);
        y += 34;
        line = "";
      }
      if (y > 478) {
        line = "Continue reading in the browser after leaving VR.";
        break;
      }
      line += word + " ";
    }
    ctx.fillText(line, 44, y);
    ctx.fillStyle = "#edc78d";
    ctx.font = "24px sans-serif";
    ctx.fillText(this.panelStatus.slice(0, 95), 44, 526);
    const labels = [
      "Previous stop",
      "Next stop",
      "Listen / stop",
      "Ask / finish mic",
      "Switch aircraft",
      "Leave VR",
    ];
    labels.forEach((label, i) => {
      const x = 24 + (i % 3) * 390,
        top = 558 + Math.floor(i / 3) * 92;
      ctx.fillStyle = "#294551";
      ctx.fillRect(x, top, 372, 76);
      ctx.fillStyle = "#ffffff";
      ctx.font = "28px sans-serif";
      ctx.fillText(label, x + 20, top + 48);
    });
    this.panelTexture.needsUpdate = true;
  }

  private selectController(controller: THREE.Group) {
    const rotation = new THREE.Matrix4().extractRotation(
      controller.matrixWorld,
    );
    this.raycaster.ray.origin.setFromMatrixPosition(controller.matrixWorld);
    this.raycaster.ray.direction.set(0, 0, -1).applyMatrix4(rotation);
    const hit = this.raycaster.intersectObjects(
      [this.panel, ...this.markers.children],
      false,
    )[0];
    if (!hit) return;
    if (hit.object === this.panel && hit.uv) {
      const x = hit.uv.x * 1200,
        y = (1 - hit.uv.y) * 760;
      const col = Math.floor((x - 24) / 390),
        row = Math.floor((y - 558) / 92);
      if (
        col >= 0 &&
        col < 3 &&
        row >= 0 &&
        row < 2 &&
        (x - 24) % 390 < 372 &&
        (y - 558) % 92 < 76
      ) {
        const actions: WorldAction[] = [
          "previous",
          "next",
          "listen",
          "ask",
          "switch",
          "exit",
        ];
        this.onAction(actions[row * 3 + col]);
      }
    } else if (hit.object.userData.stop) this.onStop(hit.object.userData.stop);
  }

  async enterVR() {
    if (!window.isSecureContext)
      throw new Error(
        "VR needs HTTPS. Open this app through a trusted HTTPS address on your Quest.",
      );
    if (
      !navigator.xr ||
      !(await navigator.xr.isSessionSupported("immersive-vr"))
    )
      throw new Error(
        "Open this page in the Meta Quest browser to enter VR. You can explore in 3D here.",
      );
    const session = await navigator.xr.requestSession("immersive-vr", {
      optionalFeatures: ["local-floor"],
    });
    try {
      await this.renderer.xr.setSession(session);
    } catch (error) {
      await session.end();
      throw error;
    }
  }

  async exitVR() {
    await this.renderer.xr.getSession()?.end();
  }

  private resize() {
    if (this.immersive) return;
    const { width, height } = this.container.getBoundingClientRect();
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.fov = width / height < 0.8 ? 72 : 44;
    this.camera.updateProjectionMatrix();
  }

  private animate(time: number) {
    const delta = Math.min((time - this.frameTime) / 1000, 0.05);
    this.frameTime = time;
    if (!this.immersive) {
      if (this.transitioning) {
        const blend = 1 - Math.exp(-4 * delta);
        this.camera.position.lerp(this.targetPosition, blend);
        this.controls.target.lerp(this.targetLook, blend);
        if (this.camera.position.distanceTo(this.targetPosition) < 0.05)
          this.transitioning = false;
      }
      this.controls.update();
    }
    this.renderer.render(this.scene, this.camera);
  }
}
