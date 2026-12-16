import * as THREE from "three";
import "./style.css";

const BOARD_WIDTH = 18;
const BOARD_HEIGHT = 12.5;
const BOARD_DEPTH = 0.12;
const BOARD_SURFACE_Z = 0;
const HALF_WIDTH = BOARD_WIDTH / 2;
const HALF_HEIGHT = BOARD_HEIGHT / 2;
const CAMERA_FOV = 58;
const CAMERA_FIT_MARGIN = 1.01;
const CAMERA_ELEVATION = 5.5;
const CAMERA_TARGET_Y = -2.5;
const PADDLE_WIDTH = 2.2;
const PADDLE_HEIGHT = 0.28;
const PADDLE_DEPTH = 0.3;
const PADDLE_Y = -5.35;
const FLOOR_Y = PADDLE_Y - 0.55;
const BALL_RADIUS = 0.19;
const SHADOW_SURFACE_OFFSET = 0.008;
const ROTATION_SPEED = 0.08;
const ROWS = 5;
const COLUMNS = 10;
const BRICK_WIDTH = 1.38;
const BRICK_HEIGHT = 0.42;
const BRICK_GAP = 0.24;

type GameMode = "ready" | "playing" | "gameover" | "won";

interface Brick {
  mesh: THREE.Group;
  x: number;
  y: number;
  alive: boolean;
}

const host = document.querySelector<HTMLDivElement>("#canvas-host")!;
const scoreElement = document.querySelector<HTMLSpanElement>("#score")!;
const livesElement = document.querySelector<HTMLSpanElement>("#lives")!;
const overlay = document.querySelector<HTMLDivElement>("#game-overlay")!;
const overlayEyebrow = document.querySelector<HTMLParagraphElement>("#overlay-eyebrow")!;
const overlayTitle = document.querySelector<HTMLHeadingElement>("#overlay-title")!;
const overlayCopy = document.querySelector<HTMLParagraphElement>("#overlay-copy")!;
const buttonLabel = document.querySelector<HTMLSpanElement>("#button-label")!;
const playButton = document.querySelector<HTMLButtonElement>("#play-button")!;
const soundButton = document.querySelector<HTMLButtonElement>("#sound-button")!;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.1, 100);
camera.position.set(0, CAMERA_ELEVATION, 24);
camera.lookAt(0, CAMERA_TARGET_Y, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(host.clientWidth, host.clientHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;
host.append(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xf5f7fb, 0x9199a5, 1.6));
const keyLight = new THREE.DirectionalLight(0xfff4e8, 1.1);
keyLight.position.set(-5, 7, 10);
scene.add(keyLight);
const fillLight = new THREE.PointLight(0xc8d4e5, 1.2, 28);
fillLight.position.set(6, -2, 8);
scene.add(fillLight);

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(160, 160),
  new THREE.MeshStandardMaterial({
    color: 0xe8ebef,
    roughness: 0.95,
    metalness: 0,
    emissive: 0x171b20,
    emissiveIntensity: 0.08,
  }),
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = FLOOR_Y;
scene.add(floor);

const world = new THREE.Group();
world.rotation.y = 0.38;
scene.add(world);

const gridPositions: number[] = [];
for (let x = -HALF_WIDTH + 0.8; x < HALF_WIDTH; x += 0.8) {
  gridPositions.push(x, -HALF_HEIGHT, BOARD_DEPTH / 2 + 0.005, x, HALF_HEIGHT, BOARD_DEPTH / 2 + 0.005);
}
for (let y = -HALF_HEIGHT + 0.8; y < HALF_HEIGHT; y += 0.8) {
  gridPositions.push(-HALF_WIDTH, y, BOARD_DEPTH / 2 + 0.005, HALF_WIDTH, y, BOARD_DEPTH / 2 + 0.005);
}
const gridGeometry = new THREE.BufferGeometry();
gridGeometry.setAttribute("position", new THREE.Float32BufferAttribute(gridPositions, 3));
world.add(
  new THREE.LineSegments(
    gridGeometry,
    new THREE.LineBasicMaterial({ color: 0x293d66, transparent: true, opacity: 0.025 }),
  ),
);

const paddle = new THREE.Group();
const paddleBody = new THREE.Mesh(
  new THREE.BoxGeometry(PADDLE_WIDTH, PADDLE_HEIGHT, PADDLE_DEPTH),
  new THREE.MeshStandardMaterial({
    color: 0x456273,
    emissive: 0x101a20,
    emissiveIntensity: 0.12,
    metalness: 0.08,
    roughness: 0.55,
  }),
);
const paddleBallShadowMaterial = new THREE.MeshBasicMaterial({
  map: makeShadowTexture(),
  color: 0x11151c,
  transparent: true,
  opacity: 0,
  depthWrite: false,
  toneMapped: false,
  side: THREE.DoubleSide,
});
const paddleBallShadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), paddleBallShadowMaterial);
paddleBallShadow.scale.set(0.42, 0.24, 1);
paddleBallShadow.rotation.x = -Math.PI / 2;
paddleBallShadow.position.y = PADDLE_HEIGHT / 2 + 0.006;
paddle.add(paddleBody, paddleBallShadow);
paddle.position.set(0, PADDLE_Y, 0);
world.add(paddle);

