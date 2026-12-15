# Net Survey (Đề tài N2.3)

Hệ thống PWA đo kiểm tốc độ mạng cộng đồng, khảo sát trải nghiệm người dùng và bản đồ chất lượng mạng ẩn danh sử dụng **Uber H3 Res 9**.

## 1. Trạng thái & Tiến độ dự án (13/12/2026)

- **Giai đoạn hiện tại:** Đã hoàn tất **100% mốc Tuần 6 (Thiết kế giải pháp — `DL-001`–`DL-058`)**, chính thức chuyển sang **Giai đoạn Lập trình (Implementation)** từ **Tuần 7 (`13/12/2026`)**, hướng tới mốc Tuần 8 (Prototype chạy được) và Tuần 9 (Đánh giá giữa kỳ).
- **Đã có trong repo:** Trọn bộ đặc tả Phân tích – Thiết kế (`docs/analysis-design/`), Figma Web User v2 + Prototype HTML tương tác kèm `geo-bundle.js` (nhúng 100% ranh giới 34 Tỉnh & 3.321 Phường/Xã theo `DL-058`), Schema DDL (`00_schema_ddl.sql`), danh mục lõi + **16 khóa cấu hình PoC** (`01_seed_core_catalogs.sql`) và Python Pipeline tái tạo dữ liệu GIS/Ookla/Demo (`data-seeds/`).
- **Kế hoạch Tuần 7:** Khởi tạo Docker Compose (PostgreSQL + PostGIS nạp `00`–`04`), khung Backend Spring Boot (Modular Monolith) và Frontend React + TypeScript PWA.

## 2. Tải dự án về máy

```bash
git clone https://github.com/nguyenquochuy24052005-bit/Net_survey_User.git
cd Net_survey_User
```

## 3. Cấu trúc tài liệu thiết kế cốt lõi (Source of Truth)

- `AGENTS.md`: Quy chuẩn kỹ thuật, Tech Stack, Design Tokens, ràng buộc nghiệp vụ và tiến độ hiện tại của dự án.
- `docs/analysis-design/00-context/DECISION_LOG.md` & `NET_SURVEY_MASTER_CONTEXT.md`: Nhật ký quyết định chính thức (`DL-001`–`DL-058`) và ngữ cảnh tổng thể.
- `docs/analysis-design/01-web-user/`: Đặc tả tính năng (`WEB_USER_FEATURES.md`), sơ đồ màn hình (`SCREEN_MAP.md`) và prototype HTML tương tác (`prototype/`).
- `docs/analysis-design/02-database/`: Thiết kế CSDL (`DATABASE_ERD.dbml`, `DATABASE_ERD.drawio`) và từ điển dữ liệu (`DATA_DICTIONARY.md`).
- `docs/analysis-design/03-api/API_ENDPOINTS.md` & `docs/analysis-design/04-validation/TRACEABILITY_MATRIX.md`: Đặc tả 33 API endpoints và ma trận truy vết.
- `data-seeds/`: DDL khởi tạo schema (`00_schema_ddl.sql`), danh mục lõi & 16 khóa cấu hình PoC (`01_seed_core_catalogs.sql`) và bộ script Python tạo dữ liệu GIS/Ookla/Demo.

## 4. Tái tạo dữ liệu Seed nặng & nạp PostgreSQL + PostGIS

Để giữ repository nhẹ, các file SQL seed dung lượng lớn (`02`, `03`, `04` ~32.6 MB) và bộ GeoJSON theo tỉnh (`geojson_by_province/` ~13.2 MB) được loại trừ khỏi Git. Sau khi clone, chạy các lệnh sau để tạo lại đầy đủ dữ liệu cục bộ:

```bash
pip install -r data-seeds/requirements.txt
python data-seeds/scripts/build_all_seeds.py
```

Sau khi tạo xong, nạp lần lượt `00` → `04` vào PostgreSQL + PostGIS (chi tiết xem thêm tại `data-seeds/README.md`):

```bash
psql -U postgres -d netsurvey -v ON_ERROR_STOP=1 -f data-seeds/sql/00_schema_ddl.sql
psql -U postgres -d netsurvey -v ON_ERROR_STOP=1 -f data-seeds/sql/01_seed_core_catalogs.sql
psql -U postgres -d netsurvey -v ON_ERROR_STOP=1 -f data-seeds/sql/02_seed_administrative_units_gis.sql
psql -U postgres -d netsurvey -v ON_ERROR_STOP=1 -f data-seeds/sql/03_seed_public_ookla.sql
psql -U postgres -d netsurvey -v ON_ERROR_STOP=1 -f data-seeds/sql/04_seed_simulated_demo.sql
```
