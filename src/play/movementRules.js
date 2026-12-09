const inBounds = (row, col) => row >= 0 && row < 8 && col >= 0 && col < 8;

const isPassableTile = (cell) => cell === null || cell.type === 'hole';

const isEnemyPiece = (cell, color) =>
  Boolean(cell && cell.type !== 'wall' && cell.type !== 'hole' && cell.color !== color);

// Checks if a path is clear horizontally, vertically, or diagonally (for Rook, Bishop, Queen)
export function isPathClear(board, start, end) {
  if (!inBounds(start.row, start.col) || !inBounds(end.row, end.col)) {
    return false;
  }

  const rowStep = Math.sign(end.row - start.row);
  const colStep = Math.sign(end.col - start.col);

  let currRow = start.row + rowStep;
  let currCol = start.col + colStep;

  while (currRow !== end.row || currCol !== end.col) {
    if (!inBounds(currRow, currCol) || !isPassableTile(board[currRow][currCol])) {
      return false; // Blocked by a piece or wall (holes do not block paths)
    }
    currRow += rowStep;
    currCol += colStep;
  }

  return true;
}

// Validates piece-specific movement rules
export function isValidPieceMove(board, start, end, piece) {
  if (!board || !start || !end || !piece || piece.type === 'wall' || piece.type === 'hole') {
    return false;
  }
  if (!inBounds(start.row, start.col) || !inBounds(end.row, end.col)) return false;

  const rowDiff = end.row - start.row;
  const colDiff = end.col - start.col;
  const absRow = Math.abs(rowDiff);
  const absCol = Math.abs(colDiff);

  if (absRow === 0 && absCol === 0) return false;

  const target = board[end.row][end.col];
  if (target && target.type === 'wall') return false;

  switch (piece.type) {
    case 'checker': {
      if (absRow !== absCol || !isPassableTile(target)) return false;

      const dirRow = Math.sign(rowDiff);
      const allowedDirs = piece.crowned
        ? [-1, 1]
        : piece.color === 'white'
          ? [-1]
          : [1];

      if (!allowedDirs.includes(dirRow)) return false;

      if (absRow === 1) {
        return true;
      }

      if (absRow === 2) {
        const midRow = start.row + dirRow;
        const midCol = start.col + Math.sign(colDiff);
        return isEnemyPiece(board[midRow]?.[midCol], piece.color);
      }

      return false;
    }

    case 'pawn': {
      // Pawns move forward depending on color (White moves up/decreasing row, Black moves down/increasing row)
      const direction = piece.color === 'white' ? -1 : 1;
      const startRow = piece.color === 'white' ? 6 : 1;

      // Regular 1-step move forward (onto empty square or hole)
      if (colDiff === 0 && rowDiff === direction && isPassableTile(target)) {
        return true;
      }
      // Initial 2-step move forward
      if (
        colDiff === 0 &&
        rowDiff === direction * 2 &&
        start.row === startRow &&
        isPassableTile(board[start.row + direction][start.col]) &&
        isPassableTile(target)
      ) {
        return true;
      }
      // Diagonal capture (enemy piece only)
      if (
        absCol === 1 &&
        rowDiff === direction &&
        target !== null &&
        target.type !== 'wall' &&
        target.type !== 'hole' &&
        target.color !== piece.color
      ) {
        return true;
      }
      return false;
    }

    case 'rook':
      return (absRow === 0 || absCol === 0) && isPathClear(board, start, end);

    case 'bishop':
      return absRow === absCol && isPathClear(board, start, end);

    case 'queen':
      return (absRow === absCol || absRow === 0 || absCol === 0) && isPathClear(board, start, end);

    case 'king':
      return absRow <= 1 && absCol <= 1;

    case 'knight':
      return (absRow === 2 && absCol === 1) || (absRow === 1 && absCol === 2);

    default:
      return false;
  }
}