const app = require('../src/app');
const connectDB = require('../src/db');

// Giữ Promise kết nối ở phạm vi module để tái sử dụng trong cùng một
// instance serverless, thay vì mở kết nối mới cho từng request.
let ready;

module.exports = async (req, res) => {
  ready ??= connectDB().catch((error) => {
    ready = undefined; // Cho phép request tiếp theo thử kết nối lại.
    throw error;
  });

  await ready;
  return app(req, res);
};
