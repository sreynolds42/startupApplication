import { executeMove } from './gameLogic';

const isBlackPiece = (cell) =>
  Boolean(cell && cell.type !== 'wall' && cell.type !== 'hole' && cell.color === 'black');

const isWhitePiece = (cell) =>
  Boolean(cell && cell.type !== 'wall' && cell.type !== 'hole' && cell.color === 'white');

const countWhitePieces = (grid) => {
  let count = 0;
  let hasKing = false;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = grid[r]?.[c];
      if (isWhitePiece(cell)) {
        count += 1;
        if (cell.type === 'king') hasKing = true;
      }
    }
  }
  return { count, hasKing };
};

export function pickBlackAiMove(board, zoneTarget = null) {
  if (!Array.isArray(board) || board.length !== 8) return null;

  const beforeWhite = countWhitePieces(board);
  const abilities = ['echo', 'ignite'];
  const candidates = [];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r]?.[c];
      if (!isBlackPiece(piece)) continue;

      for (let tr = 0; tr < 8; tr++) {
        for (let tc = 0; tc < 8; tc++) {
          if (r === tr && c === tc) continue;
          const destCell = board[tr]?.[tc];
          if (destCell?.type === 'wall') continue;

          for (const ability of abilities) {
            const nextBoard = executeMove(
              board,
              { row: r, col: c },
              { row: tr, col: tc },
              ability
            );
            if (nextBoard === board) continue;

            const afterWhite = countWhitePieces(nextBoard);
            const whiteEliminated = Math.max(0, beforeWhite.count - afterWhite.count);
            const whiteKingKilled = beforeWhite.hasKing && !afterWhite.hasKing;

            let totalWhiteHpAfter = 0;
            for (let ir = 0; ir < 8; ir++) {
              for (let ic = 0; ic < 8; ic++) {
                const cell = nextBoard[ir]?.[ic];
                if (isWhitePiece(cell)) totalWhiteHpAfter += cell.hp || 0;
              }
            }

            let totalWhiteHpBefore = 0;
            for (let ir = 0; ir < 8; ir++) {
              for (let ic = 0; ic < 8; ic++) {
                const cell = board[ir]?.[ic];
                if (isWhitePiece(cell)) totalWhiteHpBefore += cell.hp || 0;
              }
            }

            const damageDealt = Math.max(0, totalWhiteHpBefore - totalWhiteHpAfter);
            const landedOnHole = nextBoard[tr]?.[tc]?.type === 'hole';
            const landedOnZoneTarget =
              Boolean(zoneTarget && zoneTarget.row === tr && zoneTarget.col === tc);

            let score = 0;
            if (whiteKingKilled) score += 10000;
            score += whiteEliminated * 120;
            score += damageDealt * 8;

            if (piece.type === 'checker') {
              score += (tr - r) * 5;
              if (!piece.crowned && nextBoard[tr]?.[tc]?.crowned) {
                score += 65;
              }
            }

            if (ability === 'ignite' && (whiteEliminated > 0 || damageDealt > 0)) {
              score += 15;
            }
            if (landedOnHole) score -= 250;
            if (landedOnZoneTarget) score -= 80;
            score += Math.random() * 6;

            candidates.push({
              start: { row: r, col: c },
              end: { row: tr, col: tc },
              ability,
              score,
            });
          }
        }
      }
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0];
}