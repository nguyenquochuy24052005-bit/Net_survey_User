# AGENTS.md — Net Survey (Đề tài N2.3)

> File này chỉ chứa ngữ cảnh & ràng buộc **riêng của dự án Net Survey (N2.3)**. Các quy tắc kỹ thuật chung, điều phối skill và MCP đã được nạp tự động từ global plugin `engineering-playbook`.

---

## 1. Tổng quan & Phân công
- **Sản phẩm:** **Net Survey** — Hệ thống PWA đo kiểm tốc độ mạng cộng đồng + khảo sát trải nghiệm + bản đồ chất lượng mạng ẩn danh (gồm **Web User** không đăng nhập & **Web Admin** đăng nhập 1 cấp).
- **Trạng thái (cập nhật 13/12/2026):** Đã nghiệm thu **100% mốc Tuần 6 (Thiết kế giải pháp)** với trọn bộ baseline Phân tích – Thiết kế, Prototype HTML kèm `geo-bundle.js` (nhúng đủ 34 Tỉnh/3.321 Phường theo `DL-058`), Figma Web User v2 *(cần vẽ bổ sung combobox `WU-M03`/`WU-S02` theo `DL-057` & viền ranh giới nền `DL-058`)*, ERD DBML/Drawio (10 bảng / 96 cột / 14 FK / 16 khóa PoC), 33 APIs, gói `data-seeds/` chuẩn **Uber H3 Res 9** (`DL-001`–`DL-058`) và đã khởi tạo Git repo `Net_survey_User` (`eae2587`). **Đang bước sang Tuần 7 (`13/12/2026`) — Giai đoạn Lập trình (Implementation)** (hướng tới mốc Tuần 8 Prototype chạy được & Tuần 9 Đánh giá giữa kỳ).

### Tiến độ & Việc tiếp theo (Tuần 7)
- **Đã hoàn tất (Tuần 1–6):** Chốt `DL-001`–`DL-058` (`0` mục `PROPOSED`); Figma Web User v2 (`DL-054`; chờ đồng bộ nhẹ combobox `DL-057` & viền nền `DL-058`); Prototype HTML + `geo-bundle.js`; ERD/DDL/Data Dictionary; 33 APIs + Traceability Matrix; gói `data-seeds/` (`00`–`04`, `67.245` mẫu Ookla + `5.000` mẫu `SIMULATED`).
- **Trọng tâm Tuần 7 (`13/12 – 19/12/2026`):** Rà soát/dọn cấu trúc workspace theo xác nhận người dùng; khởi tạo Docker Compose (PostgreSQL + PostGIS nạp `00`–`04`), khung Backend Spring Boot (Modular Monolith) & Frontend React + TypeScript PWA; đối chiếu cấu hình LibreSpeed với Đức.
- **3 hạng mục `PENDING` ngoài (`DL-040`, không chặn khởi tạo code):** (1) Endpoint/CORS LibreSpeed thực tế (Đức); (2) Duyệt văn bản Chính sách quyền riêng tư NĐ 13/2023/NĐ-CP & KPI nội bộ (Mentor/Giảng viên); (3) Tên miền HTTPS & thông số VPS thực tế.
- **Phân công:**
  - **Huy:** Web User + nhóm bảng đo kiểm/khảo sát/địa lý/máy chủ đo (`docs/analysis-design/`, `data-seeds/`).
  - **Sơn:** Web Admin + nhóm bảng admin/kiểm duyệt/cấu hình (`son-deliverables/`).
  - **Đức:** Cấu hình máy chủ đo **LibreSpeed** tự host.

---

## 2. Source of Truth (Thứ tự ưu tiên tài liệu)
Luôn đọc tài liệu liên quan trước khi viết code; các tài liệu tham chiếu `.docx` (`docs/references/`), 5 file `.md` lịch sử lưu trữ (`docs/archive/legacy-context/`: `danh_s_ch_76_c_u_h_i_ch_t.md`, `master_project_context_for_ide.md`, `project_context_for_antigravity*.md`, `Thảo luận kế hoạch.md`) và `son-deliverables/` hiện đang được loại trừ khỏi Git qua `.gitignore` (chỉ sử dụng làm tham chiếu cục bộ, không sửa 5 file lịch sử).

1. **Quyết định chính thức (cao nhất):** `docs/analysis-design/00-context/DECISION_LOG.md` (`DL-001`–`DL-058`) và `NET_SURVEY_MASTER_CONTEXT.md`
2. **Web User:** `docs/analysis-design/01-web-user/` (`WEB_USER_FEATURES.md`, `SCREEN_MAP.md`, `prototype/`)
3. **Web Admin (Sơn):** `son-deliverables/01-web-admin/` (`WEB_ADMIN_FEATURES.md`, `WEB_ADMIN_SCREEN_MAP.md`, `prototype/`)
4. **Database (10 bảng lõi) & Seed Data chuẩn hóa:** `docs/analysis-design/02-database/DATABASE_ERD.dbml`, `DATA_DICTIONARY.md` (đồng bộ với `son-deliverables/02-database-admin/`) và `data-seeds/` (`00_schema_ddl.sql`..`04_seed_simulated_demo.sql` + `geojson_by_province/`)
5. **API (33 endpoints / 9 nhóm) & Truy vết:** `docs/analysis-design/03-api/API_ENDPOINTS.md`, `04-validation/TRACEABILITY_MATRIX.md` (và `son-deliverables/03-api-admin/`)

