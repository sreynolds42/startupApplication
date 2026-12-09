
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
            Instead, they must battle, and the winner takes the spot.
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
            A piece that echoes moves through all other pieces but will return to its original space, allowing it to attack at range.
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
            A piece that ignites deals its damage in a 3x3 area to all pieces, friendly or hostile.
          </p>

        </div>
      </section>

    </main>
  );
}
