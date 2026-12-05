import { createRealtimeClient, isRealtimeError } from "@photonengine/realtime-core";

const boardBody = document.querySelector("#board-body");
const boardHead = document.querySelector(".game-board thead tr");
const blueReserve = document.querySelector("#blue-reserve");
const redReserve = document.querySelector("#red-reserve");
const turnIndicator = document.querySelector("#turn-indicator");
const gameMessage = document.querySelector("#game-message");
const selectionHelp = document.querySelector("#selection-help");
const startOverlay = document.querySelector("#start-overlay");
const startButton = document.querySelector("#start-button");
const restartButton = document.querySelector("#restart-button");
const createRoomButton = document.querySelector("#create-room-button");
const joinRoomForm = document.querySelector("#join-room-form");
const roomCodeInput = document.querySelector("#room-code-input");
const roomStatus = document.querySelector("#room-status");
const roomDetails = document.querySelector("#room-details");
const roomCodeDisplay = document.querySelector("#room-code-display");
const roomPlayerCount = document.querySelector("#room-player-count");
const copyRoomCodeButton = document.querySelector("#copy-room-code-button");
const leaveRoomButton = document.querySelector("#leave-room-button");

const SIZE = 9;
const PHOTON_APP_ID = import.meta.env.VITE_PHOTON_APP_ID?.trim() || "";
const PHOTON_APP_VERSION = "1.0";
const PHOTON_REGION = "jp";
const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const EVENT_GAME_START = 1;
const EVENT_ACTION_REQUEST = 2;
const EVENT_ACTION_COMMITTED = 3;
const FILES = "ABCDEFGHI";
const SIDES = {
  blue: { name: "蒼方", reserve: blueReserve, homeRows: [7, 8] },
  red: { name: "朱方", reserve: redReserve, homeRows: [0, 1] },
};
const DIRECTIONS = {
  core: [
    [-1, -1], [-1, 0], [-1, 1],
    [0, -1], [0, 1],
    [1, -1], [1, 0], [1, 1],
  ],
  runner: [[-1, 0], [0, -1], [0, 1], [1, 0]],
};
const cellButtons = [];
const reserveButtons = new Map();
let game;
let photonClient;
let roomOperationInProgress = false;
let onlineMatchId = null;
let onlineSide = null;
let onlinePlayers = { blue: null, red: null };
let onlineParticipantsSignature = "";
let startAttemptSignature = "";
let pendingOnlineAction = false;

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

function hasCurrentOnlinePlayers() {
  const players = getActiveRoomPlayers();
  return (
    players.length === 2 &&
    players.map((player) => player.number).join("-") ===
      onlineParticipantsSignature
  );
}

function renderRoomState(statusMessage) {
  const room = photonClient?.room || null;
  roomDetails.hidden = !room;

  if (room) {
    roomCodeDisplay.textContent = room.name;
    roomPlayerCount.textContent = `参加人数: ${room.playerCount}/2`;
  }
  if (statusMessage) {
    roomStatus.textContent = statusMessage;
  }

  createRoomButton.disabled = roomOperationInProgress || Boolean(room);
  joinRoomForm.querySelector("button").disabled =
    roomOperationInProgress || Boolean(room);
  roomCodeInput.disabled = roomOperationInProgress || Boolean(room);
  leaveRoomButton.hidden = !room;
  leaveRoomButton.disabled = roomOperationInProgress;
  restartButton.disabled = roomOperationInProgress || Boolean(room);
  startButton.disabled = roomOperationInProgress || Boolean(room);
}

function roomErrorMessage(error) {
  if (isRealtimeError(error)) {
    if (error.code === "roomNotFound") {
      return "部屋が見つかりません。作成側が部屋で待機中か確認し、最新の8文字コードを入力してください。";
    }
    return `Photonエラー (${error.code}): ${error.message}`;
  }
  if (error instanceof Error) {
    return error.message;
  }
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
    game.message = `通信エラー: ${roomErrorMessage(error)}`;
    render();
    return false;
  }
}

