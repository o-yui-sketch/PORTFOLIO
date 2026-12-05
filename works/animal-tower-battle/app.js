import { createRealtimeClient, isRealtimeError } from "@photonengine/realtime-core";
import Matter from "matter-js";

const { Bodies, Body, Composite, Engine, Sleeping } = Matter;

const canvas = document.querySelector("#game-canvas");
const context = canvas.getContext("2d");
const scoreElement = document.querySelector("#score");
const overlay = document.querySelector("#game-overlay");
const overlayLabel = document.querySelector("#overlay-label");
const overlayTitle = document.querySelector("#overlay-title");
const overlayMessage = document.querySelector("#overlay-message");
const startButton = document.querySelector("#start-button");
const createRoomButton = document.querySelector("#create-room-button");
const joinRoomForm = document.querySelector("#join-room-form");
const roomCodeInput = document.querySelector("#room-code-input");
const roomStatus = document.querySelector("#room-status");
const roomDetails = document.querySelector("#room-details");
const roomCodeDisplay = document.querySelector("#room-code-display");
const roomPlayerCount = document.querySelector("#room-player-count");
const copyRoomCodeButton = document.querySelector("#copy-room-code-button");
const leaveRoomButton = document.querySelector("#leave-room-button");
const matchStatus = document.querySelector("#match-status");