const ball = new THREE.Mesh(
  new THREE.SphereGeometry(BALL_RADIUS, 24, 16),
  new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x78faff,
    emissiveIntensity: 3.2,
    roughness: 0.16,
    metalness: 0.1,
  }),
);
ball.position.set(0, PADDLE_Y + 0.65, BOARD_SURFACE_Z);
world.add(ball);

const shadowMaterial = new THREE.MeshBasicMaterial({
  map: makeShadowTexture(),
  color: 0x11151c,
  transparent: true,
  opacity: 0.82,
  depthWrite: false,
  toneMapped: false,
  side: THREE.DoubleSide,
});
const paddleShadowMaterial = new THREE.MeshBasicMaterial({
  map: makePaddleShadowTexture(),
  color: 0x11151c,
  transparent: true,
  opacity: 0.82,
  depthWrite: false,
  toneMapped: false,
  side: THREE.DoubleSide,
});
const createShadowPlane = (width: number, height: number, material: THREE.Material) => {
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  shadow.scale.set(width, height, 1);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = FLOOR_Y + SHADOW_SURFACE_OFFSET;
  scene.add(shadow);
  return shadow;
};
const paddleShadow = createShadowPlane(PADDLE_WIDTH, PADDLE_DEPTH, paddleShadowMaterial);
const ballShadow = createShadowPlane(0.72, 0.5, shadowMaterial);
const floorPlaneRotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
const paddleWorldPosition = new THREE.Vector3();
const ballWorldPosition = new THREE.Vector3();

const bricks: Brick[] = [];
const brickColors = [0xff708e, 0xff9a70, 0xffd66e, 0x7ee6ad, 0x69caff];
const brickMaterials = brickColors.map((color) => {
  const baseColor = new THREE.Color(color);
  const materialForShade = (shade: number) => {
    const faceColor = baseColor.clone().multiplyScalar(shade);
    return new THREE.MeshStandardMaterial({
      color: faceColor,
      emissive: faceColor.clone(),
      emissiveIntensity: 0.12,
      metalness: 0.12,
      roughness: 0.42,
    });
  };
  return [0.74, 0.62, 1.08, 0.5, 0.9, 0.68].map(materialForShade);
});
const brickSpan = COLUMNS * BRICK_WIDTH + (COLUMNS - 1) * BRICK_GAP;
const brickStartX = -brickSpan / 2 + BRICK_WIDTH / 2;

function createBricks(): void {
  for (const brick of bricks) world.remove(brick.mesh);
  bricks.length = 0;

  for (let row = 0; row < ROWS; row += 1) {
    for (let column = 0; column < COLUMNS; column += 1) {
      const x = brickStartX + column * (BRICK_WIDTH + BRICK_GAP);
      const y = 2.3 + row * (BRICK_HEIGHT + 0.25);
      const group = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(BRICK_WIDTH, BRICK_HEIGHT, 0.28),
        brickMaterials[ROWS - row - 1],
      );
      group.add(body);
      group.position.set(x, y, 0.15);
      world.add(group);
      bricks.push({ mesh: group, x, y, alive: true });
    }
  }
}

createBricks();

let mode: GameMode = "ready";
let score = 0;
let lives = 3;
let ballActive = false;
let ballVelocity = new THREE.Vector2(3.2, 7.3);
let paddleX = 0;
let pointerActive = false;
let audioContext: AudioContext | undefined;
let soundEnabled = false;

function makeShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext("2d")!;
  const gradient = context.createRadialGradient(64, 64, 5, 64, 64, 64);
  gradient.addColorStop(0, "rgba(255,255,255,0.9)");
  gradient.addColorStop(0.38, "rgba(255,255,255,0.58)");
  gradient.addColorStop(0.74, "rgba(255,255,255,0.16)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

function makePaddleShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext("2d")!;
  context.shadowColor = "rgba(255,255,255,0.7)";
  context.shadowBlur = 12;
  context.fillStyle = "rgba(255,255,255,0.76)";
  context.fillRect(16, 30, 96, 68);
  return new THREE.CanvasTexture(canvas);
}

function updateHud(): void {
  scoreElement.textContent = String(score).padStart(5, "0");
  livesElement.textContent = `${"● ".repeat(lives).trim()}${"○ ".repeat(3 - lives)}`;
  livesElement.setAttribute("aria-label", `${lives} ${lives === 1 ? "life" : "lives"}`);
}

function showOverlay(
  eyebrow: string,
  title: string,
  copy: string,
  button: string,
  visible: boolean,
): void {
  overlayEyebrow.textContent = eyebrow;
  overlayTitle.textContent = title;
  overlayCopy.textContent = copy;
  buttonLabel.textContent = button;
  overlay.classList.toggle("is-hidden", !visible);
}

function startGame(): void {
  score = 0;
  lives = 3;
  paddleX = 0;
  world.rotation.y = 0;
  paddle.position.x = 0;
  ballActive = true;
  mode = "playing";
  createBricks();
  launchBall();
  updateHud();
  showOverlay("", "", "", "", false);
}

function launchBall(): void {
  ball.position.set(paddleX, PADDLE_Y + 0.65, BOARD_SURFACE_Z);
  ballVelocity.set((Math.random() - 0.5) * 2.8, 7.5).normalize().multiplyScalar(8);
  ballActive = true;
  mode = "playing";
  showOverlay("", "", "", "", false);
  playTone(420, 0.07);
}

function playTone(frequency: number, duration: number): void {
  if (!soundEnabled) return;
  audioContext ??= new AudioContext();
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = "sine";
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(0.08, audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);
  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  oscillator.start();
  oscillator.stop(audioContext.currentTime + duration);
}

function setPaddleX(value: number): void {
  paddleX = THREE.MathUtils.clamp(value, -HALF_WIDTH + PADDLE_WIDTH / 2 + 0.15, HALF_WIDTH - PADDLE_WIDTH / 2 - 0.15);
  paddle.position.x = paddleX;
  if (!ballActive) ball.position.x = paddleX;
}

function loseBall(): void {
  lives -= 1;
  updateHud();
  playTone(170, 0.2);
  if (lives <= 0) {
    mode = "gameover";
    ballActive = false;
    showOverlay("RUN ENDED", "Lost in the drift.", `Final score: ${String(score).padStart(5, "0")}. The orbit always gets another turn.`, "PLAY AGAIN", true);
    return;
  }
  ballActive = false;
  mode = "ready";
  ball.position.set(paddleX, PADDLE_Y + 0.65, BOARD_SURFACE_Z);
  showOverlay("BALL LOST", "Find your rhythm.", `${lives} ${lives === 1 ? "life" : "lives"} left. The board keeps turning.`, "CONTINUE", true);
}

function hitBrick(brick: Brick, previousX: number, previousY: number): void {
  brick.alive = false;
  world.remove(brick.mesh);
  score += 100;
  updateHud();
  playTone(520 + (brick.y - 2) * 55, 0.09);

  const halfW = BRICK_WIDTH / 2 + BALL_RADIUS;
  const halfH = BRICK_HEIGHT / 2 + BALL_RADIUS;
  if (Math.abs(previousX - brick.x) > halfW - 0.04) {
    ballVelocity.x *= -1;
  } else if (Math.abs(previousY - brick.y) > halfH - 0.04) {
    ballVelocity.y *= -1;
  } else {
    ballVelocity.y *= -1;
  }
}