function startOnlineMatchIfReady() {
  const room = photonClient?.room;
  if (!room || !room.isMasterClient) return;

  const players = getActiveRoomPlayers();
  if (players.length !== 2) {
    startAttemptSignature = "";
    return;
  }

  const signature = players.map((player) => player.number).join("-");
  if (
    signature === onlineParticipantsSignature ||
    signature === startAttemptSignature
  ) {
    return;
  }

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
  const room = photonClient?.room;
  const players = getActiveRoomPlayers();
  const playerNumbers = players.map((player) => player.number);
  if (
    !room ||
    typeof match?.matchId !== "string" ||
    match.matchId.length === 0 ||
    !Number.isInteger(match.bluePlayerNumber) ||
    !Number.isInteger(match.redPlayerNumber) ||
    match.bluePlayerNumber === match.redPlayerNumber ||
    !playerNumbers.includes(match.bluePlayerNumber) ||
    !playerNumbers.includes(match.redPlayerNumber) ||
    !playerNumbers.includes(photonClient.localPlayer.number)
  ) {
    return;
  }

  onlinePlayers = {
    blue: match.bluePlayerNumber,
    red: match.redPlayerNumber,
  };
  onlineSide = getSideForPlayer(photonClient.localPlayer.number);
  onlineMatchId = match.matchId;
  onlineParticipantsSignature = playerNumbers.join("-");
  startAttemptSignature = onlineParticipantsSignature;
  pendingOnlineAction = false;
  game = createGame();
  game.started = true;
  game.message = `オンライン対局を開始しました。あなたは${SIDES[onlineSide].name}です。`;
  buildReserves();
  startOverlay.hidden = true;
  render();
}

function handleOnlineMatchStart({ senderNumber, data }) {
  if (senderNumber !== photonClient?.room?.masterClientNumber) return;
  applyOnlineMatchStart(data);
}

function handleActionRequest({ senderNumber, data }) {
  if (
    !photonClient?.room?.isMasterClient ||
    !onlineMatchId ||
    !hasCurrentOnlinePlayers()
  ) {
    return;
  }
  if (
    data?.matchId !== onlineMatchId ||
    data.turn !== game.turn ||
    getSideForPlayer(senderNumber) !== game.currentSide
  ) {
    return;
  }
  acceptOnlineAction(data.action, senderNumber);
}

function handleCommittedAction({ senderNumber, data }) {
  if (senderNumber !== photonClient?.room?.masterClientNumber) return;
  if (
    !onlineMatchId ||
    !hasCurrentOnlinePlayers() ||
    data?.matchId !== onlineMatchId ||
    data.turn !== game.turn ||
    data.side !== game.currentSide ||
    getSideForPlayer(data.playerNumber) !== data.side ||
    !isLegalGameAction(data.action, data.side)
  ) {
    return;
  }

  pendingOnlineAction = false;
  applyGameAction(data.action, data.side);
}

