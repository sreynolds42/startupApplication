import React, { useState, useEffect, useRef } from 'react';

export const BOMB_STATES = [
  '/bomb_state_01.png',
  '/bomb_state_02.png',
  '/bomb_state_03.png',
  '/bomb_state_04.png',
  '/bomb_state_05.png',
  '/bomb_state_06.png',
  '/bomb_state_07.png',
  '/bomb_state_08.png',
  '/bomb_state_09.png',
  '/bomb_state_10.png',
];

export const baseStats = {
  pawn:    { hp: 5,  maxHp: 5,  attack: 3 },
  checker: { hp: 10, maxHp: 10, attack: 8 },
  knight:  { hp: 15, maxHp: 15, attack: 15 },
  bishop:  { hp: 10, maxHp: 10, attack: 15 },
  rook:    { hp: 20, maxHp: 20, attack: 5 },
  queen:   { hp: 15, maxHp: 15, attack: 20 },
  king:    { hp: 50, maxHp: 50, attack: 20 },
};

export const pieceMap = {
  p: { type: 'pawn', symbol: '♟', color: 'black' },
  c: { type: 'checker', symbol: '⛂', color: 'black' },
  r: { type: 'rook', symbol: '♜', color: 'black' },
  n: { type: 'knight', symbol: '♞', color: 'black' },
  b: { type: 'bishop', symbol: '♝', color: 'black' },
  q: { type: 'queen', symbol: '♛', color: 'black' },
  k: { type: 'king', symbol: '♚', color: 'black' },
  P: { type: 'pawn', symbol: '♙', color: 'white' },
  C: { type: 'checker', symbol: '⛀', color: 'white' },
  R: { type: 'rook', symbol: '♖', color: 'white' },
  N: { type: 'knight', symbol: '♘', color: 'white' },
  B: { type: 'bishop', symbol: '♗', color: 'white' },
  Q: { type: 'queen', symbol: '♕', color: 'white' },
  K: { type: 'king', symbol: '♔', color: 'white' },
};

const DIRECTIONS = [
  [-1, 0], [1, 0], [0, -1], [0, 1],
  [-1, -1], [-1, 1], [1, -1], [1, 1],
];

export const createHoleCell = () => ({
  type: 'hole',
  symbol: '',
  color: 'hole',
  hp: 1,
  maxHp: 1,
  attack: 0,
});

export const isPieceCell = (cell) =>
  Boolean(cell && cell.type !== 'wall' && cell.type !== 'hole');

export const isHoleCell = (cell) => Boolean(cell && cell.type === 'hole');

export const parseFenToBoard = (fen) => {
  const newBoard = Array(8).fill(null).map(() => Array(8).fill(null));
  if (!fen) return { board: newBoard, turn: 'white' };
  const [position = '', activeColor = 'w'] = fen.split(' ');
  const rows = position.split('/');

  rows.forEach((rowStr, rowIndex) => {
    if (rowIndex >= 8) return;
    let colIndex = 0;
    for (const char of rowStr) {
      if (colIndex >= 8) break;
      if (!isNaN(char)) {
        colIndex += parseInt(char, 10);
      } else if (pieceMap[char]) {
        const info = pieceMap[char];
        const stats = baseStats[info.type];
        newBoard[rowIndex][colIndex] = {
          symbol: info.symbol,
          type: info.type,
          color: info.color,
          hp: stats.hp,
          maxHp: stats.maxHp,
          attack: stats.attack,
          crowned: false,
        };
        colIndex++;
      }
    }
  });

  return { board: newBoard, turn: activeColor === 'w' ? 'white' : 'black' };
};

