// src/gameLogic.js
import { isValidPieceMove } from './movementRules.js';

const EMPTY_BOARD = Array(8).fill(null).map(() => Array(8).fill(null));

const createHoleCell = () => ({
  type: 'hole',
  symbol: '',
  color: 'hole',
  hp: 1,
  maxHp: 1,
  attack: 0,
});

export function createInitialBoard() {
  const board = Array(8).fill(null).map(() => Array(8).fill(null));

  const backRank = ['rook', 'knight', 'bishop', 'king', 'queen', 'bishop', 'knight', 'rook'];

  const baseStats = {
    pawn:    { hp: 5,  maxHp: 5,  attack: 3 },
    checker: { hp: 10, maxHp: 10, attack: 8 },
    knight:  { hp: 15, maxHp: 15, attack: 15 },
    bishop:  { hp: 10, maxHp: 10, attack: 15 },
    rook:    { hp: 20, maxHp: 20, attack: 5 },
    queen:   { hp: 15, maxHp: 15, attack: 20 },
    king:    { hp: 50, maxHp: 50, attack: 20 },
  };

  const pieceSymbols = {
    white: { pawn: '♙', checker: '⛀', knight: '♘', bishop: '♗', rook: '♖', queen: '♕', king: '♔' },
    black: { pawn: '♟', checker: '⛂', knight: '♞', bishop: '♝', rook: '♜', queen: '♛', king: '♚' },
  };

  const setupPiece = (row, col, type, color) => {
    board[row][col] = {
      type,
      color,
      symbol: pieceSymbols[color][type],
      hp: baseStats[type].hp,
      maxHp: baseStats[type].maxHp,
      attack: baseStats[type].attack,
      crowned: false,
    };
  };

  backRank.forEach((type, col) => setupPiece(0, col, type, 'black'));
  for (let col = 0; col < 8; col++) setupPiece(1, col, 'pawn', 'black');

  for (let col = 0; col < 8; col++) setupPiece(6, col, 'pawn', 'white');
  backRank.forEach((type, col) => setupPiece(7, col, type, 'white'));

  return board;
}

export function executeMove(board, start, end, activeAbility = null) {
  if (!board || !start || !end) return board;

  const attacker = board[start.row]?.[start.col];
  const target = board[end.row]?.[end.col];

  if (!attacker || attacker.type === 'wall' || attacker.type === 'hole') return board;

  // --- ECHO ABILITY ---
  // Validates movement on an empty board (passes through walls/holes/pieces) and strikes an enemy at `end`
  if (activeAbility === 'echo') {
    if (!isValidPieceMove(EMPTY_BOARD, start, end, attacker)) {
      return board;
    }
    if (!target || target.type === 'wall' || target.type === 'hole' || target.color === attacker.color) {
      return board;
    }

    const newBoard = board.map(row => row.map(cell => (cell ? { ...cell } : null)));
    const nextTarget = newBoard[end.row][end.col];
    nextTarget.hp -= attacker.attack;
    if (nextTarget.hp <= 0) {
      newBoard[end.row][end.col] = null;
    }
    return newBoard;
  }

  // --- STANDARD MOVE & IGNITE (both require a valid move on the actual board) ---
  if (target && (target.type === 'wall' || target.color === attacker.color)) {
    return board;
  }

  if (!isValidPieceMove(board, start, end, attacker)) {
    return board;
  }

  const newBoard = board.map(row => row.map(cell => (cell ? { ...cell } : null)));
  const nextAttacker = newBoard[start.row][start.col];
  const landingOnHole = target?.type === 'hole';
  let attackerPos = { row: start.row, col: start.col };

  const isCheckerJump =
    attacker.type === 'checker' &&
    Math.abs(end.row - start.row) === 2 &&
    Math.abs(end.col - start.col) === 2;

  if (isCheckerJump) {
    const midRow = start.row + Math.sign(end.row - start.row);
    const midCol = start.col + Math.sign(end.col - start.col);
    newBoard[midRow][midCol] = null;
  }

  if (
    nextAttacker.type === 'checker' &&
    ((nextAttacker.color === 'white' && end.row === 0) ||
      (nextAttacker.color === 'black' && end.row === 7))
  ) {
    nextAttacker.crowned = true;
  }

  if (target && target.type !== 'hole') {
    const nextTarget = newBoard[end.row][end.col];
    nextTarget.hp -= attacker.attack;
    if (nextTarget.hp <= 0) {
      newBoard[end.row][end.col] = nextAttacker;
      newBoard[start.row][start.col] = null;
      attackerPos = { row: end.row, col: end.col };
    }
  } else if (landingOnHole) {
    // Stepping onto a hole immediately kills the piece and leaves the hole intact
    newBoard[end.row][end.col] = createHoleCell();
    newBoard[start.row][start.col] = null;
    attackerPos = { row: end.row, col: end.col };
  } else {
    newBoard[end.row][end.col] = nextAttacker;
    newBoard[start.row][start.col] = null;
    attackerPos = { row: end.row, col: end.col };
  }

  // --- IGNITE ADDON ---
  // Splash damage around `end` (including friendly AoE; skips walls/holes, destination, and attacker square)
  if (activeAbility === 'ignite') {
    const splashDamage = Math.floor(attacker.attack / 2);

    for (let r = Math.max(0, end.row - 1); r <= Math.min(7, end.row + 1); r++) {
      for (let c = Math.max(0, end.col - 1); c <= Math.min(7, end.col + 1); c++) {
        if (r === end.row && c === end.col) continue;
        if (r === attackerPos.row && c === attackerPos.col) continue;

        const victim = newBoard[r][c];
        if (victim && victim.type !== 'wall' && victim.type !== 'hole') {
          victim.hp -= splashDamage;
          if (victim.hp <= 0) {
            newBoard[r][c] = null;
          }
        }
      }
    }
  }

  return newBoard;
}