async function getConnectedPhotonClient() {
  if (!PHOTON_APP_ID) {
    throw new Error(
      "Photon App IDが未設定です。.env.localにVITE_PHOTON_APP_IDを設定してください。"
    );
  }

  if (!photonClient) {
    photonClient = await createRealtimeClient({
      appId: PHOTON_APP_ID,
      appVersion: PHOTON_APP_VERSION,
      regionSelection: "select",
    });
    photonClient.on("playerJoined", ({ player }) => {
      if (player.number === photonClient.localPlayer.number) return;
      renderRoomState("対戦相手が参加しました。オンライン対局を準備しています。");
      startOnlineMatchIfReady();
    });
    photonClient.on("playerLeft", ({ playerNumber, isInactive }) => {
      if (playerNumber === photonClient.localPlayer.number) return;
      const message = isInactive
        ? "対戦相手の接続が一時的に切れました。復帰を待っています。"
        : "対戦相手が部屋を退出しました。再入室まで対局を一時停止します。";
      if (onlineMatchId) {
        pendingOnlineAction = false;
        game.message = message;
        render();
      }
      renderRoomState(message);
      startAttemptSignature = "";
    });
    photonClient.on("roomJoined", () => {
      renderRoomState("対戦相手の参加を待っています。2人が揃うと対局を開始します。");
      startOnlineMatchIfReady();
    });
    photonClient.on("roomLeft", () => {
      resetOnlineMatch();
      renderRoomState("部屋を退出しました。ローカル対局を開始できます。");
    });
    photonClient.on("masterClientChanged", () => {
      startAttemptSignature = "";
      startOnlineMatchIfReady();
    });
    photonClient.on("disconnected", () => {
      if (!onlineMatchId) return;
      pendingOnlineAction = false;
      game.message = "Photonとの接続が切れました。通信が復旧するまで操作できません。";
      render();
    });
    photonClient.onEvent(EVENT_GAME_START, handleOnlineMatchStart);
    photonClient.onEvent(EVENT_ACTION_REQUEST, handleActionRequest);
    photonClient.onEvent(EVENT_ACTION_COMMITTED, handleCommittedAction);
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
        throw new Error(
          "Photon DashboardのRealtimeアプリで東京リージョン（jp）が有効になっていません。"
        );
      }

      await photonClient.selectRegion(PHOTON_REGION);
      const connectionResult = await connectionResultPromise;
      if (!connectionResult.success) {
        throw connectionResult.error;
      }
    } catch (error) {
      photonClient.dispose();
      photonClient = undefined;
      throw error;
    }
  }
  return photonClient;
}

function createRoomCode() {
  const randomValues = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(
    randomValues,
    (value) => ROOM_CODE_ALPHABET[value & 31]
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
    renderRoomState("東京リージョンに部屋を作成しました。コードを共有して、対戦相手の参加を待ってください。");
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
    renderRoomState("部屋を退出しました。ローカル対局を開始できます。");
  });
}

async function copyRoomCode() {
  try {
    await navigator.clipboard.writeText(roomCodeDisplay.textContent);
    renderRoomState("部屋コードをコピーしました。");
  } catch (error) {
    console.error(error);
    renderRoomState("コピーできませんでした。表示中の部屋コードを手動で共有してください。");
  }
}

function createPiece(side, type, index) {
  return {
    id: `${side}-${type}-${index}`,
    side,
    type,
  };
}

function createGame() {
  const reserves = { blue: [], red: [] };
  for (const side of Object.keys(SIDES)) {
    reserves[side].push(createPiece(side, "core", 0));
    for (let index = 0; index < 8; index += 1) {
      reserves[side].push(createPiece(side, "runner", index));
    }
  }
  return {
    board: Array.from({ length: SIZE }, () =>
      Array.from({ length: SIZE }, () => [])
    ),
    reserves,
    currentSide: "blue",
    turn: 1,
    started: false,
    finished: false,
    selected: null,
    legalTargets: new Set(),
    message: "2人で交互に操作します。蒼方から始めます。",
  };
}

function buildBoard() {
  const corner = boardHead.querySelector(".corner-cell");
  boardHead.replaceChildren(corner);
  for (let column = 0; column < SIZE; column += 1) {
    const heading = document.createElement("th");
    heading.scope = "col";
    heading.textContent = FILES[column];
    boardHead.append(heading);
  }

  for (let row = 0; row < SIZE; row += 1) {
    const tableRow = document.createElement("tr");
    const rowHeading = document.createElement("th");
    rowHeading.scope = "row";
    rowHeading.textContent = String(row + 1);
    tableRow.append(rowHeading);
    cellButtons[row] = [];

    for (let column = 0; column < SIZE; column += 1) {
      const cell = document.createElement("td");
      const button = document.createElement("button");
      button.type = "button";
      button.className = `board-cell ${(row + column) % 2 === 0 ? "light" : "dark"}`;
      button.dataset.row = String(row);
      button.dataset.column = String(column);
      button.addEventListener("click", () => handleCellClick(row, column));
      cell.append(button);
      tableRow.append(cell);
      cellButtons[row][column] = button;
    }
    boardBody.append(tableRow);
  }
}

