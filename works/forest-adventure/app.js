const canvas = document.querySelector("#game-canvas");
const context = canvas.getContext("2d");
const scoreElement = document.querySelector("#score");
const livesElement = document.querySelector("#lives");
const overlay = document.querySelector("#game-overlay");
const overlayLabel = document.querySelector("#overlay-label");
const overlayTitle = document.querySelector("#overlay-title");
const overlayMessage = document.querySelector("#overlay-message");
const startButton = document.querySelector("#start-button");

const width = canvas.width;
const height = canvas.height;
const groundY = 535;
const worldWidth = 1680;

const platforms = [
  { x: 0, y: groundY, width: 360, height: 65 },
  { x: 430, y: groundY, width: 310, height: 65 },
  { x: 820, y: groundY, width: 260, height: 65 },
  { x: 1160, y: groundY, width: 520, height: 65 },
  { x: 250, y: 440, width: 120, height: 18 },
  { x: 470, y: 390, width: 130, height: 18 },
  { x: 700, y: 330, width: 120, height: 18 },
  { x: 930, y: 420, width: 130, height: 18 },
  { x: 1120, y: 360, width: 150, height: 18 },
  { x: 1350, y: 430, width: 120, height: 18 },
];

const coinPositions = [
  [275, 395], [495, 345], [550, 345], [725, 285],
  [955, 375], [1010, 375], [1145, 315], [1200, 315],
  [1375, 385], [1425, 385],
];

let coins = [];
let enemies = [];
let score = 0;
let lives = 3;
let running = false;
let ended = false;
let leftPressed = false;
let rightPressed = false;
let lastTime = 0;
let cameraX = 0;
let invincibleTime = 0;
let player = {
  x: 70,
  y: groundY - 48,
  width: 34,
  height: 48,
  vx: 0,
  vy: 0,
  facing: 1,
  onGround: false,
};

function resetGame() {
  score = 0;
  lives = 3;
  cameraX = 0;
  invincibleTime = 0;
  ended = false;
  running = true;
  scoreElement.textContent = "0";
  livesElement.textContent = "3";
  overlay.hidden = true;
  player = {
    x: 70,
    y: groundY - 48,
    width: 34,
    height: 48,
    vx: 0,
    vy: 0,
    facing: 1,
    onGround: false,
  };
  coins = coinPositions.map(([x, y]) => ({ x, y, collected: false }));
  enemies = [
    { x: 500, y: groundY - 28, width: 34, height: 28, vx: 55, minX: 460, maxX: 700, alive: true },
    { x: 930, y: groundY - 28, width: 34, height: 28, vx: -55, minX: 850, maxX: 1040, alive: true },
    { x: 1240, y: groundY - 28, width: 34, height: 28, vx: 55, minX: 1190, maxX: 1450, alive: true },
  ];
  lastTime = performance.now();
  requestAnimationFrame(update);
}

function jump() {
  if (running && player.onGround) {
    player.vy = -650;
    player.onGround = false;
  }
}

