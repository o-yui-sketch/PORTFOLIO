const canvas = document.querySelector("#game-canvas");
const context = canvas.getContext("2d");
const scoreElement = document.querySelector("#score");
const overlay = document.querySelector("#game-overlay");
const overlayLabel = document.querySelector("#overlay-label");
const overlayTitle = document.querySelector("#overlay-title");
const overlayMessage = document.querySelector("#overlay-message");
const startButton = document.querySelector("#start-button");

const width = canvas.width;
const height = canvas.height;
const groundY = 535;
const platformLeft = 82;
const platformRight = 338;
const dangerY = 118;

const animals = [
  { icon: "ねこ", color: "#f2b96f" },
  { icon: "うさぎ", color: "#eee7df" },
  { icon: "いぬ", color: "#b8d18b" },
  { icon: "きつね", color: "#e98b62" },
  { icon: "ぱんだ", color: "#dce1de" },
];

let bodies = [];
let activeAnimal = null;
let score = 0;
let running = false;
let ended = false;
let leftPressed = false;
let rightPressed = false;
let lastTime = 0;
let dropCooldown = 0;
let animalIndex = 0;
let fallenCount = 0;

function createAnimal(x, y) {
  const radius = 24 + Math.min(score, 12) * 0.25;
  const animal = animals[animalIndex % animals.length];
  animalIndex += 1;

  return {
    x,
    y,
    radius,
    vx: 0,
    vy: 0,
    rotation: 0,
    angularVelocity: 0,
    resting: false,
    settledTime: 0,
    offPlatformTime: 0,
    icon: animal.icon,
    color: animal.color,
  };
}

function resetGame() {
  score = 0;
  animalIndex = 0;
  bodies = [];
  activeAnimal = null;
  ended = false;
  running = true;
  dropCooldown = 0;
  fallenCount = 0;
  scoreElement.textContent = "0";
  overlay.hidden = true;
  spawnAnimal();
  lastTime = performance.now();
  requestAnimationFrame(update);
}

function spawnAnimal() {
  activeAnimal = createAnimal(width / 2, 72);
  activeAnimal.vx = 0;
  dropCooldown = 0.25;
}

function dropAnimal() {
  if (!running || ended || activeAnimal === null || dropCooldown > 0) {
    return;
  }

  bodies.push(activeAnimal);
  activeAnimal.resting = false;
  activeAnimal = null;
  dropCooldown = 0.65;

  window.setTimeout(() => {
    if (running && !ended && activeAnimal === null) {
      spawnAnimal();
    }
  }, 750);
}

function isSettled(body) {
  return Math.abs(body.vx) < 0.12 &&
    Math.abs(body.vy) < 0.12 &&
    body.y + body.radius >= groundY - 1;
}

function update(timestamp) {
  if (!running) {
    return;
  }

  const deltaTime = (timestamp - lastTime) / 1000;
  lastTime = timestamp;
  const dt = Math.min(deltaTime, 0.02);
  dropCooldown = Math.max(0, dropCooldown - dt);

  if (activeAnimal) {
    if (leftPressed) {
      activeAnimal.x -= 150 * dt;
    }
    if (rightPressed) {
      activeAnimal.x += 150 * dt;
    }

    activeAnimal.x = Math.max(
      activeAnimal.radius,
      Math.min(width - activeAnimal.radius, activeAnimal.x)
    );
  }

  for (const body of bodies) {
    body.vy += 720 * dt;
    body.x += body.vx * dt;
    body.y += body.vy * dt;
    body.rotation += body.angularVelocity * dt;
    body.vx *= Math.pow(0.994, dt * 60);
    body.angularVelocity *= Math.pow(0.988, dt * 60);

    if (body.x - body.radius < 18) {
      body.x = 18 + body.radius;
      body.vx = Math.abs(body.vx) * 0.35;
    }
    if (body.x + body.radius > width - 18) {
      body.x = width - 18 - body.radius;
      body.vx = -Math.abs(body.vx) * 0.35;
    }

    if (body.y + body.radius >= groundY) {
      body.y = groundY - body.radius;
      body.vy = 0;
      body.vx *= 0.78;
      body.angularVelocity *= 0.7;
    }
  }

  resolveCollisions();

  for (const body of bodies) {
    const onGround = body.y + body.radius >= groundY - 1;
    if (onGround) {
      body.resting = true;
    } else if (body.vy === 0) {
      body.resting = true;
    }
  }

  updateScore();
  checkGameOver(dt);
  draw();

  if (running) {
    requestAnimationFrame(update);
  }
}

function resolveCollisions() {
  for (let i = 0; i < bodies.length; i += 1) {
    for (let j = i + 1; j < bodies.length; j += 1) {
      const first = bodies[i];
      const second = bodies[j];
      const dx = second.x - first.x;
      const dy = second.y - first.y;
      const distance = Math.hypot(dx, dy);
      const minimumDistance = first.radius + second.radius;

      if (distance <= 0 || distance >= minimumDistance) {
        continue;
      }

      const overlap = minimumDistance - distance;
      const normalX = dx / distance;
      const normalY = dy / distance;
      first.x -= normalX * overlap * 0.5;
      first.y -= normalY * overlap * 0.5;
      second.x += normalX * overlap * 0.5;
      second.y += normalY * overlap * 0.5;

      const relativeVelocityX = second.vx - first.vx;
      const relativeVelocityY = second.vy - first.vy;
      const speedAlongNormal = relativeVelocityX * normalX + relativeVelocityY * normalY;

      if (speedAlongNormal < 0) {
        const impulse = -(1.2 * speedAlongNormal) / 2;
        first.vx -= impulse * normalX;
        first.vy -= impulse * normalY;
        second.vx += impulse * normalX;
        second.vy += impulse * normalY;
        first.angularVelocity -= impulse * 0.002;
        second.angularVelocity += impulse * 0.002;
      }
    }
  }
}

