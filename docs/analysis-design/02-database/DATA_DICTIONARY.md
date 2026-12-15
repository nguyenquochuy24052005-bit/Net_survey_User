# DATA DICTIONARY — NET SURVEY (ĐỀ TÀI N2.3)

**Phiên bản:** 1.4 (Chốt Giai đoạn 2 — Khớp 100% với `DATABASE_ERD.dbml`, cập nhật `DL-048`–`DL-058` + đồng bộ kiểm duyệt & 16 khóa cấu hình PoC: 13/12/2026)  
**Ngày lập:** 28/11/2026 (Cập nhật: 13/12/2026)  
**Hệ quản trị CSDL:** PostgreSQL 16+ kết hợp **PostGIS 3+** (1 Database chung cho Web User & Web Admin)  
**Tài liệu đối chiếu:** [DATABASE_ERD.dbml](./DATABASE_ERD.dbml) · [00_schema_ddl.sql](../../../data-seeds/sql/00_schema_ddl.sql) · [DECISION_LOG.md](../00-context/DECISION_LOG.md)

---

## 1. Tổng quan mô hình dữ liệu (10 Bảng lõi — `CONFIRMED`)

| STT | Tên bảng | Phân công | Nhóm nghiệp vụ | Trạng thái |
| :---: | :--- | :---: | :--- | :---: |
| 1 | `speedtest_servers` | **Huy** | Danh sách máy chủ đo LibreSpeed & trần băng thông | `CONFIRMED` |
| 2 | `administrative_units` | **Huy** | Đơn vị hành chính 2 cấp (34 Tỉnh/Thành → Phường/Xã) & ranh giới PostGIS | `CONFIRMED` |
| 3 | `measurement_sessions` | **Huy** | Vòng đời phiên đo 10 phút, hàng chờ `QUEUED`, `RUNNING` lease & Rate Limit | `CONFIRMED` |
| 4 | `measurements` | **Huy** | Kết quả đo 4 chỉ số, 4 trạng thái chỉ số, kết nối, vị trí ẩn danh & kiểm duyệt | `CONFIRMED` |
| 5 | `surveys` | **Huy** | Phiếu khảo sát trải nghiệm sau đo (1–0..1, 1–5 sao, không free-text) | `CONFIRMED` |
| 6 | `affected_activities` | **Huy** | Danh mục chuẩn 7 hoạt động bị ảnh hưởng (`DL-036`) | `CONFIRMED` |
| 7 | `survey_affected_activities` | **Huy** | Bảng liên kết N–N giữa `surveys` và `affected_activities` (`DL-028`) | `CONFIRMED` |
| 8 | `admins` | **Sơn** | Tài khoản quản trị 1 cấp (`is_active`, đổi mật khẩu) | `CONFIRMED` |
| 9 | `moderation_logs` | **Sơn** | Nhật ký kiểm duyệt đánh dấu `INVALID` / hoàn tác `VALID` | `CONFIRMED` |
| 10 | `system_configs` | **Sơn** | Cấu hình hệ thống (`system_mode = DEMO` cố định PoC, `CAPPED`, Rate Limit DEMO, `FLAGGED`) | `CONFIRMED` |

### Các cam kết kiến trúc dữ liệu bắt buộc
- **Không lưu dữ liệu nhạy cảm thô:** Không tồn tại cột IP thô (`ip_address`) và không tồn tại cột tọa độ GPS gốc (`latitude`, `longitude`) trong bất kỳ bảng nào.
- **Không tạo bảng `DEMO_COMBINED`:** `DEMO_COMBINED` (3 nguồn) và nhóm gộp 2 nguồn là kết quả tổng hợp truy vấn động trên cột `measurements.source`.
- **Không lưu hoạt động khảo sát bằng JSON:** Sử dụng mô hình quan hệ chuẩn N–N (`surveys` ↔ `survey_affected_activities` ↔ `affected_activities`).
- **Không có bảng `config_change_logs` (`DL-045`):** Lưu trực tiếp `updated_by` và `updated_at` trên `system_configs`.
- **Trạng thái xác thực:** 100% bảng và toàn bộ 96 cột trong tài liệu này đã đạt trạng thái **`CONFIRMED`** (bao gồm `measurements.flag_reason` và `speedtest_servers.max_concurrent_override` đã chốt tại `DL-046`).

---

## 2. Danh mục Enum dùng chung (12 PostgreSQL ENUM Types)

| Tên Enum | Giá trị hợp lệ | Ý nghĩa & Ghi chú |
| :--- | :--- | :--- |
| `admin_unit_level_enum` | `PROVINCE`, `WARD` | 2 cấp hành chính bắt buộc (34 Tỉnh/Thành mới → Phường/Xã/Đặc khu). |
| `device_type_enum` | `MOBILE`, `DESKTOP`, `TABLET`, `OTHER` | Phân loại thiết bị từ `user_agent` (`DL-014`). |
| `session_status_enum` | `ISSUED`, `QUEUED`, `RUNNING`, `COMPLETED`, `PARTIAL`, `EXPIRED` | 6 trạng thái vòng đời phiên đo (`DL-019`). |
| `data_source_enum` | `REAL`, `SIMULATED`, `PUBLIC` | 3 nguồn dữ liệu gốc trong bảng `measurements` (`DL-025`, `DL-048` — bỏ nguồn dữ liệu `VNPT`, giữ nhà mạng `VNPT` ở `isp_enum`). |
| `isp_enum` | `VNPT`, `VIETTEL`, `MOBIFONE`, `FPT_TELECOM`, `OTHER`, `UNKNOWN` | Danh sách nhà mạng (`DL-016`). |
| `connection_type_enum` | `MOBILE_4G`, `MOBILE_5G`, `WIFI`, `ETHERNET_LAN`, `OTHER`, `UNKNOWN` | Phương thức kết nối; dùng `MOBILE_4G`/`MOBILE_5G` để hợp lệ cú pháp Enum trong Java Spring Boot & DBML (`DL-016`). |
| `fixed_line_type_enum` | `FTTH`, `OTHER_FIXED`, `UNKNOWN`, `NOT_APPLICABLE` | Loại đường truyền cố định (`DL-016`, `DL-043`). |
| `location_type_enum` | `GPS`, `MANUAL`, `NONE` | 3 trường hợp vị trí ẩn danh (`DL-020`, `DL-055`, `DL-057`, `DL-058` — cả `GPS` và `MANUAL` (tìm Phường/Xã toàn quốc hoặc chạm bản đồ -> chọn ô H3 Res 9) đều có `h3_index` Res 9 + `ward_code` theo quy tắc 1–1 tâm ô H3). |
| `bandwidth_metric_status_enum` | `OK`, `CAPPED`, `FAILED`, `NOT_RUN` | Trạng thái riêng cho `download_status` và `upload_status` (`DL-022`). |
| `latency_metric_status_enum` | `OK`, `FAILED`, `NOT_RUN` | Trạng thái riêng cho `ping_status` và `jitter_status` (`DL-022`). |
| `validation_status_enum` | `VALID`, `FLAGGED`, `INVALID` | Trạng thái kiểm duyệt tổng thể của bản ghi đo (`DL-022`, `DL-044`). |
| `config_value_type_enum` | `STRING`, `INTEGER`, `DECIMAL`, `BOOLEAN`, `JSON` | Kiểu dữ liệu parse cấu hình động trong `system_configs` (vd: `DEMO`, `v1`). |

