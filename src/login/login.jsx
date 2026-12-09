
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

// awesome and cool quotes
const retroQuotes = [
  //"Voted worst game of 2004!",
  'I think the horse guy is cute',
  //"So freakin' retro",
  "Welcome to my                      game",
  //"What do you think of my drawing i spent a lot of time on it",
  "I think it has a trojan",
  //"So tuff",
  "in loving memory"
];

export function Login() {
  const [usernameInput, setUsernameInput] = useState('');
  const [password, setPassword] = useState('');
  const [loggedInUser, setLoggedInUser] = useState(
    localStorage.getItem('userName') || ''
  );
  const [error, setError] = useState(null);
  const [randomQuote, setRandomQuote] = useState('');
  const navigate = useNavigate();

  // picks a random quote to display
  useEffect(() => {
    const randomIndex = Math.floor(Math.random() * retroQuotes.length);
    setRandomQuote(retroQuotes[randomIndex]);
  }, []);

  const loginUser = () => authenticate('/api/auth/login');
  const createUser = () => authenticate('/api/auth/create');

  const authenticate = async (endpoint) => {
    try {
      const response = await fetch(endpoint, {
        method: 'post',
        body: JSON.stringify({ email: usernameInput, password }),
        headers: { 'Content-type': 'application/json' },
      });
      if (response.status === 200) {
        localStorage.setItem('userName', usernameInput);
        setLoggedInUser(usernameInput);
        navigate('/play');
      } else {
        const body = await response.json();
        setError(body.msg);
      }
    } catch (err) {
      setError('Connection failed.');
    }
  };

  const logoutUser = async () => {
    await fetch('/api/auth/logout', { method: 'delete' }).catch(() => {});
    localStorage.removeItem('userName');
    setLoggedInUser('');
    setPassword('');
    setUsernameInput('');
  };

  return (
    <main className="main-content">

      {/* Authentication Window */}
      <section className="win95-window">

        <div className="window-titlebar">
          <span>USER AUTHENTICATION</span>
          <span className="window-controls">_ □ X</span>
        </div>

        <div className="window-content">

          {loggedInUser ? (
            <div className="d-flex flex-column gap-2 align-items-center w-100">

              <p className="small mb-1">
                Welcome back,
                <strong className="highlight"> {loggedInUser}</strong>!
              </p>

              <div className="d-flex gap-2 w-100">
                <button
                  type="button"
                  onClick={() => navigate('/play')}
                  className="btn btn-sm fw-bold flex-grow-1"
                >
                  Play
                </button>

                <button
                  type="button"
                  onClick={logoutUser}
                  className="btn btn-sm fw-bold flex-grow-1"
                >
                  Logout
                </button>
              </div>

            </div>
          ) : (
            <div className="d-flex flex-column gap-2 w-100">

              <label htmlFor="login-username" style={{ fontSize: '0.55rem' }}>
                Username / Email
              </label>

              <input
                id="login-username"
                type="text"
                className="form-control form-control-sm"
                placeholder="User / Email"
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
              />

              <label htmlFor="login-password" style={{ fontSize: '0.55rem' }}>
                Password
              </label>

              <input
                id="login-password"
                type="password"
                className="form-control form-control-sm"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />

              <div className="d-flex gap-2 w-100 mt-1">
                <button
                  type="button"
                  onClick={loginUser}
                  className="btn btn-sm fw-bold flex-grow-1"
                >
                  Login
                </button>

                <button
                  type="button"
                  onClick={createUser}
                  className="btn btn-sm fw-bold flex-grow-1"
                >
                  Create
                </button>
              </div>

            </div>
          )}

          {error && (
            <div className="alert alert-danger small mt-2 mb-0">
              {error}
            </div>
          )}

          <hr />

          <p className="small mb-0">
            Status:{' '}
            <strong className="highlight">
              {loggedInUser || 'Guest'}
            </strong>
          </p>

        </div>
      </section>

      {/* Main Game Window */}
      <section className="win95-window hero-card">

        <div className="window-titlebar">
          <span>ECHO IGNITION</span>
          <span className="window-controls">_ □ X</span>
        </div>

        <div className="window-content">

          <img
            src="echoignitionLogoPlaceholder.png"
            alt="Echo Ignition Logo - Flamethrower Horse"
            className="app-logo"
          />

          <h2 className="h5">
            Triumph over your enemies
          </h2>

          <p className="small mb-2">
            Welcome to echo ignition, the RPG chess game!
          </p>

          {/* Rotating retro blurb */}
          <div
            style={{
              background: '#c0c0c0',
              color: '#000000',
              padding: '10px',
              marginTop: '10px',
              borderTop: '2px solid #808080',
              borderLeft: '2px solid #808080',
              borderRight: '2px solid #ffffff',
              borderBottom: '2px solid #ffffff',
            }}
          >
            <p
              className="small mb-0"
              style={{
                color: '#000080',
                fontSize: '0.6rem',
                whiteSpace: 'pre-wrap',
                lineHeight: '1.8'
              }}
            >
              {randomQuote}
            </p>
          </div>

        </div>
      </section>

    </main>
  );
}
