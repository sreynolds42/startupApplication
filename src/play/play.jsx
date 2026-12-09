import React, { useState, useEffect, useRef, useCallback } from 'react';
import { gameNotifier } from './gameNotifier';
import { executeMove } from './gameLogic';

const STORAGE_KEY = 'echoIgnitionGameState';
const LEVELS = ['1-1', '1-2', '1-3', '2-1', '2-2', '2-3', '3-1', '3-2'];

const baseStats = {
  pawn:   { hp: 5, maxHp: 5, attack: 3 },
  knight: { hp: 15, maxHp: 15, attack: 15 },
  bishop: { hp: 10, maxHp: 10, attack: 15 },
  rook:   { hp: 20, maxHp: 20, attack: 5 },
  queen:  { hp: 15, maxHp: 15, attack: 20 },
  king:   { hp: 50, maxHp: 50, attack: 20 },
};

const pieceMap = {
  p: { type: 'pawn', symbol: '♟', color: 'black' },
  r: { type: 'rook', symbol: '♜', color: 'black' },
  n: { type: 'knight', symbol: '♞', color: 'black' },
  b: { type: 'bishop', symbol: '♝', color: 'black' },
  q: { type: 'queen', symbol: '♛', color: 'black' },
  k: { type: 'king', symbol: '♚', color: 'black' },
  P: { type: 'pawn', symbol: '♙', color: 'white' },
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

const createHoleCell = () => ({
  type: 'hole',
  symbol: '',
  color: 'hole',
  hp: 1,
  maxHp: 1,
  attack: 0,
});

const isPieceCell = (cell) =>
  Boolean(cell && cell.type !== 'wall' && cell.type !== 'hole');

const isHoleCell = (cell) => Boolean(cell && cell.type === 'hole');

// this function is for the lichess API that turns the string they give into the array to update the board
const parseFenToBoard = (fen) => {
  const newBoard = Array(8).fill(null).map(() => Array(8).fill(null));
  const [position, activeColor] = fen.split(' ');
  const rows = position.split('/');

  rows.forEach((rowStr, rowIndex) => {
    let colIndex = 0;
    for (const char of rowStr) {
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
        };
        colIndex++;
      }
    }
  });

  return { board: newBoard, turn: activeColor === 'w' ? 'white' : 'black' };
};