---

## 3. Đặc tả chi tiết từng bảng (Phân hệ Huy — 7 bảng)

### 3.1. Bảng `speedtest_servers`
- **Mục đích:** Quản lý thông tin các máy chủ đo LibreSpeed tự host và trần băng thông cổng mạng (`bandwidth_cap_mbps`) phục vụ tự động phát hiện trạng thái `CAPPED`.
- **Phân công:** Huy (`CONFIRMED`)
- **Quan hệ:** `1 – N` tới `measurement_sessions.server_id`; `1 – N` tới `measurements.server_id`.
- **Business Rules:** `BR-05`, `DL-007`, `DL-022` (mặc định PoC 1 VPS trần `100.00 Mbps`, thiết kế nhiều dòng để mở rộng sau).
- **Index:** `idx_speedtest_servers_active` trên `(is_active)`.

| Field | Data Type | PK/FK | Nullable | Default | Description | Constraints |
| :--- | :--- | :---: | :---: | :--- | :--- | :--- |
| `id` | `bigserial` | PK | NO | Auto | Khóa chính tự tăng | PRIMARY KEY |
| `code` | `varchar(50)` | — | NO | — | Mã định danh duy nhất máy chủ đo (vd: `vn-hcm-01`) | UNIQUE, NOT NULL |
| `name` | `varchar(120)` | — | NO | — | Tên hiển thị máy chủ đo trên Web User & Admin | NOT NULL |
| `base_url` | `varchar(255)` | — | NO | — | Địa chỉ HTTPS gốc của máy chủ LibreSpeed (CORS) | NOT NULL |
| `region_name` | `varchar(100)` | — | NO | — | Khu vực đặt máy chủ (vd: `TP. Hồ Chí Minh`) | NOT NULL |
| `bandwidth_cap_mbps` | `numeric(8,2)` | — | NO | `100.00` | Trần băng thông cổng mạng (Mbps) dùng tính ngưỡng `CAPPED` (× 95%) | CHECK `bandwidth_cap_mbps > 0` |
| `max_concurrent_override` | `integer` | — | YES | `NULL` | `[CONFIRMED - DL-046]` Ghi đè số phiên đồng thời tối đa riêng từng node đo; `NULL` dùng `system_configs` | CHECK `IS NULL OR > 0` |
| `is_active` | `boolean` | — | NO | `true` | Trạng thái hoạt động cho phép cấp phiên đo | NOT NULL |
| `created_at` | `timestamptz` | — | NO | `now()` | Thời điểm tạo bản ghi | NOT NULL |
| `updated_at` | `timestamptz` | — | NO | `now()` | Thời điểm cập nhật gần nhất | NOT NULL |

---

### 3.2. Bảng `administrative_units`
- **Mục đích:** Lưu danh mục đơn vị hành chính 2 cấp toàn quốc theo cơ cấu **34 Tỉnh/Thành phố → Phường/Xã mới**, phục vụ dropdown 2 cấp, Modal chọn vị trí `WU-M03` (tìm Phường/Xã toàn quốc & chạm bản đồ dự phòng, `DL-057`), viền nền Tỉnh/Phường khi phóng to bản đồ `WU-S02` (`DL-058`), lớp bản đồ Phường/Xã và truy vấn không gian PostGIS suy `ward_code` từ tâm ô **Uber H3 Res 9** (`DL-055`, `DL-058`).
- **Phân công:** Huy (`CONFIRMED`)
- **Quan hệ:** Tự tham chiếu `parent_code → administrative_units.code` (`PROVINCE 1 – N WARD`); `1 – N` tới `measurements.province_code` và `measurements.ward_code`.
- **Business Rules:** `BR-04`, `DL-020`, `DL-021` (cột ranh giới `boundary_geom` **cho phép `NULL`** để không chặn tiến độ; bỏ cấp Khu phố/Thôn/Ấp).
- **Enum:** `admin_unit_level_enum` (`PROVINCE`, `WARD`).
- **Index:** `idx_admin_units_level_parent` trên `(unit_level, parent_code)`; `idx_admin_units_boundary_gist` (PostGIS **GiST**) trên `(boundary_geom)`.

| Field | Data Type | PK/FK | Nullable | Default | Description | Constraints |
| :--- | :--- | :---: | :---: | :--- | :--- | :--- |
| `code` | `varchar(20)` | PK | NO | — | Mã đơn vị hành chính chuẩn nhà nước (`province_code` hoặc `ward_code`) | PRIMARY KEY |
| `parent_code` | `varchar(20)` | FK | YES | `NULL` | Mã Tỉnh/Thành cha (tham chiếu `administrative_units.code`) | FK; `NULL` khi `PROVINCE`, `NOT NULL` khi `WARD` |
| `unit_level` | `admin_unit_level_enum` | — | NO | — | Cấp đơn vị hành chính (`PROVINCE` hoặc `WARD`) | NOT NULL; CHECK phân cấp cùng `parent_code` |
| `name` | `varchar(120)` | — | NO | — | Tên ngắn gọn hiển thị trên bộ lọc/nhãn bản đồ | NOT NULL |
| `full_name` | `varchar(160)` | — | NO | — | Tên hành chính đầy đủ (vd: `Phường Sài Gòn`) | NOT NULL |
| `centroid_geom` | `geometry(Point, 4326)` | — | YES | `NULL` | Tọa độ tâm phục vụ zoom bản đồ tới khu vực lọc | PostGIS Point SRID 4326 |
| `boundary_geom` | `geometry(MultiPolygon, 4326)` | — | YES | `NULL` | Đa giác ranh giới đã simplify từ `vietnamese-provinces-database v5.2.0` (`DL-049`; cho phép `NULL` theo `DL-021`) | PostGIS MultiPolygon SRID 4326, GiST Index |
| `is_active` | `boolean` | — | NO | `true` | Trạng thái còn hiệu lực hành chính | NOT NULL |
| `created_at` | `timestamptz` | — | NO | `now()` | Thời điểm tạo bản ghi | NOT NULL |
| `updated_at` | `timestamptz` | — | NO | `now()` | Thời điểm cập nhật gần nhất | NOT NULL |