function updateGame(delta: number): void {
  if (mode !== "playing" || !ballActive) return;

  const previousX = ball.position.x;
  const previousY = ball.position.y;
  ball.position.x += ballVelocity.x * delta;
  ball.position.y += ballVelocity.y * delta;

  if (ball.position.x < -HALF_WIDTH + BALL_RADIUS) {
    ball.position.x = -HALF_WIDTH + BALL_RADIUS;
    ballVelocity.x = Math.abs(ballVelocity.x);
    playTone(260, 0.04);
  } else if (ball.position.x > HALF_WIDTH - BALL_RADIUS) {
    ball.position.x = HALF_WIDTH - BALL_RADIUS;
    ballVelocity.x = -Math.abs(ballVelocity.x);
    playTone(260, 0.04);
  }
  if (ball.position.y > HALF_HEIGHT - BALL_RADIUS) {
    ball.position.y = HALF_HEIGHT - BALL_RADIUS;
    ballVelocity.y = -Math.abs(ballVelocity.y);
    playTone(260, 0.04);
  }

  const paddleTop = PADDLE_Y + PADDLE_HEIGHT / 2 + BALL_RADIUS;
  if (
    ballVelocity.y < 0
    && previousY >= paddleTop
    && ball.position.y <= paddleTop
    && Math.abs(ball.position.x - paddleX) < PADDLE_WIDTH / 2 + BALL_RADIUS
  ) {
    ball.position.y = paddleTop;
    const offset = (ball.position.x - paddleX) / (PADDLE_WIDTH / 2);
    const angle = THREE.MathUtils.clamp(offset, -0.88, 0.88) * (Math.PI / 3);
    const speed = Math.min(ballVelocity.length() * 1.025, 12);
    ballVelocity.set(Math.sin(angle), Math.cos(angle)).multiplyScalar(speed);
    playTone(350, 0.05);
  }

  for (const brick of bricks) {
    if (!brick.alive) continue;
    if (
      Math.abs(ball.position.x - brick.x) <= BRICK_WIDTH / 2 + BALL_RADIUS
      && Math.abs(ball.position.y - brick.y) <= BRICK_HEIGHT / 2 + BALL_RADIUS
    ) {
      hitBrick(brick, previousX, previousY);
      break;
    }
  }

  if (ball.position.y < -HALF_HEIGHT - BALL_RADIUS) {
    loseBall();
    return;
  }

  if (bricks.every((brick) => !brick.alive)) {
    mode = "won";
    ballActive = false;
    showOverlay("SECTOR CLEARED", "Orbit mastered.", `You cleared the field with ${String(score).padStart(5, "0")} points. Ready for another run?`, "PLAY AGAIN", true);
  }
}

function resize(): void {
  const width = host.clientWidth;
  const height = host.clientHeight;
  if (!width || !height) return;
  const aspect = width / height;
  const halfFov = THREE.MathUtils.degToRad(CAMERA_FOV / 2);
  const halfFovTangent = Math.tan(halfFov);
  const cameraDistanceFits = (distance: number): boolean => {
    const verticalOffset = CAMERA_ELEVATION - CAMERA_TARGET_Y;
    const lookDistance = Math.hypot(distance, verticalOffset);
    const sinPitch = verticalOffset / lookDistance;
    const cosPitch = distance / lookDistance;
    const limit = 1 / CAMERA_FIT_MARGIN;

    for (let step = 0; step < 360; step += 1) {
      const angle = THREE.MathUtils.degToRad(step);
      const sinAngle = Math.sin(angle);
      const cosAngle = Math.cos(angle);
      for (const x of [-HALF_WIDTH, HALF_WIDTH]) {
        const worldX = x * cosAngle;
        const worldZ = -x * sinAngle;
        for (const y of [-HALF_HEIGHT, HALF_HEIGHT]) {
          const depth = (CAMERA_ELEVATION - y) * sinPitch + (distance - worldZ) * cosPitch;
          if (depth <= 0) return false;
          const screenX = worldX / (depth * halfFovTangent * aspect);
          const screenY = ((y - CAMERA_TARGET_Y) * cosPitch - worldZ * sinPitch)
            / (depth * halfFovTangent);
          if (Math.abs(screenX) > limit || Math.abs(screenY) > limit) return false;
        }
      }
    }

    return true;
  };
  let lowerDistance = 1;
  let upperDistance = 100;
  for (let iteration = 0; iteration < 28; iteration += 1) {
    const midpoint = (lowerDistance + upperDistance) / 2;
    if (cameraDistanceFits(midpoint)) upperDistance = midpoint;
    else lowerDistance = midpoint;
  }
  camera.aspect = aspect;
  camera.position.set(0, CAMERA_ELEVATION, upperDistance);
  camera.lookAt(0, CAMERA_TARGET_Y, 0);
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
}