function buildReserves() {
  for (const side of Object.keys(SIDES)) {
    const container = SIDES[side].reserve;
    container.replaceChildren();
    for (const piece of game.reserves[side]) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `reserve-piece ${side}`;
      button.textContent = pieceSymbol(piece);
      button.dataset.pieceId = piece.id;
      button.setAttribute("aria-label", `${SIDES[side].name}の${pieceName(piece)}を配置`);
      button.addEventListener("click", () => handleReserveClick(piece.id));
      container.append(button);
      reserveButtons.set(piece.id, button);
    }
  }
}

function pieceSymbol(piece) {
  return piece.type === "core" ? "核" : "機";
}

function pieceName(piece) {
  return piece.type === "core" ? "中核駒" : "機動駒";
}

function coordinate(row, column) {
  return `${FILES[column]}${row + 1}`;
}

function cellKey(row, column) {
  return `${row},${column}`;
}

function isInside(row, column) {
  return row >= 0 && row < SIZE && column >= 0 && column < SIZE;
}

function getTopPiece(row, column) {
  const stack = game.board[row][column];
  return stack[stack.length - 1] || null;
}

function canLand(stack, side) {
  if (stack.length === 0) return true;
  const top = stack[stack.length - 1];
  if (top.side !== side) return true;
  return stack.length < 3;
}

function getMoveTargets(row, column) {
  return getMoveTargetsForSide(row, column, game.currentSide);
}

function getDeploymentTargets(piece) {
  return SIDES[piece.side].homeRows.flatMap((row) =>
    Array.from({ length: SIZE }, (_, column) => [row, column])
      .filter(([targetRow, targetColumn]) =>
        game.board[targetRow][targetColumn].length === 0
      )
  );
}

function getLegalActions(side) {
  const actions = [];
  if (game.reserves[side].length > 0) {
    for (const row of SIDES[side].homeRows) {
      for (let column = 0; column < SIZE; column += 1) {
        if (game.board[row][column].length === 0) {
          actions.push({ kind: "deploy", row, column });
        }
      }
    }
  }

  for (let row = 0; row < SIZE; row += 1) {
    for (let column = 0; column < SIZE; column += 1) {
      const top = getTopPiece(row, column);
      if (!top || top.side !== side) continue;
      for (const [targetRow, targetColumn] of getMoveTargetsForSide(row, column, side)) {
        actions.push({ kind: "move", row, column, targetRow, targetColumn });
      }
    }
  }
  return actions;
}

function getMoveTargetsForSide(row, column, side) {
  const stack = game.board[row][column];
  const movingPiece = stack[stack.length - 1];
  if (!movingPiece || movingPiece.side !== side) return [];
  const targets = [];
  for (const [rowStep, columnStep] of DIRECTIONS[movingPiece.type]) {
    for (let distance = 1; distance <= stack.length; distance += 1) {
      const targetRow = row + rowStep * distance;
      const targetColumn = column + columnStep * distance;
      if (!isInside(targetRow, targetColumn)) break;
      const targetStack = game.board[targetRow][targetColumn];
      if (canLand(targetStack, side)) targets.push([targetRow, targetColumn]);
      if (targetStack.length > 0) break;
    }
  }
  return targets;
}

function canInteract() {
  if (!game.started || game.finished || pendingOnlineAction) return false;
  if (!onlineMatchId) return true;
  return Boolean(
    photonClient?.isConnected &&
      photonClient.room &&
      onlineSide === game.currentSide &&
    hasCurrentOnlinePlayers()
  );
}