---

### 3.3. Bảng `measurement_sessions`
- **Mục đích:** Quản lý vòng đời phiên đo thời hạn **10 phút**, định danh ẩn danh (`device_token_hash`, `ip_hash`), kiểm soát hàng chờ `QUEUED` (`X7`), giữ chỗ slot đo đồng thời `RUNNING` (`running_lease = 90s`), và làm nguồn dữ liệu kiểm tra Rate Limiting (Cooldown, Sliding Window 60 phút, giới hạn ngày).
- **Phân công:** Huy (`CONFIRMED`)
- **Quan hệ:** `N – 1` tới `speedtest_servers.id`; `1 – 0..1` tới `measurements.session_id`; `1 – 0..1` tới `surveys.session_id`.
- **Business Rules:** `BR-01`, `BR-10`, `X4`, `X7`, `DL-013`, `DL-014`, `DL-019`, `DL-030`, `DL-037`.
- **Enum:** `session_status_enum`, `device_type_enum`.
- **Index:**
  - `idx_sessions_device_issued` trên `(device_token_hash, issued_at)` — kiểm tra Cooldown, 10/20 phiên/giờ và 30/60 phiên/ngày theo thiết bị.
  - `idx_sessions_ip_issued` trên `(ip_hash, issued_at)` — kiểm tra 30/60 phiên/giờ theo IP.
  - `idx_sessions_server_status` trên `(server_id, status)` — đếm nhanh số phiên `RUNNING` & `QUEUED` hiện hành.
  - `idx_sessions_status_expires` trên `(status, expires_at)` — tác vụ nền hết hạn phiên quá 10 phút và thu hồi slot `RUNNING` quá lease 90 giây.

| Field | Data Type | PK/FK | Nullable | Default | Description | Constraints |
| :--- | :--- | :---: | :---: | :--- | :--- | :--- |
| `id` | `uuid` | PK | NO | `gen_random_uuid()` | Mã định danh duy nhất của phiên đo | PRIMARY KEY |
| `device_token_hash` | `char(64)` | — | NO | — | Mã băm SHA-256 của Anonymous Device Token trong HttpOnly Cookie | NOT NULL, length = 64 |
| `ip_hash` | `char(64)` | — | NO | — | Mã băm `SHA-256(IP + secret_salt)` — tuyệt đối không lưu IP thô | NOT NULL, length = 64 |
| `server_id` | `bigint` | FK | NO | — | Máy chủ LibreSpeed được phân công cho phiên | FK → `speedtest_servers.id`, NOT NULL |
| `consent_version` | `varchar(20)` | — | NO | — | Phiên bản điều khoản quyền riêng tư người dùng đã đồng ý | NOT NULL |
| `status` | `session_status_enum` | — | NO | `'ISSUED'` | Trạng thái vòng đời: `ISSUED`, `QUEUED`, `RUNNING`, `COMPLETED`, `PARTIAL`, `EXPIRED` | NOT NULL |
| `user_agent` | `varchar(512)` | — | YES | `NULL` | Chuỗi User-Agent trình duyệt phục vụ phân tích kỹ thuật | — |
| `device_type` | `device_type_enum` | — | NO | `'OTHER'` | Phân loại thiết bị (`MOBILE`, `DESKTOP`, `TABLET`, `OTHER`) | NOT NULL |
| `issued_at` | `timestamptz` | — | NO | `now()` | Thời điểm Backend cấp phiên đo | NOT NULL |
| `queued_at` | `timestamptz` | — | YES | `NULL` | Thời điểm phiên vào hàng chờ `QUEUED` (kiểm tra `queue_timeout = 60s`) | — |
| `started_at` | `timestamptz` | — | YES | `NULL` | Thời điểm phiên nhận slot `RUNNING` bắt đầu đo | — |
| `lease_expires_at` | `timestamptz` | — | YES | `NULL` | Thời điểm hết hạn giữ chỗ slot `RUNNING` (`started_at + 90s`) | CHECK `IS NULL OR (started_at IS NOT NULL AND >= started_at)` |
| `expires_at` | `timestamptz` | — | NO | — | Thời điểm hết hạn phiên (`issued_at + interval '10 minutes'`) | NOT NULL; CHECK `expires_at > issued_at` |
| `completed_at` | `timestamptz` | — | YES | `NULL` | Thời điểm phiên kết thúc (`COMPLETED`, `PARTIAL`, hoặc `EXPIRED`) | — |

---

### 3.4. Bảng `measurements`
- **Mục đích:** Bảng trung tâm lưu trữ toàn bộ kết quả đo tốc độ mạng của cả 3 nguồn (`REAL`, `SIMULATED`, `PUBLIC` — `DL-048`), thông tin kết nối khai báo trước đo, vị trí ẩn danh (3 trường hợp), 4 chỉ số + 4 trạng thái riêng, cờ ngưỡng 5 phiên và trạng thái kiểm duyệt.
- **Phân công:** Huy (`CONFIRMED`)
- **Quan hệ:** `0..1 – 1` tới `measurement_sessions.id` (nullable cho seed); `N – 1` tới `speedtest_servers.id` (nullable cho seed); `N – 1` tới `administrative_units.code` (qua `province_code` và `ward_code`); `1 – 0..1` tới `surveys.measurement_id`; `1 – N` tới `moderation_logs.measurement_id`.
- **Business Rules:** `BR-01`–`BR-09`, `X1`, `X2`, `DL-014`–`DL-026`, `DL-031`, `DL-038`, `DL-043`, `DL-044`.
- **Enum:** `data_source_enum`, `isp_enum`, `connection_type_enum`, `fixed_line_type_enum`, `location_type_enum`, `latency_metric_status_enum`, `bandwidth_metric_status_enum`, `validation_status_enum`.
- **Index:**
  - `idx_meas_map_h3` trên `(source, validation_status, h3_index, measured_at)` *(khuyến nghị partial index `WHERE validation_status = 'VALID' AND h3_index IS NOT NULL`)* — tăng tốc lớp bản đồ ô lục giác Uber H3 Res 9 (gộp cả `GPS + MANUAL` cho Web User & Web Admin theo `DL-055`).
  - `idx_meas_map_ward` trên `(source, validation_status, ward_code, measured_at)` — tăng tốc lớp bản đồ Phường/Xã thống nhất (gộp `GPS + MANUAL` cho cả Web User & Web Admin).
  - `idx_meas_admin_ranking` trên `(validation_status, ward_code, measured_at)` — tăng tốc thống kê & xếp hạng theo Phường/Xã trên Web Admin.
  - `idx_meas_admin_h3_ranking` trên `(validation_status, h3_index, measured_at)` — tăng tốc bảng xếp hạng theo Ô H3 Res 9 trên Web Admin (`groupBy = H3_RES9`, `DL-055`).
  - `idx_meas_filter_conn` trên `(isp, connection_type, measured_at)` — hỗ trợ lọc theo nhà mạng và loại kết nối.
  - `idx_meas_admin_list` trên `(validation_status, source, measured_at)` — hỗ trợ bảng quản lý/kiểm duyệt dữ liệu Admin (xem 100%).
  - `idx_meas_measured_at` trên `(measured_at)` — hỗ trợ lọc khoảng thời gian mặc định 30 ngày.

