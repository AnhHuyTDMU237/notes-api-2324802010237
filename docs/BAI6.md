# Bài 6 – Giám sát, chịu lỗi và đảm bảo chất lượng dịch vụ

**Repository:** https://github.com/AnhHuyTDMU237/notes-api-2324802010237  
**API Vercel:** https://notes-api-2324802010237.vercel.app  
**Ngày chuẩn bị báo cáo:** 13/12/2026

> **Trạng thái số liệu:** Mã nguồn và cấu hình được chuẩn bị trong repository. Các số liệu phụ thuộc lần chạy thật (k6, UptimeRobot, thời gian gây lỗi Atlas) chưa được thu thập trong phiên chỉnh sửa GitHub này. Vì vậy không ghi số giả; điền số đo vào các ô “Chưa đo” sau khi thực hiện lệnh trong README.

## 1. Phần A – Health check và chịu lỗi

- `GET /health` trả HTTP 200 khi Mongoose ở trạng thái connected (`readyState === 1`).
- Khi MongoDB không kết nối, trả HTTP 503 cùng JSON `status: degraded`, `db: down`.
- Kết nối MongoDB thử tối đa 5 lần ở tiến trình thường; khoảng chờ tăng theo exponential backoff và có jitter.
- Vercel chỉ thử kết nối 1 lần cho mỗi lần khởi tạo instance; lỗi kết nối không làm handler ném lỗi trước khi Express xử lý `/health`.
- Supabase không nằm trong readiness check vì chỉ phục vụ chức năng tệp đính kèm, không phải đường đi bắt buộc của mọi request.

## 2. Phần B – Prometheus và Grafana

### Khởi chạy stack trên Codespaces

1. Tạo `.env` từ `.env.example`, điền các giá trị thật của MongoDB Atlas, Supabase và JWT. Không commit `.env`.
2. Chạy:

```bash
docker compose up -d --build
docker compose ps
curl -i http://localhost:3000/health
```

3. Mở port 9090 trong Codespaces, vào **Status → Targets**, xác nhận job `notes-api` là UP.
4. Mở port 3001, đăng nhập bằng `admin` và mật khẩu trong `GRAFANA_ADMIN_PASSWORD`; thêm Prometheus datasource `http://prometheus:9090`.
5. Tạo 4 panel theo PromQL bên dưới. Sau đó mới chạy k6 để có dữ liệu chuỗi thời gian.


Endpoint `/metrics` chỉ hoạt động khi `ENABLE_METRICS=true`. Mặc định không bật trên Vercel.

Các metric được xuất:
- `http_request_duration_seconds`: histogram thời gian HTTP theo method, route và status.
- `process_resident_memory_bytes`: RSS tiến trình.
- `process_uptime_seconds` và `nodejs_heap_size_used_bytes`.

Prometheus scrape mỗi 5 giây. Trong Grafana, thêm Prometheus datasource URL `http://prometheus:9090`.

### PromQL cho dashboard

| Panel | PromQL |
|---|---|
| Lưu lượng theo route (req/s) | `sum(rate(http_request_duration_seconds_count[1m])) by (route)` |
| Độ trễ p95 (giây) | `histogram_quantile(0.95, sum(rate(http_request_duration_seconds_bucket[1m])) by (le))` |
| Tỉ lệ lỗi 5xx | `sum(rate(http_request_duration_seconds_count{status=~"5.."}[1m])) / clamp_min(sum(rate(http_request_duration_seconds_count[1m])), 1e-9)` |
| Bộ nhớ tiến trình (byte) | `process_resident_memory_bytes` |

> Lưu ý triển khai: metric histogram trong phiên bản này được ghi trực tiếp để không làm lệch package-lock hiện có của bài 5. Nếu yêu cầu chấm bắt buộc thư viện `prom-client`, chạy `npm install prom-client` trong Codespace rồi commit đồng thời `package.json` và `package-lock.json`.

## 3. Phần C – k6 và SLO

### Lệnh chạy k6

