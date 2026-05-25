import express from 'express';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;
const DB_FILE_PATH = path.join(__dirname, 'db.json');

// 1. Mở hoàn toàn chính sách CORS (all policy CORS)
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// Phục vụ các file tĩnh trong thư mục public
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

// 2. Cấu hình Rate Limiting để bảo vệ hệ thống
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 phút
  max: 100, // Giới hạn 100 request từ mỗi IP trong windowMs
  standardHeaders: true, // Trả về thông tin giới hạn trong header `RateLimit-*`
  legacyHeaders: false, // Tắt các header cũ `X-RateLimit-*`
  message: {
    status: 429,
    message: 'Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau 15 phút.'
  }
});

// Áp dụng Rate Limit cho tất cả các route API
app.use('/api/', limiter);

// Hàng đợi Promise đảm bảo ghi file đồng thời không bị lỗi (Safe Write Queue)
let writeQueue = Promise.resolve();

/**
 * Hàm sync-order: nhận một đơn hàng bất kỳ dạng any và lưu vào file json
 * @param {any} order 
 * @returns {Promise<any>} Đơn hàng sau khi đã được chuẩn bị và lưu
 */
export async function syncOrder(order) {
  return new Promise((resolve, reject) => {
    writeQueue = writeQueue.then(async () => {
      try {
        let dbData = { orders: [] };
        
        try {
          const fileContent = await fs.readFile(DB_FILE_PATH, 'utf8');
          dbData = JSON.parse(fileContent);
          if (!Array.isArray(dbData.orders)) {
            dbData.orders = [];
          }
        } catch (err) {
          // Nếu file chưa tồn tại hoặc rỗng, dùng giá trị mặc định đã tạo
        }

        // Tạo cấu trúc lưu trữ và tự động gắn ID nếu chưa có
        const preparedOrder = {
          id: order && order.id ? order.id : `ord_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
          data: order, // Lưu trọn vẹn object đơn hàng bất kỳ dưới dạng key data
          syncedAt: new Date().toISOString()
        };

        dbData.orders.push(preparedOrder);
        await fs.writeFile(DB_FILE_PATH, JSON.stringify(dbData, null, 2), 'utf8');
        resolve(preparedOrder);
      } catch (error) {
        reject(error);
      }
    });
  });
}

/**
 * Hàm get-all: lấy toàn bộ các đơn hàng đã được sync
 * @returns {Promise<any[]>} Mảng danh sách các đơn hàng
 */
export async function getAllOrders() {
  try {
    const fileContent = await fs.readFile(DB_FILE_PATH, 'utf8');
    const dbData = JSON.parse(fileContent);
    return dbData.orders || [];
  } catch (err) {
    return [];
  }
}

// --- Định nghĩa các route API ---

// Endpoint POST: Đồng bộ đơn hàng bất kỳ
app.post('/api/sync-order', async (req, res) => {
  try {
    const order = req.body;
    if (!order || Object.keys(order).length === 0) {
      return res.status(400).json({ error: 'Đơn hàng không hợp lệ hoặc bị trống' });
    }
    const savedOrder = await syncOrder(order);
    res.status(201).json({
      success: true,
      message: 'Đồng bộ đơn hàng thành công!',
      order: savedOrder
    });
  } catch (error) {
    res.status(500).json({ error: 'Lỗi trong quá trình đồng bộ đơn hàng: ' + error.message });
  }
});

// Endpoint GET: Lấy tất cả đơn hàng
app.get('/api/orders', async (req, res) => {
  try {
    const orders = await getAllOrders();
    res.json(orders);
  } catch (error) {
    res.status(500).json({ error: 'Lỗi khi lấy danh sách đơn hàng: ' + error.message });
  }
});

// Lắng nghe port
app.listen(PORT, () => {
  console.log(`=========================================`);
  console.log(`Server đang chạy tại http://localhost:${PORT}`);
  console.log(`API Sync Order: POST http://localhost:${PORT}/api/sync-order`);
  console.log(`API Get All: GET http://localhost:${PORT}/api/orders`);
  console.log(`CORS Policy: Đã mở toàn bộ (CORS Open * )`);
  console.log(`Rate Limit: Đã kích hoạt (100 req / 15 phút)`);
  console.log(`=========================================`);
});