| Field | Data Type | PK/FK | Nullable | Default | Description | Constraints |
| :--- | :--- | :---: | :---: | :--- | :--- | :--- |
| `id` | `bigserial` | PK | NO | Auto | Khóa chính tự tăng | PRIMARY KEY |
| `session_id` | `uuid` | FK | YES | `NULL` | Liên kết `1 – 0..1` với phiên đo (`NULL` cho dữ liệu seed `SIMULATED`/`PUBLIC`) | UNIQUE, FK → `measurement_sessions.id`; NOT NULL khi `source = 'REAL'` |
| `server_id` | `bigint` | FK | YES | `NULL` | Máy chủ đo LibreSpeed đã đo phiên này | FK → `speedtest_servers.id`; NOT NULL khi `source = 'REAL'` |
| `source` | `data_source_enum` | — | NO | `'REAL'` | Nguồn dữ liệu gốc (`REAL`, `SIMULATED`, `PUBLIC` — `DL-048`) | NOT NULL |
| `isp` | `isp_enum` | — | NO | `'UNKNOWN'` | Nhà mạng khai báo trước khi đo | NOT NULL |
| `isp_other_name` | `varchar(50)` | — | YES | `NULL` | Tên nhà mạng nhập tay khi `isp = 'OTHER'` (đã chuẩn hóa `trim`/gom khoảng trắng, `DL-038`) | CHECK `(isp = 'OTHER' AND length(btrim) BETWEEN 2 AND 50) OR (isp <> 'OTHER' AND IS NULL)` |
| `connection_type` | `connection_type_enum` | — | NO | `'UNKNOWN'` | Phương thức kết nối (`MOBILE_4G`, `MOBILE_5G`, `WIFI`, `ETHERNET_LAN`, `OTHER`, `UNKNOWN`) | NOT NULL |
| `fixed_line_type` | `fixed_line_type_enum` | — | NO | `'UNKNOWN'` | Loại đường truyền cố định (`FTTH`, `OTHER_FIXED`, `UNKNOWN`, `NOT_APPLICABLE`) | CHECK: nếu `connection_type IN ('MOBILE_4G','MOBILE_5G')` thì bắt buộc `'NOT_APPLICABLE'` (`DL-043`) |
| `location_type` | `location_type_enum` | — | NO | — | Trường hợp vị trí: `GPS` (định vị thiết bị), `MANUAL` (tìm Phường/Xã toàn quốc hoặc chạm bản đồ dự phòng → chọn ô H3 theo quy tắc 1–1 tâm ô), hoặc `NONE` (`DL-055`, `DL-057`, `DL-058`) | NOT NULL; CHECK đồng bộ với `h3_index`/`province_code`/`ward_code` |
| `h3_index` | `char(15)` | — | YES | `NULL` | Mã ô lục giác **Uber H3 Res 9** (15 ký tự hex, cạnh ~175 m) từ Client (`h3-js`); tuyệt đối không lưu GPS gốc (`DL-055`) | CHECK: NOT NULL & khớp regex `^89[0-9a-f]{13}$` khi `GPS` hoặc `MANUAL`; `NULL` khi `NONE` |
| `province_code` | `varchar(20)` | FK | YES | `NULL` | Mã Tỉnh/Thành phố (34 tỉnh mới) từ chọn thủ công `WU-M03` hoặc suy từ `ward_code` của tâm ô H3 (`DL-058`) | FK → `administrative_units.code`; NOT NULL khi `MANUAL`; `NULL` khi `NONE` |
| `ward_code` | `varchar(20)` | FK | YES | `NULL` | Mã Phường/Xã: bắt buộc khi `MANUAL` (Backend xác thực `ST_Contains(boundary_geom, tâm_ô_H3)`); Backend tính từ tâm ô H3 khi `GPS` qua PostGIS (`ST_Contains` / fallback `ST_DWithin` ~500 m) — quy tắc 1–1 tuyệt đối (`DL-058`) | FK → `administrative_units.code`; NOT NULL khi `MANUAL`; `NULL` khi `NONE` |
| `ping_ms` | `numeric(8,2)` | — | YES | `NULL` | Độ trễ Ping (ms) | CHECK `>= 0`; NOT NULL ⇔ `ping_status = 'OK'` |
| `ping_status` | `latency_metric_status_enum` | — | NO | `'NOT_RUN'` | Trạng thái riêng của chỉ số Ping (`OK`, `FAILED`, `NOT_RUN`) | NOT NULL |
| `jitter_ms` | `numeric(8,2)` | — | YES | `NULL` | Độ biến động Jitter (ms) | CHECK `>= 0`; NOT NULL ⇔ `jitter_status = 'OK'` |
| `jitter_status` | `latency_metric_status_enum` | — | NO | `'NOT_RUN'` | Trạng thái riêng của chỉ số Jitter (`OK`, `FAILED`, `NOT_RUN`) | NOT NULL |
| `download_mbps` | `numeric(10,2)` | — | YES | `NULL` | Tốc độ Download (Mbps) | CHECK `>= 0`; NOT NULL ⇔ `download_status IN ('OK','CAPPED')` |
| `download_status` | `bandwidth_metric_status_enum` | — | NO | `'NOT_RUN'` | Trạng thái riêng Download (`OK`, `CAPPED`, `FAILED`, `NOT_RUN`) — Backend tự gắn `CAPPED` | NOT NULL |
| `upload_mbps` | `numeric(10,2)` | — | YES | `NULL` | Tốc độ Upload (Mbps) | CHECK `>= 0`; NOT NULL ⇔ `upload_status IN ('OK','CAPPED')` |
| `upload_status` | `bandwidth_metric_status_enum` | — | NO | `'NOT_RUN'` | Trạng thái riêng Upload (`OK`, `CAPPED`, `FAILED`, `NOT_RUN`) — Backend tự gắn `CAPPED` | NOT NULL |
| `is_complete_for_threshold` | `boolean` | — | NO | `false` | Cờ dẫn xuất tại Server: `true` CHỈ KHI đủ 4 chỉ số `= 'OK'` (loại `PARTIAL`, loại cả Download & Upload `CAPPED` khỏi ngưỡng 5 phiên theo MP 4.8) | CHECK `= (ping_status='OK' AND jitter_status='OK' AND download_status='OK' AND upload_status='OK')` |
| `validation_status` | `validation_status_enum` | — | NO | `'VALID'` | Trạng thái kiểm duyệt tổng thể (`VALID`, `FLAGGED`, `INVALID`); cờ `FLAGGED` ẩn với Web User (`DL-044`) | NOT NULL |
| `flag_reason` | `varchar(255)` | — | YES | `NULL` | `[CONFIRMED - DL-046, DL-051]` Mã lý do tự động gắn cờ `FLAGGED` theo 11 quy tắc chuẩn (ghép bằng `"; "` nếu chạm nhiều quy tắc; ẩn hoàn toàn với Web User) | — |
| `measured_at` | `timestamptz` | — | NO | `now()` | Thời điểm thực hiện phép đo | NOT NULL |
| `created_at` | `timestamptz` | — | NO | `now()` | Thời điểm ghi vào CSDL | NOT NULL |
| `updated_at` | `timestamptz` | — | NO | `now()` | Thời điểm cập nhật gần nhất (ví dụ khi Admin kiểm duyệt) | NOT NULL |

