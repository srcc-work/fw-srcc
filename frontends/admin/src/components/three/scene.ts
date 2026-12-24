import {
    AmbientLight, BoxGeometry, CanvasTexture, CylinderGeometry, DirectionalLight, Group, Mesh, MeshStandardMaterial, PCFSoftShadowMap,
    PerspectiveCamera, PlaneGeometry, Scene, ShadowMaterial, SphereGeometry, SRGBColorSpace, WebGLRenderer, type BufferGeometry, type Material,
} from "three";

export type SceneKind = "campus" | "books" | "ledger";

const NAVY = 0x2b4a94; // the brand navy, lifted so it reads on a navy panel
const ORANGE = 0xf87b1b;
const WHITE = 0xf4f6fb;

const paint = (color: number) => new MeshStandardMaterial({ color, roughness: 0.75, flatShading: true });

function mesh(geometry: BufferGeometry, material: Material | Material[], x = 0, y = 0, z = 0) {
    const m = new Mesh(geometry, material);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
}

function book(color: number, w: number, d: number, h: number) {
    const g = new Group();
    const cover = paint(color);
    g.add(mesh(new BoxGeometry(w, 0.05, d), cover, 0, h - 0.025, 0));
    g.add(mesh(new BoxGeometry(w, 0.05, d), cover, 0, 0.025, 0));
    g.add(mesh(new BoxGeometry(0.06, h, d), cover, -w / 2 + 0.03, h / 2, 0));
    g.add(mesh(new BoxGeometry(w - 0.12, h - 0.1, d - 0.12), paint(WHITE), 0.02, h / 2, 0));
    return g;
}

function cap() {
    const g = new Group();
    g.add(mesh(new CylinderGeometry(0.42, 0.46, 0.3, 24), paint(NAVY), 0, 0.15, 0));
    const board = mesh(new BoxGeometry(1.35, 0.06, 1.35), paint(WHITE), 0, 0.33, 0);
    board.rotation.y = Math.PI / 4;
    g.add(board);
    g.add(mesh(new CylinderGeometry(0.06, 0.06, 0.05, 12), paint(ORANGE), 0, 0.38, 0));
    g.add(mesh(new BoxGeometry(0.03, 0.03, 0.8), paint(ORANGE), 0.0, 0.375, 0.4));
    g.add(mesh(new CylinderGeometry(0.02, 0.05, 0.42, 8), paint(ORANGE), 0, 0.17, 0.8));
    return g;
}

function rupeeFace() {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const x = c.getContext("2d")!;
    x.fillStyle = "#F87B1B";
    x.fillRect(0, 0, 128, 128);
    x.fillStyle = "#FFFFFF";
    x.font = "bold 84px Roboto, sans-serif";
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.fillText("₹", 64, 70);
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    return new MeshStandardMaterial({ map: t, roughness: 0.6 });
}

function coin(face: Material, r = 0.34) {
    const g = new Group();
    const c = mesh(new CylinderGeometry(r, r, 0.09, 32), [paint(0xe06a0f), face, face]);
    c.rotation.set(Math.PI / 2, Math.PI / 2, 0);
    g.add(c);
    return g;
}

type Moving = { node: Group | Mesh; y: number; spin: number; phase: number };