Lấy JWT theo đúng luồng đăng nhập của Bài 4, rồi chạy trong Codespace:

```bash
export TOKEN='JWT_THAT_YOU_OBTAINED'
docker run --rm -i --network host \
  -e BASE_URL=http://localhost:3000 \
  -e TOKEN="$TOKEN" \
  grafana/k6 run - < monitoring/load.js
```

Chạy lần thứ hai với JWT được cấp từ Vercel:

```bash
export TOKEN='VERCEL_JWT'
docker run --rm -i --network host \
  -e BASE_URL=https://notes-api-2324802010237.vercel.app \
  -e TOKEN="$TOKEN" \
  grafana/k6 run - < monitoring/load.js
```

Giữ nguyên 10 VU như đề bài; không tăng tải. Endpoint là `/api/notes`, phù hợp với route thực tế trong ứng dụng.


Tệp chạy tải: `monitoring/load.js`. Kịch bản dùng 10 VU, giữ tải 40 giây, p95 < 800 ms và lỗi < 1%. Endpoint dùng là `/api/notes` (đúng prefix API hiện tại trong source).

### Kết quả đo thực tế

| Chỉ tiêu | Mục tiêu | Compose (Codespace) | Vercel |
|---|---:|---:|---:|
| Độ trễ p95 | < 800 ms | Chưa đo | Chưa đo |
| Tỉ lệ request lỗi | < 1% | Chưa đo | Chưa đo |
| Threshold k6 | Cả 2 threshold PASS | Chưa chạy | Chưa chạy |

Không suy ra kết quả tải từ cấu hình. Kết quả phải lấy từ summary cuối của k6 sau khi chạy.

## 4. Phần D – UptimeRobot và diễn tập sự cố

### Cấu hình monitor

Trong UptimeRobot, tạo HTTP(s) monitor với URL `https://notes-api-2324802010237.vercel.app/health`, chu kỳ 5 phút và cảnh báo email. Tạo Status Page riêng, sau đó ghi URL thật vào bảng kết quả bên dưới.


- Tạo HTTP(s) monitor trỏ tới `https://notes-api-2324802010237.vercel.app/health`, chu kỳ 5 phút.
- Tạo Status Page và lưu URL vào phần nộp bài.
- Sự cố cục bộ: `docker compose stop api`, quan sát target DOWN; phục hồi bằng `docker compose start api`.
- Sự cố Atlas: ghi T0 khi xóa allowlist, T1 khi nhận cảnh báo, T2 khi health trở lại 200 sau khi khôi phục allowlist.

| Chỉ tiêu | Mục tiêu | Kết quả |
|---|---:|---|
| Uptime 24 giờ | ≥ 99% | Chưa có dữ liệu 24 giờ |
| MTTD sự cố Atlas | ≤ 10 phút | Chưa đo (T1 − T0) |
| MTTR sự cố Atlas | ≤ 15 phút | Chưa đo (T2 − T0) |
| Status page | Có URL công khai | Chưa tạo |

Công thức:
- **MTTD = T1 − T0** (thời gian từ lúc gây lỗi đến khi nhận cảnh báo).
- **MTTR = T2 − T0** (theo định nghĩa của đề: thời gian từ lúc gây lỗi đến khi dịch vụ phục hồi).

## 5. Điểm kiểm tra

### Kết quả kiểm thử mã nguồn

GitHub Actions CI của commit báo cáo Bài 6 đã chạy các bước cài dependency, `npm test` và audit dependency production thành công. Đây là kết quả kiểm tra tự động của repository, không thay thế cho phép đo k6, UptimeRobot hoặc diễn tập mất kết nối Atlas.