#### Thuật toán xử lý Ngưỡng 5 phiên, `PARTIAL` và 1 chỉ số `CAPPED` trên bảng `measurements` (MP 4.8 & DL-023)
1. **Đếm ngưỡng mở khóa khu vực (≥ 5 phiên hoàn chỉnh hợp lệ):**
   - Áp dụng mọi bộ lọc (chế độ `PRODUCTION`/`DEMO`, nguồn, thời gian 30 ngày, nhà mạng, loại kết nối) + điều kiện `validation_status = 'VALID'` + **`is_complete_for_threshold = true`** (tức cả 4 chỉ số `ping_status`, `jitter_status`, `download_status`, `upload_status` đều `= 'OK'`).
   - Nhờ ràng buộc này, mọi phiên `PARTIAL` và mọi phiên có **`download_status = 'CAPPED'` HOẶC `upload_status = 'CAPPED'`** đều tự động bị loại khỏi phép đếm ngưỡng 5 phiên ban đầu.
2. **Tính trung bình từng chỉ số (chỉ thực hiện cho các khu vực đã đạt ngưỡng ≥ 5 ở Bước 1):**
   - Với từng chỉ số riêng lẻ, tính `AVG` và `COUNT` trên các bản ghi thỏa bộ lọc + `validation_status = 'VALID'` + trạng thái của **chính chỉ số đó `= 'OK'`**:
     - `Download`: `AVG(download_mbps) FILTER (WHERE download_status = 'OK')`
     - `Upload`: `AVG(upload_mbps) FILTER (WHERE upload_status = 'OK')`
     - `Ping`: `AVG(ping_ms) FILTER (WHERE ping_status = 'OK')`
     - `Jitter`: `AVG(jitter_ms) FILTER (WHERE jitter_status = 'OK')`
   - **Trường hợp 1 phiên có 1 chỉ số `CAPPED` (vd: `download_status = 'CAPPED'`) nhưng các chỉ số còn lại hợp lệ (`upload_status = 'OK'`, `ping_status = 'OK'`, `jitter_status = 'OK'`):**
     - Phiên đó có `is_complete_for_threshold = false` → **KHÔNG** được đếm vào ngưỡng 5 phiên mở khóa khu vực.
     - Sau khi khu vực đã đủ 5 phiên hoàn chỉnh hợp lệ khác: giá trị `download_mbps` bị `CAPPED` **KHÔNG** tham gia `AVG(download_mbps)` mặc định; còn các chỉ số `OK` khác của phiên đó (`Upload`, `Ping`, `Jitter`) **VẪN** tham gia tính trung bình mặc định của chỉ số tương ứng (căn cứ F3 `BR-26`, F4 `BR-05`, MP 4.8).
   - **Tương tự với phiên `PARTIAL`:** `is_complete_for_threshold = false` (không đếm vào ngưỡng 5), nhưng khi khu vực đã đạt ngưỡng 5, các chỉ số `= 'OK'` của phiên `PARTIAL` tự động được cộng gộp vào trung bình của chỉ số đó qua biểu thức `FILTER (WHERE <metric>_status = 'OK')` kèm số mẫu `n` riêng cho từng chỉ số!
3. **Bảo vệ nguồn `REAL` & phạm vi áp dụng (`DL-026`, `DL-041`, `DL-048`):**
   - **Trên Web User công khai:** Tại mỗi ô gốc Res 9, kiểm tra `COUNT(*) FILTER (WHERE source = 'REAL' AND is_complete_for_threshold = true)`. Nếu `< 5`, truy vấn loại bỏ hoàn toàn các bản ghi `source = 'REAL'` tại ô Res 9 đó **trước khi** gom cụm lên Res 8..4 hoặc Phường/Xã (chống tấn công trừ ngược). Tương tự, điểm hài lòng khảo sát chỉ hiển thị trên Web User khi `k >= 5` và Backend **tuyệt đối không trả `sourceBreakdown`** ra Client (`DL-048`).
   - **Trên Web Admin nội bộ:** Hiển thị đầy đủ phân rã cả `3` nguồn (bao gồm trường hợp `REAL < 5` khi gộp chung) và hiển thị đầy đủ điểm hài lòng khảo sát (kể cả `k < 5`) để phục vụ vận hành/báo cáo nội bộ.
