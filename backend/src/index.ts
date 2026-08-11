import express from 'express';
import session from 'express-session';
import FileStore from 'session-file-store';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { initSchema } from './db';

// Routes
import { authRouter } from './routes/auth';
import { roundsRouter } from './routes/rounds';
import { customersRouter } from './routes/customers';
import { betsRouter } from './routes/bets';
import { limitsRouter } from './routes/limits';
import { bannedRouter } from './routes/banned';
import { resultsRouter } from './routes/results';
import { reportsRouter } from './routes/reports';
import { uplineRouter } from './routes/upline';
import { exportRouter } from './routes/export';

const app = express();
const PORT = process.env.PORT || 3001;

// Initialize database schema + seed
initSchema();

// Ensure sessions directory exists
const sessionsDir = path.join(__dirname, '../data/sessions');
if (!fs.existsSync(sessionsDir)) {
  fs.mkdirSync(sessionsDir, { recursive: true });
}

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// CORS — allow frontend origin
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true,
}));

// Session with file-based store (pure JS, no native deps)
const SessionFileStore = FileStore(session);
app.use(session({
  store: new SessionFileStore({
    path: sessionsDir,
    ttl: 60 * 60 * 24 * 7, // 7 days
    retries: 0,
    logFn: () => {}, // silence verbose logs
  }),
  secret: process.env.SESSION_SECRET || 'lotto-manager-secret-change-in-production',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    maxAge: 1000 * 60 * 60 * 24 * 7, // 7 days
    sameSite: 'lax',
  },
}));

// API routes
app.use('/api/auth', authRouter);
app.use('/api/rounds', roundsRouter);
app.use('/api/customers', customersRouter);
app.use('/api/bets', betsRouter);
app.use('/api/limits', limitsRouter);
app.use('/api/banned', bannedRouter);
app.use('/api/results', resultsRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/upline', uplineRouter);
app.use('/api/export', exportRouter);

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

// Serve frontend in production
if (process.env.NODE_ENV === 'production') {
  const frontendDist = path.join(__dirname, '../../frontend/dist');
  app.use(express.static(frontendDist));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`🎰 LottoManager backend running on http://localhost:${PORT}`);
  console.log(`   Default login: admin / admin1234`);
});

export default app;
