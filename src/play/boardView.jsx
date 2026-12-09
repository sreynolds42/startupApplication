import React from 'react';
import { ZoneBombOverlay } from './zoneSystem';

export function BoardView({
  board,
  selectedSquare,
  fogOfWarEnabled,
  visibilityGrid,
  zoneIntervalSec,
  zoneResetKey = 0,
  zoneTarget,
  setZoneTarget,
  lastBombSquare = null,
  boardRef,
  selectedSquareRef,
  onZoneCollapse,
  explosions,
  onSquareClick,
}) {
  return (
    <section className="board-container">
      <div className="chess-board" style={{ position: 'relative' }}>
        {board.map((rowArr, rowIndex) =>
          rowArr.map((cell, colIndex) => {
            const isWall = cell?.type === 'wall';
            const isHole = cell?.type === 'hole';
            const isSquareVisible =
              !fogOfWarEnabled || Boolean(visibilityGrid?.[rowIndex]?.[colIndex]);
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
            const isSelected =
              selectedSquare?.row === rowIndex && selectedSquare?.col === colIndex;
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
                onClick={() => onSquareClick(rowIndex, colIndex)}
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
                    <div
                      style={{
                        position: 'absolute',
                        bottom: '3px',
                        left: '4px',
                        right: '4px',
                        height: '4px',
                        backgroundColor: 'rgba(0, 0, 0, 0.6)',
                        borderRadius: '2px',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          width: `${Math.max(0, (cell.hp / cell.maxHp) * 100)}%`,
                          height: '100%',
                          backgroundColor: cell.color === 'white' ? '#4caf50' : '#f44336',
                          transition: 'width 0.2s ease-in-out',
                        }}
                      />
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}

        <ZoneBombOverlay
          zoneIntervalSec={zoneIntervalSec}
          zoneResetKey={zoneResetKey}
          boardRef={boardRef}
          selectedSquareRef={selectedSquareRef}
          zoneTarget={zoneTarget}
          setZoneTarget={setZoneTarget}
          onZoneCollapse={onZoneCollapse}
        />

        {explosions.map(exp => (
          <img
            key={exp.id}
            src={`/explosion.gif?v=${exp.id}`}
            alt="explosion"
            style={{
              position: 'absolute',
              top: `${(exp.row / 8) * 100}%`,
              left: `${(exp.col / 8) * 100}%`,
              width: '12.5%',
              height: '12.5%',
              pointerEvents: 'none',
              zIndex: 10,
              objectFit: 'cover',
            }}
          />
        ))}

        {lastBombSquare &&
          explosions
            .filter(
              exp =>
                exp.row === lastBombSquare.row && exp.col === lastBombSquare.col
            )
            .map(exp => (
              <img
                key={`bomb-${exp.id}`}
                src={`/explosion.gif?v=bomb-${exp.id}`}
                alt="bomb explosion"
                style={{
                  position: 'absolute',
                  top: `${((lastBombSquare.row + 1) / 8) * 100}%`,
                  left: `${(lastBombSquare.col / 8) * 100}%`,
                  transform: 'translate(-20px, calc(-100% + 15px))',
                  maxWidth: 'calc(14.375% - 8px)',
                  height: '41px',
                  width: 'auto',
                  objectFit: 'contain',
                  objectPosition: 'left bottom',
                  pointerEvents: 'none',
                  zIndex: 15,
                  imageRendering: 'pixelated',
                }}
              />
            ))}
      </div>
    </section>
  );
}