4. **Gom cụm động Uber H3 `Res 9 → Res 4` (không thêm cột DB):**
   - Bảng `measurements` giữ nguyên `h3_index char(15)` (Res 9). Khi truy vấn bản đồ `resolution ∈ {4..8}`, Backend pre-aggregate bằng SQL `GROUP BY h3_index, source` trên phân vùng dữ liệu đã lọc, rồi gom cụm cha trên tầng Java bằng `com.uber:h3` `cellToParent()` (giữ nguyên kiến trúc 10 bảng / 96 cột).

---

### 3.5. Bảng `surveys`
- **Mục đích:** Lưu phiếu khảo sát trải nghiệm tùy chọn sau khi đo, liên kết `1 – 0..1` với bản ghi đo và phiên đo, chỉ chứa mức độ hài lòng 1–5 sao (không có ô nhập chữ tự do).
- **Phân công:** Huy (`CONFIRMED`)
- **Quan hệ:** `0..1 – 1` tới `measurements.id`; `0..1 – 1` tới `measurement_sessions.id`; `1 – N` tới `survey_affected_activities.survey_id`.
- **Business Rules:** `BR-01`, `X3`, `X4`, `DL-027`, `DL-028`, `DL-041`.
- **Index:** `idx_surveys_submitted_at` trên `(submitted_at)` (ngoài unique index tự động trên `measurement_id` và `session_id`).

| Field | Data Type | PK/FK | Nullable | Default | Description | Constraints |
| :--- | :--- | :---: | :---: | :--- | :--- | :--- |
| `id` | `bigserial` | PK | NO | Auto | Khóa chính tự tăng | PRIMARY KEY |
| `measurement_id` | `bigint` | FK | NO | — | Kết quả đo tương ứng (`1 – 0..1`) | UNIQUE, FK → `measurements.id` (`ON DELETE RESTRICT`), NOT NULL |
| `session_id` | `uuid` | FK | YES | `NULL` | Phiên đo tương ứng (`NOT NULL` cho phiên `REAL`; `NULL` cho dữ liệu seed mô phỏng nếu có) | UNIQUE, FK → `measurement_sessions.id` |
| `satisfaction_rating` | `smallint` | — | NO | — | Mức độ hài lòng từ 1 đến 5 sao | NOT NULL; CHECK `satisfaction_rating BETWEEN 1 AND 5` |
| `submitted_at` | `timestamptz` | — | NO | `now()` | Thời điểm nộp khảo sát (bắt buộc `<= expires_at` của phiên 10 phút theo `X4`) | NOT NULL |

---

### 3.6. Bảng `affected_activities`
- **Mục đích:** Bảng danh mục chuẩn chứa đúng **7 hoạt động bị ảnh hưởng đã được duyệt (`DL-036`)**, phục vụ chọn nhiều trên Web User và thống kê tổng hợp trên Web Admin.
- **Phân công:** Huy (`CONFIRMED`)
- **Quan hệ:** `1 – N` tới `survey_affected_activities.activity_id`.
- **Business Rules:** `X3`, `DL-027`, `DL-028`, `DL-036`.

| Field | Data Type | PK/FK | Nullable | Default | Description | Constraints |
| :--- | :--- | :---: | :---: | :--- | :--- | :--- |
| `id` | `smallint` | PK | NO | — | Khóa chính cố định `1..7` | PRIMARY KEY |
| `code` | `varchar(32)` | — | NO | — | Mã hoạt động chuẩn (`WEB_BROWSING`, `VIDEO_STREAMING`, `VIDEO_CALL_MEETING`, `ONLINE_GAMING`, `FILE_UPLOAD`, `OTHER`, `NO_ISSUE`) | UNIQUE, NOT NULL |
| `display_name_vi` | `varchar(100)` | — | NO | — | Tên hiển thị Tiếng Việt | NOT NULL |
| `is_exclusive` | `boolean` | — | NO | `false` | `true` cho `NO_ISSUE` (lựa chọn độc lập loại trừ 6 lựa chọn còn lại) | NOT NULL |
| `display_order` | `smallint` | — | NO | — | Thứ tự hiển thị trên UI (`1..7`) | UNIQUE, NOT NULL |
| `is_active` | `boolean` | — | NO | `true` | Trạng thái hoạt động của mục danh mục | NOT NULL |

#### Dữ liệu Seed chính thức cho `affected_activities` (`CONFIRMED — DL-036`)
| `id` | `code` | `display_name_vi` | `is_exclusive` | `display_order` |
| :---: | :--- | :--- | :---: | :---: |
| 1 | `WEB_BROWSING` | Truy cập web và ứng dụng | `false` | 1 |
| 2 | `VIDEO_STREAMING` | Xem video trực tuyến | `false` | 2 |
| 3 | `VIDEO_CALL_MEETING` | Họp / Học & gọi video trực tuyến | `false` | 3 |
| 4 | `ONLINE_GAMING` | Chơi game trực tuyến | `false` | 4 |
| 5 | `FILE_UPLOAD` | Tải lên / Gửi tệp tin | `false` | 5 |
| 6 | `OTHER` | Hoạt động khác | `false` | 6 |
| 7 | `NO_ISSUE` | Không gặp vấn đề | `true` | 7 |

---

### 3.7. Bảng `survey_affected_activities`
- **Mục đích:** Bảng trung gian biểu diễn quan hệ nhiều-nhiều (N–N) giữa phiếu khảo sát và các hoạt động bị ảnh hưởng, thay thế hoàn toàn việc lưu JSON (`DL-028`).
- **Phân công:** Huy (`CONFIRMED`)
- **Quan hệ:** `N – 1` tới `surveys.id` (`ON DELETE CASCADE`); `N – 1` tới `affected_activities.id` (`ON DELETE RESTRICT`).
- **Business Rules:** `X3` (mỗi `survey` phải có tối thiểu 1 dòng trong bảng này; nếu có dòng trỏ tới hoạt động `is_exclusive = true` (`NO_ISSUE`) thì tổng số dòng cho `survey_id` đó bắt buộc `= 1`, kiểm soát bằng transaction tại Backend).
- **Index:** Composite PK `(survey_id, activity_id)`; `idx_survey_activities_activity_id` trên `(activity_id)` phục vụ đếm nhanh thống kê theo từng hoạt động trên Web Admin.

| Field | Data Type | PK/FK | Nullable | Default | Description | Constraints |
| :--- | :--- | :---: | :---: | :--- | :--- | :--- |
| `survey_id` | `bigint` | PK, FK | NO | — | Khóa ngoại trỏ tới phiếu khảo sát | Composite PK, FK → `surveys.id` (`ON DELETE CASCADE`) |
| `activity_id` | `smallint` | PK, FK | NO | — | Khóa ngoại trỏ tới danh mục 7 hoạt động | Composite PK, FK → `affected_activities.id` (`ON DELETE RESTRICT`) |
| `created_at` | `timestamptz` | — | NO | `now()` | Thời điểm ghi liên kết | NOT NULL |