function updateScore() {
  if (bodies.length === 0) {
    return;
  }

  const highestPoint = Math.min(...bodies.map((body) => body.y - body.radius));
  const newScore = Math.max(0, Math.floor((groundY - highestPoint) / 10));
  if (newScore > score) {
    score = newScore;
    scoreElement.textContent = String(score);
  }
}

function checkGameOver(deltaTime) {
  if (ended) {
    return;
  }

  fallenCount = 0;
  for (const body of bodies) {
    const isInsidePlatform = body.x + body.radius >= platformLeft &&
      body.x - body.radius <= platformRight;
    const isNearlyStill = Math.abs(body.vx) < 8 &&
      Math.abs(body.vy) < 8 &&
      body.y + body.radius >= groundY - 2;

    if (!isInsidePlatform && isNearlyStill) {
      body.offPlatformTime += deltaTime;
    } else {
      body.offPlatformTime = 0;
    }

    if (body.offPlatformTime >= 2) {
      fallenCount += 1;
    }
  }

  if (fallenCount >= 3) {
    finishGame("タワーが崩れました", "台の外へ落ちた動物が3匹になりました。");
  }
}

function finishGame(label, message) {
  ended = true;
  running = false;
  overlayLabel.textContent = label;
  overlayTitle.textContent = "ゲームオーバー";
  overlayMessage.textContent = message;
  startButton.textContent = "もう一度あそぶ";
  overlay.hidden = false;
  draw();
}

function draw() {
  context.clearRect(0, 0, width, height);
  drawBackground();
  drawPlatform();

  for (const body of bodies) {
    drawAnimal(body);
  }
  if (activeAnimal) {
    drawAnimal(activeAnimal);
  }
}

function drawBackground() {
  context.fillStyle = "#b9dce2";
  context.fillRect(0, 0, width, height);

  context.fillStyle = "#dfe9da";
  context.fillRect(0, groundY, width, height - groundY);

  context.fillStyle = "rgba(255, 255, 255, 0.55)";
  context.beginPath();
  context.arc(55, 72, 26, 0, Math.PI * 2);
  context.arc(82, 72, 34, 0, Math.PI * 2);
  context.arc(112, 72, 24, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = "rgba(37, 37, 33, 0.12)";
  context.fillRect(0, dangerY - 1, width, 2);
}

function drawPlatform() {
  context.fillStyle = "#8d704d";
  context.fillRect(platformLeft - 12, groundY - 8, platformRight - platformLeft + 24, 18);
  context.fillStyle = "#c6a97e";
  context.fillRect(platformLeft - 12, groundY - 8, platformRight - platformLeft + 24, 7);
}

function drawAnimal(body) {
  context.save();
  context.translate(body.x, body.y);
  context.rotate(body.rotation);

  context.fillStyle = "rgba(37, 37, 33, 0.14)";
  context.beginPath();
  context.ellipse(3, body.radius * 0.9, body.radius * 0.88, body.radius * 0.22, 0, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = body.color;
  context.beginPath();
  context.arc(0, 0, body.radius, 0, Math.PI * 2);
  context.fill();

  context.strokeStyle = "#252521";
  context.lineWidth = 2;
  context.stroke();

  context.fillStyle = body.color;
  context.beginPath();
  context.arc(-body.radius * 0.55, -body.radius * 0.68, body.radius * 0.28, 0, Math.PI * 2);
  context.arc(body.radius * 0.55, -body.radius * 0.68, body.radius * 0.28, 0, Math.PI * 2);
  context.fill();
  context.stroke();

  context.fillStyle = "#252521";
  context.beginPath();
  context.arc(-body.radius * 0.32, -body.radius * 0.08, 2.5, 0, Math.PI * 2);
  context.arc(body.radius * 0.32, -body.radius * 0.08, 2.5, 0, Math.PI * 2);
  context.fill();

  context.beginPath();
  context.arc(0, body.radius * 0.12, body.radius * 0.17, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = "#252521";
  context.font = `700 ${Math.max(9, body.radius * 0.38)}px "Noto Sans JP", sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(body.icon, 0, body.radius * 0.48);

  context.restore();
}

function handlePointer(event) {
  if (!running) {
    return;
  }

  const rect = canvas.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const canvasX = (x / rect.width) * width;

  if (activeAnimal) {
    activeAnimal.x = Math.max(
      activeAnimal.radius,
      Math.min(width - activeAnimal.radius, canvasX)
    );
  }

  dropAnimal();
}

window.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft") {
    leftPressed = true;
  }
  if (event.key === "ArrowRight") {
    rightPressed = true;
  }
  if (event.code === "Space") {
    event.preventDefault();
    dropAnimal();
  }
  if (event.key === "Enter" && !running) {
    resetGame();
  }
});

window.addEventListener("keyup", (event) => {
  if (event.key === "ArrowLeft") {
    leftPressed = false;
  }
  if (event.key === "ArrowRight") {
    rightPressed = false;
  }
});

canvas.addEventListener("pointerdown", handlePointer);
startButton.addEventListener("click", resetGame);

draw();
