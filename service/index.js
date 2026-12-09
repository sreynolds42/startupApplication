const cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs');
const express = require('express');
const uuid = require('uuid');
const path = require('path');
const { MongoClient } = require('mongodb');
const config = require('./dbConfig.json');
const app = express();
const { peerProxy } = require('./peerProxy');

const authCookieName = 'token';

const url = `mongodb+srv://${config.userName}:${config.password}@${config.hostname}`;
const client = new MongoClient(url);
const db = client.db('startup');
const userCollection = db.collection('user');
const statsCollection = db.collection('stats');

const DEFAULT_STATS = {
  kingsTaken: 0,
  totalDamage: 0,
  piecesDestroyed: 0,
  abilityUses: { echo: 0, ignite: 0 },
  pieceKills: {
    Pawn: 0,
    Checker: 0,
    Knight: 0,
    Bishop: 0,
    Rook: 0,
    Queen: 0,
  },
};

(async function testConnection() {
  try {
    await db.command({ ping: 1 });
  } catch (ex) {
    console.log(`Unable to connect to database with ${url} because ${ex.message}`);
    process.exit(1);
  }
})();

const port = process.argv.length > 2 ? process.argv[2] : 4000;

app.use(express.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

var apiRouter = express.Router();
app.use(`/api`, apiRouter);

// CreateAuth a new user
apiRouter.post('/auth/create', async (req, res) => {
  if (await findUser('email', req.body.email)) {
    res.status(409).send({ msg: 'Existing user' });
  } else {
    const user = await createUser(req.body.email, req.body.password);
    setAuthCookie(res, req, user.token);
    res.send({ email: user.email });
  }
});

// GetAuth login an existing user
apiRouter.post('/auth/login', async (req, res) => {
  const user = await findUser('email', req.body.email);
  if (user) {
    if (await bcrypt.compare(req.body.password, user.password)) {
      user.token = uuid.v4();
      await userCollection.updateOne({ email: user.email }, { $set: { token: user.token } });
      setAuthCookie(res, req, user.token);
      res.send({ email: user.email });
      return;
    }
  }
  res.status(401).send({ msg: 'Unauthorized' });
});

// DeleteAuth logout a user
apiRouter.delete('/auth/logout', async (req, res) => {
  const user = await findUser('token', req.cookies[authCookieName]);
  if (user) {
    await userCollection.updateOne({ email: user.email }, { $unset: { token: '' } });
  }
  res.clearCookie(authCookieName);
  res.status(204).end();
});

// Middleware to verify authorization
const verifyAuth = async (req, res, next) => {
  const user = await findUser('token', req.cookies[authCookieName]);
  if (user) {
    req.user = user;
    next();
  } else {
    res.status(401).send({ msg: 'Unauthorized' });
  }
};

function normalizeStatsDoc(saved) {
  return {
    ...DEFAULT_STATS,
    ...(saved || {}),
    kingsTaken:
      typeof saved?.kingsTaken === 'number'
        ? saved.kingsTaken
        : (typeof saved?.wins === 'number' ? saved.wins : 0),
    abilityUses: {
      ...DEFAULT_STATS.abilityUses,
      ...(saved?.abilityUses || {}),
    },
    pieceKills: {
      ...DEFAULT_STATS.pieceKills,
      ...(saved?.pieceKills || {}),
    },
  };
}

// Get User Stats
apiRouter.get('/stats', verifyAuth, async (req, res) => {
  const saved = await statsCollection.findOne({ email: req.user.email });
  res.send(normalizeStatsDoc(saved));
});

// Update User Stats
apiRouter.post('/stats', verifyAuth, async (req, res) => {
  const incoming = { ...(req.body || {}) };
  delete incoming._id;
  delete incoming.email;

  await statsCollection.updateOne(
    { email: req.user.email },
    {
      $setOnInsert: { email: req.user.email },
      $set: incoming,
    },
    { upsert: true }
  );

  const updated = await statsCollection.findOne({ email: req.user.email });
  res.send(normalizeStatsDoc(updated));
});

// Default error handler
app.use(function (err, req, res, next) {
  res.status(500).send({ type: err.name, message: err.message });
});

// Return the application's default page if unknown
app.use((_req, res) => {
  res.sendFile('index.html', { root: path.join(__dirname, 'public') });
});

async function createUser(email, password) {
  const passwordHash = await bcrypt.hash(password, 10);
  const user = {
    email: email,
    password: passwordHash,
    token: uuid.v4(),
  };
  await userCollection.insertOne(user);
  return user;
}

async function findUser(field, value) {
  if (!value) return null;
  return userCollection.findOne({ [field]: value });
}

function setAuthCookie(res, req, authToken) {
  const isSecure = Boolean(req?.secure || req?.headers?.['x-forwarded-proto'] === 'https');
  res.cookie(authCookieName, authToken, {
    maxAge: 1000 * 60 * 60 * 24 * 365,
    secure: isSecure,
    httpOnly: true,
    sameSite: 'strict',
  });
}

const httpServer = app.listen(port, () => {
  console.log(`Listening on port ${port}`);
});

peerProxy(httpServer);