# Sử dụng image Node.js alpine chính thức (nhẹ và bảo mật)
FROM node:20-alpine

# Thiết lập thư mục làm việc trong container
WORKDIR /app

# Sao chép package.json và package-lock.json để tối ưu hóa cài đặt dependencies
COPY package*.json ./

# Cài đặt dependencies cho môi trường production
RUN npm ci --only=production

# Sao chép mã nguồn của ứng dụng
COPY . .

# Thiết lập biến môi trường chạy ứng dụng trên cổng 6001
ENV PORT=6001
ENV NODE_ENV=production

# Mở cổng 6001
EXPOSE 6001

# Lệnh khởi chạy ứng dụng
CMD ["npm", "start"]
