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

const SIZE = 9;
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

function handleReserveClick(pieceId) {
  if (!game.started || game.finished) return;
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
  if (!game.started || game.finished) return;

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
  const reserves = game.reserves[game.currentSide];
  const index = reserves.findIndex((piece) => piece.id === pieceId);
  if (index < 0 || game.board[row][column].length > 0) return;
  const [piece] = reserves.splice(index, 1);
  game.board[row][column].push(piece);
  finishAction(`${SIDES[piece.side].name}が${coordinate(row, column)}に${pieceName(piece)}を配置しました。`);
}

function movePiece(fromRow, fromColumn, toRow, toColumn) {
  const source = game.board[fromRow][fromColumn];
  const destination = game.board[toRow][toColumn];
  const movingPiece = source[source.length - 1];
  if (!movingPiece || movingPiece.side !== game.currentSide) return;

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
    game.message = `${SIDES[movingPiece.side].name}が相手の核を取りました。`;
    render();
    return;
  }

  const actionMessage = capturedPiece
    ? `${SIDES[movingPiece.side].name}が${coordinate(toRow, toColumn)}で${pieceName(capturedPiece)}を取りました。`
    : `${SIDES[movingPiece.side].name}が${coordinate(fromRow, fromColumn)}から${coordinate(toRow, toColumn)}へ移動しました。`;
  finishAction(actionMessage);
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

function startGame() {
  game.started = true;
  game.message = "蒼方の番です。持ち駒を選び、自陣に配置してください。";
  startOverlay.hidden = true;
  render();
  reserveButtons.get("blue-core-0")?.focus();
}

function restartGame() {
  game = createGame();
  buildReserves();
  startOverlay.hidden = false;
  startButton.textContent = "対局を始める";
  render();
}

function render() {
  turnIndicator.textContent = game.finished
    ? "対局終了"
    : game.started
      ? `${SIDES[game.currentSide].name}の番 ・ 手数 ${game.turn}`
      : "対局前";
  gameMessage.textContent = game.message;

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
      button.disabled = !game.started || game.finished;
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
    button.disabled = !game.started || game.finished || side !== game.currentSide;
    button.classList.toggle(
      "selected",
      game.selected?.kind === "reserve" && game.selected.pieceId === pieceId
    );
  }

  selectionHelp.textContent = game.finished
    ? "「最初から」で新しい対局を始められます。"
    : !game.started
      ? "対局を始めると、蒼方から駒を配置します。"
      : game.selected
        ? "色のついたマスから移動先を選んでください。"
        : "自分の持ち駒、または盤上の駒を選んでください。";
  restartButton.textContent = game.finished ? "もう一局" : "最初から";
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