*(Nếu thấy mâu thuẫn giữa file gốc ở root và `docs/analysis-design/`, luôn lấy `DECISION_LOG.md` làm chuẩn.)*

---

## 3. Tech Stack & Design System (ĐÃ CHỐT — Không tự ý thay đổi)
- **Backend:** Java + **Spring Boot** (**Modular Monolith**, RESTful API, Rate Limit bằng **Bucket4j + DB** không dùng Redis, thống kê trực tiếp bằng **`SQL GROUP BY`** — `DL-039`). *(Loại trừ: Next.js, NestJS, Redis ở giai đoạn PoC).*
- **Database:** **PostgreSQL + PostGIS** — giữ đúng **10 bảng lõi** (`measurement_sessions`, `measurements`, `surveys`, `affected_activities`, `survey_affected_activities`, `administrative_units`, `speedtest_servers`, `admins`, `moderation_logs`, `system_configs`). Không tạo bảng thừa (như `config_change_logs`).
- **Frontend:** **React + TypeScript** (PWA responsive từ khung chính Desktop `1440×900`, không tạo thêm Frame Figma Mobile; lưu lịch sử 200 mục qua **`IndexedDB`**; chống CSRF Admin bằng **`X-CSRF-Token` + `SameSite=Strict`**). **Chỉ Light Mode, chỉ Tiếng Việt**.
- **Bản đồ & Lưới không gian:** **Leaflet (`preferCanvas: true`) + OpenStreetMap + Uber H3 Res 9 (`h3-js` ở FE, `com.uber:h3` ở BE)** — nạp đủ 100% **34 Tỉnh/Thành & 3.321 Phường/Xã** từ `vietnamese-provinces-database v5.2.0`; Modal `WU-M03` chọn vị trí thủ công qua **tìm kiếm Phường/Xã toàn quốc** kèm dòng phụ Tỉnh/TP & nhấn badge trùng tên (giữ chạm bản đồ 34 Tỉnh → Phường làm dự phòng) rồi **chạm chọn ô lục giác H3 Res 9 ~175 m** có tâm thuộc Phường đang chọn (`DL-057`, `DL-058`); Bộ lọc Khu vực `WU-S02` gọn 2 ô gồm **Dropdown 34 Tỉnh/TP** + **Combobox tìm kiếm Phường/Xã toàn quốc** (`DL-057`) kèm lớp viền ranh giới nền theo mức zoom (`zoom < 9,5` hiện 34 Tỉnh, `zoom ≥ 9,5` hiện thêm Phường/Xã giao khung nhìn hoặc 100% Phường khi đã lọc Tỉnh — `DL-058`); gắn nhãn chủ quyền Tiếng Việt **Hoàng Sa – Trường Sa** theo `DL-049` & `DL-055`; cột `boundary_geom` vẫn cho phép `NULL` dự phòng.
- **Đo tốc độ & Hạ tầng:** **LibreSpeed** tự host (trình duyệt đo trực tiếp qua `speed.`, không đi qua Backend); 1 VPS Việt Nam + Docker + HTTPS (`app.`, `admin.`, `api.`, `speed.`).
- **Design Tokens (Ocean & Amber):**
  - Màu: `#0c7eb4` (Primary/Download), `#6da4aa` (Secondary/Upload), `#a3d4d1` (Surface/Border/Ping), `#e1aa70` (Jitter), `#e99a28` (CTA "Bắt đầu đo" + chữ `#0F293A`), nền `#F4F9F9`, thẻ `#FFFFFF`, chữ `#0F293A`.
  - Font: `Pacifico` / `Dancing Script` (Logo, H1–H2), `Mali` (Body/UI/Table), `JetBrains Mono` (`tabular-nums` cho số đo, H3 Index, Session ID).

---

