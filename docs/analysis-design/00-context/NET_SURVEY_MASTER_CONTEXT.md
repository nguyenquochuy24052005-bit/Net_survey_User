# NET SURVEY — MASTER PROJECT CONTEXT (ĐỀ TÀI N2.3)

**Phiên bản:** 1.6 (Cập nhật đồng bộ `DL-048`–`DL-058` & Tiến độ đóng mốc Tuần 6 — 13/12/2026)  
**Ngày lập:** 27/11/2026 (Cập nhật: 13/12/2026)  
**Đối tượng sử dụng:** Nhóm phát triển (Huy, Sơn, Đức), Giảng viên/Mentor, và AI Coding/Analysis Assistant  
**Trạng thái & Giai đoạn hiện tại:** Đã hoàn tất 100% Giai đoạn Phân tích & Thiết kế (đóng mốc Tuần 6 HKDN ngày 12/12/2026) — **Chính thức chuyển sang Giai đoạn Lập trình (Implementation)** từ Tuần 7 (13/12/2026).  
**Tài liệu đối chiếu đi kèm:** [DECISION_LOG.md](./DECISION_LOG.md)

> **Nguyên tắc đọc tài liệu:** Mọi thông tin đều được gắn nhãn trạng thái xác thực (`CONFIRMED`, `PROPOSED`, `PENDING`, `REJECTED`). Tuyệt đối không coi nội dung `PROPOSED` hoặc `PENDING` là quyết định chính thức khi chưa có xác nhận. Khi thiếu căn cứ, ghi rõ `CHƯA ĐỦ DỮ LIỆU ĐỂ XÁC ĐỊNH`.

---

## 1. Tổng quan

- **Tên dự án:** **Net Survey** (mã đề tài **N2.3**). `CONFIRMED`
- **Tên đề tài:** Xây dựng ứng dụng khảo sát chất lượng mạng trên bản đồ. `CONFIRMED`
- **Mô hình hệ thống:** Crowdsourced Network Experience — ứng dụng web dạng **PWA** gồm 2 phân hệ:
  - **Web User:** PWA công khai dành cho người dùng cuối tự đo tốc độ mạng (qua LibreSpeed tự host), gửi khảo sát trải nghiệm tùy chọn và xem bản đồ chất lượng mạng ẩn danh. **Không yêu cầu đăng nhập tài khoản.** `CONFIRMED`
  - **Web Admin:** PWA quản trị dành cho cán bộ quản lý/vận hành đăng nhập (1 cấp quyền duy nhất) để theo dõi bản đồ, xem bảng xếp hạng khu vực, kiểm duyệt dữ liệu đo, quản lý tài khoản Admin, chuyển chế độ hệ thống (`DEMO`/`PRODUCTION`), chỉnh cấu hình và xuất báo cáo. `CONFIRMED`
- **Giai đoạn sản phẩm:** Proof of Concept (PoC) / Khóa luận. `CONFIRMED`

---

## 2. Mục tiêu

1. **Kết hợp đo kiểm khách quan và trải nghiệm chủ quan:** Thu thập đồng thời 4 thông số kỹ thuật (`Ping`, `Jitter`, `Download`, `Upload`) gắn với cảm nhận thực tế (điểm hài lòng 1–5 sao và hoạt động bị ảnh hưởng) theo từng phiên đo. `CONFIRMED`
2. **Bảo vệ quyền riêng tư theo Nghị định 13/2023/NĐ-CP:** Không thu thập định danh cá nhân, không lưu IP thô, không lưu tọa độ GPS gốc; lượng tử hóa vị trí thành **ô lục giác Uber H3 Res 9 (cạnh ~175 m)** ngay tại trình duyệt và chỉ hiển thị khu vực đạt ngưỡng ẩn danh tối thiểu ≥ 5 phiên hợp lệ (`DL-055`). `CONFIRMED`
3. **Đảm bảo tính chính xác thống kê:** Phát hiện và tách riêng các mẫu đo chạm trần băng thông máy chủ (`CAPPED`), mẫu đo gián đoạn (`PARTIAL`), và mẫu nghi vấn trùng lặp/bất thường (`FLAGGED`) để tránh làm sai lệch thống kê khu vực. `CONFIRMED`
4. **Giải quyết bài toán thưa dữ liệu (Cold-start):** Hỗ trợ song song chế độ vận hành thực tế (`PRODUCTION`) và chế độ trình diễn/kiểm thử (`DEMO`) mà không làm thay đổi dữ liệu gốc trong cơ sở dữ liệu. `CONFIRMED`
5. **Tạo bộ tài liệu thiết kế liên kết xuyên suốt:** `Yêu cầu nghiệp vụ → Web User Features → Screen Map Figma → ERD (DBML) → Data Dictionary → API Endpoints`. `CONFIRMED`

---

## 3. Phạm vi

### 3.1. Trong phạm vi (In-Scope) — `CONFIRMED`
- **Web User (PWA):**
  - Modal thông báo & đồng ý quyền riêng tư lần đầu (kèm popup Chính sách quyền riêng tư).
  - Khai báo thông tin kết nối bắt buộc trước khi đo (nhớ lựa chọn gần nhất cục bộ).
  - Cung cấp vị trí theo 3 trường hợp (`DL-055`, `DL-057`, `DL-058`): GPS → **Uber H3 Res 9 (cạnh ~175 m)** ngay tại Client; Chọn thủ công (`WU-M03`) theo **Tìm kiếm Phường/Xã toàn quốc 3.321 đơn vị** (kèm dòng phụ Tỉnh/TP & nhấn badge trùng tên; giữ chạm bản đồ 34 Tỉnh → Phường dự phòng) **→ Chạm chọn ô lục giác H3 Res 9 (~175 m)** có tâm thuộc Phường đang chọn; hoặc Từ chối cả hai (`NONE`).
  - Đo tốc độ tự động bằng 1 nút (`Ping → Jitter → Download → Upload`) qua LibreSpeed, xử lý gián đoạn/tiếp tục trong hạn phiên 10 phút, xử lý hàng chờ `QUEUED` và nhãn `CAPPED`.
  - Phiếu khảo sát trải nghiệm tùy chọn sau đo (1–5 sao, 7 hoạt động bị ảnh hưởng).
  - Bản đồ chất lượng mạng thống nhất 2 góc nhìn trên **cùng 1 tập dữ liệu (`GPS + MANUAL`)**: Lớp Ô lục giác ~175 m (H3 Res 9) và Lớp Tổng quan Phường/Xã (`DL-055`), bộ lọc đa tiêu chí (Khu vực gọn 2 ô gồm Dropdown 34 Tỉnh/TP + Combobox tìm kiếm Phường/Xã toàn quốc theo `DL-057`), lớp viền ranh giới nền theo mức zoom (`DL-058`), chi tiết ô/khu vực, ngưỡng hiển thị ≥ 5 phiên.
  - Lịch sử đo cục bộ trên trình duyệt (tối đa 200 bản ghi quay vòng, cho phép người dùng tự xóa).
  - Hỗ trợ cài đặt PWA (HTTPS).
- **Web Admin (PWA):**
  - Đăng nhập/đăng xuất, đổi mật khẩu, tạo tài khoản Admin mới, khóa/mở khóa tài khoản Admin (1 cấp quyền).
  - Quản lý dữ liệu đo: xem 100% bản ghi, lọc đa tiêu chí, đánh dấu `INVALID` kèm lý do, hoàn tác về `VALID`, ghi nhật ký `moderation_logs` (không sửa/xóa cứng dữ liệu gốc).
  - Bản đồ thống kê (áp ngưỡng ≥ 5, hỗ trợ gom cụm H3 Res 9 → 8 → 7 → 6 và lọc `locationType`) và Bảng xếp hạng khu vực theo 1 chỉ số đơn lẻ (có nút gạt `groupBy`: **Phường/Xã** | **Ô H3 Res 9**, dùng chung 1 tập dữ liệu `GPS + MANUAL` theo `DL-055`).
  - Quản lý cấu hình hệ thống: chuyển đổi `DEMO`/`PRODUCTION`, cấu hình ngưỡng `CAPPED`, quy tắc `FLAGGED`, tham số Rate Limiting.
  - Xuất dữ liệu đo thô ra **CSV** (gồm cột `h3_index`) và xuất báo cáo thống kê tổng hợp ra **Excel (.xlsx)** (hoặc PDF).

