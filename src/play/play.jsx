import React, { useState, useEffect, useRef, useCallback } from 'react';
import { gameNotifier } from './gameNotifier';
import { executeMove } from './gameLogic';
import {
  parseFenToBoard,
  parseTextLevel,
  isKingAlive,
  computeWhiteVisibility,
  getSquareNotation,
} from './zoneSystem';
import { pickBlackAiMove } from './blackAI';
import { BoardView } from './boardView';
import { AbilityAndLogControls, StageSelectPanel } from './playPanels';

const STORAGE_KEY = 'echoIgnitionGameState';
const LEVELS = ['1-1', '1-2', '1-3', '2-1', '2-2', '2-3', '3-1', '3-2', '3-3'];
const DAILY_PUZZLE_ZONE_SEC = 16;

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

  const [puzzleData, setPuzzleData] = useState(savedState?.puzzleData || null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [board, setBoard] = useState(
    savedState?.board || Array(8).fill(null).map(() => Array(8).fill(null))
  );
  const [selectedSquare, setSelectedSquare] = useState(null);
  const [turn, setTurn] = useState(savedState?.turn || 'white');
  const [activeAbility, setActiveAbility] = useState(savedState?.activeAbility || 'echo');
  const [currentLevel, setCurrentLevel] = useState(savedState?.currentLevel || '0-0');
  const [fogOfWarEnabled, setFogOfWarEnabled] = useState(Boolean(savedState?.fogOfWarEnabled));
  const [zoneIntervalSec, setZoneIntervalSec] = useState(savedState?.zoneIntervalSec || null);
  const [zoneResetKey, setZoneResetKey] = useState(0);
  const [zoneTarget, setZoneTarget] = useState(null);
  const [lastBombSquare, setLastBombSquare] = useState(null);
  const [hasInitialized, setHasInitialized] = useState(Boolean(savedState?.board));
  const [explosions, setExplosions] = useState([]);
  const [chatMessages, setChatMessages] = useState([
    { from: 'System', text: 'Connected to match lobby.' },
  ]);

  const boardRef = useRef(board);
  boardRef.current = board;

  const selectedSquareRef = useRef(selectedSquare);
  selectedSquareRef.current = selectedSquare;

  const currentLevelRef = useRef(currentLevel);
  currentLevelRef.current = currentLevel;

  const isResettingRef = useRef(false);

  const feedContainerRef = useRef(null);
  const username = localStorage.getItem('userName') || 'Guest';

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('abilityChange', { detail: activeAbility }));
  }, [activeAbility]);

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

  useEffect(() => {
    if (feedContainerRef.current) {
      feedContainerRef.current.scrollTop = feedContainerRef.current.scrollHeight;
    }
  }, [chatMessages]);

  const pushAndBroadcast = useCallback((from, text) => {
    setChatMessages(prev => [...prev.slice(-4), { from, text }]);
    gameNotifier.broadcast({ user: from, text });
  }, []);

  useEffect(() => {
    const handleIncoming = (msg) => {
      if (!msg?.text) return;
      setChatMessages(prev => [...prev.slice(-4), { from: msg.user || 'Peer', text: msg.text }]);
    };
    gameNotifier.addHandler(handleIncoming);
    return () => gameNotifier.removeHandler(handleIncoming);
  }, []);

  const updatePlayerStats = useCallback(async ({
    damageDealt = 0,
    destroyedBlackPieces = [],
    abilityUsed = null,
    kingTaken = false,
  }) => {
    if (username === 'Guest') return;
    const hasChanges =
      damageDealt > 0 ||
      destroyedBlackPieces.length > 0 ||
      abilityUsed === 'echo' ||
      abilityUsed === 'ignite' ||
      kingTaken;
    if (!hasChanges) return;

    try {
      const res = await fetch('/api/stats', { credentials: 'include' });
      if (!res.ok) return;
      const existingStats = await res.json();

      existingStats.totalDamage = (existingStats.totalDamage || 0) + damageDealt;

      if (abilityUsed === 'echo' || abilityUsed === 'ignite') {
        if (!existingStats.abilityUses) {
          existingStats.abilityUses = { echo: 0, ignite: 0 };
        }
        existingStats.abilityUses[abilityUsed] =
          (existingStats.abilityUses[abilityUsed] || 0) + 1;
      }

      if (kingTaken) {
        existingStats.kingsTaken = (existingStats.kingsTaken || 0) + 1;
      }

      if (destroyedBlackPieces.length > 0) {
        existingStats.piecesDestroyed =
          (existingStats.piecesDestroyed || 0) + destroyedBlackPieces.length;
        if (!existingStats.pieceKills) {
          existingStats.pieceKills = {
            Pawn: 0,
            Checker: 0,
            Knight: 0,
            Bishop: 0,
            Rook: 0,
            Queen: 0,
          };
        }
        for (const piece of destroyedBlackPieces) {
          const pieceName = piece.type.charAt(0).toUpperCase() + piece.type.slice(1);
          if (existingStats.pieceKills[pieceName] !== undefined) {
            existingStats.pieceKills[pieceName] += 1;
          }
        }
      }

      await fetch('/api/stats', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(existingStats),
      });
    } catch (err) {
      console.error('Failed to update player stats:', err);
    }
  }, [username]);

  const applyLevelData = useCallback((textData, levelId, broadcastMsg = null) => {
    const { board: parsedBoard, fogOfWar, zoneIntervalSec: parsedZone } = parseTextLevel(textData);
    setBoard(parsedBoard);
    setFogOfWarEnabled(fogOfWar);
    setZoneIntervalSec(parsedZone);
    setTurn('white');
    setSelectedSquare(null);
    setActiveAbility('echo');
    setPuzzleData(null);
    setCurrentLevel(levelId);
    setLastBombSquare(null);
    setHasInitialized(true);
    if (broadcastMsg) pushAndBroadcast(username, broadcastMsg);
  }, [pushAndBroadcast, username]);

  const loadBaselineLevel = useCallback(async (withFeedback = false) => {
    if (withFeedback) {
      setLoading(true);
      setError(null);
    }
    try {
      const response = await fetch('/levels/0-0.txt');
      if (!response.ok) throw new Error('Failed to load baseline level');
      applyLevelData(
        await response.text(),
        '0-0',
        withFeedback ? 'loaded Chess (0-0)!' : null
      );
      if (withFeedback) {
        setZoneResetKey(k => k + 1);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      if (withFeedback) {
        setLoading(false);
      }
    }
  }, [applyLevelData]);

  const loadLevel = useCallback(async (levelId) => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/levels/${levelId}.txt`);
      if (!response.ok) throw new Error(`Failed to load level ${levelId}`);
      applyLevelData(await response.text(), levelId, `loaded Level ${levelId}!`);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [applyLevelData]);

  useEffect(() => {
    const handleStorageSync = (event) => {
      if (event.key !== STORAGE_KEY) return;
      if (!event.newValue) {
        if (!isResettingRef.current) {
          loadBaselineLevel(false);
        }
        return;
      }
      try {
        const next = JSON.parse(event.newValue);
        if (next.board) setBoard(next.board);
        if (next.turn) setTurn(next.turn);
        if (next.activeAbility) setActiveAbility(next.activeAbility);
        setPuzzleData(next.puzzleData || null);
        if (next.currentLevel) setCurrentLevel(next.currentLevel);
        if (typeof next.fogOfWarEnabled === 'boolean') setFogOfWarEnabled(next.fogOfWarEnabled);
        setZoneIntervalSec(next.zoneIntervalSec || null);
        setSelectedSquare(null);
        setHasInitialized(true);
      } catch {
        // ignore storage errors
      }
    };
    window.addEventListener('storage', handleStorageSync);
    return () => window.removeEventListener('storage', handleStorageSync);
  }, [loadBaselineLevel]);

  useEffect(() => {
    if (!savedState?.board) loadBaselineLevel(false);
  }, [loadBaselineLevel, savedState]);

  const handleResetLevel = useCallback(async () => {
    isResettingRef.current = true;
    localStorage.removeItem(STORAGE_KEY);
    setError(null);

    try {
      const activeLevel = currentLevelRef.current;

      if (puzzleData?.puzzle?.fen) {
        const { board: puzzleBoard, turn: puzzleTurn } = parseFenToBoard(puzzleData.puzzle.fen);
        setBoard(puzzleBoard);
        setFogOfWarEnabled(true);
        setZoneIntervalSec(DAILY_PUZZLE_ZONE_SEC);
        setTurn(puzzleTurn);
        setSelectedSquare(null);
        setActiveAbility('echo');
        setLastBombSquare(null);
        setZoneResetKey(k => k + 1);
        pushAndBroadcast(username, `reset Daily Puzzle #${puzzleData.puzzle.id}.`);
      } else if (activeLevel && activeLevel !== '0-0') {
        await loadLevel(activeLevel);
        setZoneResetKey(k => k + 1);
        pushAndBroadcast(username, `reset Level ${activeLevel}.`);
      } else {
        await loadBaselineLevel(false);
        setZoneResetKey(k => k + 1);
        pushAndBroadcast(username, 'reset the level.');
      }
    } finally {
      setTimeout(() => {
        isResettingRef.current = false;
      }, 0);
    }
  }, [puzzleData, loadLevel, loadBaselineLevel, pushAndBroadcast, username]);

  const triggerExplosions = useCallback((coordsList) => {
    if (!coordsList || coordsList.length === 0) return;
    const newExplosions = coordsList.map(c => ({
      id: `${c.row}-${c.col}-${Date.now()}-${Math.random()}`,
      row: c.row,
      col: c.col,
    }));
    setExplosions(prev => [...prev, ...newExplosions]);
    setTimeout(() => {
      setExplosions(prev => prev.filter(exp => !newExplosions.some(ne => ne.id === exp.id)));
    }, 700);
  }, []);

  const evaluateKingOutcome = useCallback(async (prevGrid, nextGrid, blackKingAlreadyCounted = false) => {
    const hadWhiteKing = isKingAlive(prevGrid, 'white');
    const hadBlackKing = isKingAlive(prevGrid, 'black');
    const hasWhiteKingAfter = isKingAlive(nextGrid, 'white');
    const hasBlackKingAfter = isKingAlive(nextGrid, 'black');

    if (hadWhiteKing && !hasWhiteKingAfter) {
      pushAndBroadcast('System', 'White king died! Resetting level...');
      await handleResetLevel();
      return;
    }

    if (hadBlackKing && !hasBlackKingAfter) {
      if (!blackKingAlreadyCounted) {
        void updatePlayerStats({ kingTaken: true });
      }

      const activeLevel = currentLevelRef.current;

      if (activeLevel === '0-0') {
        pushAndBroadcast('System', 'Black king defeated in Chess (0-0)! Resetting 0-0...');
        await loadBaselineLevel(false);
        setZoneResetKey(k => k + 1);
        return;
      }

      const currentIndex = LEVELS.indexOf(activeLevel);
      const nextLevel =
        currentIndex !== -1 && currentIndex < LEVELS.length - 1
          ? LEVELS[currentIndex + 1]
          : null;

      if (nextLevel) {
        pushAndBroadcast('System', `Black king defeated! Advancing to Level ${nextLevel}...`);
        await loadLevel(nextLevel);
      } else {
        pushAndBroadcast('System', 'Black king defeated! All stages cleared.');
      }
    }
  }, [handleResetLevel, loadBaselineLevel, loadLevel, pushAndBroadcast, updatePlayerStats]);

  const handleZoneCollapse = useCallback(async ({ row, col, killedPiece, prevBoard, nextBoard }) => {
    if (selectedSquareRef.current === null && selectedSquare?.row === row && selectedSquare?.col === col) {
      setSelectedSquare(null);
    }

    setLastBombSquare({ row, col });
    setTimeout(() => {
      setLastBombSquare(prev => (prev && prev.row === row && prev.col === col ? null : prev));
    }, 700);

    triggerExplosions([{ row, col }]);

    const sq = getSquareNotation(row, col);
    let blackKingCounted = false;

    if (killedPiece) {
      if (killedPiece.color === 'black') {
        blackKingCounted = killedPiece.type === 'king';
        void updatePlayerStats({
          damageDealt: killedPiece.hp > 0 ? killedPiece.hp : 5,
          destroyedBlackPieces: [killedPiece],
          kingTaken: blackKingCounted,
        });
      }
      pushAndBroadcast('System', `Zone collapsed ${sq} — ${killedPiece.color} ${killedPiece.type} fell off the board!`);
    } else {
      pushAndBroadcast('System', `Zone collapsed ${sq} into a hole!`);
    }
    setBoard(nextBoard);
    await evaluateKingOutcome(prevBoard, nextBoard, blackKingCounted);
  }, [selectedSquare, triggerExplosions, updatePlayerStats, pushAndBroadcast, evaluateKingOutcome]);

  const fetchDailyPuzzle = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('https://lichess.org/api/puzzle/daily');
      if (!response.ok) throw new Error('Failed to get daily puzzle');
      const data = await response.json();
      setPuzzleData(data);
      if (!data?.puzzle?.fen) throw new Error('Puzzle did not contain a valid FEN position');

      const { board: puzzleBoard, turn: puzzleTurn } = parseFenToBoard(data.puzzle.fen);
      setBoard(puzzleBoard);
      setFogOfWarEnabled(true);
      setZoneIntervalSec(DAILY_PUZZLE_ZONE_SEC);
      setTurn(puzzleTurn);
      setSelectedSquare(null);
      setActiveAbility('echo');
      setLastBombSquare(null);
      setZoneResetKey(k => k + 1);
      setHasInitialized(true);
      pushAndBroadcast(username, `loaded Daily Puzzle #${data.puzzle.id} (Rating: ${data.puzzle.rating})!`);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const performMove = useCallback(async (start, end, abilityToUse) => {
    const currentBoard = boardRef.current;
    const newBoard = executeMove(currentBoard, start, end, abilityToUse);

    if (newBoard === currentBoard) {
      setChatMessages(prev => [...prev.slice(-4), { from: 'System', text: 'Illegal move!' }]);
      setSelectedSquare(null);
      return false;
    }

    const destroyedCoords = [];
    const holeDeaths = [];
    const destroyedBlackPieces = [];
    let damageDealt = 0;
    let blackKingCounted = false;

    const startPiece = currentBoard[start.row][start.col];
    const targetPieceBefore = currentBoard[end.row][end.col];
    const isWhiteMove = startPiece?.color === 'white';

    if (targetPieceBefore?.type === 'hole' && startPiece && startPiece.type !== 'wall' && startPiece.type !== 'hole') {
      holeDeaths.push(startPiece);
    }

    if (
      targetPieceBefore &&
      targetPieceBefore.type !== 'wall' &&
      targetPieceBefore.type !== 'hole' &&
      targetPieceBefore.color !== startPiece.color
    ) {
      destroyedCoords.push({ row: end.row, col: end.col });
      if (isWhiteMove && targetPieceBefore.color === 'black') {
        damageDealt += targetPieceBefore.hp > 0 ? targetPieceBefore.hp : 5;
        destroyedBlackPieces.push(targetPieceBefore);
        if (targetPieceBefore.type === 'king') blackKingCounted = true;
      }
    }

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const oldPiece = currentBoard[r][c];
        const newPiece = newBoard[r][c];
        if (!oldPiece || oldPiece.type === 'wall' || oldPiece.type === 'hole') continue;
        if (r === end.row && c === end.col) continue;

        const isStartingSquare = r === start.row && c === start.col;
        if ((newPiece && newPiece.hp <= 0) || ((!newPiece || newPiece.type === 'hole') && !isStartingSquare)) {
          if (!destroyedCoords.some(d => d.row === r && d.col === c)) {
            destroyedCoords.push({ row: r, col: c });
            if (isWhiteMove && oldPiece.color === 'black') {
              damageDealt += oldPiece.hp > 0 ? oldPiece.hp : 5;
              destroyedBlackPieces.push(oldPiece);
              if (oldPiece.type === 'king') blackKingCounted = true;
            }
          }
        }
      }
    }

    if (destroyedCoords.length > 0) triggerExplosions(destroyedCoords);

    const fromSquare = getSquareNotation(start.row, start.col);
    const toSquare = getSquareNotation(end.row, end.col);
    let actionLog =
      abilityToUse === 'echo'
        ? `${startPiece.color} ${startPiece.type} echoed from ${fromSquare} targeting ${toSquare}!`
        : abilityToUse === 'ignite'
          ? `${startPiece.color} ${startPiece.type} ignited ${toSquare} with AoE damage!`
          : `${startPiece.color} ${startPiece.type} moved/attacked from ${fromSquare} to ${toSquare}.`;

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

    if (isWhiteMove) {
      void updatePlayerStats({
        damageDealt,
        destroyedBlackPieces,
        abilityUsed: abilityToUse,
        kingTaken: blackKingCounted,
      });
    }

    await evaluateKingOutcome(currentBoard, newBoard, blackKingCounted);
    return true;
  }, [evaluateKingOutcome, pushAndBroadcast, triggerExplosions, updatePlayerStats, username]);

  useEffect(() => {
    if (turn !== 'black' || !hasInitialized) return;

    const timerId = setTimeout(() => {
      const choice = pickBlackAiMove(boardRef.current, zoneTarget);
      if (!choice) {
        pushAndBroadcast('System', 'Black has no legal moves — passing turn.');
        setTurn('white');
        return;
      }
      performMove(choice.start, choice.end, choice.ability);
    }, 450);

    return () => clearTimeout(timerId);
  }, [turn, hasInitialized, zoneTarget, performMove, pushAndBroadcast]);

  const handleSquareClick = async (rowIndex, colIndex) => {
    if (turn !== 'white') return;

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

    await performMove(selectedSquare, { row: rowIndex, col: colIndex }, activeAbility);
  };

  const visibilityGrid = fogOfWarEnabled ? computeWhiteVisibility(board) : null;

  return (
    <main className="main-content play-layout">
      <div className="play-stage-wrap">
        <div className="play-spacer" aria-hidden="true" />

        <div className="play-middle-col d-flex flex-column align-items-center">
          <div className="game-status">
            Player: <span className="highlight me-3">{username}</span>
            Turn: <span className="highlight">{turn.toUpperCase()}</span>
          </div>

          {error && <div className="alert alert-danger py-1 px-2 my-2 small">{error}</div>}

          <BoardView
            board={board}
            selectedSquare={selectedSquare}
            fogOfWarEnabled={fogOfWarEnabled}
            visibilityGrid={visibilityGrid}
            zoneIntervalSec={zoneIntervalSec}
            zoneResetKey={zoneResetKey}
            zoneTarget={zoneTarget}
            setZoneTarget={setZoneTarget}
            lastBombSquare={lastBombSquare}
            boardRef={boardRef}
            selectedSquareRef={selectedSquareRef}
            onZoneCollapse={handleZoneCollapse}
            explosions={explosions}
            onSquareClick={handleSquareClick}
          />

          <AbilityAndLogControls
            activeAbility={activeAbility}
            setActiveAbility={setActiveAbility}
            chatMessages={chatMessages}
            feedContainerRef={feedContainerRef}
            onResetLevel={handleResetLevel}
          />
        </div>

        <StageSelectPanel
          levels={LEVELS}
          puzzleData={puzzleData}
          currentLevel={currentLevel}
          loading={loading}
          onFetchDailyPuzzle={fetchDailyPuzzle}
          onLoadBaselineLevel={() => loadBaselineLevel(true)}
          onLoadLevel={loadLevel}
        />
      </div>
    </main>
  );
}