
import React, { useState, useEffect } from 'react';

export function Stats() {
  const [username, setUsername] = useState('Guest');

  const [userStats, setUserStats] = useState({
    wins: 0,
    losses: 0,
    totalDamage: 0,
    piecesDestroyed: 0,
    pieceKills: {
      Pawn: 0,
      Knight: 0,
      Bishop: 0,
      Rook: 0,
      Queen: 0
    }
  });

  useEffect(() => {
    const savedUser = localStorage.getItem('userName') || 'Guest';
    setUsername(savedUser);

    if (savedUser !== 'Guest') {
      fetch('/api/stats')
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data) {
            setUserStats(prev => ({ ...prev, ...data }));
          }
        })
        .catch(() => {});
    }
  }, []);

  const totalGames = userStats.wins + userStats.losses;

  const winRate = totalGames > 0
    ? ((userStats.wins / totalGames) * 100).toFixed(1)
    : '0.0';

  return (
    <main className="main-content">

      {/* Player profile */}
      <section className="win95-window">

        <div className="window-titlebar">
          <span>PLAYER PROFILE</span>
          <span className="window-controls">_ □ X</span>
        </div>

        <div className="window-content">
          <p className="mb-0" style={{ fontSize: '0.65rem' }}>
            Logged in as:
          </p>

          <h3 className="h6 mt-2 mb-0 highlight">
            {username}
          </h3>
        </div>

      </section>

      {/* Lifetime combat record */}
      <section className="win95-window">

        <div className="window-titlebar">
          <span>LIFETIME COMBAT RECORD</span>
          <span className="window-controls">_ □ X</span>
        </div>

        <div className="window-content">

          <div className="stats-grid">

            <div className="stat-box">
              <span className="stat-label">Wins / Losses</span>
              <span className="stat-value">
                {userStats.wins} / {userStats.losses}
              </span>
            </div>

            <div className="stat-box">
              <span className="stat-label">Win Rate</span>
              <span className="stat-value">
                {winRate}%
              </span>
            </div>

            <div className="stat-box">
              <span className="stat-label">Total Damage</span>
              <span className="stat-value">
                {userStats.totalDamage.toLocaleString()}
              </span>
            </div>

            <div className="stat-box">
              <span className="stat-label">Pieces Destroyed</span>
              <span className="stat-value">
                {userStats.piecesDestroyed}
              </span>
            </div>

          </div>

        </div>
      </section>

      {/* Piece performance */}
      <section className="win95-window">

        <div className="window-titlebar">
          <span>PIECE PERFORMANCE</span>
          <span className="window-controls">_ □ X</span>
        </div>

        <div className="window-content">

          <table
            className="table table-striped align-middle mb-2"
            style={{ fontSize: '0.65rem' }}
          >
            <thead>
              <tr>
                <th>Piece</th>
                <th>Kills</th>
              </tr>
            </thead>

            <tbody>
              {Object.entries(userStats.pieceKills || {}).map(
                ([piece, kills]) => (
                  <tr key={piece}>
                    <td>{piece}</td>
                    <td>{kills}</td>
                  </tr>
                )
              )}
            </tbody>
          </table>

          <p className="mb-0 text-secondary"
            style={{ fontSize: '0.5rem' }}>
            Backend Service Data
          </p>

        </div>
      </section>

    </main>
  );
}
