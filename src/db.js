const mongoose = require('mongoose');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function connectDB(uri = process.env.MONGODB_URI, retries = 5) {
  if (mongoose.connection.readyState === 1) return;
  if (!uri) throw new Error('Thiếu biến môi trường MONGODB_URI');

  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
      console.log('Đã kết nối MongoDB Atlas');
      return;
    } catch (error) {
      if (attempt === retries) throw error;
      // Exponential backoff + jitter để giảm khả năng nhiều instance thử lại cùng lúc.
      const baseWait = 500 * (2 ** attempt);
      const wait = Math.round(baseWait * (0.5 + Math.random()));
      console.warn(`Kết nối MongoDB lần ${attempt} thất bại (${error.message}); thử lại sau ${wait} ms`);
      await sleep(wait);
    }
  }
}

module.exports = connectDB;
