import React, { useState, useEffect } from 'react';

const DEFAULT_PIECE_KILLS = {
  Pawn: 0,
  Checker: 0,
  Knight: 0,
  Bishop: 0,
  Rook: 0,
  Queen: 0,
};

const DEFAULT_ABILITY_USES = {
  echo: 0,
  ignite: 0,
};

export function Stats() {
  const [username, setUsername] = useState('Guest');

  const [userStats, setUserStats] = useState({
    kingsTaken: 0,
    totalDamage: 0,
    piecesDestroyed: 0,
    abilityUses: { ...DEFAULT_ABILITY_USES },
    pieceKills: { ...DEFAULT_PIECE_KILLS },
  });

  useEffect(() => {
    const savedUser = localStorage.getItem('userName') || 'Guest';
    setUsername(savedUser);

    if (savedUser !== 'Guest') {
      fetch('/api/stats')
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          const payload = data?.stats || data;
          if (!payload) return;

          setUserStats((prev) => ({
            ...prev,
            ...payload,
            kingsTaken:
              typeof payload.kingsTaken === 'number'
                ? payload.kingsTaken
                : (typeof payload.wins === 'number' ? payload.wins : prev.kingsTaken),
            abilityUses: {
              ...DEFAULT_ABILITY_USES,
              ...(prev.abilityUses || {}),
              ...(payload.abilityUses || {}),
            },
            pieceKills: {
              ...DEFAULT_PIECE_KILLS,
              ...(prev.pieceKills || {}),
              ...(payload.pieceKills || {}),
            },
          }));
        })
        .catch((err) => {
          console.error('Failed to load stats:', err);
        });
    }
  }, []);

  const echoCount = userStats.abilityUses?.echo || 0;
  const igniteCount = userStats.abilityUses?.ignite || 0;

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

          <h3 className="h6 mt-2 mb-0 highlight">{username}</h3>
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
              <span className="stat-label">Echo / Ignite</span>
              <span className="stat-value">
                {echoCount} / {igniteCount}
              </span>
            </div>

            <div className="stat-box">
              <span className="stat-label">Kings Taken</span>
              <span className="stat-value">{userStats.kingsTaken || 0}</span>
            </div>

            <div className="stat-box">
              <span className="stat-label">Total Damage</span>
              <span className="stat-value">
                {(userStats.totalDamage || 0).toLocaleString()}
              </span>
            </div>

            <div className="stat-box">
              <span className="stat-label">Pieces Destroyed</span>
              <span className="stat-value">{userStats.piecesDestroyed || 0}</span>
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
              {Object.entries(userStats.pieceKills || DEFAULT_PIECE_KILLS).map(
                ([piece, kills]) => (
                  <tr key={piece}>
                    <td>{piece}</td>
                    <td>{kills}</td>
                  </tr>
                )
              )}
            </tbody>
          </table>

          <p className="mb-0 text-secondary" style={{ fontSize: '0.5rem' }}>
            Backend Service Data
          </p>
        </div>
      </section>
    </main>
  );
}