function isLegalGameAction(action, side) {
  if (
    !game.started ||
    game.finished ||
    game.currentSide !== side ||
    !action ||
    typeof action !== "object" ||
    Array.isArray(action)
  ) {
    return false;
  }

  if (action.kind === "deploy") {
    if (
      typeof action.pieceId !== "string" ||
      !Number.isInteger(action.row) ||
      !Number.isInteger(action.column) ||
      !isInside(action.row, action.column) ||
      !SIDES[side].homeRows.includes(action.row) ||
      game.board[action.row][action.column].length !== 0
    ) {
      return false;
    }
    return game.reserves[side].some((piece) => piece.id === action.pieceId);
  }

  if (action.kind === "move") {
    if (
      !Number.isInteger(action.fromRow) ||
      !Number.isInteger(action.fromColumn) ||
      !Number.isInteger(action.toRow) ||
      !Number.isInteger(action.toColumn) ||
      !isInside(action.fromRow, action.fromColumn) ||
      !isInside(action.toRow, action.toColumn)
    ) {
      return false;
    }
    return getMoveTargetsForSide(action.fromRow, action.fromColumn, side).some(
      ([row, column]) => row === action.toRow && column === action.toColumn
    );
  }

  return false;
}

function acceptOnlineAction(action, playerNumber) {
  const room = photonClient?.room;
  const side = getSideForPlayer(playerNumber);
  if (
    !room?.isMasterClient ||
    !onlineMatchId ||
    !hasCurrentOnlinePlayers() ||
    side !== game.currentSide ||
    !isLegalGameAction(action, side)
  ) {
    return false;
  }

  const commit = {
    matchId: onlineMatchId,
    turn: game.turn,
    side,
    playerNumber,
    action,
  };
  if (!sendPhotonEvent(EVENT_ACTION_COMMITTED, commit)) return false;
  return applyGameAction(action, side);
}

function requestGameAction(action) {
  if (!canInteract() || !isLegalGameAction(action, game.currentSide)) return;
  if (!onlineMatchId) {
    applyGameAction(action, game.currentSide);
    return;
  }

  if (photonClient.room.isMasterClient) {
    acceptOnlineAction(action, photonClient.localPlayer.number);
    return;
  }

  if (
    sendPhotonEvent(
      EVENT_ACTION_REQUEST,
      { matchId: onlineMatchId, turn: game.turn, action },
      { receivers: "masterClient" }
    )
  ) {
    pendingOnlineAction = true;
    game.message = "着手を送信しました。相手の画面への反映を待っています。";
    render();
  }
}

function handleReserveClick(pieceId) {
  if (!canInteract()) return;
  const piece = game.reserves[game.currentSide].find((item) => item.id === pieceId);
  if (!piece) return;

  if (game.selected?.kind === "reserve" && game.selected.pieceId === pieceId) {
    clearSelection();
    game.message = "駒の選択を解除しました。";
  } else {
    game.selected = { kind: "reserve", pieceId };
    game.legalTargets = new Set(
      getDeploymentTargets(piece).map(([row, column]) => cellKey(row, column))
    );
    game.message = `${pieceName(piece)}を配置するマスを選んでください。`;
  }
  render();
}

function handleCellClick(row, column) {
  if (!canInteract()) return;

  const key = cellKey(row, column);
  if (game.selected && game.legalTargets.has(key)) {
    if (game.selected.kind === "reserve") {
      deployPiece(game.selected.pieceId, row, column);
    } else {
      movePiece(game.selected.row, game.selected.column, row, column);
    }
    return;
  }

  const top = getTopPiece(row, column);
  if (top && top.side === game.currentSide) {
    game.selected = { kind: "board", row, column };
    game.legalTargets = new Set(
      getMoveTargets(row, column).map(([targetRow, targetColumn]) =>
        cellKey(targetRow, targetColumn)
      )
    );
    game.message = `${coordinate(row, column)}の${pieceName(top)}を選択中です。`;
  } else if (game.selected) {
    clearSelection();
    game.message = "そのマスには移動・配置できません。";
  }
  render();
}

function deployPiece(pieceId, row, column) {
  requestGameAction({ kind: "deploy", pieceId, row, column });
}

function movePiece(fromRow, fromColumn, toRow, toColumn) {
  requestGameAction({ kind: "move", fromRow, fromColumn, toRow, toColumn });
}

