import React from 'react';

export function AbilityAndLogControls({
  activeAbility,
  setActiveAbility,
  chatMessages,
  feedContainerRef,
  onResetLevel,
}) {
  return (
    <>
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
          onClick={onResetLevel}
        >
          Reset
        </button>
      </section>
    </>
  );
}

export function StageSelectPanel({
  levels,
  puzzleData,
  currentLevel,
  loading,
  onFetchDailyPuzzle,
  onLoadBaselineLevel,
  onLoadLevel,
}) {
  const isChessActive = !puzzleData && currentLevel === '0-0';

  return (
    <aside className="card stage-select-panel p-2">
      <div className="window-titlebar mb-2">
        <span>STAGE SELECT</span>
        <span className="window-controls">_ □ X</span>
      </div>

      <button
        type="button"
        className="btn btn-sm win95-btn w-100 mb-2"
        onClick={onFetchDailyPuzzle}
        disabled={loading}
      >
        {loading ? 'Loading...' : 'Daily Puzzle'}
      </button>

      <button
        type="button"
        className={`btn btn-sm win95-btn w-100 mb-2 ${isChessActive ? 'is-active' : ''}`}
        onClick={onLoadBaselineLevel}
        disabled={loading}
      >
        Chess
      </button>

      <div className="stage-grid">
        {levels.map((lvl) => {
          const isActive = !puzzleData && currentLevel === lvl;
          return (
            <button
              key={lvl}
              type="button"
              className={`btn btn-sm win95-btn ${isActive ? 'is-active' : ''}`}
              onClick={() => onLoadLevel(lvl)}
              disabled={loading}
            >
              {lvl}
            </button>
          );
        })}
      </div>
    </aside>
  );
}