/** Builds one scene and drives it. Returns what the component needs to run and release it. */
export function createScene(canvas: HTMLCanvasElement, kind: SceneKind) {
    const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFSoftShadowMap;

    const scene = new Scene();
    const camera = new PerspectiveCamera(32, 1, 0.1, 50);
    scene.add(new AmbientLight(0xffffff, 1.5));
    const sun = new DirectionalLight(0xffffff, 2.4);
    sun.position.set(3, 6, 4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
    scene.add(sun);

    const world = new Group();
    scene.add(world);
    const ground = new Mesh(new PlaneGeometry(14, 14), new ShadowMaterial({ opacity: 0.28 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    world.add(ground);

    const floating: Moving[] = [];
    const bars: Mesh[] = [];
    const float = (node: Group, x: number, y: number, z: number, spin = 0, phase = 0) => {
        node.position.set(x, y, z);
        world.add(node);
        floating.push({ node, y, spin, phase });
    };

    const stack = (x: number, z: number) => {
        const layers: [number, number, number, number, number][] = [
            [NAVY, 2.1, 1.5, 0.36, 0.1],
            [ORANGE, 1.9, 1.35, 0.3, -0.16],
            [WHITE, 1.7, 1.2, 0.26, 0.22],
        ];
        let y = 0;
        for (const [color, w, d, h, turn] of layers) {
            const b = book(color, w, d, h);
            b.position.set(x, y, z);
            b.rotation.y = turn;
            world.add(b);
            y += h;
        }
        return y;
    };
    const chart = (x: number, z: number, heights: number[]) => {
        heights.forEach((h, i) => {
            const g = new BoxGeometry(0.38, h, 0.38);
            g.translate(0, h / 2, 0); // grow from the floor
            const bar = mesh(g, paint(i === heights.length - 1 ? ORANGE : i % 2 ? WHITE : NAVY), x + i * 0.52, 0, z);
            bars.push(bar);
            world.add(bar);
        });
    };
    const face = rupeeFace();

    if (kind === "campus") {
        const top = stack(-0.75, 0.2);
        float(cap(), -0.75, top + 0.14, 0.2, 0, 0);
        chart(0.95, -0.35, [0.6, 1.05, 1.5, 2.15]);
        float(coin(face), 0.95, 1.95, 0.55, 0.9, 1);
        float(coin(face, 0.26), -2.1, 1.75, 0.5, -0.7, 2.4);
        float(coin(face, 0.22), 2.55, 0.6, 1.0, 0.8, 3.6);
        const ball = new Group();
        ball.add(mesh(new SphereGeometry(0.13, 16, 12), paint(WHITE)));
        float(ball, 0.35, 2.75, -0.2, 0, 4);
    } else if (kind === "books") {
        const top = stack(0, 0);
        float(cap(), 0, top + 0.16, 0, 0.25, 0);
        float(coin(face, 0.2), 1.45, 1.35, 0.3, 0.9, 2);
    } else {
        chart(-1.05, 0, [0.55, 0.95, 1.35, 1.0, 1.85]);
        float(coin(face, 0.32), -0.95, 1.75, 0.35, 0.9, 1);
        float(coin(face, 0.22), 0.5, 2.05, 0.3, -0.8, 2.6);
    }

    const focus = kind === "campus" ? 1.15 : 0.95;
    const reach = kind === "campus" ? 3.35 : 1.75; // half-width that must stay in view
    let turnX = 0, turnY = 0, aimX = 0, aimY = 0;

    const resize = (w: number, h: number) => {
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        const half = Math.tan((camera.fov * Math.PI) / 360);
        const distance = Math.max(reach / (half * camera.aspect), (kind === "campus" ? 2.0 : 1.55) / half);
        camera.position.set(0, focus + distance * 0.34, distance);
        camera.lookAt(0, focus, 0);
        camera.updateProjectionMatrix();
    };

    const draw = (t: number) => {
        const rise = Math.min(1, t / 1.1);
        bars.forEach((b, i) => {
            const p = Math.max(0.001, Math.min(1, rise * 1.6 - i * 0.12));
            b.scale.y = 1 - Math.pow(1 - p, 3) || 0.001;
        });
        for (const f of floating) {
            f.node.position.y = f.y + (Math.sin(t * 0.9 + f.phase) + 1) * 0.05;
            if (f.spin) f.node.rotation.y = t * f.spin;
        }
        turnX += (aimX - turnX) * 0.05;
        turnY += (aimY - turnY) * 0.05;
        world.rotation.y = -0.38 + Math.sin(t * 0.25) * 0.1 + turnX * 0.3;
        world.rotation.x = turnY * 0.08;
        renderer.render(scene, camera);
    };

    return {
        resize,
        draw,
        aim: (x: number, y: number) => { aimX = x; aimY = y; },
        dispose: () => {
            scene.traverse((o) => {
                const m = o as Mesh;
                m.geometry?.dispose();
                for (const mat of [m.material].flat().filter(Boolean) as MeshStandardMaterial[]) { mat.map?.dispose(); mat.dispose(); }
            });
            renderer.dispose();
        },
    };
}