### 3.2. Ngoài phạm vi (Out-of-Scope) — `REJECTED` / Hoãn
- Đăng ký/đăng nhập người dùng Web User; đồng bộ lịch sử đo đa thiết bị.
- Nộp phiếu khảo sát độc lập không gắn với phiên đo.
- Ô nhập văn bản tự do (free-text) trong phiếu khảo sát.
- Phân loại cứng khu vực thành "Tốt / Trung bình / Kém" hoặc tính điểm chất lượng tổng hợp (Composite Score).
- Chọn vị trí cấp Khu phố / Thôn / Ấp hoặc "khu vực rộng nhóm tự định nghĩa".
- Giao diện Web Admin upload/import file CSV (dữ liệu `SIMULATED`, `PUBLIC` nạp qua Database Seed Script; nguồn dữ liệu `VNPT` bị loại bỏ theo `DL-048`).
- Quản lý tiến độ xử lý/khắc phục sự cố tại khu vực.
- Quên mật khẩu qua email và xác thực 2 lớp (2FA) cho Admin.
- Dark Mode và đa ngôn ngữ (chỉ Light Mode, chỉ Tiếng Việt).
- Tự động đọc thông số vô tuyến (RSRP, SINR, Cell ID, tên nhà mạng) từ trình duyệt.
- *(Ghi chú chuyển giai đoạn `DL-056`: Quy tắc "không viết code ứng dụng trong giai đoạn thiết kế" đã kết thúc cùng mốc Tuần 6 ngày 12/12/2026; từ Tuần 7 chính thức lập trình mã nguồn sản phẩm theo đúng phạm vi Mục 3.1).*

---

## 4. Actor

| Actor / Thành phần | Loại | Vai trò & Quyền hạn | Giới hạn chính | Trạng thái |
| :--- | :--- | :--- | :--- | :---: |
| **Web User** | Người dùng ẩn danh | Đồng ý quyền riêng tư, khai báo kết nối, chọn vị trí, chạy đo mạng, gửi kết quả, gửi tối đa 1 khảo sát/phiên, xem & lọc bản đồ (các vùng đủ ngưỡng ≥ 5), xem/xóa lịch sử cục bộ, cài PWA. | Không đăng nhập; không nộp khảo sát độc lập; chịu Rate Limit; chỉ thấy ô/khu vực đủ ngưỡng ≥ 5. | `CONFIRMED` |
| **Admin** | Quản trị viên (1 cấp) | Đăng nhập, đổi mật khẩu, tạo/khóa/mở khóa Admin khác; xem 100% dữ liệu đo ở bảng quản lý; kiểm duyệt (`INVALID`/hoàn tác); xem bản đồ thống kê & xếp hạng khu vực; chuyển `DEMO`/`PRODUCTION`; chỉnh cấu hình; xuất CSV/Excel. | Không xóa cứng hoặc sửa dữ liệu đo gốc; không tự khóa chính mình hoặc Admin hoạt động cuối cùng; bản đồ thống kê vẫn áp ngưỡng ≥ 5; không có quên mật khẩu/2FA. | `CONFIRMED` |
| **Backend System** | Hệ thống nội bộ | Cấp Anonymous Device Token & phiên đo (10 phút), kiểm soát Rate Limit & hàng chờ `QUEUED`, tính `ward_code` từ tâm ô H3 (hoặc xác thực `h3_index` khớp `ward_code`), đánh giá `CAPPED`/`FLAGGED`, tính ngưỡng ≥ 5 và tổng hợp thống kê. | Không nằm trên đường truyền tải đo tốc độ trực tiếp. | `CONFIRMED` |
| **LibreSpeed Server** | Dịch vụ đo tự host | Tiếp nhận luồng đo trực tiếp từ trình duyệt Web User (`Ping`, `Jitter`, `Download`, `Upload`). | Tách biệt khỏi Backend nghiệp vụ; không ghi trực tiếp vào DB nghiệp vụ. | `CONFIRMED` |

---

## 5. Kiến trúc

- **Kiểu kiến trúc Backend:** **Modular Monolith** — một mã nguồn Java Spring Boot duy nhất, triển khai một khối nhưng phân tách rõ các module nghiệp vụ (Measurement, Survey, Map & Statistics, Admin & Moderation, System Config, Common/Security). `CONFIRMED`
- **Mô hình tổng thể:** Client–Server tách biệt kết hợp Dedicated Speedtest Node:
  - **Frontend Monorepo (React + TypeScript PWA):** Dùng chung repository cho Web User (`app.<domain>`) và Web Admin (`admin.<domain>`). `CONFIRMED`
  - **Backend RESTful API (`api.<domain>`):** Xử lý nghiệp vụ, bảo mật cookie, tính toán không gian PostGIS, kiểm duyệt và thống kê. `CONFIRMED`
  - **LibreSpeed Server (`speed.<domain>`):** Tách riêng container/subdomain, cấu hình CORS để trình duyệt đo trực tiếp, không đi qua Backend nghiệp vụ. `CONFIRMED`
  - **Database:** PostgreSQL + PostGIS lưu trữ dữ liệu chung cho cả Web User và Web Admin. `CONFIRMED`