export const parseTextLevel = (textLayout) => {
  const newBoard = Array(8).fill(null).map(() => Array(8).fill(null));
  const lines = (textLayout || '')
    .trim()
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean);

  lines.slice(0, 8).forEach((rowStr, rowIndex) => {
    const chars = rowStr.split(/\s+/);

    chars.slice(0, 8).forEach((char, colIndex) => {
      if (char === '#') {
        newBoard[rowIndex][colIndex] = {
          type: 'wall',
          symbol: '',
          color: 'wall',
          hp: 1,
          maxHp: 1,
          attack: 0,
        };
      } else if (char === 'O' || char === 'o') {
        newBoard[rowIndex][colIndex] = createHoleCell();
      } else if (pieceMap[char]) {
        const info = pieceMap[char];
        const stats = baseStats[info.type];
        newBoard[rowIndex][colIndex] = {
          symbol: info.symbol,
          type: info.type,
          color: info.color,
          hp: stats.hp,
          maxHp: stats.maxHp,
          attack: stats.attack,
          crowned: false,
        };
      }
    });
  });

  const flagTokens = lines
    .slice(8)
    .flatMap(line => line.split(/\s+/))
    .map(token => token.toLowerCase());

  const fogOfWar = flagTokens.includes('f');

  let zoneIntervalSec = null;
  const zoneIndex = flagTokens.indexOf('z');
  if (zoneIndex !== -1 && flagTokens[zoneIndex + 1] !== undefined) {
    const parsedSec = parseFloat(flagTokens[zoneIndex + 1]);
    if (!Number.isNaN(parsedSec) && parsedSec > 0) {
      zoneIntervalSec = parsedSec;
    }
  }

  return { board: newBoard, fogOfWar, zoneIntervalSec };
};

const getRingCoords = (layer) => {
  const min = layer;
  const max = 7 - layer;
  if (min > max) return [];
  if (min === max) return [{ row: min, col: min }];

  const coords = [];
  for (let c = min; c <= max; c++) coords.push({ row: min, col: c });
  for (let r = min + 1; r <= max; r++) coords.push({ row: r, col: max });
  for (let c = max - 1; c >= min; c--) coords.push({ row: max, col: c });
  for (let r = max - 1; r > min; r--) coords.push({ row: r, col: min });
  return coords;
};

export const pickNextZoneSquare = (grid) => {
  if (!grid) return null;
  for (let layer = 0; layer <= 3; layer++) {
    const ring = getRingCoords(layer);
    const availableTiles = [];
    const tilesWithoutPiece = [];

    for (const pos of ring) {
      const cell = grid[pos.row]?.[pos.col];
      if (!isHoleCell(cell)) {
        availableTiles.push(pos);
        if (!isPieceCell(cell)) {
          tilesWithoutPiece.push(pos);
        }
      }
    }

    if (availableTiles.length > 0) {
      if (tilesWithoutPiece.length > 0) {
        return tilesWithoutPiece[Math.floor(Math.random() * tilesWithoutPiece.length)];
      }
      return availableTiles[Math.floor(Math.random() * availableTiles.length)];
    }
  }

  return null;
};

export const isKingAlive = (grid, color) => {
  if (!grid) return false;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = grid[r]?.[c];
      if (cell && cell.type === 'king' && cell.color === color && cell.hp > 0) {
        return true;
      }
    }
  }
  return false;
};

export const computeWhiteVisibility = (grid) => {
  const visible = Array(8).fill(null).map(() => Array(8).fill(false));
  if (!grid) return visible;

  for (let pr = 0; pr < 8; pr++) {
    for (let pc = 0; pc < 8; pc++) {
      const piece = grid[pr]?.[pc];
      if (!piece || piece.color !== 'white' || piece.type === 'wall' || piece.type === 'hole') {
        continue;
      }

      for (let r = Math.max(0, pr - 2); r <= Math.min(7, pr + 2); r++) {
        for (let c = Math.max(0, pc - 2); c <= Math.min(7, pc + 2); c++) {
          visible[r][c] = true;
        }
      }

      for (const [dr, dc] of DIRECTIONS) {
        let r = pr + dr;
        let c = pc + dc;

        while (r >= 0 && r < 8 && c >= 0 && c < 8) {
          visible[r][c] = true;
          const occupant = grid[r]?.[c];
          if (occupant && (occupant.type === 'wall' || occupant.color === 'black')) {
            break;
          }
          r += dr;
          c += dc;
        }
      }
    }
  }

  return visible;
};

