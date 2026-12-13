const express = require('express');
const os = require('os');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');

const notesRouter = require('./routes/notes');
const authRouter = require('./routes/auth');
const { metricsMiddleware, renderMetrics } = require('./metrics');

mongoose.set('sanitizeFilter', true);

const app = express();
app.set('trust proxy', 1);
app.use(helmet());
app.use(metricsMiddleware);
app.use(express.json({ limit: '100kb' }));

app.get('/', (req, res) => {
  res.json({
    message: 'Xin chào từ đám mây!',
    host: os.hostname(),
    platform: `${os.type()} ${os.release()}`,
    cpus: os.cpus().length,
    memoryGB: Number((os.totalmem() / 1024 ** 3).toFixed(1)),
    uptimeSec: Math.round(os.uptime()),
    time: new Date().toISOString()
  });
});

// Liveness/readiness: MongoDB là phụ thuộc bắt buộc của API ghi chú.
app.get('/health', (req, res) => {
  const dbUp = mongoose.connection.readyState === 1;
  const status = dbUp ? 'ok' : 'degraded';
  res.status(dbUp ? 200 : 503).json({
    status,
    db: dbUp ? 'up' : 'down',
    uptimeSec: Math.round(process.uptime()),
    version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || 'local'
  });
});

// Không công khai số đo nội bộ trên Vercel mặc định.
if (process.env.ENABLE_METRICS === 'true') {
  app.get('/metrics', (req, res) => {
    res.type('text/plain; version=0.0.4; charset=utf-8').send(renderMetrics());
  });
}

app.use('/auth', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Quá nhiều lần đăng nhập/đăng ký. Thử lại sau 15 phút.' }
}), authRouter);

app.use('/api/notes', notesRouter);

app.use((error, req, res, next) => {
  if (error.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ message: 'File vượt quá giới hạn 2 MB' });
  }
  if (error.name === 'CastError') {
    return res.status(400).json({ message: 'ID không hợp lệ' });
  }
  if (error.name === 'ValidationError') {
    return res.status(400).json({ message: error.message });
  }
  console.error(error);
  res.status(500).json({ message: 'Lỗi máy chủ' });
});

module.exports = app;