function update(timestamp) {
  if (!running) return;

  const dt = Math.min((timestamp - lastTime) / 1000, 0.02);
  lastTime = timestamp;
  invincibleTime = Math.max(0, invincibleTime - dt);

  const direction = (rightPressed ? 1 : 0) - (leftPressed ? 1 : 0);
  player.vx = direction * 190;
  if (direction !== 0) player.facing = direction;

  const previousBottom = player.y + player.height;
  player.vy += 1800 * dt;
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.x = Math.max(0, Math.min(worldWidth - player.width, player.x));
  player.onGround = false;

  for (const platform of platforms) {
    const overlapsX = player.x + player.width > platform.x &&
      player.x < platform.x + platform.width;
    const currentBottom = player.y + player.height;
    if (overlapsX && player.vy >= 0 &&
      previousBottom <= platform.y + 4 && currentBottom >= platform.y) {
      player.y = platform.y - player.height;
      player.vy = 0;
      player.onGround = true;
    }
  }

  if (player.y > height + 100) loseLife();

  for (const coin of coins) {
    if (!coin.collected && circleRectOverlap(coin.x, coin.y, 12, player)) {
      coin.collected = true;
      score += 100;
      scoreElement.textContent = String(score);
    }
  }

  for (const enemy of enemies) {
    if (!enemy.alive) continue;
    enemy.x += enemy.vx * dt;
    if (enemy.x < enemy.minX || enemy.x + enemy.width > enemy.maxX) {
      enemy.vx *= -1;
      enemy.x = Math.max(enemy.minX, Math.min(enemy.x, enemy.maxX - enemy.width));
    }

    if (rectOverlap(player, enemy)) {
      const playerBottom = player.y + player.height;
      if (player.vy > 100 && playerBottom - enemy.y < 28) {
        enemy.alive = false;
        player.vy = -430;
        score += 200;
        scoreElement.textContent = String(score);
      } else if (invincibleTime === 0) {
        loseLife();
      }
    }
  }

  if (player.x > 1580) {
    finishGame("ゴール！", "森をかけぬけてゴールに到着しました。");
  }

  cameraX += (Math.max(0, Math.min(worldWidth - width, player.x - width * 0.35)) - cameraX) * 0.1;
  draw();
  if (running) requestAnimationFrame(update);
}

function rectOverlap(a, b) {
  return a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y;
}

function circleRectOverlap(cx, cy, radius, rect) {
  const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.width));
  const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.height));
  return Math.hypot(cx - closestX, cy - closestY) < radius;
}

function loseLife() {
  lives -= 1;
  livesElement.textContent = String(lives);
  invincibleTime = 1.5;
  if (lives <= 0) {
    finishGame("やられてしまった", "ライフがなくなりました。もう一度ゴールを目指そう。");
    return;
  }
  player.x = 70;
  player.y = groundY - player.height;
  player.vx = 0;
  player.vy = 0;
  cameraX = 0;
}

function finishGame(label, message) {
  ended = true;
  running = false;
  overlayLabel.textContent = label;
  overlayTitle.textContent = label === "ゴール！" ? "ステージクリア" : "ゲームオーバー";
  overlayMessage.textContent = message;
  startButton.textContent = "もう一度あそぶ";
  overlay.hidden = false;
  draw();
}

function draw() {
  context.clearRect(0, 0, width, height);
  drawBackground();
  context.save();
  context.translate(-cameraX, 0);
  drawPlatforms();
  drawCoins();
  drawEnemies();
  drawGoal();
  drawPlayer();
  context.restore();
}

function drawBackground() {
  context.fillStyle = "#b9dce2";
  context.fillRect(0, 0, width, height);

  context.fillStyle = "rgba(255, 255, 255, 0.55)";
  for (let i = 0; i < 7; i += 1) {
    const cloudX = i * 280 - (cameraX * 0.25) % 280;
    context.beginPath();
    context.arc(cloudX, 90 + (i % 2) * 35, 22, 0, Math.PI * 2);
    context.arc(cloudX + 28, 86 + (i % 2) * 35, 30, 0, Math.PI * 2);
    context.arc(cloudX + 62, 94 + (i % 2) * 35, 20, 0, Math.PI * 2);
    context.fill();
  }

  context.fillStyle = "#d4dfc8";
  for (let i = 0; i < 9; i += 1) {
    const hillX = i * 240 - (cameraX * 0.5) % 240;
    context.beginPath();
    context.moveTo(hillX - 100, groundY);
    context.quadraticCurveTo(hillX + 20, 330, hillX + 140, groundY);
    context.closePath();
    context.fill();
  }
}

function drawPlatforms() {
  for (const platform of platforms) {
    context.fillStyle = "#8d704d";
    context.fillRect(platform.x, platform.y, platform.width, platform.height);
    context.fillStyle = "#c6a97e";
    context.fillRect(platform.x, platform.y, platform.width, 7);
    if (platform.height > 20) {
      context.fillStyle = "#70a66a";
      context.fillRect(platform.x, platform.y - 5, platform.width, 8);
    }
  }
}