| Điểm kiểm tra | Trạng thái | Bằng chứng cần lưu |
|---|---|---|
| `/health` 200 khi DB up, 503 khi DB down | Đã triển khai trong mã; cần kiểm tra runtime | Hai ảnh/curl response |
| Grafana đủ 4 panel có dữ liệu k6 | Cấu hình truy vấn đã có; chờ chạy | Ảnh dashboard sau k6 |
| k6 có kết quả threshold cho Compose | Chưa chạy | Terminal summary |
| k6 có kết quả threshold cho Vercel | Chưa chạy | Terminal summary |
| UptimeRobot gửi email cảnh báo | Chưa diễn tập | Email alert |
| Status page | Chưa tạo | URL status page |
| Bảng SLO | Đã tạo, số đo còn trống | Điền số liệu thực tế |

## 6. Câu hỏi phản biện

### Câu 1. Chu kỳ 5 phút của UptimeRobot miễn phí đặt giới hạn dưới nào cho MTTD? Muốn phát hiện trong 1 phút thì phải trả giá gì?

Với chu kỳ kiểm tra 5 phút, độ trễ phát hiện do lịch polling có thể gần 0 đến 5 phút; nếu sự cố xảy ra ngay sau lần kiểm tra thành công thì lần kiểm tra kế tiếp có thể mất gần 5 phút mới phát hiện. Đây là giới hạn lý thuyết của chu kỳ, chưa tính thời gian gửi email và xử lý cảnh báo. Muốn kiểm tra mỗi phút phải dùng gói có chu kỳ 1 phút nếu nhà cung cấp áp dụng giới hạn đó cho gói trả phí; chi phí là phí thuê bao cao hơn. Cần đối chiếu bảng giá hiện hành của UptimeRobot trước khi ghi giá tiền cụ thể.

### Câu 2. Vì sao /health chỉ kiểm tra MongoDB mà không gọi Supabase? Nếu kiểm tra mọi phụ thuộc thì có rủi ro gì?

MongoDB là phụ thuộc cốt lõi của API ghi chú: mất MongoDB khiến các thao tác đọc/ghi ghi chú không thể hoạt động. Supabase chỉ được dùng cho luồng tệp đính kèm; nếu Supabase lỗi nhưng CRUD ghi chú vẫn hoạt động thì không nên đánh dấu toàn bộ API là unavailable. Nếu health check gọi mọi phụ thuộc, một dịch vụ phụ bị lỗi có thể làm load balancer loại bỏ instance vẫn còn phục vụ được chức năng chính. Việc gọi mạng tới tất cả phụ thuộc ở mỗi lần health check còn làm tăng tải và tạo thêm điểm lỗi. Có thể tách `/health/live` (tiến trình còn sống) và `/health/ready` (các phụ thuộc bắt buộc), hoặc báo trạng thái phụ thuộc tùy chọn riêng.

### Câu 3. Thử lại có lùi thời gian giúp gì khi Atlas chập chờn, và gây hại gì khi hàng nghìn phiên bản cùng thử lại một lúc? Đề xuất cải tiến.

Exponential backoff làm khoảng chờ tăng dần giữa các lần thử, giảm việc liên tục gửi request vào Atlas đang quá tải hoặc mất kết nối tạm thời. Tuy nhiên, nếu nhiều instance cùng bắt đầu thử lại theo một lịch giống nhau, chúng có thể đồng loạt gửi request tại cùng thời điểm (thundering herd), khiến Atlas quá tải hơn. Cải tiến gồm thêm jitter ngẫu nhiên, giới hạn số lần thử, timeout tổng, circuit breaker, giới hạn concurrency và chỉ retry lỗi tạm thời. Không nên retry lỗi cấu hình như URI sai hoặc xác thực sai liên tục.

## 7. Tài liệu và ảnh minh chứng cần nộp

- Ảnh Prometheus **Status → Targets** có job `notes-api` UP.
- Ảnh dashboard Grafana đủ 4 panel, thời gian đo trùng với lần chạy k6.
- Terminal summary k6 của Codespace và Vercel.
- Email cảnh báo UptimeRobot và URL Status Page.
- Hai response `/health` (200 và 503).
- Bảng SLO hoàn chỉnh có timestamp T0, T1, T2 và phép tính MTTD/MTTR.