---

## 4. Đặc tả chi tiết từng bảng (Phân hệ Sơn — 3 bảng)

### 4.1. Bảng `admins`
- **Mục đích:** Lưu trữ tài khoản quản trị viên 1 cấp phục vụ đăng nhập Web Admin (qua `HttpOnly Cookie`), tạo mới, khóa/mở khóa và đổi mật khẩu.
- **Phân công:** Sơn (`CONFIRMED`)
- **Quan hệ:** Tự tham chiếu `created_by → admins.id`; `1 – N` tới `moderation_logs.admin_id`; `1 – N` tới `system_configs.updated_by`.
- **Business Rules:** `DL-002`, `DL-013`, `DL-032` (1 cấp quyền duy nhất; tài khoản đầu tiên tạo sẵn qua cấu hình triển khai; không đăng ký công khai, không quên mật khẩu qua email, không 2FA; không tự khóa chính mình hoặc Admin hoạt động cuối cùng).
- **Index:** `idx_admins_active` trên `(is_active)` (ngoài unique index trên `username`).

| Field | Data Type | PK/FK | Nullable | Default | Description | Constraints |
| :--- | :--- | :---: | :---: | :--- | :--- | :--- |
| `id` | `bigserial` | PK | NO | Auto | Khóa chính tự tăng | PRIMARY KEY |
| `username` | `varchar(50)` | — | NO | — | Tên đăng nhập duy nhất | UNIQUE, NOT NULL |
| `password_hash` | `varchar(255)` | — | NO | — | Mật khẩu đã băm bằng BCrypt / Argon2 | NOT NULL |
| `full_name` | `varchar(100)` | — | NO | — | Họ tên hiển thị quản trị viên | NOT NULL |
| `is_active` | `boolean` | — | NO | `true` | `true`: đang hoạt động; `false`: đã khóa | NOT NULL |
| `created_by` | `bigint` | FK | YES | `NULL` | ID của Admin đã tạo tài khoản (`NULL` cho tài khoản khởi tạo ban đầu) | FK → `admins.id` |
| `last_login_at` | `timestamptz` | — | YES | `NULL` | Thời điểm đăng nhập gần nhất | — |
| `created_at` | `timestamptz` | — | NO | `now()` | Thời điểm tạo tài khoản | NOT NULL |
| `updated_at` | `timestamptz` | — | NO | `now()` | Thời điểm cập nhật gần nhất | NOT NULL |

---

### 4.2. Bảng `moderation_logs`
- **Mục đích:** Ghi nhận nhật ký bất biến (append-only) cho mọi thao tác kiểm duyệt dữ liệu đo của Admin (duyệt `FLAGGED → VALID`, bỏ duyệt `VALID → FLAGGED`, đánh dấu `→ INVALID` kèm lý do, hoặc hoàn tác `INVALID → VALID / FLAGGED`).
- **Phân công:** Sơn (`CONFIRMED`)
- **Quan hệ:** `N – 1` tới `measurements.id`; `N – 1` tới `admins.id`.
- **Business Rules:** `BR-08`, `DL-032`, `DL-056` (không xóa cứng dữ liệu đo gốc; mọi thay đổi `validation_status` từ Admin bắt buộc ghi log kèm lý do). **Theo Cách A (`DL-056`, giữ nguyên 10 bảng / 96 cột):** trạng thái hiển thị *"Hợp lệ từ đầu"* (`VALID` chưa có dòng nào trong `moderation_logs`) vs *"Đã duyệt bởi Admin"* (`VALID` đã từng có bản ghi trong `moderation_logs`) được suy trực tiếp từ bảng này, đồng thời hỗ trợ thao tác Bỏ duyệt `VALID → FLAGGED`.
- **Enum:** `validation_status_enum`.
- **Index:** `idx_mod_logs_measurement_time` trên `(measurement_id, created_at)`; `idx_mod_logs_admin_time` trên `(admin_id, created_at)`.

| Field | Data Type | PK/FK | Nullable | Default | Description | Constraints |
| :--- | :--- | :---: | :---: | :--- | :--- | :--- |
| `id` | `bigserial` | PK | NO | Auto | Khóa chính tự tăng | PRIMARY KEY |
| `measurement_id` | `bigint` | FK | NO | — | Bản ghi đo được kiểm duyệt | FK → `measurements.id` (`ON DELETE RESTRICT`), NOT NULL |
| `admin_id` | `bigint` | FK | NO | — | Quản trị viên thực hiện thao tác | FK → `admins.id` (`ON DELETE RESTRICT`), NOT NULL |
| `previous_status` | `validation_status_enum` | — | NO | — | Trạng thái trước khi kiểm duyệt | NOT NULL |
| `new_status` | `validation_status_enum` | — | NO | — | Trạng thái mới sau khi kiểm duyệt (`VALID`, `FLAGGED`, `INVALID`) | NOT NULL; CHECK `previous_status <> new_status` |
| `reason` | `varchar(500)` | — | NO | — | Lý do kiểm duyệt bắt buộc | NOT NULL; CHECK `char_length(btrim(reason)) >= 3` |
| `created_at` | `timestamptz` | — | NO | `now()` | Thời điểm thực hiện thao tác | NOT NULL |

---

### 4.3. Bảng `system_configs`
- **Mục đích:** Lưu tập trung toàn bộ **16 khóa cấu hình động** của hệ thống (`system_mode` cố định `DEMO` chỉ đọc ở PoC, ngưỡng 5 phiên, ngưỡng `CAPPED`, bộ Rate Limit `DEMO`, quy tắc `FLAGGED`, `consent_version`) để Admin điều chỉnh không cần deploy lại.
- **Phân công:** Sơn (`CONFIRMED`)
- **Quan hệ:** `N – 1` tới `admins.id` qua `updated_by`.
- **Business Rules:** `DL-025`, `DL-030`, `DL-031`, `DL-037`, `DL-045`, `DL-056` (khởi tạo cố định `system_mode = 'DEMO'` chỉ đọc ở PoC; bỏ 7 khóa `prod_*` và chốt `demo_max_concurrent_sessions = 3`; lưu trực tiếp `updated_by` + `updated_at`, không tạo bảng `config_change_logs`).
- **Enum:** `config_value_type_enum`.