function drawCoins() {
  for (const coin of coins) {
    if (coin.collected) continue;
    context.fillStyle = "#efb93f";
    context.beginPath();
    context.arc(coin.x, coin.y, 12, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = "#a87524";
    context.lineWidth = 2;
    context.stroke();
  }
}

function drawEnemies() {
  for (const enemy of enemies) {
    if (!enemy.alive) continue;
    context.fillStyle = "#7d6a91";
    context.beginPath();
    context.arc(enemy.x + enemy.width / 2, enemy.y + 9, enemy.width / 2, Math.PI, 0);
    context.lineTo(enemy.x + enemy.width, enemy.y + enemy.height);
    context.lineTo(enemy.x, enemy.y + enemy.height);
    context.closePath();
    context.fill();
    context.fillStyle = "#252521";
    context.beginPath();
    context.arc(enemy.x + 10, enemy.y + 10, 2, 0, Math.PI * 2);
    context.arc(enemy.x + 24, enemy.y + 10, 2, 0, Math.PI * 2);
    context.fill();
  }
}

function drawGoal() {
  context.fillStyle = "#252521";
  context.fillRect(1580, 355, 7, 180);
  context.fillStyle = "#e8643d";
  context.beginPath();
  context.moveTo(1587, 355);
  context.lineTo(1645, 375);
  context.lineTo(1587, 395);
  context.closePath();
  context.fill();
  context.fillStyle = "#252521";
  context.font = '700 12px "Noto Sans JP", sans-serif';
  context.fillText("ゴール", 1562, 340);
}

function drawPlayer() {
  if (invincibleTime > 0 && Math.floor(invincibleTime * 10) % 2 === 0) return;
  context.save();
  context.translate(player.x + player.width / 2, player.y);
  context.scale(player.facing, 1);
  context.fillStyle = "#e98b62";
  context.beginPath();
  context.arc(0, 14, 15, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = "#252521";
  context.lineWidth = 2;
  context.stroke();
  context.beginPath();
  context.moveTo(-11, 4);
  context.lineTo(-7, -10);
  context.lineTo(1, 2);
  context.closePath();
  context.moveTo(11, 4);
  context.lineTo(7, -10);
  context.lineTo(-1, 2);
  context.closePath();
  context.fill();
  context.fillStyle = "#252521";
  context.beginPath();
  context.arc(5, 12, 2, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#eee7df";
  context.beginPath();
  context.moveTo(-8, 16);
  context.quadraticCurveTo(0, 25, 8, 16);
  context.quadraticCurveTo(0, 20, -8, 16);
  context.fill();
  context.restore();
}

window.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft") leftPressed = true;
  if (event.key === "ArrowRight") rightPressed = true;
  if (event.code === "Space" || event.key === "ArrowUp") {
    event.preventDefault();
    jump();
  }
  if (event.key === "Enter" && !running) resetGame();
});

window.addEventListener("keyup", (event) => {
  if (event.key === "ArrowLeft") leftPressed = false;
  if (event.key === "ArrowRight") rightPressed = false;
});

startButton.addEventListener("click", resetGame);

for (const button of document.querySelectorAll("[data-control]")) {
  const control = button.dataset.control;
  const startControl = (event) => {
    event.preventDefault();
    if (control === "jump") jump();
    if (control === "left") leftPressed = true;
    if (control === "right") rightPressed = true;
  };
  const stopControl = () => {
    if (control === "left") leftPressed = false;
    if (control === "right") rightPressed = false;
  };
  button.addEventListener("pointerdown", startControl);
  button.addEventListener("pointerup", stopControl);
  button.addEventListener("pointerleave", stopControl);
  button.addEventListener("pointercancel", stopControl);
}

draw();
