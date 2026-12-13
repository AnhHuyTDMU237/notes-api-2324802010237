const app = require('../src/app');
const connectDB = require('../src/db');

// Promise được dùng lại trong cùng một instance serverless.
// Nếu kết nối thất bại, vẫn chuyển request vào Express để /health trả 503.
let ready;

module.exports = async (req, res) => {
  ready ??= connectDB(process.env.MONGODB_URI, 1).catch((error) => {
    ready = undefined;
    console.error('Không kết nối được cơ sở dữ liệu:', error.message);
  });

  await ready;
  return app(req, res);
};