// Parses an 8x8 text grid plus optional trailing flags under the board:
// - `f` enables Fog of War
// - `z <seconds>` sets the zone interval in seconds (e.g. `z 5`)
const parseTextLevel = (textLayout) => {
  const newBoard = Array(8).fill(null).map(() => Array(8).fill(null));
  const lines = textLayout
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

// Collects coordinates on ring `layer` (0 = outermost 8x8 border, 1 = inner 6x6, etc.)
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

// 1. Pick the outermost layer that has a tile (non-hole)
// 2. If there is a tile without a piece, pick a random tile without a piece
// 3. If there is NOT a tile without a piece, pick a random tile on that layer
const pickNextZoneSquare = (grid) => {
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

const isKingAlive = (grid, color) => {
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

// Computes an 8x8 visibility grid from White's pieces:
// - 2-square radius around each white piece
// - Straight-line rays (8 directions) until blocked by a wall or enemy piece
const computeWhiteVisibility = (grid) => {
  const visible = Array(8).fill(null).map(() => Array(8).fill(false));

  for (let pr = 0; pr < 8; pr++) {
    for (let pc = 0; pc < 8; pc++) {
      const piece = grid[pr]?.[pc];
      if (!piece || piece.color !== 'white' || piece.type === 'wall' || piece.type === 'hole') {
        continue;
      }

      // 2-square radius around the piece
      for (let r = Math.max(0, pr - 2); r <= Math.min(7, pr + 2); r++) {
        for (let c = Math.max(0, pc - 2); c <= Math.min(7, pc + 2); c++) {
          visible[r][c] = true;
        }
      }

      // Straight lines in all 8 directions until hitting a wall or enemy
      for (const [dr, dc] of DIRECTIONS) {
        let r = pr + dr;
        let c = pc + dc;

        while (r >= 0 && r < 8 && c >= 0 && c < 8) {
          visible[r][c] = true;
          const occupant = grid[r][c];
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

// translate array positions to chess notation
const getSquareNotation = (row, col) => {
  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const ranks = ['8', '7', '6', '5', '4', '3', '2', '1'];
  return `${files[col]}${ranks[row]}`;
};

const getSavedState = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export function Play() {
  const savedState = useRef(getSavedState()).current;

  // state manager for the daily puzzle API
  const [puzzleData, setPuzzleData] = useState(savedState?.puzzleData || null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // game state stuff
  const [board, setBoard] = useState(
    savedState?.board || Array(8).fill(null).map(() => Array(8).fill(null))
  );
  const [selectedSquare, setSelectedSquare] = useState(null);
  const [turn, setTurn] = useState(savedState?.turn || 'white');
  const [activeAbility, setActiveAbility] = useState(savedState?.activeAbility || 'echo');
  const [currentLevel, setCurrentLevel] = useState(savedState?.currentLevel || '0-0');
  const [fogOfWarEnabled, setFogOfWarEnabled] = useState(
    Boolean(savedState?.fogOfWarEnabled)
  );
  const [zoneIntervalSec, setZoneIntervalSec] = useState(
    savedState?.zoneIntervalSec || null
  );
  const [zoneTarget, setZoneTarget] = useState(null);
  const [zoneProgress, setZoneProgress] = useState(0); // 0 = full fuse, 1 = about to collapse
  const [zoneBurstPos, setZoneBurstPos] = useState(null);
  const [flameLargeTick, setFlameLargeTick] = useState(true);
  const [hasInitialized, setHasInitialized] = useState(Boolean(savedState?.board));

  const boardRef = useRef(board);
  boardRef.current = board;

  const selectedSquareRef = useRef(selectedSquare);
  selectedSquareRef.current = selectedSquare;

  const zoneTargetRef = useRef(zoneTarget);
  zoneTargetRef.current = zoneTarget;

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('abilityChange', { detail: activeAbility })
    );
  }, [activeAbility]);

  // Save current progress to localStorage whenever game state updates
  useEffect(() => {
    if (!hasInitialized) return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          board,
          turn,
          activeAbility,
          puzzleData,
          currentLevel,
          fogOfWarEnabled,
          zoneIntervalSec,
        })
      );
    } catch {
      // ignore storage errors
    }
  }, [board, turn, activeAbility, puzzleData, currentLevel, fogOfWarEnabled, zoneIntervalSec, hasInitialized]);

  // Sync progress across open tabs
  useEffect(() => {
    const handleStorageSync = (event) => {
      if (event.key !== STORAGE_KEY) return;

      if (!event.newValue) {
        loadBaselineLevel();
        return;
      }

      try {
        const next = JSON.parse(event.newValue);
        if (next.board) setBoard(next.board);
        if (next.turn) setTurn(next.turn);
        if (next.activeAbility) setActiveAbility(next.activeAbility);
        setPuzzleData(next.puzzleData || null);
        if (next.currentLevel) setCurrentLevel(next.currentLevel);
        if (typeof next.fogOfWarEnabled === 'boolean') {
          setFogOfWarEnabled(next.fogOfWarEnabled);
        }
        setZoneIntervalSec(next.zoneIntervalSec || null);
        setSelectedSquare(null);
        setHasInitialized(true);
      } catch {
        // ignore storage errors
      }
    };

    window.addEventListener('storage', handleStorageSync);
    return () => window.removeEventListener('storage', handleStorageSync);
  }, []);

  // State to track active explosions: array of { id, row, col }
  const [explosions, setExplosions] = useState([]);

  // WebSocket event feed state
  const [chatMessages, setChatMessages] = useState([
    { from: 'System', text: 'Connected to match lobby.' }
  ]);

  // Ref for auto-scrolling only the feed box
  const feedContainerRef = useRef(null);

  useEffect(() => {
    if (feedContainerRef.current) {
      feedContainerRef.current.scrollTop = feedContainerRef.current.scrollHeight;
    }
  }, [chatMessages]);

  // reads the current user and gets their username, if not it's guest
  const username = localStorage.getItem('userName') || 'Guest';

  const pushAndBroadcast = useCallback((from, text) => {
    setChatMessages(prev => [...prev.slice(-4), { from, text }]);
    gameNotifier.broadcast({ user: from, text });
  }, []);

  // Listen for events from other connected clients
  useEffect(() => {
    const handleIncoming = (msg) => {
      if (!msg?.text) return;
      setChatMessages(prev => [
        ...prev.slice(-4),
        { from: msg.user || 'Peer', text: msg.text }
      ]);
    };

    gameNotifier.addHandler(handleIncoming);
    return () => gameNotifier.removeHandler(handleIncoming);
  }, []);

  // this updates the stats of the players as stuff goes on via fetch to MongoDB backend
  const updatePlayerStats = useCallback(async (damageDealt, pieceDestroyed = null) => {
    if (username === 'Guest') return; // only tracks for logged in players

    try {
      // 1. Fetch current stats from backend database
      const res = await fetch('/api/stats');
      if (!res.ok) return;
      const existingStats = await res.json();

      // Ensure expected structure defaults
      existingStats.totalDamage = (existingStats.totalDamage || 0) + damageDealt;
      if (pieceDestroyed) {
        existingStats.piecesDestroyed = (existingStats.piecesDestroyed || 0) + 1;
        const pieceName = pieceDestroyed.type.charAt(0).toUpperCase() + pieceDestroyed.type.slice(1);
        if (!existingStats.pieceKills) {
          existingStats.pieceKills = { Pawn: 0, Knight: 0, Bishop: 0, Rook: 0, Queen: 0 };
        }
        if (existingStats.pieceKills[pieceName] !== undefined) {
          existingStats.pieceKills[pieceName] += 1;
        }
      }

      // 2. Push updated stats back to backend endpoint for upsert
      await fetch('/api/stats', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(existingStats)
      });
    } catch (err) {
      console.error('Failed to update player stats:', err);
    }
  }, [username]);

  const loadBaselineLevel = async () => {
    try {
      const response = await fetch('/levels/0-0.txt');
      if (!response.ok) {
        throw new Error('Failed to load baseline level');
      }
      const textData = await response.text();
      const { board: parsedBoard, fogOfWar, zoneIntervalSec: parsedZone } = parseTextLevel(textData);
      setBoard(parsedBoard);
      setFogOfWarEnabled(fogOfWar);
      setZoneIntervalSec(parsedZone);
      setTurn('white');
      setSelectedSquare(null);
      setActiveAbility('echo');
      setPuzzleData(null);
      setCurrentLevel('0-0');
      setHasInitialized(true);
    } catch (err) {
      setError(err.message);
    }
  };

  const loadLevel = async (levelId) => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`/levels/${levelId}.txt`);
      if (!response.ok) {
        throw new Error(`Failed to load level ${levelId}`);
      }
      const textData = await response.text();
      const { board: parsedBoard, fogOfWar, zoneIntervalSec: parsedZone } = parseTextLevel(textData);
      setBoard(parsedBoard);
      setFogOfWarEnabled(fogOfWar);
      setZoneIntervalSec(parsedZone);
      setTurn('white');
      setSelectedSquare(null);
      setActiveAbility('echo');
      setPuzzleData(null);
      setCurrentLevel(levelId);
      setHasInitialized(true);

      pushAndBroadcast(username, `loaded Level ${levelId}!`);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Load baseline level from levels/0-0.txt on mount if no saved session exists
  useEffect(() => {
    if (!savedState?.board) {
      loadBaselineLevel();
    }
  }, []);

  const handleResetLevel = async () => {
    localStorage.removeItem(STORAGE_KEY);
    setError(null);

    if (puzzleData?.puzzle?.fen) {
      const { board: puzzleBoard, turn: puzzleTurn } = parseFenToBoard(puzzleData.puzzle.fen);
      setBoard(puzzleBoard);
      setFogOfWarEnabled(false);
      setZoneIntervalSec(null);
      setTurn(puzzleTurn);
      setSelectedSquare(null);
      setActiveAbility('echo');
      pushAndBroadcast(username, `reset Daily Puzzle #${puzzleData.puzzle.id}.`);
    } else if (currentLevel && currentLevel !== '0-0') {
      await loadLevel(currentLevel);
      pushAndBroadcast(username, `reset Level ${currentLevel}.`);
    } else {
      await loadBaselineLevel();
      pushAndBroadcast(username, 'reset the level.');
    }
  };

  const advanceToNextLevel = async () => {
    const currentIndex = LEVELS.indexOf(currentLevel);

    if (currentIndex !== -1 && currentIndex < LEVELS.length - 1) {
      const nextLevel = LEVELS[currentIndex + 1];
      pushAndBroadcast('System', `Black king defeated! Advancing to Level ${nextLevel}...`);
      await loadLevel(nextLevel);
      return;
    }

    if (currentLevel === '0-0' && LEVELS.length > 0) {
      pushAndBroadcast('System', `Black king defeated! Advancing to Level ${LEVELS[0]}...`);
      await loadLevel(LEVELS[0]);
      return;
    }

    pushAndBroadcast('System', 'Black king defeated! All stages cleared.');
  };

  // Helper to trigger explosions on specific squares
  const triggerExplosions = useCallback((coordsList) => {
    if (!coordsList || coordsList.length === 0) return;

    const newExplosions = coordsList.map(c => ({
      id: `${c.row}-${c.col}-${Date.now()}-${Math.random()}`,
      row: c.row,
      col: c.col
    }));

    setExplosions(prev => [...prev, ...newExplosions]);

    // plays the gif for 700ms to keep ugly loops from happening
    setTimeout(() => {
      setExplosions(prev => prev.filter(exp => !newExplosions.some(ne => ne.id === exp.id)));
    }, 700);
  }, []);

  const evaluateKingOutcome = useCallback(async (prevGrid, nextGrid) => {
    const hadWhiteKing = isKingAlive(prevGrid, 'white');
    const hadBlackKing = isKingAlive(prevGrid, 'black');
    const hasWhiteKingAfter = isKingAlive(nextGrid, 'white');
    const hasBlackKingAfter = isKingAlive(nextGrid, 'black');

    if (hadWhiteKing && !hasWhiteKingAfter) {
      pushAndBroadcast('System', 'White king died! Resetting level...');
      await handleResetLevel();
    } else if (hadBlackKing && !hasBlackKingAfter) {
      await advanceToNextLevel();
    }
  }, [currentLevel, puzzleData, username, pushAndBroadcast]);

  // WarioWare bomb + Fortnite zone collapse synced to `zoneIntervalSec`
  useEffect(() => {
    if (!zoneIntervalSec || zoneIntervalSec <= 0) {
      setZoneTarget(null);
      setZoneProgress(0);
      setZoneBurstPos(null);
      return;
    }

    const initialTarget = pickNextZoneSquare(boardRef.current);
    setZoneTarget(initialTarget);
    setZoneProgress(0);

    if (!initialTarget) return;

    const durationMs = zoneIntervalSec * 1000;
    let cycleStart = Date.now();
    let lastFlameToggle = Date.now();

    const intervalId = setInterval(() => {
      const now = Date.now();

      if (now - lastFlameToggle >= 120) {
        lastFlameToggle = now;
        setFlameLargeTick(prev => !prev);
      }

      const elapsed = now - cycleStart;
      const ratio = Math.min(1, elapsed / durationMs);
      setZoneProgress(ratio);

      if (elapsed >= durationMs) {
        cycleStart = now;
        setZoneProgress(0);

        const prevBoard = boardRef.current;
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

        setZoneBurstPos({ row, col });
        setTimeout(() => {
          setZoneBurstPos(curr => (curr?.row === row && curr?.col === col ? null : curr));
        }, 450);

        const sq = getSquareNotation(row, col);
        if (killedPiece) {
          triggerExplosions([{ row, col }]);
          updatePlayerStats(killedPiece.hp > 0 ? killedPiece.hp : 5, killedPiece);
          pushAndBroadcast('System', `Zone collapsed ${sq} — ${killedPiece.color} ${killedPiece.type} fell off the board!`);
        } else {
          pushAndBroadcast('System', `Zone collapsed ${sq} into a hole!`);
        }

        if (
          selectedSquareRef.current &&
          selectedSquareRef.current.row === row &&
          selectedSquareRef.current.col === col
        ) {
          setSelectedSquare(null);
        }

        setBoard(nextBoard);
        setZoneTarget(pickNextZoneSquare(nextBoard));
        evaluateKingOutcome(prevBoard, nextBoard);
      }
    }, 50);

    return () => clearInterval(intervalId);
  }, [zoneIntervalSec, triggerExplosions, updatePlayerStats, pushAndBroadcast, evaluateKingOutcome]);

  // this fetches the daily puzzle from lichess
  const fetchDailyPuzzle = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch('https://lichess.org/api/puzzle/daily');

      if (!response.ok) {
        throw new Error('Failed to get daily puzzle');
      }

      const data = await response.json();

      setPuzzleData(data);

      if (data?.puzzle?.fen) {
        const { board: puzzleBoard, turn: puzzleTurn } =
          parseFenToBoard(data.puzzle.fen);

        setBoard(puzzleBoard);
        setFogOfWarEnabled(false);
        setZoneIntervalSec(null);
        setTurn(puzzleTurn);
        setSelectedSquare(null);
        setActiveAbility('echo');
        setHasInitialized(true);

        pushAndBroadcast(
          username,
          `loaded Daily Puzzle #${data.puzzle.id} (Rating: ${data.puzzle.rating})!`
        );
      } else {
        throw new Error('Puzzle did not contain a valid FEN position');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSquareClick = async (rowIndex, colIndex) => {
    const clickedPiece = board[rowIndex][colIndex];
    if (clickedPiece?.type === 'wall') return;

    if (!selectedSquare) {
      if (clickedPiece && clickedPiece.type !== 'hole' && clickedPiece.color === turn) {
        setSelectedSquare({ row: rowIndex, col: colIndex });
      }
      return;
    }

    if (selectedSquare.row === rowIndex && selectedSquare.col === colIndex) {
      setSelectedSquare(null);
      return;
    }

    if (clickedPiece && clickedPiece.type !== 'hole' && clickedPiece.color === turn) {
      setSelectedSquare({ row: rowIndex, col: colIndex });
      return;
    }

    const start = selectedSquare;
    const end = { row: rowIndex, col: colIndex };

    // Execute move and get the new board state
    const newBoard = executeMove(board, start, end, activeAbility);

    // If executeMove returned the exact same board, the move was illegal!
    if (newBoard === board) {
      setChatMessages(prev => [
        ...prev.slice(-4),
        { from: 'System', text: 'Illegal move!' }
      ]);
      setSelectedSquare(null);
      return;
    }

    // Detect destroyed pieces accurately:
    const destroyedCoords = [];
    const holeDeaths = [];

    const startPiece = board[start.row][start.col];
    const targetPieceBefore = board[end.row][end.col];

    if (
      targetPieceBefore?.type === 'hole' &&
      startPiece &&
      startPiece.type !== 'wall' &&
      startPiece.type !== 'hole'
    ) {
      holeDeaths.push(startPiece);
    }

    // 1. Normal Capture: If the destination square had an enemy piece, it was destroyed/captured!
    if (
      targetPieceBefore &&
      targetPieceBefore.type !== 'wall' &&
      targetPieceBefore.type !== 'hole' &&
      targetPieceBefore.color !== startPiece.color
    ) {
      destroyedCoords.push({ row: end.row, col: end.col });
      updatePlayerStats(targetPieceBefore.hp > 0 ? targetPieceBefore.hp : 5, targetPieceBefore);
    }

    // 2. Scan the rest of the board for HP drops (<= 0), AoE wipes, or hole deaths
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const oldPiece = board[r][c];
        const newPiece = newBoard[r][c];

        if (!oldPiece || oldPiece.type === 'wall' || oldPiece.type === 'hole') continue;

        const isStartingSquare = (r === start.row && c === start.col);
        const isDestinationSquare = (r === end.row && c === end.col);

        if (isDestinationSquare) continue;

        if (newPiece && newPiece.hp <= 0) {
          if (!destroyedCoords.some(d => d.row === r && d.col === c)) {
            destroyedCoords.push({ row: r, col: c });
            updatePlayerStats(oldPiece.hp, oldPiece);
          }
        } else if ((!newPiece || newPiece.type === 'hole') && !isStartingSquare) {
          if (!destroyedCoords.some(d => d.row === r && d.col === c)) {
            destroyedCoords.push({ row: r, col: c });
            updatePlayerStats(oldPiece.hp, oldPiece);
          }
        }
      }
    }

    // Trigger explosions on all destroyed piece locations
    if (destroyedCoords.length > 0) {
      triggerExplosions(destroyedCoords);
    }

    // Build action log text for the feed
    const attacker = board[start.row][start.col];
    const fromSquare = getSquareNotation(start.row, start.col);
    const toSquare = getSquareNotation(end.row, end.col);
    let actionLog = '';

    if (activeAbility === 'echo') {
      actionLog = `${attacker.color} ${attacker.type} echoed from ${fromSquare} targeting ${toSquare}!`;
    } else if (activeAbility === 'ignite') {
      actionLog = `${attacker.color} ${attacker.type} ignited ${toSquare} with AoE damage!`;
    } else {
      actionLog = `${attacker.color} ${attacker.type} moved/attacked from ${fromSquare} to ${toSquare}.`;
    }

    if (destroyedCoords.length > 0) {
      actionLog += ` (${destroyedCoords.length} piece${destroyedCoords.length > 1 ? 's' : ''} destroyed)`;
    }

    pushAndBroadcast(username, actionLog);

    holeDeaths.forEach((deadPiece) => {
      pushAndBroadcast('System', `${deadPiece.color} ${deadPiece.type} fell off the board!`);
    });

    setBoard(newBoard);
    setSelectedSquare(null);
    setTurn(prev => (prev === 'white' ? 'black' : 'white'));

    await evaluateKingOutcome(board, newBoard);
  };

  const visibilityGrid = fogOfWarEnabled ? computeWhiteVisibility(board) : null;
  const remainingSec = zoneIntervalSec ? Math.max(0, zoneIntervalSec * (1 - zoneProgress)) : 0;
  const remainingFusePercent = Math.max(0, Math.min(100, (1 - zoneProgress) * 100));

  let countdownImageSrc = null;
  if (zoneIntervalSec && zoneIntervalSec > 0 && remainingSec <= 3 && remainingSec > 0) {
    if (remainingSec > 2) {
      countdownImageSrc = '/number_3_white.png';
    } else if (remainingSec > 1) {
      countdownImageSrc = '/number_2_yellow.png';
    } else {
      countdownImageSrc = '/number_1_red.png';
    }
  }

  return (
    <main className="main-content play-layout">
      <div className="play-stage-wrap">
        <div className="play-spacer" aria-hidden="true" />

        <div className="play-middle-col d-flex flex-column align-items-center">
          <div className="game-status">
            Player: <span className="highlight me-3">{username}</span>
            Turn: <span className="highlight">{turn.toUpperCase()}</span>
          </div>

          {zoneIntervalSec && zoneIntervalSec > 0 && (
            <div
              className="w-100 my-1 px-2 py-1 d-flex align-items-center justify-content-between"
              style={{
                maxWidth: '400px',
                backgroundColor: '#111118',
                border: '2px solid #c0c0c0',
                position: 'relative',
                minHeight: '42px',
              }}
            >
              <div
                style={{
                  position: 'relative',
                  width: '100%',
                  maxWidth: '320px',
                  height: '32px',
                  overflow: 'hidden',
                }}
              >
                <img
                  src="/bomb_full_fuse.png"
                  alt="WarioWare zone bomb"
                  style={{
                    height: '100%',
                    width: 'auto',
                    display: 'block',
                    imageRendering: 'pixelated',
                  }}
                />
                {/* Draining fuse bar aligned along the fuse section to the right of the bomb */}
                <div
                  style={{
                    position: 'absolute',
                    top: '4px',
                    left: '34px',
                    right: '8px',
                    height: '14px',
                    overflow: 'hidden',
                    pointerEvents: 'none',
                  }}
                >
                  <div
                    style={{
                      position: 'relative',
                      width: `${remainingFusePercent}%`,
                      height: '100%',
                      backgroundImage: 'url(/fuse.png)',
                      backgroundSize: 'cover',
                      backgroundPosition: 'left center',
                      imageRendering: 'pixelated',
                    }}
                  >
                    <img
                      src={flameLargeTick ? '/flame_large.png' : '/flame_small.png'}
                      alt="fuse spark"
                      style={{
                        position: 'absolute',
                        right: '-8px',
                        top: '-4px',
                        width: '18px',
                        height: '18px',
                        imageRendering: 'pixelated',
                      }}
                    />
                  </div>
                </div>
              </div>

              {countdownImageSrc && (
                <img
                  src={countdownImageSrc}
                  alt="zone countdown"
                  style={{
                    height: '28px',
                    width: 'auto',
                    marginLeft: '8px',
                    imageRendering: 'pixelated',
                  }}
                />
              )}
            </div>
          )}

          {error && <div className="alert alert-danger py-1 px-2 my-2 small">{error}</div>}

          {/* Board */}
          <section className="board-container">
            <div className="chess-board" style={{ position: 'relative' }}>
              {board.map((rowArr, rowIndex) =>
                rowArr.map((cell, colIndex) => {
                  const isWall = cell?.type === 'wall';
                  const isHole = cell?.type === 'hole';
                  const isSquareVisible = !fogOfWarEnabled || Boolean(visibilityGrid?.[rowIndex]?.[colIndex]);
                  const isEnemyHidden = Boolean(
                    fogOfWarEnabled &&
                    cell &&
                    !isWall &&
                    !isHole &&
                    cell.color === 'black' &&
                    !isSquareVisible
                  );
                  const hasPiece = Boolean(cell && !isWall && !isHole && !isEnemyHidden);
                  const isDark = (rowIndex + colIndex) % 2 === 1;
                  const isSelected = selectedSquare?.row === rowIndex && selectedSquare?.col === colIndex;
                  const isZoneWarning = Boolean(
                    zoneIntervalSec &&
                    zoneIntervalSec > 0 &&
                    zoneTarget &&
                    zoneTarget.row === rowIndex &&
                    zoneTarget.col === colIndex &&
                    !isHole
                  );

                  const holeBorders = isHole
                    ? {
                        borderTop: board[rowIndex - 1]?.[colIndex]?.type === 'hole' ? 'none' : undefined,
                        borderBottom: board[rowIndex + 1]?.[colIndex]?.type === 'hole' ? 'none' : undefined,
                        borderLeft: board[rowIndex]?.[colIndex - 1]?.type === 'hole' ? 'none' : undefined,
                        borderRight: board[rowIndex]?.[colIndex + 1]?.type === 'hole' ? 'none' : undefined,
                      }
                    : {};

                  const fogOverlayStyle =
                    fogOfWarEnabled && !isSquareVisible && !isHole
                      ? { filter: 'brightness(0.45)' }
                      : {};

                  const zoneWarningStyle = isZoneWarning
                    ? {
                        backgroundColor: 'rgba(220, 20, 20, 0.8)',
                        boxShadow: 'inset 0 0 0 2px #ff4d4d',
                      }
                    : {};

                  return (
                    <div
                      key={`${rowIndex}-${colIndex}`}
                      className={`square ${isWall ? 'wall' : isHole ? 'hole' : isDark ? 'dark' : 'light'} ${isSelected ? 'border border-warning border-3' : ''}`}
                      onClick={() => handleSquareClick(rowIndex, colIndex)}
                      style={{
                        position: 'relative',
                        cursor: isWall ? 'not-allowed' : 'pointer',
                        ...holeBorders,
                        ...fogOverlayStyle,
                        ...zoneWarningStyle,
                      }}
                    >
                      {hasPiece && (
                        <>
                          <span>{cell.symbol}</span>
                          {/* Health Bar Overlay */}
                          <div
                            style={{
                              position: 'absolute',
                              bottom: '3px',
                              left: '4px',
                              right: '4px',
                              height: '4px',
                              backgroundColor: 'rgba(0, 0, 0, 0.6)',
                              borderRadius: '2px',
                              overflow: 'hidden'
                            }}
                          >
                            <div
                              style={{
                                width: `${Math.max(0, (cell.hp / cell.maxHp) * 100)}%`,
                                height: '100%',
                                backgroundColor: cell.color === 'white' ? '#4caf50' : '#f44336',
                                transition: 'width 0.2s ease-in-out'
                              }}
                            />
                          </div>
                        </>
                      )}
                    </div>
                  );
                })
              )}

              {/* Zone Collapse Burst Overlay */}
              {zoneBurstPos && (
                <img
                  src="/explosion.png"
                  alt="zone collapse burst"
                  style={{
                    position: 'absolute',
                    top: `${(zoneBurstPos.row / 8) * 100}%`,
                    left: `${(zoneBurstPos.col / 8) * 100}%`,
                    width: '12.5%',
                    height: '12.5%',
                    pointerEvents: 'none',
                    zIndex: 11,
                    objectFit: 'contain',
                    imageRendering: 'pixelated',
                  }}
                />
              )}

              {/* Explosion GIF Overlays */}
              {explosions.map(exp => {
                const topPercent = (exp.row / 8) * 100;
                const leftPercent = (exp.col / 8) * 100;

                return (
                  <img
                    key={exp.id}
                    src={`/explosion.gif?v=${exp.id}`}
                    alt="explosion"
                    style={{
                      position: 'absolute',
                      top: `${topPercent}%`,
                      left: `${leftPercent}%`,
                      width: '12.5%',
                      height: '12.5%',
                      pointerEvents: 'none',
                      zIndex: 10,
                      objectFit: 'cover'
                    }}
                  />
                );
              })}
            </div>
          </section>

          {/* Ability Buttons */}
          <div className="btn-group my-3 w-100" role="group" style={{ maxWidth: '380px' }}>
            <button
              type="button"
              className={`btn btn-lg text-white fw-bold btn-echo ${activeAbility === 'echo' ? 'btn-warning text-dark' : ''}`}
              onClick={() => setActiveAbility('echo')}
            >
              Echo
            </button>
            <button
              type="button"
              className={`btn btn-lg text-white fw-bold btn-ignite ${activeAbility === 'ignite' ? 'btn-danger' : ''}`}
              onClick={() => setActiveAbility('ignite')}
            >
              Ignite
            </button>
          </div>

          {/* Live WebSocket Event Feed */}
          <section className="card websocket-card">
            <div className="window-titlebar">
              <span>EVENT LOG</span>
              <span className="window-controls">_ □ X</span>
            </div>

            <div
              className="feed-box text-start small"
              ref={feedContainerRef}
              style={{ overflowY: 'auto' }}
            >
              {chatMessages.map((msg, index) => (
                <p key={index} className="ws-msg mb-1">
                  <strong>{msg.from}:</strong> {msg.text}
                </p>
              ))}
            </div>

            <button
              type="button"
              className="btn btn-sm btn-secondary fw-bold mt-2 w-100 nav-btn"
              onClick={handleResetLevel}
            >
              Reset
            </button>
          </section>
        </div>

        {/* Right Side Panel (PC) / Underneath (Mobile): Daily Puzzle + Scrollable 1-1 Grid */}
        <aside className="card stage-select-panel p-2">
          <div className="window-titlebar mb-2">
            <span>STAGE SELECT</span>
            <span className="window-controls">_ □ X</span>
          </div>

          <button
            type="button"
            className="btn btn-sm win95-btn w-100 mb-2"
            onClick={fetchDailyPuzzle}
            disabled={loading}
          >
            {loading ? 'Loading...' : 'Daily Puzzle'}
          </button>

          <div className="stage-grid">
            {LEVELS.map((lvl) => {
              const isActive = !puzzleData && currentLevel === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  className={`btn btn-sm win95-btn ${isActive ? 'is-active' : ''}`}
                  onClick={() => loadLevel(lvl)}
                  disabled={loading}
                >
                  {lvl}
                </button>
              );
            })}
          </div>
        </aside>
      </div>
    </main>
  );
}