const keys = new Set<string>();
window.addEventListener("keydown", (event) => {
  if (["ArrowLeft", "ArrowRight", " "].includes(event.key)) event.preventDefault();
  keys.add(event.key);
  if ((event.code === "Space" || event.key === "Enter") && mode !== "playing") {
    if (mode === "ready" && score === 0 && lives === 3 && !bricks.some((brick) => !brick.alive)) {
      startGame();
    } else if (mode === "ready") {
      launchBall();
    } else {
      startGame();
    }
  }
});
window.addEventListener("keyup", (event) => keys.delete(event.key));
window.addEventListener("blur", () => keys.clear());

playButton.addEventListener("click", () => {
  if (mode === "ready" && (score !== 0 || lives < 3)) launchBall();
  else startGame();
});

host.addEventListener("pointerdown", (event) => {
  pointerActive = true;
  host.setPointerCapture(event.pointerId);
  movePaddleToPointer(event);
});
host.addEventListener("pointermove", (event) => {
  if (pointerActive) movePaddleToPointer(event);
});
host.addEventListener("pointerup", () => {
  pointerActive = false;
});
host.addEventListener("pointercancel", () => {
  pointerActive = false;
});

function movePaddleToPointer(event: PointerEvent): void {
  const bounds = renderer.domElement.getBoundingClientRect();
  const ndcX = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
  const ndcY = -((event.clientY - bounds.top) / bounds.height) * 2 + 1;
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);
  world.updateMatrixWorld(true);
  const inverseWorld = world.matrixWorld.clone().invert();
  const origin = raycaster.ray.origin.clone().applyMatrix4(inverseWorld);
  const direction = raycaster.ray.direction.clone().transformDirection(inverseWorld);
  if (Math.abs(direction.z) < 1e-5) return;
  const distance = -origin.z / direction.z;
  if (distance < 0) return;
  setPaddleX(origin.x + direction.x * distance);
}

soundButton.addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  soundButton.setAttribute("aria-pressed", String(soundEnabled));
  soundButton.lastChild!.textContent = soundEnabled ? " SOUND ON" : " SOUND OFF";
  if (soundEnabled) playTone(560, 0.08);
});

const clock = new THREE.Clock();
function tick(): void {
  const delta = Math.min(clock.getDelta(), 0.035);
  if (keys.has("ArrowLeft")) setPaddleX(paddleX - 10 * delta);
  if (keys.has("ArrowRight")) setPaddleX(paddleX + 10 * delta);
  updateGame(delta);
  world.rotation.y += ROTATION_SPEED * delta;
  const ballOffsetX = ball.position.x - paddleX;
  const shadowReach = PADDLE_WIDTH / 2 + BALL_RADIUS;
  const horizontalOverlap = THREE.MathUtils.clamp(
    (shadowReach - Math.abs(ballOffsetX)) / BALL_RADIUS,
    0,
    1,
  );
  const ballHeight = ball.position.y - (PADDLE_Y + PADDLE_HEIGHT / 2);
  const heightFade = THREE.MathUtils.clamp(1.2 / (1 + Math.max(0, ballHeight - 0.3) * 0.25), 0.25, 1);
  paddleBallShadow.visible = ballHeight > BALL_RADIUS && horizontalOverlap > 0;
  paddleBallShadow.position.x = ballOffsetX;
  paddleBallShadowMaterial.opacity = 0.72 * horizontalOverlap * heightFade;
  world.updateMatrixWorld(true);
  paddle.getWorldPosition(paddleWorldPosition);
  ball.getWorldPosition(ballWorldPosition);
  paddleShadow.position.set(paddleWorldPosition.x, FLOOR_Y + SHADOW_SURFACE_OFFSET, paddleWorldPosition.z);
  paddleShadow.quaternion.copy(world.quaternion).multiply(floorPlaneRotation);
  ballShadow.position.set(ballWorldPosition.x, FLOOR_Y + SHADOW_SURFACE_OFFSET, ballWorldPosition.z);
  ball.rotation.x += delta * 1.7;
  ball.rotation.y += delta * 2.3;
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}

updateHud();
window.addEventListener("resize", resize);
const resizeObserver = new ResizeObserver(resize);
resizeObserver.observe(host);
resize();
requestAnimationFrame(tick);