function applyGameAction(action, side) {
  if (!isLegalGameAction(action, side)) return false;
  if (action.kind === "deploy") {
    const reserves = game.reserves[side];
    const index = reserves.findIndex((piece) => piece.id === action.pieceId);
    const [piece] = reserves.splice(index, 1);
    game.board[action.row][action.column].push(piece);
    finishAction(
      `${SIDES[side].name}が${coordinate(action.row, action.column)}に${pieceName(piece)}を配置しました。`
    );
    return true;
  }

  const { fromRow, fromColumn, toRow, toColumn } = action;
  const source = game.board[fromRow][fromColumn];
  const destination = game.board[toRow][toColumn];
  const movingPiece = source[source.length - 1];

  let capturedPiece = null;
  if (destination.length > 0 && destination[destination.length - 1].side !== movingPiece.side) {
    capturedPiece = destination.pop();
  }
  source.pop();
  destination.push(movingPiece);

  if (capturedPiece?.type === "core") {
    game.selected = null;
    game.legalTargets.clear();
    game.finished = true;
    game.message = `${SIDES[side].name}が相手の核を取りました。`;
    render();
    return true;
  }

  const actionMessage = capturedPiece
    ? `${SIDES[side].name}が${coordinate(toRow, toColumn)}で${pieceName(capturedPiece)}を取りました。`
    : `${SIDES[side].name}が${coordinate(fromRow, fromColumn)}から${coordinate(toRow, toColumn)}へ移動しました。`;
  finishAction(actionMessage);
  return true;
}

function finishAction(message) {
  game.turn += 1;
  game.currentSide = game.currentSide === "blue" ? "red" : "blue";
  clearSelection();

  if (getLegalActions(game.currentSide).length === 0) {
    game.finished = true;
    game.message = `${SIDES[game.currentSide].name}は行動できません。${SIDES[game.currentSide === "blue" ? "red" : "blue"].name}の勝ちです。`;
  } else {
    game.message = `${message} 次は${SIDES[game.currentSide].name}の番です。`;
  }
  render();
}

function clearSelection() {
  game.selected = null;
  game.legalTargets.clear();
}

function resetOnlineMatch() {
  onlineMatchId = null;
  onlineSide = null;
  onlinePlayers = { blue: null, red: null };
  onlineParticipantsSignature = "";
  startAttemptSignature = "";
  pendingOnlineAction = false;
  game = createGame();
  buildReserves();
  startOverlay.hidden = false;
  render();
}

function startGame() {
  if (photonClient?.room) {
    renderRoomState("部屋を退出してからローカル対局を開始してください。");
    return;
  }
  game.started = true;
  game.message = "蒼方の番です。持ち駒を選び、自陣に配置してください。";
  startOverlay.hidden = true;
  render();
  reserveButtons.get("blue-core-0")?.focus();
}

function restartGame() {
  if (photonClient?.room) return;
  game = createGame();
  buildReserves();
  startOverlay.hidden = false;
  startButton.textContent = "ローカル対局を始める";
  render();
}

