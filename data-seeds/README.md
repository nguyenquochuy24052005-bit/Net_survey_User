# Bộ Dữ liệu Khởi tạo & Seed Chuẩn hóa — Net Survey (Đề tài N2.3)

Thư mục này chứa trọn bộ **PostgreSQL 16+ / PostGIS 3+ Schema DDL**, **4 gói SQL Seed thực tế & giả lập chuẩn Uber H3 Res 9**, **35 file GeoJSON tĩnh chia theo Tỉnh** (phục vụ tìm kiếm Phường/Xã toàn quốc & chọn ô H3 Res 9 trên Modal `WU-M03`, cũng như lớp viền ranh giới nền `WU-S02`), cùng **Python Pipeline tái tạo 100% có hạt giống cố định (`RANDOM_SEED = 20260412`)**.

Đồng bộ 100% với tài liệu thiết kế nghiệm thu `DL-001` → `DL-058`:
- **`DL-048`:** 3 nguồn dữ liệu gốc (`REAL`, `SIMULATED`, `PUBLIC` — loại bỏ nguồn dữ liệu `VNPT`, giữ nguyên nhà mạng `VNPT`).
- **`DL-049`:** GIS phủ đủ **100% 34 Tỉnh/Thành phố & 3.321 Phường/Xã/Đặc khu** từ `vietnamese-provinces-database v5.2.0` (`WGS84 / SRID 4326`, đã xử lý `ST_MakeValid` + `SimplifyPreserveTopology` + `ST_PointOnSurface`).
- **`DL-050` & `DL-055`:** Dữ liệu công khai `PUBLIC` trích lọc thực tế từ **Ookla Open Data (`2026-Q3`, `CC BY-NC-SA 4.0`)** gồm cả `fixed` (`WIFI`) & `mobile` (`MOBILE_4G`) trên toàn bộ 34 Tỉnh/Thành Việt Nam (`tests >= 5`), quy đổi tâm `Quadkey` → **`h3_index` Uber H3 Res 9 (15 ký tự hex, cạnh ~175 m)** + `ward_code` qua Spatial Join, xử lý thiếu Jitter trung thực theo **Cách 2A** (`jitter_status = 'NOT_RUN'`, `is_complete_for_threshold = false`).
- **`DL-051`:** Khởi tạo khóa `system_configs.anomaly_rules` JSON cho **4 nhóm / 11 quy tắc tự động gắn cờ `FLAGGED`** (Gói 3A).
- **`DL-052` & `DL-055`:** Dữ liệu giả lập `SIMULATED` **Gói 4A** (`5.000` phiên trong 90 ngày theo mốc trượt `now() - interval '...'`, `70%` tập trung 3 vùng chất lượng tại TP.HCM + `30%` rải cụm mở khóa đủ 33 Tỉnh/Thành còn lại trùng ô **H3 Res 9** Ookla; 100% cả `GPS` và `MANUAL` đều có đủ `h3_index` + `ward_code`; đính kèm `1.750` phiếu khảo sát N–N, `39` phiên ẩn danh cho 3 mã hành vi và `20` dòng `moderation_logs`).

---

## 1. Cấu trúc thư mục & Thứ tự nạp SQL vào PostgreSQL + PostGIS

Chạy lần lượt theo thứ tự đánh số `00` → `04` (tất cả đều dùng `ON CONFLICT` an toàn):

| Thứ tự | Tệp SQL | Nội dung nạp |
| :---: | :--- | :--- |
| **1** | `sql/00_schema_ddl.sql` | Bật `pgcrypto` + `postgis`, khởi tạo đủ **12 ENUMs**, **10 bảng lõi (96 cột)**, **14 khóa ngoại**, toàn bộ `CHECK constraints` và chỉ mục `GiST` / `B-Tree`. |
| **2** | `sql/01_seed_core_catalogs.sql` | Nạp `affected_activities` (7 mục `DL-036`), `speedtest_servers` (`vn-hcm-01`), tài khoản `admin_vnpt` mẫu cho DEV/DEMO, và **16 khóa `system_configs`** (khóa PoC `system_mode = DEMO` chỉ đọc, bỏ 7 khóa `prod_*`, `demo_max_concurrent_sessions = 3`, kèm JSON 11 quy tắc `DL-051` — theo `DL-056`). |
| **3** | `sql/02_seed_administrative_units_gis.sql` | Nạp **34 Tỉnh/Thành phố + 3.321 Phường/Xã/Đặc khu** kèm `centroid_geom` & `boundary_geom` (`SRID 4326`). |
| **4** | `sql/03_seed_public_ookla.sql` | Nạp dữ liệu thực tế **`PUBLIC` từ Ookla Open Data (`2026-Q3`)** phủ toàn bộ 34 Tỉnh/Thành Việt Nam (`tests >= 5`). |
| **5** | `sql/04_seed_simulated_demo.sql` | Nạp **`5.000` phiên `SIMULATED`** + `measurement_sessions` mẫu + **`1.750` phiếu `surveys`** + `survey_affected_activities` + **`20` dòng `moderation_logs`**. |

### Lệnh nạp nhanh bằng `psql` (hoặc gắn vào `/docker-entrypoint-initdb.d/` của Docker Compose)

```bash
psql -U postgres -d netsurvey -v ON_ERROR_STOP=1 -f data-seeds/sql/00_schema_ddl.sql
psql -U postgres -d netsurvey -v ON_ERROR_STOP=1 -f data-seeds/sql/01_seed_core_catalogs.sql
psql -U postgres -d netsurvey -v ON_ERROR_STOP=1 -f data-seeds/sql/02_seed_administrative_units_gis.sql
psql -U postgres -d netsurvey -v ON_ERROR_STOP=1 -f data-seeds/sql/03_seed_public_ookla.sql
psql -U postgres -d netsurvey -v ON_ERROR_STOP=1 -f data-seeds/sql/04_seed_simulated_demo.sql
```

---

## 2. Bộ GeoJSON làm nhẹ cho Frontend (`geojson_by_province/`)

Để Modal chọn vị trí **`WU-M03`** (lối chính Tìm Phường/Xã toàn quốc → Chạm ô H3 Res 9 ~175 m, giữ chạm bản đồ 34 Tỉnh → Phường làm dự phòng — `DL-057`, `DL-058`) và lớp viền ranh giới nền **`WU-S02`** tải nhanh trên trình duyệt di động mà không phải tải cả 3.321 đa giác cùng lúc (`DL-049`, `DL-055`, `DL-058`):
- `geojson_by_province/vn_34_provinces.geojson`: Ranh giới tổng thể 34 Tỉnh/Thành Việt Nam (bước 1 — chọn Tỉnh).
- `geojson_by_province/{province_code}_wards.geojson` (34 tệp): Ranh giới Phường/Xã đã làm nhẹ riêng của từng Tỉnh/Thành (bước 2 — chọn Phường/Xã sau khi chạm Tỉnh).

---

## 3. Chạy lại Python Pipeline (nếu muốn cập nhật quý mới của Ookla)

```bash
pip install -r data-seeds/requirements.txt
python data-seeds/scripts/build_all_seeds.py
```

Thông tin thống kê chi tiết của lần xuất mới nhất được ghi tự động tại `seed_manifest.json`. Ngoài ra, script `scripts/build_prototype_geo_bundle.py` dùng để tạo file `docs/analysis-design/01-web-user/prototype/geo-bundle.js` nhúng 100% ranh giới 34 Tỉnh & 3.321 Phường/Xã phục vụ Prototype HTML (`DL-058`).