## 4. Ràng buộc Nghiệp vụ & Out-of-Scope Bắt buộc
- **Bảo vệ PII & Thống nhất Vị trí (`DL-055`, `DL-057`, `DL-058`):** KHÔNG lưu IP thô (chỉ `ip_hash` SHA-256 + salt); API KHÔNG nhận/lưu `lat`/`lng` — cả `GPS` lẫn chọn thủ công (`MANUAL`, tìm Phường/Xã toàn quốc hoặc chạm bản đồ 34 Tỉnh → Phường rồi chạm ô ~175 m có tâm thuộc Phường) đều mã hóa ngay tại Client thành **Uber H3 Res 9 (`h3_index char(15)`, ô lục giác cạnh ~175 m)**; áp dụng quy tắc **1–1 tuyệt đối theo tâm ô H3** (Backend tự suy `ward_code` từ tâm ô H3 khi `GPS`, hoặc xác thực tâm ô nằm trong `ward_code` khi `MANUAL` — `DL-058`). 100% bản ghi có vị trí đều có đủ `h3_index` + `ward_code` + `province_code`, giúp lớp Bản đồ H3, lớp Phường/Xã và Bảng xếp hạng Admin (`groupBy = WARD | H3_RES9`) thống nhất 100%. (Trên Web User áp dụng `DL-054` ẩn từ kỹ thuật `H3`/`h3_index`, hiển thị *"khu vực ~175 m"*).
- **Luồng đo chuẩn:** Bắt buộc đồng ý Modal quyền riêng tư trước khi đo (từ chối vẫn xem bản đồ read-only); bắt buộc khai báo `isp`, `connection_type`, `fixed_line_type` **TRƯỚC** khi đo (`4G`/`5G` tự khóa `fixed_line_type = NOT_APPLICABLE`); thứ tự đo cố định **Ping → Jitter → Download → Upload**; phiên hiệu lực **10 phút** (`ISSUED` → `QUEUED` → `RUNNING` → `COMPLETED | PARTIAL | EXPIRED`).
- **Thống kê & Kiểm duyệt:** Ngưỡng hiển thị **≥ 5 phiên hoàn chỉnh hợp lệ** tính tại Server (cả Download & Upload `CAPPED` đều không tính vào ngưỡng 5); tự động gắn cờ `FLAGGED` theo **Gói 3A (4 nhóm / 11 quy tắc viễn thông & chống Bot)** lưu động trong `system_configs.anomaly_rules` JSON (`DL-051`) và ẩn cờ `FLAGGED` khỏi Web User; không sửa/xóa cứng dữ liệu đo gốc; kiểm duyệt theo **Cách A (`DL-056`)** phân biệt *Hợp lệ từ đầu* vs *Đã duyệt bởi Admin* qua `moderation_logs` (hỗ trợ Duyệt `FLAGGED → VALID`, **Bỏ duyệt `VALID → FLAGGED`**, Loại `→ INVALID`, Hoàn tác `INVALID → VALID | FLAGGED`); **3 nguồn dữ liệu** `REAL`/`SIMULATED`/`PUBLIC` (loại nguồn `VNPT` theo `DL-048`, giữ nhà mạng `VNPT`; `PUBLIC` dùng **Ookla Open Data `2026-Q3`** toàn quốc `tests >= 5` theo Cách 2A `DL-050`; `SIMULATED` dùng **Gói 4A** `5.000` phiên `70%` TP.HCM + `30%` mở khóa 33 Tỉnh/Thành còn lại `DL-052`); `system_configs` ở giai đoạn PoC tinh gọn còn **16 khóa** (`system_mode = DEMO` khóa chỉ đọc ở PoC, bỏ 7 khóa `prod_*`, `demo_max_concurrent_sessions = 3` theo `DL-056`, vẫn giữ thiết kế logic `PRODUCTION` cho sau PoC) — trên **Web User** ẩn hoàn toàn bộ lọc & thành phần nguồn (Backend tự gộp mặc định 3 nguồn khi `DEMO`, chỉ `REAL` khi `PRODUCTION`, không trả `sourceBreakdown` ra Client công khai, vẫn ẩn phần `REAL` nếu riêng `REAL < 5`); chỉ **Web Admin** lọc & xem phân rã 3 nguồn; khảo sát quan hệ **1–0..1** với phiên đo, 7 hoạt động lưu N–N (không lưu JSON).
- **Ngoài phạm vi (KHÔNG tự thêm):** Đăng ký/đăng nhập Web User, đồng bộ lịch sử đa thiết bị (chỉ lưu local tối đa 200 mục), Dark Mode, đa ngôn ngữ, phân loại Tốt/Trung bình/Kém hoặc điểm chất lượng gộp, ô nhập tự do trong khảo sát, UI import CSV (nạp bằng Seed Script), quên mật khẩu/2FA cho Admin, cấp Khu phố/Thôn/Ấp.

---

## 5. Lệnh chạy dự án *(Cập nhật khi khởi tạo repo code)*
- **Frontend:** `[điền lệnh khi khởi tạo React/Vite, vd: npm run dev / npm run build]`
- **Backend:** `[điền lệnh khi khởi tạo Spring Boot, vd: ./mvnw spring-boot:run / ./mvnw test]`
- **Seed DB (PostgreSQL + PostGIS):** Xem thứ tự chạy `00` → `04` tại `data-seeds/README.md` (hoặc tái tạo bằng `python data-seeds/scripts/build_all_seeds.py`).