function render() {
  const currentSideName = SIDES[game.currentSide].name;
  const localSideLabel = onlineMatchId
    ? `（あなたは${SIDES[onlineSide].name}）`
    : "";
  turnIndicator.textContent = game.finished
    ? `対局終了${localSideLabel}`
    : game.started
      ? `${currentSideName}の番 ・ 手数 ${game.turn}${localSideLabel}`
      : "対局前";
  gameMessage.textContent = game.message;
  const canTakeTurn = canInteract();

  for (let row = 0; row < SIZE; row += 1) {
    for (let column = 0; column < SIZE; column += 1) {
      const button = cellButtons[row][column];
      const stack = game.board[row][column];
      const top = stack[stack.length - 1];
      const key = cellKey(row, column);
      button.replaceChildren();
      button.classList.toggle(
        "selected",
        game.selected?.kind === "board" &&
          game.selected.row === row &&
          game.selected.column === column
      );
      button.classList.toggle("legal-move", game.legalTargets.has(key));
      button.disabled = !game.started || game.finished || (onlineMatchId && !canTakeTurn);
      button.setAttribute(
        "aria-label",
        `${coordinate(row, column)}${top ? `、${SIDES[top.side].name}の${pieceName(top)}が最上段、${stack.length}段` : "、空きマス"}`
      );

      if (top) {
        const face = document.createElement("span");
        face.className = `piece-face ${top.side}${stack.length > 1 ? " top-piece" : ""}`;
        face.textContent = pieceSymbol(top);
        button.append(face);
        if (stack.length > 1) {
          const count = document.createElement("span");
          count.className = "stack-count";
          count.textContent = String(stack.length);
          button.append(count);
        }
      }
    }
  }

  for (const [pieceId, button] of reserveButtons) {
    const side = pieceId.startsWith("blue-") ? "blue" : "red";
    const available = game.reserves[side].some((piece) => piece.id === pieceId);
    button.hidden = !available;
    button.disabled =
      !game.started ||
      game.finished ||
      side !== game.currentSide ||
      (onlineMatchId && (!canTakeTurn || side !== onlineSide));
    button.classList.toggle(
      "selected",
      game.selected?.kind === "reserve" && game.selected.pieceId === pieceId
    );
  }

  if (game.finished) {
    selectionHelp.textContent = onlineMatchId
      ? "オンライン対局が終了しました。部屋を退出して新しい部屋で再戦できます。"
      : "「最初から」で新しい対局を始められます。";
  } else if (!game.started) {
    selectionHelp.textContent = "対局を始めると、蒼方から駒を配置します。";
  } else if (pendingOnlineAction) {
    selectionHelp.textContent = "着手を送信中です。相手の画面への反映を待っています。";
  } else if (onlineMatchId && !photonClient?.isConnected) {
    selectionHelp.textContent = "Photonとの接続が切れています。";
  } else if (onlineMatchId && !hasCurrentOnlinePlayers()) {
    selectionHelp.textContent = "対戦相手の再入室を待っています。";
  } else if (onlineMatchId && onlineSide !== game.currentSide) {
    selectionHelp.textContent = "相手の手番です。着手が届くまでお待ちください。";
  } else if (game.selected) {
    selectionHelp.textContent = "色のついたマスから移動先を選んでください。";
  } else {
    selectionHelp.textContent = "自分の持ち駒、または盤上の駒を選んでください。";
  }
  restartButton.textContent = onlineMatchId
    ? game.finished
      ? "オンライン対局終了"
      : "オンライン対局中"
    : game.finished
      ? "もう一局"
      : "最初から";
}

function moveBoardFocus(event) {
  const button = event.target.closest(".board-cell");
  if (!button) return;
  const row = Number(button.dataset.row);
  const column = Number(button.dataset.column);
  const offsets = {
    ArrowUp: [-1, 0],
    ArrowDown: [1, 0],
    ArrowLeft: [0, -1],
    ArrowRight: [0, 1],
  };
  const offset = offsets[event.key];
  if (!offset) {
    if (event.key === "Escape" && game.selected) {
      clearSelection();
      game.message = "駒の選択を解除しました。";
      render();
    }
    return;
  }

  event.preventDefault();
  const nextRow = row + offset[0];
  const nextColumn = column + offset[1];
  if (isInside(nextRow, nextColumn)) {
    cellButtons[nextRow][nextColumn].focus();
  }
}

buildBoard();
game = createGame();
buildReserves();
render();

boardBody.addEventListener("keydown", moveBoardFocus);
startButton.addEventListener("click", startGame);
restartButton.addEventListener("click", restartGame);
createRoomButton.addEventListener("click", createPhotonRoom);
joinRoomForm.addEventListener("submit", joinPhotonRoom);
leaveRoomButton.addEventListener("click", leavePhotonRoom);
copyRoomCodeButton.addEventListener("click", copyRoomCode);
window.addEventListener("pagehide", () => {
  photonClient?.dispose();
});
