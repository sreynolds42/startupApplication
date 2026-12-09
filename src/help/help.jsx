
import React from 'react';

export function Help() {
  return (
    <main className="main-content">

      {/* Main manual */}
      <section className="win95-window">

        <div className="window-titlebar">
          <span>GAME MANUAL</span>
          <span className="window-controls">_ □ X</span>
        </div>

        <div className="window-content">

          <h3 className="h6 mb-2">
            Welcome to Echo Ignition!
          </h3>

          <p style={{ fontSize: '0.6rem', lineHeight: '1.8' }}>
            A chess-inspired combat game where every piece
            has health, attack power, and special abilities.
          </p>

          <hr />

          <p style={{ fontSize: '0.6rem' }}>
            Select a piece and choose a destination square
            to perform an action.
          </p>

        </div>
      </section>

      {/* HP and attack */}
      <section className="win95-window">

        <div className="window-titlebar">
          <span>HP & ATTACK</span>
          <span className="window-controls">_ □ X</span>
        </div>

        <div className="window-content">

          <p style={{ fontSize: '0.6rem', lineHeight: '1.8' }}>
            Pieces do not immediately capture one another.
            Instead, they reduce their opponent's HP based
            on their attack stat.
          </p>

        </div>
      </section>

      {/* Echo */}
      <section className="win95-window">

        <div className="window-titlebar">
          <span>ECHO ABILITY</span>
          <span className="window-controls">_ □ X</span>
        </div>

        <div className="window-content">

          <h4 className="h6" style={{ color: '#000080' }}>
            Echo
          </h4>

          <p style={{ fontSize: '0.6rem', lineHeight: '1.8' }}>
            A piece that echoes can move through other pieces,
            regardless of their type or color.

            An echoed piece always returns to its original
            position at the end of the turn.
          </p>

        </div>
      </section>

      {/* Ignite */}
      <section className="win95-window">

        <div className="window-titlebar">
          <span>IGNITE ABILITY</span>
          <span className="window-controls">_ □ X</span>
        </div>

        <div className="window-content">

          <h4 className="h6" style={{ color: '#aa0000' }}>
            Ignite
          </h4>

          <p style={{ fontSize: '0.6rem', lineHeight: '1.8' }}>
            A piece that ignites damages its destination
            square and surrounding pieces in a 3x3 area.

            Area damage affects both friendly and enemy
            pieces, so use this ability with caution!
          </p>

        </div>
      </section>

    </main>
  );
}