- **Hạ tầng triển khai PoC:** 1 VPS Việt Nam chạy Docker, bắt buộc có tên miền **HTTPS** (Let's Encrypt hoặc Cloudflare) để trình duyệt cho phép Geolocation API và cài đặt PWA. `CONFIRMED`

```mermaid
flowchart TB
  subgraph Client["Trình duyệt (PWA - React + TS - Light Mode)"]
    WU["Web User (app.domain)"]
    WA["Web Admin (admin.domain)"]
  end

  subgraph VPS["1 VPS Việt Nam (Docker + HTTPS)"]
    API["Backend Spring Boot\nModular Monolith (api.domain)"]
    DB[("PostgreSQL + PostGIS")]
    LS["LibreSpeed Self-Host\n(speed.domain + CORS)"]
  end

  WU -- "REST/JSON + HttpOnly Device Cookie" --> API
  WA -- "REST/JSON + HttpOnly Admin Cookie" --> API
  API -- "Đọc/Ghi + Point-in-Polygon PostGIS" --> DB
  WU -. "Đo trực tiếp: Ping -> Jitter -> Down -> Up" .-> LS
```

---

## 6. Công nghệ

| Thành phần | Công nghệ chính thức | Trạng thái | Ghi chú |
| :--- | :--- | :---: | :--- |
| Kiến trúc Backend | Modular Monolith | `CONFIRMED` | 1 ứng dụng Spring Boot chia module |
| Backend Framework | Java + Spring Boot | `CONFIRMED` | RESTful API |
| Cơ sở dữ liệu | PostgreSQL + PostGIS | `CONFIRMED` | Hỗ trợ truy vấn không gian (H3 Res 9 centroid → `ward_code`, `ST_Contains` / fallback `ST_DWithin`) |
| Frontend | React + TypeScript (PWA) | `CONFIRMED` | Chung repo cho Web User & Web Admin; mã hóa H3 tại Client bằng `h3-js` |
| Bản đồ & Lưới không gian | Leaflet + OpenStreetMap + **Uber H3 (Res 9)** | `CONFIRMED` | Ranh giới 34 Tỉnh/3.321 Phường (`DL-049`) + lưới lục giác H3 Res 9 (~175 m, `DL-055`); BE dùng `com.uber:h3` |
| Máy chủ đo tốc độ | LibreSpeed (tự host) | `CONFIRMED` | Gọi trực tiếp từ trình duyệt qua HTTPS + CORS |
| Xác thực Web User | Anonymous Signed Token (HttpOnly Cookie) | `CONFIRMED` | Kết hợp rate limit theo `ip_hash` |
| Xác thực Web Admin | Session/Token qua HttpOnly Cookie | `CONFIRMED` | 1 cấp Admin |
| Triển khai | Docker trên 1 VPS Việt Nam + HTTPS | `CONFIRMED` | Let's Encrypt / Cloudflare |
| Lưu trữ lịch sử cục bộ | IndexedDB | `CONFIRMED` | Đã chốt chính thức tại `DL-039` (tối đa 200 mục quay vòng) |
| Rate Limit Engine | Bucket4j (in-memory) + truy vấn DB | `CONFIRMED` | Đã chốt chính thức tại `DL-039` (không dùng Redis trong PoC) |

---

## 7. Quy trình nghiệp vụ

### 7.1. Luồng chính Web User (Đo mạng & Khảo sát)
1. **Truy cập & Đồng ý quyền riêng tư:** Lần đầu mở ứng dụng, hiển thị Modal đồng ý quyền riêng tư (có link popup Chính sách quyền riêng tư). Bắt buộc đồng ý mới được phép đo & khảo sát; nếu từ chối/đóng Modal, người dùng vẫn được **xem Bản đồ cộng đồng ở chế độ chỉ đọc** và sẽ thấy lại Modal khi bấm sang chức năng đo. `CONFIRMED`
2. **Khai báo kết nối & Chọn vị trí:**
   - Chọn bắt buộc: Nhà mạng (`isp`), Phương thức kết nối (`connection_type`), Loại đường truyền cố định (`fixed_line_type`). Tự động điền lại lựa chọn lần trước (X5). Ràng buộc logic: khi chọn `4G`/`5G`, tự động gán `fixed_line_type = NOT_APPLICABLE` và khóa trường này (DL-043). `CONFIRMED`
   - Chọn vị trí theo 1 trong 3 cách (`DL-055`, `DL-057`, `DL-058`): cấp quyền GPS (trình duyệt xin quyền riêng → đổi sang **Uber H3 Res 9 ~175 m** ngay tại client bằng `h3-js`), chọn thủ công trên `WU-M03` (**tìm kiếm Phường/Xã toàn quốc** kèm dòng phụ Tỉnh/TP hoặc chạm bản đồ 34 Tỉnh → Phường dự phòng, sau đó **chạm chọn ô lục giác H3 Res 9 ~175 m** có tâm thuộc Phường đang chọn), hoặc từ chối cả hai (`NONE`). `CONFIRMED`
3. **Khởi tạo & Bắt đầu phiên đo:**
   - Gọi Backend xin cấp phiên đo (`measurement_sessions`, hạn 10 phút). Backend kiểm tra Anonymous Device Token (tạo mới nếu chưa có), kiểm tra Rate Limit và số phiên đồng thời.
   - Nếu máy chủ đo quá tải, phiên vào hàng chờ `QUEUED` và hỏi lại định kỳ (X7). `CONFIRMED`
4. **Thực thi đo tốc độ:** Trình duyệt nhấn 1 nút, tự động gọi trực tiếp LibreSpeed theo thứ tự **Ping → Jitter → Download → Upload**. Lưu tiến độ từng phần cục bộ để hỗ trợ tiếp tục nếu tải lại trang khi còn hạn 10 phút. `CONFIRMED`
5. **Gửi kết quả đo:**
   - Đo hoàn chỉnh: tự động gửi kết quả về Backend. Đo gián đoạn (`PARTIAL`): chỉ gửi khi người dùng xác nhận. `CONFIRMED`
   - Backend xác thực hạn phiên, tự đánh giá `CAPPED` (≥ 95% `bandwidth_cap_mbps`), tính `ward_code` từ tâm ô H3 (nếu `GPS`) hoặc xác thực `h3_index` thuộc `ward_code` (nếu `MANUAL`), chạy quy tắc gắn cờ `FLAGGED`, luôn gán `source = REAL`, lưu vào `measurements`. `CONFIRMED`
   - Lưu bản sao kết quả vào lịch sử cục bộ trên trình duyệt (tối đa 200 bản ghi quay vòng, X6). `CONFIRMED`
6. **Khảo sát sau đo (Tùy chọn):** Nếu phiên `COMPLETED` hoặc `PARTIAL` và còn trong hạn 10 phút (X4), người dùng có thể gửi tối đa 1 phiếu khảo sát (1–5 sao + ít nhất 1 hoạt động bị ảnh hưởng). `CONFIRMED`

### 7.2. Luồng xem Bản đồ chất lượng mạng (Web User)
1. Chọn góc nhìn bản đồ trên **cùng 1 tập dữ liệu thống nhất (`GPS + MANUAL` — `DL-055`)**: **Lớp Ô lục giác ~175 m (H3 Res 9)** hoặc **Lớp Tổng quan Phường/Xã** (tổng mẫu các ô H3 trong Phường khớp 100% số liệu Phường). `CONFIRMED`
2. Chọn chỉ số hiển thị (`Download`, `Upload`, `Ping`, `Jitter`) và áp dụng bộ lọc (thời gian — mặc định 30 ngày gần nhất; khu vực gọn 2 ô gồm **Dropdown 34 Tỉnh/TP** + **Combobox tìm kiếm Phường/Xã toàn quốc** theo `DL-057`; nhà mạng; loại kết nối). Web User **không** hiển thị bộ lọc nguồn dữ liệu — ở chế độ `DEMO`, Backend tự động gộp mặc định 3 nguồn (`REAL + SIMULATED + PUBLIC`), còn ở `PRODUCTION` chỉ trả `REAL` (`DL-048`). `CONFIRMED`
3. Backend truy vấn, áp dụng ngưỡng ≥ 5 phiên hoàn chỉnh hợp lệ và quy tắc bảo vệ `REAL`, chỉ trả về các ô/khu vực đủ ngưỡng (tuyệt đối không trả trường `sourceBreakdown` ra Client công khai — `DL-048`). `CONFIRMED`
4. Nhấn vào ô/khu vực để xem chi tiết thống kê (trung bình 4 chỉ số, số lượng mẫu *n*, mức hài lòng khi k ≥ 5; ẩn hoàn toàn phân rã theo nguồn dữ liệu trên Web User — `DL-048`). `CONFIRMED`

### 7.3. Luồng quản trị (Web Admin)
1. Đăng nhập bằng tài khoản Admin (HttpOnly Cookie). `CONFIRMED`
2. Xem **Bản đồ thống kê** (áp ngưỡng ≥ 5, hỗ trợ gom cụm H3 Res 9 → 8 → 7 → 6 và lọc `locationType`) và **Bảng xếp hạng khu vực** (có nút gạt `groupBy`: **Phường/Xã** | **Ô H3 Res 9**, gộp thống nhất `GPS + MANUAL`, xếp theo 1 chỉ số đơn lẻ kèm số mẫu *n*). `CONFIRMED`
3. Xem **Bảng quản lý dữ liệu đo** (100% bản ghi, không áp ngưỡng 5), lọc đa tiêu chí (gồm tách *Hợp lệ từ đầu* vs *Đã duyệt* theo Cách A `DL-056`), kiểm duyệt bản ghi `FLAGGED`/`VALID`, **Bỏ duyệt (`VALID → FLAGGED`)**, đánh dấu `INVALID` (kèm lý do) hoặc hoàn tác về `VALID`/`FLAGGED`; mọi thao tác ghi vào `moderation_logs`. `CONFIRMED`
4. Quản lý tham số trong `system_configs` (gồm **16 khóa PoC**, khóa chỉ đọc `system_mode = DEMO` trong PoC theo `DL-056`; thiết kế chuyển đổi `DEMO ↔ PRODUCTION` bảo lưu cho giai đoạn sau PoC). `CONFIRMED`
5. Quản lý tài khoản Admin (tạo mới, khóa/mở khóa, đổi mật khẩu). `CONFIRMED`
6. Xuất dữ liệu đo chi tiết (**CSV** kèm `h3_index`) và báo cáo tổng hợp (**Excel .xlsx** / PDF). `CONFIRMED`

---

## 8. Business Rules

### 8.1. Quy tắc cốt lõi — `CONFIRMED`
- **BR-01 (Quan hệ Phiên – Kết quả – Khảo sát):** Tách `measurement_sessions` và `measurements`. Một phiên đo có tối đa 1 kết quả đo (`1 – 0..1`) và tối đa 1 phiếu khảo sát (`1 – 0..1`). Không cho nộp khảo sát độc lập. Dữ liệu nạp sẵn (`SIMULATED`, `PUBLIC`) có `session_id = NULL`.
- **BR-02 (Khai báo kết nối bắt buộc trước khi đo):** `isp`, `connection_type`, `fixed_line_type` bắt buộc khai báo trước khi đo và lưu tại `measurements`. Tự động nhớ lựa chọn lần trước cục bộ (**X5**). Khi chọn `4G`/`5G`, tự động gán `fixed_line_type = NOT_APPLICABLE` và khóa trường này cả ở UI lẫn Backend (DL-043).
- **BR-03 (Nguồn dữ liệu & Chế độ hệ thống):** Người dùng thật đo luôn lưu `source = REAL`. `DEMO`/`PRODUCTION` chỉ là bộ lọc hiển thị và chọn gói Rate Limit; chuyển chế độ không sửa/xóa dữ liệu gốc. `PRODUCTION` chỉ hiển thị `REAL` (**X1**).
- **BR-04 (Vị trí 3 trường hợp & Thống nhất Uber H3 Res 9 — `DL-055`, `DL-057`, `DL-058`):** `GPS` (Client mã hóa `lat/lng` → `h3_index` Res 9 ~175 m → Backend tính `ward_code` từ tâm ô H3), `MANUAL` (trên `WU-M03`: tìm **Phường/Xã toàn quốc** có dòng phụ Tỉnh/TP hoặc chạm bản đồ 34 Tỉnh → Phường dự phòng, sau đó bắt buộc **chạm chọn ô lục giác H3 Res 9 ~175 m** có tâm thuộc Phường đang chọn, gửi `h3_index` + `province_code` + `ward_code` để Backend xác thực 1–1 theo tâm ô H3), hoặc `NONE` (không vị trí — lưu nhưng không lên bản đồ). Bỏ cấp Khu phố/Thôn/Ấp. 100% bản ghi có vị trí đều có đủ `h3_index` + `ward_code` + `province_code`.
- **BR-05 (Mô hình trạng thái & CAPPED):** `validation_status` (`VALID`, `FLAGGED`, `INVALID`) + 4 cột trạng thái chỉ số (`OK`, `FAILED`, `NOT_RUN`, và `CAPPED` cho Download/Upload). Backend tự tính `CAPPED` khi tốc độ ≥ 95% `speedtest_servers.bandwidth_cap_mbps` (ngưỡng tỷ lệ lấy từ `system_configs`).
- **BR-06 (Ngưỡng 5 phiên & Xử lý PARTIAL / CAPPED):**
  1. Ngưỡng ≥ 5 tính theo **phiên hoàn chỉnh, hợp lệ, đủ 4 thông số** (`validation_status = VALID` và cả 4 chỉ số `= OK`).
  2. Phiên `PARTIAL` không được dùng để đạt ngưỡng 5 ban đầu.
  3. Sau khi khu vực đã đạt ≥ 5 phiên hoàn chỉnh, các chỉ số thành công (`OK`) từ phiên `PARTIAL` mới được gộp vào thống kê trung bình của chỉ số tương ứng (hiển thị kèm số mẫu *n* từng chỉ số).
  4. Phiên có **Download `CAPPED` hoặc Upload `CAPPED`** đều **KHÔNG** được tính vào ngưỡng 5 phiên (**X2** mở rộng theo MP 4.8).
  5. Chỉ số bị `CAPPED` không tham gia tính trung bình mặc định của chỉ số đó. *Xử lý trường hợp 1 phiên có 1 chỉ số `CAPPED` nhưng các chỉ số còn lại hợp lệ (`OK`):* phiên đó **không** được đếm vào ngưỡng 5 phiên ban đầu; khi khu vực đã đủ ngưỡng 5 phiên hoàn chỉnh, các chỉ số `OK` còn lại của phiên (như `Ping`, `Jitter`, hoặc chiều băng thông không bị `CAPPED`) **vẫn được tính** vào thống kê trung bình mặc định của chỉ số tương ứng (căn cứ F3 BR-26, F4 BR-05).
  6. Ngưỡng tính lại sau khi áp dụng mọi bộ lọc (mặc định 30 ngày gần nhất).
  7. Ngưỡng xử lý hoàn toàn tại Server.
  8. Admin tuân thủ ngưỡng 5 trên bản đồ thống kê và mặc định lọc *n* ≥ 5 trên xếp hạng; riêng bảng quản lý dữ liệu Admin xem 100% bản ghi.
- **BR-07 (Tự động gắn cờ FLAGGED — Gói 3A / 11 quy tắc `DL-051`):** Gắn `FLAGGED` theo 4 nhóm / 11 quy tắc (Vật lý, Tương quan viễn thông, Hành vi/Bot — gồm trùng lặp cùng thiết bị + cùng `h3_index` + 4 chỉ số lệch `≤ 0.1` trong 10 phút, Ngoại lai không gian). Ngưỡng lưu trong `system_configs.anomaly_rules` JSON. **Ẩn cờ `FLAGGED` với Web User** (API trả kết quả đo bình thường cho người dùng, chỉ ẩn bản ghi khỏi thống kê bản đồ chờ Admin kiểm duyệt — `DL-044`).
- **BR-08 (Kiểm duyệt không xóa dữ liệu gốc — Cách A `DL-056`):** Admin chỉ đổi `validation_status` (Duyệt `FLAGGED → VALID`, **Bỏ duyệt `VALID → FLAGGED`**, đánh dấu `→ INVALID`, hoàn tác `INVALID → VALID | FLAGGED`) kèm lý do bắt buộc (`≥ 3` ký tự) và ghi `moderation_logs` để phân biệt *Hợp lệ từ đầu* vs *Đã duyệt*.
- **BR-09 (Xếp hạng khu vực Admin):** Chọn 1 chỉ số đơn lẻ (`Download`/`Upload` xếp tăng dần; `Ping`/`Jitter` xếp giảm dần), luôn hiển thị số mẫu *n* và bộ lọc *n* tối thiểu (mặc định 5).
- **BR-10 (Lịch sử cục bộ & Hàng chờ):** Lịch sử cục bộ giữ tối đa 200 bản ghi quay vòng (**X6**), lưu đến khi người dùng tự xóa. Quá tải máy chủ đo dùng hàng chờ `QUEUED` (**X7**).

### 8.2. Tóm tắt bộ quy tắc X1–X7 — `CONFIRMED`
| Mã | Nội dung |
| :---: | :--- |
| **X1** | Chế độ `PRODUCTION` chỉ hiển thị dữ liệu nguồn `REAL`; bộ lọc nguồn dữ liệu chỉ xuất hiện trên **Web Admin** ở chế độ `DEMO` (ẩn hoàn toàn trên Web User — `DL-048`). |
| **X2** | Phiên có Download `CAPPED` hoặc Upload `CAPPED` (cập nhật theo MP 4.8) KHÔNG tính vào ngưỡng 5 phiên. |
| **X3** | Khi nộp khảo sát, bắt buộc chọn ít nhất 1 mục hoạt động bị ảnh hưởng (kể cả `Không gặp vấn đề`). |
| **X4** | Khảo sát có thể nộp bất cứ lúc nào trong vòng đời 10 phút của phiên đo (`COMPLETED` hoặc `PARTIAL`). |
| **X5** | Màn hình chuẩn bị đo tự động nhớ thông tin kết nối đã khai báo ở lần trước (lưu cục bộ). |
| **X6** | Lịch sử đo cục bộ trên trình duyệt giới hạn tối đa 200 bản ghi, tự xóa mục cũ nhất khi đầy. |
| **X7** | Hỗ trợ trạng thái `QUEUED` khi máy chủ đo đạt giới hạn phiên đồng thời. |

---

## 9. Quy tắc bản đồ

- **Thư viện & Nền bản đồ:** Leaflet (`preferCanvas: true`) + OpenStreetMap Tiles; danh mục mã hành chính & đa giác ranh giới 2 cấp (**100% 34 Tỉnh/Thành & 3.321 Phường/Xã/Đặc khu**) nạp từ bộ mở `vietnamese-provinces-database v5.2.0` (`WGS84 / SRID 4326`, đã simplify giữ topology, cột `boundary_geom` vẫn cho phép `NULL` dự phòng); gắn lớp nhãn Tiếng Việt cố định cho **Quần đảo Hoàng Sa (TP. Đà Nẵng — Việt Nam)** và **Quần đảo Trường Sa (Tỉnh Khánh Hòa — Việt Nam)** (`DL-049`). `CONFIRMED`
- **2 góc nhìn bản đồ thống nhất 100% dữ liệu trên Web User & Web Admin (`DL-055`):**
  1. **Lớp Ô lục giác Uber H3 Res 9 (cạnh ~175 m, `h3_index` 15 ký tự hex):** Gộp **cả `GPS` + `MANUAL`** (vì 100% bản ghi có vị trí đều có `h3_index`). Trên Web User dùng nhãn thân thiện *"Theo ô ~175 m"* (`DL-054`); trên Web Admin hỗ trợ gom cụm cha–con **Res 9 → 8 (~460 m) → 7 (~1,2 km) → 6 (~3,2 km)** và lọc tùy chọn `locationType = ALL | GPS | MANUAL`. `CONFIRMED`
  2. **Lớp Tổng quan ranh giới Phường/Xã:** Gộp **cả `GPS` + `MANUAL`** (tổng mẫu các ô H3 thuộc Phường khớp 100% với số liệu của Phường đó trên cả Web User và Web Admin). `CONFIRMED`
- **Thống nhất Bảng xếp hạng Web Admin (`DL-055`):** 1 màn hình thống kê & xếp hạng với nút gạt **`groupBy = WARD | H3_RES9`**, sử dụng cùng 1 tập dữ liệu `GPS + MANUAL`, xếp theo 1 chỉ số đơn lẻ kèm số mẫu *n*. `CONFIRMED`
- **Phương pháp thống kê:** Trung bình cộng các bản ghi hợp lệ (`validation_status = VALID` và chỉ số `= OK`). Không tính điểm chất lượng tổng hợp. `CONFIRMED`
- **Tô màu bản đồ:** Thang màu liên tục (Continuous Color Scale) tương đối theo tập dữ liệu đang hiển thị của chỉ số đang chọn (1 trong 4 chỉ số kỹ thuật `Download`, `Upload`, `Ping`, `Jitter`), bắt buộc có chú giải *"Tương đối, chưa phải ngưỡng KPI"*. Không gắn nhãn "Tốt / Trung bình / Kém". `CONFIRMED`
- **Popup chi tiết ô/khu vực trên Web User:** Hiển thị trung bình 4 chỉ số kỹ thuật, tổng số phiên đo (*ẩn hoàn toàn bảng phân rã theo nguồn dữ liệu trên Web User theo `DL-048`; ở chế độ `DEMO` chỉ hiện nhãn nhẹ cho biết hệ thống đang ở chế độ `DEMO`*), và hiển thị thêm *"Mức hài lòng trung bình (★/5) — trên k phiếu khảo sát"* **chỉ khi số phiếu khảo sát hợp lệ tại ô đạt k ≥ 5** (đồng thời tuân thủ quy tắc bảo vệ `REAL` ở chế độ `DEMO`). `CONFIRMED`
- **Bộ lọc bản đồ Web User:** Khu vực, Thời gian (mặc định 30 ngày gần nhất), Loại kết nối, Nhà mạng, Chỉ số hiển thị *(không có bộ lọc nguồn dữ liệu trên Web User — `DL-048`; bộ lọc nguồn chỉ dành cho Web Admin)*. Sau khi lọc luôn tính lại ngưỡng ≥ 5 phiên. `CONFIRMED`

---

## 10. Quy tắc bảo mật

- **Không lưu dữ liệu nhạy cảm thô:** Tuyệt đối không lưu địa chỉ IP thô (chỉ lưu `ip_hash` = SHA-256 + secret salt) và không lưu tọa độ GPS gốc (`lat`, `lng`). API không chấp nhận tham số `lat`/`lng`. `CONFIRMED`
- **Bảo vệ vị trí ẩn danh (`DL-055`):** Client chuyển tọa độ GPS (hoặc điểm chạm trên bản đồ `WU-M03`) thành **Uber H3 Res 9 (ô lục giác cạnh ~175 m, diện tích ~10,5 ha)** bằng `h3-js` ngay tại trình duyệt rồi hủy ngay `lat`/`lng` gốc trước khi gửi. Server kiểm soát ngưỡng ≥ 5 phiên; các ô/khu vực không đạt ngưỡng không bao giờ được trả về từ API. `CONFIRMED`
- **Xác thực Cookie an toàn:** Cả Anonymous Device Token (Web User) và phiên đăng nhập Admin (Web Admin) đều dùng **`HttpOnly Cookie`** trên chung domain đăng ký (`app.`, `admin.`, `api.`). `CONFIRMED`
- **Chống CSRF Admin:** Header `X-CSRF-Token` + `SameSite=Strict`. `CONFIRMED` (`DL-039`)
- **Bắt buộc HTTPS:** Bắt buộc chạy HTTPS (Let's Encrypt / Cloudflare) cho cả PWA và Geolocation API. `CONFIRMED`
- **Chống nhập liệu độc hại & rò rỉ PII:** Không có ô nhập văn bản tự do trong phiếu khảo sát. Ô nhập tên nhà mạng `Khác` (`isp_other_name`) giới hạn **2–50 ký tự** (`VARCHAR(50)`), bắt buộc khi `isp = OTHER`, áp dụng whitelist ký tự (chữ Tiếng Việt/Latin, số, khoảng trắng, `- . / & ( )`), chặn HTML/script/emoji/URL/email/chuỗi ≥ 9 chữ số liên tiếp; chuẩn hóa `trim()` + gom khoảng trắng và gom nhóm thống kê Admin theo chữ thường. `CONFIRMED`
- **Rate Limiting (`CONFIRMED` — lưu trong `system_configs`):**
  | Thông số | PRODUCTION | DEMO |
  |---|---:|---:|
  | Cooldown | 30 giây | 15 giây |
  | Giới hạn Thiết bị (giờ — Sliding Window 60p) | 10 phiên/giờ | 20 phiên/giờ |
  | Giới hạn IP (giờ — Sliding Window 60p) | 30 phiên/giờ | 60 phiên/giờ |
  | Giới hạn Thiết bị (ngày) | 30 phiên/ngày | 60 phiên/ngày |
  | Phiên đồng thời (`max_concurrent_sessions`) | 2 phiên | 3 phiên *(PoC `DL-056`)* |
  | Kích thước hàng chờ `QUEUED` (`max_queue_size`) | 10 phiên | 20 phiên |
  | Thời gian chờ tối đa hàng chờ (`queue_timeout`) | 60 giây | 60 giây |
  | Chu kỳ polling hàng chờ (`queue_poll_interval`) | 3 giây | 3 giây |
  | Giữ chỗ phiên đang đo (`running_lease`) | 90 giây | 90 giây |
  | Khóa mềm khi spam (> 5 request bị từ chối/phút) | 15 phút (ngoài `Retry-After`) | 5 phút (ngoài `Retry-After`) |

  *(Ghi chú PoC `DL-056`: Bộ seed `01_seed_core_catalogs.sql` tinh gọn còn **16 khóa `system_configs`** dành cho `DEMO`, tạm lược bỏ 7 khóa `prod_*` do `system_mode = DEMO` chỉ đọc ở PoC; cột `PRODUCTION` giữ nguyên làm chuẩn kiến trúc khi mở rộng sau PoC).*

---

## 11. Quy tắc đo mạng

- **Thứ tự đo chính thức:** **Ping → Jitter → Download → Upload**. `CONFIRMED`
- **Thao tác người dùng:** Nhấn **1 nút** ("Bắt đầu đo") để hệ thống chạy tuần tự toàn bộ 4 chỉ số. `CONFIRMED`
- **Kiến trúc đường đo:** Trình duyệt gọi trực tiếp máy chủ **LibreSpeed tự host** (`speed.<domain>`, CORS), không truyền lưu lượng đo qua Backend nghiệp vụ. `CONFIRMED`
- **Thời hạn & vòng đời phiên:** **10 phút** kể từ khi Backend cấp phiên. Bộ **6 trạng thái chính thức**: `ISSUED` → (`QUEUED`) → `RUNNING` → `COMPLETED` | `PARTIAL` | `EXPIRED`. Quá 10 phút phiên chuyển `EXPIRED`, không nhận kết quả hoặc khảo sát. `CONFIRMED`
- **Trạng thái từng chỉ số:** Mỗi chỉ số trong 4 chỉ số có trạng thái riêng (`OK`, `FAILED`, `NOT_RUN`; riêng `Download` và `Upload` có thêm `CAPPED`). `CONFIRMED`
- **Xử lý gián đoạn / tải lại trang:** Lưu tạm tiến độ và kết quả từng phần trên trình duyệt. Khi quay lại trong hạn 10 phút, cho phép tiếp tục đo phần còn lại hoặc người dùng tự xác nhận gửi kết quả dở dang (`PARTIAL`). Không tự động gửi kết quả dở dang. `CONFIRMED`
- **Đánh giá `CAPPED`:** Backend tự kiểm tra (không tin kết quả đánh giá từ Client) dựa trên `speedtest_servers.bandwidth_cap_mbps` × tỷ lệ cấu hình (mặc định 95%). `CONFIRMED`
- **Hàng chờ quá tải:** Khi máy chủ đo đạt giới hạn phiên đồng thời, phiên nhận trạng thái `QUEUED` và Client hỏi lại định kỳ (X7). `CONFIRMED`

---

## 12. Quy tắc khảo sát

- **Tính tùy chọn & Liên kết:** Khảo sát là tùy chọn sau khi đo, liên kết **1 – 0..1** với phiên đo (`COMPLETED` hoặc `PARTIAL`), chỉ được nộp khi phiên còn hạn **10 phút** (X4). Không nộp độc lập. `CONFIRMED`
- **Điểm hài lòng:** Thang **1–5 sao**, bắt buộc chọn khi gửi khảo sát. `CONFIRMED`
- **Hoạt động bị ảnh hưởng:**
  - Cho phép chọn nhiều; bắt buộc chọn ít nhất 1 mục khi gửi khảo sát (X3). `CONFIRMED`
  - **`Không gặp vấn đề`** là lựa chọn độc lập, loại trừ tất cả các lựa chọn khác. `CONFIRMED`
  - Không có ô nhập văn bản tự do. `CONFIRMED`
  - Mô hình lưu trữ DB: quan hệ nhiều-nhiều (`surveys` ↔ `survey_affected_activities` ↔ `affected_activities`), không dùng JSON. `CONFIRMED`
  - **Danh sách 7 hoạt động chính thức (`CONFIRMED`):**
    1. `WEB_BROWSING` — **Truy cập web và ứng dụng**
    2. `VIDEO_STREAMING` — **Xem video trực tuyến**
    3. `VIDEO_CALL_MEETING` — **Họp / Học & gọi video trực tuyến**
    4. `ONLINE_GAMING` — **Chơi game trực tuyến**
    5. `FILE_UPLOAD` — **Tải lên / Gửi tệp tin**
    6. `OTHER` — **Hoạt động khác**
    7. `NO_ISSUE` — **Không gặp vấn đề** *(độc lập, loại trừ 6 lựa chọn trên)*

---

## 13. DEMO / PRODUCTION

- **Chế độ khởi tạo mặc định:** **`DEMO`** *(khóa chỉ đọc trong 16 khóa PoC theo `DL-056`; thiết kế chuyển đổi `PRODUCTION` vẫn được bảo lưu trong kiến trúc để kích hoạt sau PoC)*. `CONFIRMED`
- **Quyền chuyển đổi:** Chỉ Admin được chuyển đổi; tác động toàn hệ thống (Web User và Web Admin dùng chung). `CONFIRMED`
- **3 nguồn dữ liệu gốc (`measurements.source`):** `REAL`, `SIMULATED`, `PUBLIC` *(nguồn dữ liệu `VNPT` bị loại bỏ theo `DL-048` vì VNPT không cấp dữ liệu đầu vào; nhà mạng `VNPT` trong `isp_enum` vẫn giữ nguyên)*. Dữ liệu người dùng thật luôn lưu `REAL`. `CONFIRMED`
- **Chế độ `PRODUCTION`:**
  - Bản đồ và thống kê trên cả Web User và Web Admin chỉ hiển thị dữ liệu `source = REAL` (X1). Ẩn bộ lọc nguồn dữ liệu.
  - Áp dụng gói Rate Limit PRODUCTION. `CONFIRMED`
- **Chế độ `DEMO`:**
  - **Trên Web User (Client công khai — `DL-048`):** **Ẩn hoàn toàn** bộ lọc nguồn và khối *Thành phần nguồn* (`sourceBreakdown`). Backend tự động gộp mặc định cả 3 nguồn (`REAL + SIMULATED + PUBLIC`), áp dụng quy tắc bảo vệ vị trí `REAL`, và tuyệt đối không trả trường `sourceBreakdown` ra Client công khai (chỉ hiển thị số liệu tổng hợp và nhãn nhẹ `CHẾ ĐỘ DEMO`). `CONFIRMED`
  - **Trên Web Admin (`DL-026`, `DL-048`):** Giữ nguyên bộ lọc nguồn dữ liệu (3 nguồn: `REAL`, `SIMULATED`, `PUBLIC`) và hiển thị phân rã nguồn (`sourceBreakdown`):
    - **Chọn đủ 3 nguồn:** Hiển thị thống kê tổng hợp **`DEMO_COMBINED`**, tổng số phiên và số lượng phiên theo từng nguồn thành phần (`REAL`, `SIMULATED`, `PUBLIC`). `CONFIRMED`
    - **Chọn 2 nguồn:** Gộp tạm thời kết quả trong câu truy vấn, hiển thị rõ thành phần & số lượng từng nguồn; không thay đổi dữ liệu gốc trong DB. `CONFIRMED`
    - **Chọn riêng 1 nguồn:** Hiển thị bộ 4 chỉ số riêng của nguồn đó và áp dụng ngưỡng ≥ 5 phiên hợp lệ của riêng nguồn đó. `CONFIRMED`
  - **Quy tắc bảo vệ vị trí `REAL` (áp dụng cả Web User & Web Admin khi có gộp `REAL`):** Áp dụng 2 điều kiện độc lập: (1) Tổng số phiên các nguồn đạt ≥ 5 để hiển thị ô; (2) Dữ liệu nguồn `REAL` tại ô chỉ được gộp vào kết quả (và hiện dòng `REAL` trên Web Admin) khi **riêng nguồn `REAL` đạt ≥ 5 phiên hợp lệ**. Nếu riêng `REAL` < 5, Backend loại bỏ `REAL` khỏi phép gộp tại ô đó và ẩn dòng `REAL`. `CONFIRMED`
  - **`DEMO_COMBINED`** là kết quả tổng hợp truy vấn, **không** tạo bảng lưu riêng trong DB. `CONFIRMED`
  - Áp dụng gói Rate Limit DEMO. `CONFIRMED`

---

## 14. Design System

Tất cả các hạng mục dưới đây đã được xác nhận (`CONFIRMED`):
- **Khung thiết kế Figma:** Desktop **`1440 × 900`** là khung chính duy nhất; Mobile và Tablet xử lý bằng quy tắc responsive (không cần Frame riêng). Thực hiện theo **Hướng B** (Đặc tả từng Frame + Component + Responsive + Mockup HTML/CSS/JS tương tác).
- **Ngôn ngữ & Giao diện:** Chỉ **Tiếng Việt**; cố định **Light Mode** toàn hệ thống (không Dark Mode).
- **Bộ nhận diện:** Độc lập của nhóm (tên hiển thị mặc định: **Net Survey**).
- **Bảng màu chủ đạo (Ocean & Amber Palette):**
  | Vai trò | Mã màu | Ứng dụng |
  | :--- | :--- | :--- |
  | Primary | `#0c7eb4` | Thương hiệu chủ đạo, thanh điều hướng, nút hành động chính, tab đang chọn, chỉ số **Download** |
  | Secondary | `#6da4aa` | Màu phụ, khung viền thành phần, nhãn phụ, chỉ số **Upload** |
  | Surface / Border | `#a3d4d1` | Viền thẻ Card, nền hộp chọn vị trí, đường kẻ bảng, chỉ số **Ping** |
  | Accent / Metric | `#e1aa70` | Chỉ số **Jitter** |
  | CTA Highlight | `#e99a28` | Nút CTA chính **"Bắt đầu đo"** (bắt buộc dùng chữ tối `#0F293A` đạt tương phản WCAG ~6.5:1) và điểm nhấn ưu tiên trên Admin |
  | Nền trang | `#F4F9F9` | Nền tổng thể |
  | Nền thẻ | `#FFFFFF` | Nền Card / Modal |
  | Chữ chính | `#0F293A` | Văn bản chính & chữ trên nút `#e99a28` |
  | Trạng thái & Bản đồ | Tách riêng | Màu cảnh báo/`CAPPED`/lỗi tách riêng khỏi 5 màu chỉ số; bản đồ tô thang màu liên tục tương đối |
- **Typography (Google Fonts hỗ trợ Tiếng Việt):**
  - **Logo / Heading (H1, H2):** `Pacifico` hoặc `Dancing Script`.
  - **Body / UI Controls / Form / Bảng:** `Mali`.
  - **Số liệu & Mã kỹ thuật (Mbps, ms, H3 Index, Session ID):** `JetBrains Mono` (`tabular-nums`).

---

## 15. Database và API ở mức định hướng

*(Đã hoàn tất chi tiết ở GĐ2 & GĐ3 — xem [DATABASE_ERD.dbml](../02-database/DATABASE_ERD.dbml), [DATA_DICTIONARY.md](../02-database/DATA_DICTIONARY.md) và [API_ENDPOINTS.md](../03-api/API_ENDPOINTS.md)).*

### 15.1. Định hướng Database (PostgreSQL + PostGIS) — 10 bảng lõi (`CONFIRMED`)
- **Phân hệ Huy (7 bảng):**
  1. `measurement_sessions` (phiên đo, hạn 10 phút, anonymous device token, `ip_hash`, trạng thái phiên, consent version).
  2. `measurements` (4 chỉ số + 4 cột trạng thái chỉ số, `validation_status`, `source`, thông tin kết nối `isp`/`connection_type`/`fixed_line_type`, vị trí `h3_index`/`province_code`/`ward_code`).
  3. `surveys` (phiếu khảo sát 1–0..1 với phiên đo, điểm hài lòng 1–5 sao).
  4. `affected_activities` (danh mục 7 hoạt động bị ảnh hưởng).
  5. `survey_affected_activities` (bảng liên kết N–N giữa `surveys` và `affected_activities`).
  6. `administrative_units` (danh mục 34 Tỉnh/Thành → Phường/Xã theo chuẩn mã nhà nước, cột ranh giới GeoJSON/PostGIS cho phép `NULL`).
  7. `speedtest_servers` (danh sách máy chủ LibreSpeed, URL, `bandwidth_cap_mbps`).
- **Phân hệ Sơn (3 bảng):**
  8. `admins` (tài khoản quản trị 1 cấp, mật khẩu băm, `is_active`).
  9. `moderation_logs` (nhật ký kiểm duyệt, `admin_id`, lý do, thời gian).
  10. `system_configs` (cấu hình `system_mode`, ngưỡng `CAPPED`, quy tắc `FLAGGED`, Rate Limiting, ngưỡng 5 phiên; lưu kèm `updated_by` FK → `admins` và `updated_at`, không tạo bảng `config_change_logs` riêng — DL-045).
- **Quy tắc ràng buộc:** Không lưu IP thô, không lưu GPS `lat`/`lng` gốc, không tạo bảng `DEMO_COMBINED`, không lưu danh sách hoạt động khảo sát bằng JSON.

### 15.2. Định hướng API Endpoints (RESTful API) — `CONFIRMED`
- **9 nhóm chức năng API:** (1) Web User Public API, (2) Anonymous Device API, (3) Measurement Session API, (4) Survey API, (5) Map and Statistics API, (6) Admin Authentication API, (7) Admin Management API, (8) Moderation API, (9) System Configuration API.
- **Nguyên tắc:** Không cố định số lượng endpoint theo bản nháp cũ; trình bày dạng bảng tổng hợp gọn nhẹ (có mô tả ngắn Request/Response và lỗi nghiệp vụ quan trọng); không viết OpenAPI YAML ở giai đoạn này; LibreSpeed gọi trực tiếp từ trình duyệt nên không mô tả thành API nghiệp vụ của Backend.

---

## 16. Phân công

| Thành viên | Phạm vi phụ trách | Trạng thái |
| :--- | :--- | :---: |
| **Huy** | Toàn bộ **Web User** (Features, Screen Map, Prototype, triển khai); đồng thiết kế ERD & API chung; phụ trách 7 bảng DB (`measurement_sessions`, `measurements`, `surveys`, `affected_activities`, `survey_affected_activities`, bảng đơn vị hành chính, `speedtest_servers`); chuẩn bị script dữ liệu hành chính & GeoJSON. | `CONFIRMED` |
| **Sơn** | Toàn bộ **Web Admin**; đồng thiết kế ERD & API chung; phụ trách 3 bảng DB (`admins`, `moderation_logs`, `system_configs`). | `CONFIRMED` |
| **Đức** | Nghiên cứu, triển khai và cấu hình máy chủ đo **LibreSpeed** (endpoint, tắt telemetry, cấu hình CORS). | `CONFIRMED` (theo F3) |

---

## 17. Các quyết định đã chốt

Toàn bộ **54 quyết định `CONFIRMED`** (`DL-001`–`DL-058`, ngoại trừ 3 mục `REJECTED` và 1 mục `PENDING` chỉ còn chờ thông tin triển khai/pháp lý ngoài; **0 mục `PROPOSED`**) cùng bảng đối chiếu **12 mâu thuẫn đã giải quyết** (`CF-01`–`CF-12`) được lưu đầy đủ tại [DECISION_LOG.md](./DECISION_LOG.md).

---

## 18. Các vấn đề còn mở

### 18.1. Các hạng mục kỹ thuật nội bộ (Đã khóa `CONFIRMED` 100%)
- Toàn bộ 4 lựa chọn triển khai nội bộ của `DL-039` (`Bucket4j + DB` không dùng Redis, truy vấn `SQL GROUP BY` trực tiếp, `IndexedDB` cho 200 lịch sử cục bộ, chống CSRF Admin bằng `X-CSRF-Token + SameSite=Strict`) và cột phụ trợ `flag_reason` (`DL-046`) đều đã được chốt chính thức **`CONFIRMED`** (`0` mục `PROPOSED` tồn đọng).

### 18.2. Các hạng mục `PENDING` bên ngoài (không chặn bắt đầu lập trình)
1. ~~**Dữ liệu GeoJSON 34 Tỉnh/Thành & ánh xạ `ward_code`**~~ — **Đã giải quyết & xuất file thật tại `DL-049` / `data-seeds/`** *(100% 34 Tỉnh & 3.321 Phường/Xã từ `vietnamese-provinces-database v5.2.0` + 35 tệp GeoJSON chia theo Tỉnh cho `WU-M03`)*.
2. **Cấu hình & danh sách endpoint thực tế của LibreSpeed** — Đức nghiên cứu.
3. **Thông tin hiển thị Chính sách quyền riêng tư (Nghị định 13/2023/NĐ-CP)** — chờ Nhóm trưởng / Giảng viên / Mentor xác nhận tên đơn vị đứng tên, email liên hệ thật và việc duyệt bản nháp *(trong code đã tách sẵn hằng số cấu hình theo `DL-053`)*.
4. ~~**Bộ quy tắc tự động gắn cờ `FLAGGED`**~~ — **Đã chốt Gói 3A (4 nhóm / 11 quy tắc) tại `DL-051`** *(cấu hình động qua `system_configs.anomaly_rules` JSON; bản đồ giữ thang màu tương đối, sẵn sàng cập nhật JSON nếu Mentor VNPT NET bổ sung ngưỡng tham chiếu nội bộ)*.
5. ~~**Nguồn dữ liệu `PUBLIC` thực tế**~~ — **Đã giải quyết & xuất file thật tại `DL-050` / `data-seeds/`** *(`67.245` bản ghi **Ookla Open Data `2026-Q3`** `fixed` + `mobile` phủ `34/34` Tỉnh/Thành Việt Nam với `tests >= 5`, `jitter_status = 'NOT_RUN'` theo Cách 2A; nguồn `VNPT` đã loại bỏ theo `DL-048`)*.
6. **Tên miền & thông số băng thông VPS thực tế** — hiện giả định trần mặc định `100 Mbps`.

---

## 19. Lộ trình triển khai & Tiến độ thực tế (Cập nhật 13/12/2026)

Bám sát lộ trình chương trình **HKDN UTH – VNPT NET** (18 tuần: `01/11/2026 – 06/03/2027`):

1. **GĐ0–GĐ3 Phân tích & Thiết kế (Tuần 1–6, `01/11 – 12/12/2026`) — ✅ ĐÃ HOÀN TẤT 100%:**
   - Chốt 76 câu hỏi & toàn bộ `DL-001`–`DL-058` (`0` mục `PROPOSED`).
   - Hoàn tất Prototype HTML tương tác tích hợp 100% ranh giới thật `geo-bundle.js` (đã cập nhật `DL-057` tìm kiếm Phường/Xã toàn quốc cho `WU-M03`/`WU-S02` và `DL-058` lớp viền ranh giới nền + quy tắc 1–1 theo tâm ô H3) và Figma Web User v2 (ngôn ngữ thân thiện `DL-054`; cần vẽ bổ sung combobox `WU-M03`/`WU-S02` theo `DL-057` & viền nền `DL-058`).
   - Hoàn tất ERD DBML/Drawio + Data Dictionary (10 bảng lõi / 96 cột / 14 FK / 16 khóa PoC), 33 APIs + Ma trận truy vết 4 tầng.
   - Xuất hoàn chỉnh gói `data-seeds/` chuẩn **Uber H3 Res 9** (34 Tỉnh, 3.321 Phường/Xã, 67.245 mẫu Ookla, 5.000 mẫu giả lập) và khởi tạo GitHub repo `Net_survey_User` (`eae2587`).
2. **GĐ4 Lập trình & Tích hợp (Tuần 7–16, `13/12/2026 – 20/02/2027`) — ▶ GIAI ĐOẠN HIỆN TẠI (BẮT ĐẦU TUẦN 7):**
   - **Tuần 7 (`13/12 – 19/12/2026`):** Rà soát cấu trúc workspace, khởi tạo Docker Compose (PostgreSQL + PostGIS nạp `00`–`04`), khung Backend Spring Boot (Modular Monolith) & Frontend React + TypeScript PWA; đối chiếu hợp đồng tích hợp LibreSpeed với Đức.
   - **Tuần 8 (`20/12 – 26/12/2026`):** Mốc **Xây dựng prototype chạy được** & Báo cáo tháng 2.
   - **Tuần 9 (`27/12/2026 – 02/01/2027`):** Mốc **Đánh giá giữa kỳ** (Đánh giá chéo Phân tích & Thiết kế).
   - **Tuần 10–16 (`03/01 – 20/02/2027`):** Phát triển hoàn chỉnh Web User / Web Admin / Backend, kiểm thử tích hợp & hoàn thiện gần cuối.
3. **GĐ5 Demo & Nghiệm thu (Tuần 17–18, `21/02 – 06/03/2027`) — ⏳ SẮP TỚI:** Trình bày, demo sản phẩm, đánh giá chéo cuối kỳ & bàn giao hồ sơ.

---

## 20. Tiêu chí nghiệm thu

- **Giai đoạn 0:** Đọc đủ 4 tài liệu nguồn; phát hiện & phân loại toàn bộ mâu thuẫn; không có mục `PROPOSED`/`PENDING` nào bị đánh tráo thành `CONFIRMED`; đủ 20 mục trong Master Context; trình bày đầy đủ 3 đề xuất có căn cứ.
- **Giai đoạn 1:** Mọi chức năng Web User có Feature ID duy nhất, không trùng/không thừa/không ngoài phạm vi; 100% chức năng ánh xạ được tới Screen/Modal/Component (trừ xử lý nền); prototype HTML tương tác kiểm thử được các luồng cốt lõi và responsive.
- **Giai đoạn 2:** `DATABASE_ERD.dbml` hợp lệ cú pháp dbdiagram.io; `DATA_DICTIONARY.md` khớp 100% từng bảng/cột/ràng buộc với DBML; không lưu IP thô/GPS gốc/bảng `DEMO_COMBINED`; sử dụng quan hệ N–N cho khảo sát.
- **Giai đoạn 3:** Mọi chức năng cần Backend đều có API; không có API dư thừa hoặc tham chiếu bảng/trường không tồn tại; bảng truy vết `Feature ID → Screen ID → Database Table → API ID` đầy đủ 100%.