const width = canvas.width;
const height = canvas.height;
const groundY = 535;
const platformLeft = 82;
const platformRight = 338;
const dangerY = 118;
const PHOTON_APP_ID = import.meta.env.VITE_PHOTON_APP_ID?.trim() || "";
const PHOTON_APP_VERSION = "animal-tower-battle-1.0";
const PHOTON_REGION = "jp";
const EVENT_GAME_START = 1;
const EVENT_DROP_REQUEST = 2;
const EVENT_STATE = 3;
const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const SNAPSHOT_INTERVAL = 100;
const TURN_DELAY = 1.6;
const animals = [
  {
    icon: "ねこ",
    color: "#f2b96f",
    width: 54,
    height: 46,
    shape: [[-0.72, -0.28], [-0.5, -0.68], [0.5, -0.68], [0.72, -0.28], [0.62, 0.38], [0.38, 0.64], [-0.38, 0.64], [-0.62, 0.38]],
  },
  {
    icon: "うさぎ",
    color: "#eee7df",
    width: 42,
    height: 62,
    shape: [[-0.52, -0.72], [0.52, -0.72], [0.64, -0.2], [0.54, 0.48], [0.28, 0.72], [-0.28, 0.72], [-0.54, 0.48], [-0.64, -0.2]],
  },
  {
    icon: "いぬ",
    color: "#b8d18b",
    width: 62,
    height: 42,
    shape: [[-0.78, -0.34], [-0.56, -0.62], [0.56, -0.62], [0.78, -0.34], [0.78, 0.34], [0.52, 0.62], [-0.52, 0.62], [-0.78, 0.34]],
  },
  {
    icon: "きつね",
    color: "#e98b62",
    width: 58,
    height: 46,
    shape: [[-0.72, -0.34], [-0.48, -0.68], [0.34, -0.58], [0.78, -0.08], [0.48, 0.52], [-0.42, 0.64], [-0.78, 0.12]],
  },
  {
    icon: "ぱんだ",
    color: "#dce1de",
    width: 52,
    height: 52,
    shape: [[-0.5, -0.62], [0.5, -0.62], [0.72, -0.34], [0.72, 0.34], [0.5, 0.62], [-0.5, 0.62], [-0.72, 0.34], [-0.72, -0.34]],
  },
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
let animationLoopRunning = false;
let gameMode = "local";
let photonClient;
let roomOperationInProgress = false;
let onlineMatchId = null;
let onlineSide = null;
let onlinePlayers = { blue: null, red: null };
let onlineParticipantsSignature = "";
let startAttemptSignature = "";
let currentPlayerNumber = null;
let turnReady = false;
let turnDelay = 0;
let lastDropPlayerNumber = null;
let pendingOnlineAction = false;
let lastSnapshotAt = 0;
let engine;

function createAnimal(x, y, preview = false) {
  const kind = animalIndex % animals.length;
  const species = animals[kind];
  if (!preview) animalIndex += 1;
  const sizeBoost = Math.min(score, 12) * 0.25;
  return {
    x,
    y,
    width: species.width + sizeBoost,
    height: species.height + sizeBoost * 0.7,
    angle: 0,
    vx: 0,
    vy: 0,
    angularVelocity: 0,
    kind,
    icon: species.icon,
    color: species.color,
    fallen: false,
    grounded: false,
    physics: null,
  };
}

function resetPhysicsWorld() {
  engine = Engine.create({ enableSleeping: true });
  engine.gravity.y = 1;
  engine.gravity.scale = 0.001;
  const platform = Bodies.rectangle(
    (platformLeft + platformRight) / 2,
    groundY + 9,
    platformRight - platformLeft + 24,
    18,
    { isStatic: true, friction: 0.65, frictionStatic: 0.75, restitution: 0 }
  );
  Composite.add(engine.world, platform);
}

function createPhysicsBody(animal) {
  const shape = animals[animal.kind].shape.map(([x, y]) => ({
    x: x * animal.width / 2,
    y: y * animal.height / 2,
  }));
  return Bodies.fromVertices(animal.x, animal.y, [shape], {
    density: 0.001,
    friction: 0.58,
    frictionStatic: 0.7,
    frictionAir: 0.018,
    restitution: 0.02,
    slop: 0.02,
  });
}

function addAnimalBody(animal) {
  animal.physics = createPhysicsBody(animal);
  Composite.add(engine.world, animal.physics);
  bodies.push(animal);
}

function resetOnlineMatch() {
  gameMode = "local";
  onlineMatchId = null;
  onlineSide = null;
  onlinePlayers = { blue: null, red: null };
  onlineParticipantsSignature = "";
  startAttemptSignature = "";
  currentPlayerNumber = null;
  turnReady = false;
  turnDelay = 0;
  lastDropPlayerNumber = null;
  pendingOnlineAction = false;
  bodies = [];
  activeAnimal = null;
  running = false;
  ended = false;
}

function startLocalGame() {
  resetOnlineMatch();
  resetPhysicsWorld();
  gameMode = "local";
  score = 0;
  animalIndex = 0;
  bodies = [];
  activeAnimal = createAnimal(width / 2, 72, true);
  ended = false;
  running = true;
  dropCooldown = 0;
  fallenCount = 0;
  scoreElement.textContent = "0";
  startButton.textContent = "ひとりで遊ぶ";
  matchStatus.textContent = "動物を積み上げ、3匹落ちるまでのハイスコアに挑戦。";
  overlay.hidden = true;
  lastTime = performance.now();
  startAnimationLoop();
}

function startAnimationLoop() {
  if (animationLoopRunning) return;
  animationLoopRunning = true;
  lastTime = performance.now();
  requestAnimationFrame(update);
}

function canControlActiveAnimal() {
  if (!running || ended || !activeAnimal || pendingOnlineAction) return false;
  if (gameMode === "local") return true;
  return Boolean(
    turnReady &&
      onlineMatchId &&
      photonClient?.isConnected &&
      photonClient.room &&
      currentPlayerNumber === photonClient.localPlayer.number &&
      hasCurrentOnlinePlayers()
  );
}

function moveActiveAnimal(deltaX) {
  if (!canControlActiveAnimal()) return;
  activeAnimal.x = Math.max(
    activeAnimal.width / 2,
    Math.min(width - activeAnimal.width / 2, activeAnimal.x + deltaX)
  );
}

function dropAnimal() {
  if (!canControlActiveAnimal() || dropCooldown > 0) return;

  if (gameMode === "online") {
    const request = {
      matchId: onlineMatchId,
      x: activeAnimal.x,
      turn: animalIndex,
    };
    if (photonClient.room.isMasterClient) {
      acceptDropRequest(photonClient.localPlayer.number, request);
    } else if (
      sendPhotonEvent(EVENT_DROP_REQUEST, request, { receivers: "masterClient" })
    ) {
      pendingOnlineAction = true;
      activeAnimal = null;
      matchStatus.textContent = "動物を落としました。対戦相手の反映を待っています。";
    }
    return;
  }

  addAnimalBody(createAnimal(activeAnimal.x, activeAnimal.y));
  activeAnimal = null;
  dropCooldown = TURN_DELAY;
}

function acceptDropRequest(senderNumber, request) {
  if (
    !photonClient?.room?.isMasterClient ||
    !onlineMatchId ||
    !hasCurrentOnlinePlayers() ||
    !turnReady ||
    ended ||
    senderNumber !== currentPlayerNumber ||
    request?.matchId !== onlineMatchId ||
    request.turn !== animalIndex ||
    !Number.isFinite(request.x)
  ) {
    return;
  }

  const species = animals[animalIndex % animals.length];
  const halfWidth = (species.width + Math.min(score, 12) * 0.25) / 2;
  const x = Math.max(halfWidth, Math.min(width - halfWidth, request.x));
  addAnimalBody(createAnimal(x, 72));
  activeAnimal = null;
  lastDropPlayerNumber = senderNumber;
  turnReady = false;
  turnDelay = TURN_DELAY;
  pendingOnlineAction = false;
  matchStatus.textContent = "動物が落下中です。次の手番を準備しています。";
  publishSnapshot(true);
}

function update(timestamp) {
  if (!running) {
    animationLoopRunning = false;
    return;
  }

  const dt = Math.min((timestamp - lastTime) / 1000, 1 / 60);
  lastTime = timestamp;

  if (gameMode === "local") {
    dropCooldown = Math.max(0, dropCooldown - dt);
    if (activeAnimal) {
      if (leftPressed) moveActiveAnimal(-150 * dt);
      if (rightPressed) moveActiveAnimal(150 * dt);
    } else if (dropCooldown === 0 && !ended) {
      activeAnimal = createAnimal(width / 2, 72, true);
    }
    updatePhysics(dt);
    updateScore();
    checkGameOver();
  } else if (photonClient?.room?.isMasterClient) {
    updatePhysics(dt);
    updateScore();
    checkGameOver();
    if (!ended && !turnReady) {
      turnDelay = Math.max(0, turnDelay - dt);
      if (turnDelay === 0) {
        currentPlayerNumber = getOpponentPlayerNumber(currentPlayerNumber);
        turnReady = true;
        matchStatus.textContent = `第${animalIndex + 1}手。${getPlayerSideName(currentPlayerNumber)}の番です。`;
        publishSnapshot(true);
      }
    }
    if (timestamp - lastSnapshotAt >= SNAPSHOT_INTERVAL) {
      publishSnapshot();
    }
  }

  syncOnlinePreview();
  draw();
  if (running) {
    requestAnimationFrame(update);
  } else {
    animationLoopRunning = false;
  }
}

function updatePhysics(dt) {
  Engine.update(engine, dt * 1000);
  for (const body of bodies) {
    if (body.fallen) continue;
    const physics = body.physics;
    body.x = physics.position.x;
    body.y = physics.position.y;
    body.angle = physics.angle;
    body.vx = physics.velocity.x;
    body.vy = physics.velocity.y;
    body.angularVelocity = physics.angularVelocity;
    body.grounded = physics.isSleeping;
    if (
      physics.bounds.min.y > height + body.height ||
      physics.bounds.max.x < 0 ||
      physics.bounds.min.x > width
    ) {
      body.fallen = true;
      Composite.remove(engine.world, physics);
      fallenCount += 1;
    }
  }
}

function updateScore() {
  const standingBodies = bodies.filter(
    (body) => !body.fallen && body.physics?.isSleeping
  );
  if (standingBodies.length === 0) return;

  const highestPoint = Math.min(...standingBodies.map((body) => body.physics.bounds.min.y));
  score = Math.max(score, Math.floor((groundY - highestPoint) / 10));
  scoreElement.textContent = String(score);
}

function checkGameOver() {
  if (ended || fallenCount < 3) return;
  finishGame(gameMode === "online" ? lastDropPlayerNumber : null);
}

function finishGame(losingPlayerNumber) {
  ended = true;
  running = false;
  activeAnimal = null;
  const losingSide = getSideForPlayer(losingPlayerNumber);
  if (gameMode === "online" && losingSide) {
    const winnerSide = losingSide === "blue" ? "red" : "blue";
    overlayLabel.textContent = "MATCH OVER";
    overlayTitle.textContent = `${getSideName(winnerSide)}の勝ち`;
    overlayMessage.textContent = `${getSideName(losingSide)}がタワーを崩しました。`;
    matchStatus.textContent = `${getSideName(winnerSide)}の勝ちです。部屋を退出して再戦できます。`;
  } else {
    overlayLabel.textContent = "TOWER FALL";
    overlayTitle.textContent = "ゲームオーバー";
    overlayMessage.textContent = "台の外へ動物が3匹落ちました。";
    matchStatus.textContent = "タワーが崩れました。もう一度挑戦できます。";
  }
  startButton.textContent = "もう一度あそぶ";
  overlay.hidden = false;
  draw();
  if (gameMode === "online" && photonClient?.room?.isMasterClient) {
    publishSnapshot(true);
  }
}

function draw() {
  context.clearRect(0, 0, width, height);
  drawBackground();
  drawPlatform();
  for (const body of bodies) {
    if (!body.fallen) drawAnimal(body);
  }
  if (activeAnimal && running) drawAnimal(activeAnimal);
}

function drawBackground() {
  context.fillStyle = "#b9dce2";
  context.fillRect(0, 0, width, height);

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
  const halfWidth = body.width / 2;
  const halfHeight = body.height / 2;
  const species = animals[body.kind];
  context.save();
  context.translate(body.x, body.y);
  context.rotate(body.angle || 0);

  context.fillStyle = "rgba(37, 37, 33, 0.14)";
  context.beginPath();
  context.ellipse(3, halfHeight * 0.78, halfWidth * 0.85, halfHeight * 0.18, 0, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = body.color;
  context.strokeStyle = "#252521";
  context.lineWidth = 2;
  if (body.kind === 0) {
    context.beginPath();
    context.moveTo(-halfWidth * 0.52, -halfHeight * 0.45);
    context.lineTo(-halfWidth * 0.47, -halfHeight * 1.05);
    context.lineTo(-halfWidth * 0.08, -halfHeight * 0.55);
    context.moveTo(halfWidth * 0.08, -halfHeight * 0.55);
    context.lineTo(halfWidth * 0.47, -halfHeight * 1.05);
    context.lineTo(halfWidth * 0.52, -halfHeight * 0.45);
    context.closePath();
    context.fill();
    context.stroke();
  } else if (body.kind === 1) {
    context.beginPath();
    context.ellipse(-halfWidth * 0.3, -halfHeight * 0.78, halfWidth * 0.17, halfHeight * 0.48, -0.12, 0, Math.PI * 2);
    context.ellipse(halfWidth * 0.3, -halfHeight * 0.78, halfWidth * 0.17, halfHeight * 0.48, 0.12, 0, Math.PI * 2);
    context.fill();
    context.stroke();
    context.fillStyle = "#df9fa4";
    context.beginPath();
    context.ellipse(-halfWidth * 0.3, -halfHeight * 0.78, halfWidth * 0.07, halfHeight * 0.32, -0.12, 0, Math.PI * 2);
    context.ellipse(halfWidth * 0.3, -halfHeight * 0.78, halfWidth * 0.07, halfHeight * 0.32, 0.12, 0, Math.PI * 2);
    context.fill();
  } else if (body.kind === 2) {
    context.beginPath();
    context.ellipse(-halfWidth * 0.78, -halfHeight * 0.1, halfWidth * 0.2, halfHeight * 0.38, -0.45, 0, Math.PI * 2);
    context.ellipse(halfWidth * 0.78, -halfHeight * 0.1, halfWidth * 0.2, halfHeight * 0.38, 0.45, 0, Math.PI * 2);
    context.fill();
    context.stroke();
  } else if (body.kind === 3) {
    context.beginPath();
    context.moveTo(-halfWidth * 0.55, halfHeight * 0.06);
    context.lineTo(-halfWidth * 1.08, halfHeight * 0.48);
    context.lineTo(-halfWidth * 0.86, -halfHeight * 0.08);
    context.closePath();
    context.fill();
    context.stroke();
    context.fillStyle = "#fff4df";
    context.beginPath();
    context.arc(-halfWidth * 0.98, halfHeight * 0.22, halfWidth * 0.1, 0, Math.PI * 2);
    context.fill();
  } else {
    context.fillStyle = "#252521";
    context.beginPath();
    context.arc(-halfWidth * 0.58, -halfHeight * 0.52, halfWidth * 0.2, 0, Math.PI * 2);
    context.arc(halfWidth * 0.58, -halfHeight * 0.52, halfWidth * 0.2, 0, Math.PI * 2);
    context.fill();
  }

  context.fillStyle = body.color;
  context.beginPath();
  context.moveTo(species.shape[0][0] * halfWidth, species.shape[0][1] * halfHeight);
  for (const [x, y] of species.shape.slice(1)) {
    context.lineTo(x * halfWidth, y * halfHeight);
  }
  context.closePath();
  context.fill();
  context.stroke();

  if (body.kind === 4) {
    context.fillStyle = "#252521";
    context.beginPath();
    context.ellipse(-halfWidth * 0.3, -halfHeight * 0.02, halfWidth * 0.18, halfHeight * 0.2, -0.4, 0, Math.PI * 2);
    context.ellipse(halfWidth * 0.3, -halfHeight * 0.02, halfWidth * 0.18, halfHeight * 0.2, 0.4, 0, Math.PI * 2);
    context.fill();
  }

  context.fillStyle = body.kind === 4 ? "#fff" : "#252521";
  context.beginPath();
  context.arc(-halfWidth * 0.3, -halfHeight * 0.02, 2.5, 0, Math.PI * 2);
  context.arc(halfWidth * 0.3, -halfHeight * 0.02, 2.5, 0, Math.PI * 2);
  context.fill();
  context.beginPath();
  context.arc(0, halfHeight * 0.2, Math.min(4, halfWidth * 0.08), 0, Math.PI * 2);
  context.fill();

  context.font = `700 ${Math.max(9, halfHeight * 0.38)}px "Noto Sans JP", sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(body.icon, 0, halfHeight * 0.48);
  context.restore();
}

function getActiveRoomPlayers() {
  return (photonClient?.room?.players || [])
    .filter((player) => !player.isInactive)
    .sort((left, right) => left.number - right.number);
}

function getSideForPlayer(playerNumber) {
  if (playerNumber === onlinePlayers.blue) return "blue";
  if (playerNumber === onlinePlayers.red) return "red";
  return null;
}

function getSideName(side) {
  return side === "blue" ? "先手" : "後手";
}

function getPlayerSideName(playerNumber) {
  return getSideName(getSideForPlayer(playerNumber));
}

function getOpponentPlayerNumber(playerNumber) {
  if (playerNumber === onlinePlayers.blue) return onlinePlayers.red;
  if (playerNumber === onlinePlayers.red) return onlinePlayers.blue;
  return null;
}

function hasCurrentOnlinePlayers() {
  const players = getActiveRoomPlayers();
  return (
    players.length === 2 &&
    players.map((player) => player.number).join("-") === onlineParticipantsSignature
  );
}

function syncOnlinePreview() {
  if (
    gameMode !== "online" ||
    !running ||
    ended ||
    !turnReady ||
    !photonClient ||
    currentPlayerNumber !== photonClient.localPlayer.number ||
    pendingOnlineAction
  ) {
    if (gameMode === "online") activeAnimal = null;
    return;
  }
  if (!activeAnimal) activeAnimal = createAnimal(width / 2, 72, true);
}

function setRoomStatus(message) {
  roomStatus.textContent = message;
  if (!running) matchStatus.textContent = message;
}

function renderRoomState(message) {
  const room = photonClient?.room || null;
  roomDetails.hidden = !room;
  if (room) {
    roomCodeDisplay.textContent = room.name;
    roomPlayerCount.textContent = `参加人数: ${room.playerCount}/2`;
  }
  if (message) setRoomStatus(message);

  createRoomButton.disabled = roomOperationInProgress || Boolean(room);
  joinRoomForm.querySelector("button").disabled = roomOperationInProgress || Boolean(room);
  roomCodeInput.disabled = roomOperationInProgress || Boolean(room);
  leaveRoomButton.hidden = !room;
  leaveRoomButton.disabled = roomOperationInProgress;
  startButton.disabled = roomOperationInProgress || Boolean(room);
}

function roomErrorMessage(error) {
  if (isRealtimeError(error)) {
    if (error.code === "roomNotFound") {
      return "部屋が見つかりません。作成側が待機中か確認し、部屋コードを確かめてください。";
    }
    return `Photonエラー (${error.code}): ${error.message}`;
  }
  if (error instanceof Error) return error.message;
  return "原因を特定できないエラーが発生しました。";
}

function sendPhotonEvent(eventCode, data, options = {}) {
  try {
    if (!photonClient?.room) {
      throw new Error("Photonの対戦部屋に接続されていません。");
    }
    if (!photonClient.sendEvent(eventCode, data, { reliable: true, ...options })) {
      throw new Error("Photonにイベントを送信できませんでした。");
    }
    return true;
  } catch (error) {
    console.error(error);
    matchStatus.textContent = `通信エラー: ${roomErrorMessage(error)}`;
    return false;
  }
}

function startOnlineMatchIfReady() {
  const room = photonClient?.room;
  if (!room?.isMasterClient) return;
  const players = getActiveRoomPlayers();
  if (players.length !== 2) {
    startAttemptSignature = "";
    return;
  }

  const signature = players.map((player) => player.number).join("-");
  if (signature === onlineParticipantsSignature || signature === startAttemptSignature) return;
  startAttemptSignature = signature;
  const match = {
    matchId: Array.from(
      crypto.getRandomValues(new Uint8Array(12)),
      (value) => value.toString(16).padStart(2, "0")
    ).join(""),
    bluePlayerNumber: players[0].number,
    redPlayerNumber: players[1].number,
  };
  if (!sendPhotonEvent(EVENT_GAME_START, match)) {
    startAttemptSignature = "";
    return;
  }
  applyOnlineMatchStart(match);
}

function applyOnlineMatchStart(match) {
  const playerNumbers = getActiveRoomPlayers().map((player) => player.number);
  if (
    typeof match?.matchId !== "string" ||
    match.matchId.length === 0 ||
    !Number.isInteger(match.bluePlayerNumber) ||
    !Number.isInteger(match.redPlayerNumber) ||
    match.bluePlayerNumber === match.redPlayerNumber ||
    !playerNumbers.includes(match.bluePlayerNumber) ||
    !playerNumbers.includes(match.redPlayerNumber) ||
    !playerNumbers.includes(photonClient?.localPlayer?.number)
  ) {
    return;
  }

  gameMode = "online";
  onlinePlayers = {
    blue: match.bluePlayerNumber,
    red: match.redPlayerNumber,
  };
  onlineSide = getSideForPlayer(photonClient.localPlayer.number);
  onlineMatchId = match.matchId;
  onlineParticipantsSignature = playerNumbers.join("-");
  startAttemptSignature = onlineParticipantsSignature;
  currentPlayerNumber = match.bluePlayerNumber;
  turnReady = true;
  turnDelay = 0;
  lastDropPlayerNumber = null;
  pendingOnlineAction = false;
  resetPhysicsWorld();
  bodies = [];
  activeAnimal = null;
  score = 0;
  animalIndex = 0;
  fallenCount = 0;
  ended = false;
  running = true;
  scoreElement.textContent = "0";
  overlay.hidden = true;
  matchStatus.textContent = `オンライン対戦を開始しました。あなたは${getSideName(onlineSide)}です。`;
  startAnimationLoop();
}

function handleOnlineMatchStart({ senderNumber, data }) {
  if (senderNumber !== photonClient?.room?.masterClientNumber) return;
  applyOnlineMatchStart(data);
}

function handleDropRequest({ senderNumber, data }) {
  if (photonClient?.room?.isMasterClient) {
    acceptDropRequest(senderNumber, data);
  }
}

function isValidBody(body) {
  return (
    body &&
    Number.isInteger(body.kind) &&
    body.kind >= 0 &&
    body.kind < animals.length &&
    ["x", "y", "width", "height", "angle", "vx", "vy", "angularVelocity"].every((key) =>
      Number.isFinite(body[key])
    ) &&
    body.width >= 20 &&
    body.width <= 100 &&
    body.height >= 20 &&
    body.height <= 100 &&
    typeof body.fallen === "boolean" &&
    typeof body.sleeping === "boolean"
  );
}

function createAnimalFromSnapshot(state) {
  const species = animals[state.kind];
  const animal = {
    x: state.x,
    y: state.y,
    width: state.width,
    height: state.height,
    angle: state.angle,
    vx: state.vx,
    vy: state.vy,
    angularVelocity: state.angularVelocity,
    kind: state.kind,
    icon: species.icon,
    color: species.color,
    fallen: state.fallen,
    grounded: state.sleeping,
    physics: null,
  };
  animal.physics = createPhysicsBody(animal);
  Body.setAngle(animal.physics, state.angle);
  Body.setVelocity(animal.physics, { x: state.vx, y: state.vy });
  Body.setAngularVelocity(animal.physics, state.angularVelocity);
  Sleeping.set(animal.physics, state.sleeping);
  if (!animal.fallen) Composite.add(engine.world, animal.physics);
  return animal;
}

function applyBodySnapshots(states) {
  const needsRebuild =
    states.length !== bodies.length ||
    states.some(
      (state, index) =>
        !bodies[index] ||
        bodies[index].kind !== state.kind ||
        bodies[index].width !== state.width ||
        bodies[index].height !== state.height
    );

  if (needsRebuild) {
    resetPhysicsWorld();
    bodies = states.map(createAnimalFromSnapshot);
    return;
  }

  for (let index = 0; index < states.length; index += 1) {
    const state = states[index];
    const animal = bodies[index];
    if (animal.fallen !== state.fallen) {
      if (state.fallen) {
        Composite.remove(engine.world, animal.physics);
      } else {
        Composite.add(engine.world, animal.physics);
      }
    }
    Body.setPosition(animal.physics, { x: state.x, y: state.y });
    Body.setAngle(animal.physics, state.angle);
    Body.setVelocity(animal.physics, { x: state.vx, y: state.vy });
    Body.setAngularVelocity(animal.physics, state.angularVelocity);
    Sleeping.set(animal.physics, state.sleeping);
    animal.x = state.x;
    animal.y = state.y;
    animal.angle = state.angle;
    animal.vx = state.vx;
    animal.vy = state.vy;
    animal.angularVelocity = state.angularVelocity;
    animal.fallen = state.fallen;
    animal.grounded = state.sleeping;
  }
}

function applyOnlineState({ senderNumber, data }) {
  if (
    senderNumber !== photonClient?.room?.masterClientNumber ||
    !onlineMatchId ||
    data?.matchId !== onlineMatchId ||
    !Array.isArray(data.bodies) ||
    data.bodies.length > 200 ||
    !data.bodies.every(isValidBody) ||
    !Number.isFinite(data.score) ||
    !Number.isInteger(data.turn) ||
    !Number.isInteger(data.currentPlayerNumber) ||
    ![onlinePlayers.blue, onlinePlayers.red].includes(data.currentPlayerNumber) ||
    typeof data.turnReady !== "boolean" ||
    typeof data.ended !== "boolean" ||
    !Number.isInteger(data.fallenCount)
  ) {
    return;
  }

  applyBodySnapshots(data.bodies);
  score = data.score;
  animalIndex = data.turn;
  currentPlayerNumber = data.currentPlayerNumber;
  turnReady = data.turnReady;
  fallenCount = data.fallenCount;
  pendingOnlineAction = false;
  scoreElement.textContent = String(score);
  if (data.ended && !ended) {
    ended = true;
    running = false;
    activeAnimal = null;
    const losingSide = getSideForPlayer(data.losingPlayerNumber);
    const winnerSide = losingSide === "blue" ? "red" : "blue";
    overlayLabel.textContent = "MATCH OVER";
    overlayTitle.textContent = `${getSideName(winnerSide)}の勝ち`;
    overlayMessage.textContent = `${getSideName(losingSide)}がタワーを崩しました。`;
    startButton.textContent = "もう一度あそぶ";
    overlay.hidden = false;
    matchStatus.textContent = `${getSideName(winnerSide)}の勝ちです。部屋を退出して再戦できます。`;
  } else if (turnReady) {
    matchStatus.textContent = `第${animalIndex + 1}手。${getPlayerSideName(currentPlayerNumber)}の番です。`;
  }
  syncOnlinePreview();
  draw();
}

function publishSnapshot(force = false) {
  if (!photonClient?.room?.isMasterClient || !onlineMatchId) return;
  const snapshot = {
    matchId: onlineMatchId,
    bodies: bodies.map((animal) => ({
      kind: animal.kind,
      x: animal.physics.position.x,
      y: animal.physics.position.y,
      width: animal.width,
      height: animal.height,
      angle: animal.physics.angle,
      vx: animal.physics.velocity.x,
      vy: animal.physics.velocity.y,
      angularVelocity: animal.physics.angularVelocity,
      fallen: animal.fallen,
      sleeping: animal.physics.isSleeping,
    })),
    score,
    turn: animalIndex,
    currentPlayerNumber,
    turnReady,
    fallenCount,
    ended,
    losingPlayerNumber: ended ? lastDropPlayerNumber : null,
  };
  if (sendPhotonEvent(EVENT_STATE, snapshot)) {
    lastSnapshotAt = performance.now();
  }
  if (force) lastSnapshotAt = performance.now();
}

async function getConnectedPhotonClient() {
  if (!PHOTON_APP_ID) {
    throw new Error("Photon App IDが未設定です。.env.localにVITE_PHOTON_APP_IDを設定してください。");
  }

  if (!photonClient) {
    photonClient = await createRealtimeClient({
      appId: PHOTON_APP_ID,
      appVersion: PHOTON_APP_VERSION,
      regionSelection: "select",
    });
    photonClient.on("playerJoined", ({ player }) => {
      if (player.number === photonClient.localPlayer.number) return;
      renderRoomState("対戦相手が参加しました。対局を準備しています。");
      startOnlineMatchIfReady();
    });
    photonClient.on("playerLeft", ({ playerNumber, isInactive }) => {
      if (playerNumber === photonClient.localPlayer.number) return;
      const message = isInactive
        ? "対戦相手の接続が切れました。再接続を待っています。"
        : "対戦相手が部屋を退出しました。対局を終了します。";
      if (onlineMatchId) {
        running = false;
        pendingOnlineAction = false;
        activeAnimal = null;
      }
      setRoomStatus(message);
      renderRoomState();
    });
    photonClient.on("roomJoined", () => {
      renderRoomState("部屋に参加しました。対戦相手の参加を待っています。");
      startOnlineMatchIfReady();
    });
    photonClient.on("roomLeft", () => {
      resetOnlineMatch();
      overlay.hidden = false;
      startButton.textContent = "ひとりで遊ぶ";
      renderRoomState("部屋を退出しました。");
    });
    photonClient.on("masterClientChanged", () => {
      startAttemptSignature = "";
      startOnlineMatchIfReady();
      if (photonClient.room?.isMasterClient) publishSnapshot(true);
    });
    photonClient.on("disconnected", () => {
      if (!onlineMatchId) return;
      running = false;
      pendingOnlineAction = false;
      matchStatus.textContent = "Photonとの接続が切れました。対局を一時停止しています。";
    });
    photonClient.onEvent(EVENT_GAME_START, handleOnlineMatchStart);
    photonClient.onEvent(EVENT_DROP_REQUEST, handleDropRequest);
    photonClient.onEvent(EVENT_STATE, applyOnlineState);
  }

  if (!photonClient.isConnected) {
    const regionsPromise = photonClient.availableRegions();
    const connectionResultPromise = photonClient.connect().then(
      () => ({ success: true }),
      (error) => ({ success: false, error })
    );
    try {
      const regions = await regionsPromise;
      if (!regions.some(({ code }) => code.toLowerCase() === PHOTON_REGION)) {
        throw new Error("Photon Dashboardで東京リージョン（jp）を有効にしてください。");
      }
      await photonClient.selectRegion(PHOTON_REGION);
      const connectionResult = await connectionResultPromise;
      if (!connectionResult.success) throw connectionResult.error;
    } catch (error) {
      photonClient.dispose();
      photonClient = undefined;
      throw error;
    }
  }
  return photonClient;
}

function createRoomCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (value) =>
    ROOM_CODE_ALPHABET[value & 31]
  ).join("");
}

async function runRoomOperation(operation) {
  if (roomOperationInProgress) return;
  roomOperationInProgress = true;
  renderRoomState("Photonに接続しています。");
  try {
    await operation();
  } catch (error) {
    console.error(error);
    renderRoomState(roomErrorMessage(error));
  } finally {
    roomOperationInProgress = false;
    renderRoomState();
  }
}

async function createPhotonRoom() {
  await runRoomOperation(async () => {
    const client = await getConnectedPhotonClient();
    const roomCode = createRoomCode();
    await client.createRoom(roomCode, { maxPlayers: 2, isVisible: false });
    roomCodeInput.value = roomCode;
    renderRoomState("部屋を作成しました。コードを共有して、対戦相手を待ってください。");
  });
}

async function joinPhotonRoom(event) {
  event.preventDefault();
  const roomCode = roomCodeInput.value.trim().replace(/[\s-]/g, "").toUpperCase();
  if (!/^[A-Z0-9]{6,12}$/.test(roomCode)) {
    renderRoomState("部屋コードは半角英数字6〜12文字で入力してください。");
    roomCodeInput.focus();
    return;
  }
  await runRoomOperation(async () => {
    const client = await getConnectedPhotonClient();
    await client.joinRoom(roomCode);
    renderRoomState("部屋に参加しました。対局の準備をしています。");
  });
}

async function leavePhotonRoom() {
  await runRoomOperation(async () => {
    if (!photonClient?.room) return;
    await photonClient.leaveRoom();
    resetOnlineMatch();
    overlay.hidden = false;
    startButton.textContent = "ひとりで遊ぶ";
    renderRoomState("部屋を退出しました。");
  });
}

async function copyRoomCode() {
  try {
    await navigator.clipboard.writeText(roomCodeDisplay.textContent);
    renderRoomState("部屋コードをコピーしました。");
  } catch (error) {
    console.error(error);
    renderRoomState("コピーできませんでした。表示中のコードを手動で共有してください。");
  }
}

function handlePointer(event) {
  if (!canControlActiveAnimal()) return;
  const rect = canvas.getBoundingClientRect();
  const canvasX = ((event.clientX - rect.left) / rect.width) * width;
  activeAnimal.x = Math.max(
    activeAnimal.width / 2,
    Math.min(width - activeAnimal.width / 2, canvasX)
  );
  dropAnimal();
}

window.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft") {
    leftPressed = true;
    if (gameMode === "online") moveActiveAnimal(-10);
  }
  if (event.key === "ArrowRight") {
    rightPressed = true;
    if (gameMode === "online") moveActiveAnimal(10);
  }
  if (event.code === "Space") {
    event.preventDefault();
    dropAnimal();
  }
  if (event.key === "Enter" && !running && !photonClient?.room) {
    startLocalGame();
  }
});

window.addEventListener("keyup", (event) => {
  if (event.key === "ArrowLeft") leftPressed = false;
  if (event.key === "ArrowRight") rightPressed = false;
});

canvas.addEventListener("pointerdown", handlePointer);
startButton.addEventListener("click", startLocalGame);
createRoomButton.addEventListener("click", createPhotonRoom);
joinRoomForm.addEventListener("submit", joinPhotonRoom);
copyRoomCodeButton.addEventListener("click", copyRoomCode);
leaveRoomButton.addEventListener("click", leavePhotonRoom);

function initializeRoomControls() {
  roomDetails.hidden = true;
  leaveRoomButton.hidden = true;
  renderRoomState("まだPhotonに接続していません。");
}

initializeRoomControls();
draw();