| Field | Data Type | PK/FK | Nullable | Default | Description | Constraints |
| :--- | :--- | :---: | :---: | :--- | :--- | :--- |
| `config_key` | `varchar(64)` | PK | NO | — | Khóa tham số cấu hình duy nhất | PRIMARY KEY |
| `config_value` | `varchar(500)` | — | NO | — | Giá trị tham số hiện hành (parse theo `value_type`) | NOT NULL |
| `value_type` | `config_value_type_enum` | — | NO | — | Kiểu dữ liệu (`STRING`, `INTEGER`, `DECIMAL`, `BOOLEAN`, `JSON`) | NOT NULL |
| `description` | `varchar(300)` | — | NO | — | Mô tả tác dụng tham số hiển thị trên Web Admin | NOT NULL |
| `updated_by` | `bigint` | FK | YES | `NULL` | Admin sửa gần nhất (`NULL` lúc seed khởi tạo — `DL-045`) | FK → `admins.id` |
| `updated_at` | `timestamptz` | — | NO | `now()` | Thời điểm cập nhật cấu hình gần nhất (`DL-045`) | NOT NULL |

#### Danh sách 16 khóa khởi tạo mặc định trong `system_configs` (`CONFIRMED — Chốt GĐ2 12/12/2026`)
| `config_key` | `config_value` mặc định | `value_type` | Căn cứ |
| :--- | :--- | :---: | :--- |
| `system_mode` | `DEMO` *(chỉ đọc ở PoC)* | `STRING` | `DL-025` |
| `min_sample_threshold` | `5` | `INTEGER` | `DL-023` |
| `capped_threshold_ratio` | `0.95` | `DECIMAL` | `DL-022` |
| `consent_version` | `v1` | `STRING` | `DL-012` |
| `session_ttl_minutes` | `10` | `INTEGER` | `DL-019` |
| `demo_cooldown_seconds` | `15` | `INTEGER` | `DL-030` |
| `demo_device_hourly_limit` | `20` | `INTEGER` | `DL-030` |
| `demo_ip_hourly_limit` | `60` | `INTEGER` | `DL-030` |
| `demo_device_daily_limit` | `60` | `INTEGER` | `DL-037` |
| `demo_max_concurrent_sessions` | `3` | `INTEGER` | `DL-037` |
| `demo_max_queue_size` | `20` | `INTEGER` | `DL-037` |
| `demo_soft_lockout_minutes` | `5` | `INTEGER` | `DL-037` |
| `queue_timeout_seconds` | `60` | `INTEGER` | `DL-037` |
| `queue_poll_interval_seconds` | `3` | `INTEGER` | `DL-037` |
| `running_lease_seconds` | `90` | `INTEGER` | `DL-037` |
| `anomaly_rules` | `{"min_ping_ms":1.0,"max_speed_mult":1.2,"zero_jitter_streak":3,"max_ping_ms":1500,"max_jitter_ms":500,"jitter_ping_min_ms":5.0,"max_jitter_ping_ratio":2.0,"max_4g_dl_mbps":300,"min_4g_ping_ms":8.0,"ul_asym_min_mbps":20,"max_ul_dl_ratio":5.0,"dup_window_min":10,"dup_eps":0.1,"burst_window_min":15,"burst_devices":5,"burst_samples":10,"bot_min_runs":5,"bot_std_sec":2.0,"outlier_min_n":10,"outlier_z":3.0}` | `JSON` | `DL-031`, `DL-051` |

#### Danh mục 11 mã `flag_reason` chuẩn hóa lưu tại `measurements.flag_reason` (`CONFIRMED — DL-051`)
| Nhóm quy tắc | Mã `flag_reason` | Điều kiện kích hoạt mặc định (đọc từ `anomaly_rules`) |
| :--- | :--- | :--- |
| **1. Bất khả thi vật lý** | `ANOMALY_PING_LT_1MS` | `ping_ms < min_ping_ms` (`1.0 ms`) |
| | `ANOMALY_OVER_SERVER_CAP` | `download_mbps` hoặc `upload_mbps > max_speed_mult × bandwidth_cap_mbps` (`1.2×`) |
| | `ANOMALY_ZERO_VALUE` | Trạng thái báo `OK` nhưng giá trị `= 0` (số đo `< 0` bị chặn thẳng tại API `400/422` & DB `CHECK >= 0`), hoặc `jitter_ms = 0.0` lặp `>= zero_jitter_streak` (`3`) lần liên tiếp cùng thiết bị |
| **2. Tương quan viễn thông** *(QCVN 34 & QCVN 81)* | `ANOMALY_EXTREME_LATENCY` | `ping_ms > max_ping_ms` (`1500 ms`) hoặc `jitter_ms > max_jitter_ms` (`500 ms`) |
| | `ANOMALY_JITTER_GT_PING` | `ping_ms >= jitter_ping_min_ms` (`5.0 ms`) và `jitter_ms > max_jitter_ping_ratio × ping_ms` (`2.0×`) |
| | `ANOMALY_MOBILE_UNREALISTIC` | `connection_type = 'MOBILE_4G'` nhưng `download_mbps > max_4g_dl_mbps` (`300 Mbps`) hoặc `ping_ms < min_4g_ping_ms` (`8.0 ms`) |
| | `ANOMALY_UPLOAD_ASYMMETRIC` | `upload_mbps > ul_asym_min_mbps` (`20 Mbps`) và `upload_mbps > max_ul_dl_ratio × download_mbps` (`5.0×`) |
| **3. Hành vi & Chống Bot** *(không dùng IP thô)* | `DUPLICATE_10M` | Cùng `device_token_hash` + vị trí (`h3_index`/`ward_code`) + 4 chỉ số lệch `<= dup_eps` (`0.1`) trong `dup_window_min` (`10 phút`) |
| | `BURST_SAME_IP_HASH` | Cùng `ip_hash` có `>= burst_devices` (`5`) thiết bị đẩy `>= burst_samples` (`10`) mẫu vào cùng 1 ô trong `burst_window_min` (`15 phút`) |
| | `BOT_PERIODIC_INTERVAL` | Cùng `device_token_hash` đo `>= bot_min_runs` (`5`) lần liên tiếp có độ lệch chuẩn khoảng nghỉ `< bot_std_sec` (`2.0 giây`) |
| **4. Ngoại lai không gian** | `OUTLIER_AREA_EXTREME` | Khu vực đã có `>= outlier_min_n` (`10`) mẫu `VALID` nhưng mẫu mới lệch `Z-Score > outlier_z` (`3.0`) |