export const getSquareNotation = (row, col) => {
  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const ranks = ['8', '7', '6', '5', '4', '3', '2', '1'];
  return `${files[col]}${ranks[row]}`;
};

export function ZoneBombOverlay({
  zoneIntervalSec,
  zoneResetKey = 0,
  boardRef,
  selectedSquareRef,
  zoneTarget,
  setZoneTarget,
  onZoneCollapse,
}) {
  const [zoneProgress, setZoneProgress] = useState(0);
  const zoneTargetRef = useRef(zoneTarget);
  zoneTargetRef.current = zoneTarget;
  const onZoneCollapseRef = useRef(onZoneCollapse);
  onZoneCollapseRef.current = onZoneCollapse;

  useEffect(() => {
    if (!zoneIntervalSec || zoneIntervalSec <= 0) {
      setZoneTarget(null);
      setZoneProgress(0);
      return;
    }

    const initialTarget = pickNextZoneSquare(boardRef.current);
    setZoneTarget(initialTarget);
    setZoneProgress(0);

    if (!initialTarget) return;

    const durationMs = zoneIntervalSec * 1000;
    let cycleStart = Date.now();

    const intervalId = setInterval(() => {
      const now = Date.now();
      const elapsed = now - cycleStart;

      if (elapsed >= durationMs) {
        cycleStart = now;
        setZoneProgress(0);

        const prevBoard = boardRef.current;
        if (!prevBoard) return;

        const target = zoneTargetRef.current || pickNextZoneSquare(prevBoard);
        if (!target) {
          setZoneTarget(null);
          return;
        }

        const { row, col } = target;
        const existingCell = prevBoard[row]?.[col];
        if (isHoleCell(existingCell)) {
          setZoneTarget(pickNextZoneSquare(prevBoard));
          return;
        }

        const killedPiece = isPieceCell(existingCell) ? existingCell : null;
        const nextBoard = prevBoard.map(r => r.map(c => (c ? { ...c } : null)));
        nextBoard[row][col] = createHoleCell();

        if (
          selectedSquareRef?.current &&
          selectedSquareRef.current.row === row &&
          selectedSquareRef.current.col === col
        ) {
          selectedSquareRef.current = null;
        }

        const nextTarget = pickNextZoneSquare(nextBoard);
        setZoneTarget(nextTarget);
        onZoneCollapseRef.current?.({ row, col, killedPiece, prevBoard, nextBoard });
      } else {
        setZoneProgress(Math.min(0.9999, elapsed / durationMs));
      }
    }, 50);

    return () => clearInterval(intervalId);
  }, [zoneIntervalSec, zoneResetKey, boardRef, selectedSquareRef, setZoneTarget]);

  if (!zoneIntervalSec || zoneIntervalSec <= 0) return null;

  const stepIndex = Math.min(
    BOMB_STATES.length - 1,
    Math.max(0, Math.floor(zoneProgress * BOMB_STATES.length))
  );
  const bombStateIndex = BOMB_STATES.length - 1 - stepIndex;

  return (
    <img
      src={BOMB_STATES[bombStateIndex]}
      alt={`bomb state ${bombStateIndex + 1}`}
      style={{
        position: 'absolute',
        bottom: '-15px',
        left: '-20px',
        maxWidth: 'calc(115% - 8px)',
        height: '41px',
        width: 'auto',
        objectFit: 'contain',
        objectPosition: 'left bottom',
        pointerEvents: 'none',
        zIndex: 12,
        imageRendering: 'pixelated',
      }}
    />
  );
}