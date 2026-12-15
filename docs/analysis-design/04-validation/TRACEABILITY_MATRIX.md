# MA TRẬN TRUY VẾT XUYÊN SUỐT — NET SURVEY (ĐỀ TÀI N2.3)

**Phiên bản:** 1.5 (Đồng bộ `DL-048`–`DL-058` & ranh giới bản đồ + quy tắc 1–1 tâm ô H3: 13/12/2026)  
**Ngày lập:** 28/11/2026 (Cập nhật: 13/12/2026)  
**Mục tiêu:** Chứng minh tính liên kết 100% giữa 4 tầng tài liệu:  
**Yêu cầu / Feature (`WEB_USER_FEATURES.md` & Master Context) → Màn hình (`SCREEN_MAP.md`) → Cơ sở dữ liệu (`DATABASE_ERD.dbml` / `DATA_DICTIONARY.md`) → API (`API_ENDPOINTS.md`).**

---

## 1. Bảng truy vết Web User (`WU-F01` → `WU-F26`)

| Feature ID | Screen ID | Database Table | API ID | Trạng thái |
| :--- | :--- | :--- | :--- | :---: |
| `WU-F01` | `WU-M01`, `WU-S01`, `WU-S02` | `measurement_sessions` (`consent_version`), `system_configs` | `API-PUB-01`, `API-SES-01` | `CONFIRMED` |
| `WU-F02` | `WU-M02`, `WU-C01` | *(Tĩnh phía Client — không cần bảng DB)* | *(Không cần API)* | `CONFIRMED` |
| `WU-F03` | `WU-C01` (Xử lý nền Bootstrap) | `system_configs`, `speedtest_servers`, `affected_activities`, `measurement_sessions` | `API-PUB-01`, `API-DEV-01` | `CONFIRMED` |
| `WU-F04` | `WU-S01`, `WU-C04` | `measurements` (`isp`, `connection_type`, `fixed_line_type`) | `API-SES-05` | `CONFIRMED` |
| `WU-F05` | `WU-S01`, `WU-C04` | `measurements` (`isp`, `isp_other_name`) | `API-SES-05` | `CONFIRMED` |
| `WU-F06` | `WU-S01`, `WU-C04` | *(Lưu cục bộ trên trình duyệt — X5)* | *(Không cần API)* | `CONFIRMED` |
| `WU-F07` | `WU-S01`, `WU-C05` | `measurements` (`location_type`, `h3_index`, `province_code`, `ward_code`), `administrative_units` | `API-SES-05` | `CONFIRMED` |
| `WU-F08` | `WU-S01`, `WU-C05`, `WU-M03` | `administrative_units`, `measurements` (`location_type`, `h3_index`, `province_code`, `ward_code`) | `API-PUB-02`, `API-PUB-03`, `API-PUB-04`, `API-SES-05` *(kèm `wards-index.json` tĩnh theo `DL-057`)* | `CONFIRMED` |
| `WU-F09` | `WU-S01`, `WU-C05` | `measurements` (`location_type = NONE`) | `API-SES-05` | `CONFIRMED` |
| `WU-F10` | `WU-S01`, `WU-C03` | `measurement_sessions`, `speedtest_servers`, `system_configs` | `API-SES-01`, `API-SES-02` | `CONFIRMED` |
| `WU-F11` | `WU-S01` (State `QUEUED`), `WU-C07`, `WU-M04` | `measurement_sessions` (`status`, `queued_at`), `system_configs` | `API-SES-02`, `API-SES-03`, `API-SES-04` | `CONFIRMED` |
| `WU-F12` | `WU-S01` (State `RATE_LIMITED`), `WU-C07` | `measurement_sessions` (`device_token_hash`, `ip_hash`, `issued_at`), `system_configs` | `API-DEV-01`, `API-SES-01`, `API-SES-02` | `CONFIRMED` |
| `WU-F13` | `WU-S01` (State `INTERRUPTED`), `WU-C07`, `WU-M04` | `measurement_sessions` (`status`, `expires_at`, `lease_expires_at`) | `API-SES-02`, `API-SES-03`, `API-SES-04`, `API-SES-05` | `CONFIRMED` |
| `WU-F14` | `WU-S01` (State `RUNNING`), `WU-C03` | `speedtest_servers` (`base_url` cấp bởi `API-SES-02`) | *(Gọi trực tiếp LibreSpeed `speed.<domain>`, không qua Backend API)* | `CONFIRMED` |
| `WU-F15` | `WU-S01` (Xử lý nộp kết quả) | `measurement_sessions`, `measurements`, `administrative_units`, `speedtest_servers`, `system_configs` | `API-SES-05` | `CONFIRMED` |
| `WU-F16` | `WU-S01` (State `RESULT`), `WU-C02`, `WU-M05` | `measurements` (4 chỉ số + 4 trạng thái) | `API-SES-05` | `CONFIRMED` |
| `WU-F17` | `WU-S01` (State `RESULT`), `WU-C02`, `WU-C07` | `measurements` (`download_status`, `upload_status`, `is_complete_for_threshold`), `speedtest_servers` (`bandwidth_cap_mbps`) | `API-SES-05` | `CONFIRMED` |
| `WU-F18` | `WU-S01` (State `RESULT`), `WU-C06` | `surveys`, `affected_activities`, `survey_affected_activities`, `measurement_sessions`, `measurements` | `API-PUB-01`, `API-SUR-01` | `CONFIRMED` |
| `WU-F19` | `WU-S02`, `WU-C08` | `measurements`, `administrative_units`, `system_configs` | `API-PUB-04`, `API-MAP-01`, `API-MAP-03` *(nạp ranh giới nền Phường/Xã theo viewport khi `zoom ≥ 9.5` — `DL-058`)* | `CONFIRMED` |
| `WU-F20` | `WU-S02`, `WU-C09`, `WU-C02` | `measurements`, `surveys`, `administrative_units`, `system_configs` | `API-MAP-02`, `API-MAP-04` | `CONFIRMED` |
| `WU-F21` | `WU-C01`, `WU-C07`, `WU-S02` | `system_configs` (`system_mode`) | `API-PUB-01`, `API-MAP-01`, `API-MAP-03` | `CONFIRMED` |
| `WU-F22` | `WU-S02` (Sidebar lọc Tỉnh + Tìm kiếm Phường/Xã toàn quốc) | `measurements`, `administrative_units`, `system_configs` | `API-PUB-02`, `API-PUB-03`, `API-PUB-04`, `API-MAP-01`, `API-MAP-03` *(kèm `wards-index.json` tĩnh theo `DL-057`, `DL-058`)* | `CONFIRMED` |
| `WU-F23` | Xử lý nền + `WU-S02` (Banner chế độ `DEMO` — ẩn nguồn ở Client theo `DL-048`) | `measurements` (`source`), `system_configs` (`system_mode`) | `API-MAP-01`, `API-MAP-02`, `API-MAP-03`, `API-MAP-04` | `CONFIRMED` |
| `WU-F24` | `WU-S03` (Accordion mở rộng), `WU-C02` | *(Lưu cục bộ trên trình duyệt — tối đa 200 bản ghi quay vòng, X6)* | *(Không cần API — hoạt động cả khi Offline)* | `CONFIRMED` |
| `WU-F25` | `WU-S03`, `WU-M04` | *(Xóa cục bộ trên trình duyệt — không ảnh hưởng server)* | *(Không cần API)* | `CONFIRMED` |
| `WU-F26` | `WU-C01`, `WU-C10`, `WU-C07` | *(PWA Manifest & Service Worker phía Client)* | *(Không cần API)* | `CONFIRMED` |

---

## 2. Bảng truy vết tham chiếu Web Admin (`AD-F01` → `AD-F09` — Phân hệ Sơn)

*(Ghi chú: Màn hình Web Admin thuộc phạm vi thiết kế giao diện của Sơn nên ghi `Web Admin (Sơn)`; Database và API dùng chung và đã khớp 100% ở bảng dưới)*:

| Feature ID | Screen ID | Database Table | API ID | Trạng thái |
| :--- | :--- | :--- | :--- | :---: |
| `AD-F01` (Đăng nhập, đăng xuất, đổi MK Admin) | Web Admin — Auth (Sơn) | `admins` | `API-AUTH-01`, `API-AUTH-02`, `API-AUTH-03`, `API-AUTH-04` | `CONFIRMED` |
| `AD-F02` (Quản lý tài khoản Admin 1 cấp) | Web Admin — Accounts (Sơn) | `admins` | `API-ADM-01`, `API-ADM-02`, `API-ADM-03` | `CONFIRMED` |
| `AD-F03` (Xem bản đồ thống kê áp ngưỡng ≥ 5) | Web Admin — Map (Sơn) | `measurements`, `surveys`, `administrative_units`, `system_configs` | `API-PUB-02`, `API-PUB-03`, `API-MAP-01`, `API-MAP-02`, `API-MAP-03`, `API-MAP-04` | `CONFIRMED` |
| `AD-F04` (Xếp hạng khu vực theo 1 chỉ số, nút gạt `Phường/Xã \| Ô H3 Res 9`, gộp `GPS + MANUAL`) | Web Admin — Rankings (Sơn) | `measurements`, `surveys`, `survey_affected_activities`, `affected_activities`, `administrative_units`, `system_configs` | `API-MAP-05` | `CONFIRMED` |
| `AD-F05` (Xem 100% danh sách & chi tiết dữ liệu đo) | Web Admin — Measurements (Sơn) | `measurements`, `measurement_sessions`, `surveys`, `survey_affected_activities`, `affected_activities`, `administrative_units`, `moderation_logs`, `admins` | `API-MOD-01`, `API-MOD-02` | `CONFIRMED` |
| `AD-F06` (Kiểm duyệt `INVALID` / Bỏ duyệt `VALID → FLAGGED` / Hoàn tác & Nhật ký Cách A) | Web Admin — Moderation (Sơn) | `measurements`, `moderation_logs`, `admins` | `API-MOD-03`, `API-MOD-04` | `CONFIRMED` |
| `AD-F07` (Xuất dữ liệu CSV có `h3_index` & Báo cáo Excel/PDF) | Web Admin — Exports (Sơn) | `measurements`, `surveys`, `survey_affected_activities`, `affected_activities`, `administrative_units`, `system_configs` | `API-MOD-05` | `CONFIRMED` |
| `AD-F08` (Quản lý 16 khóa cấu hình PoC; `system_mode = DEMO` chỉ đọc ở PoC — `DL-056`) | Web Admin — System Config (Sơn) | `system_configs`, `admins` | `API-CFG-01`, `API-CFG-02`, `API-CFG-03` | `CONFIRMED` |
| `AD-F09` (Quản lý máy chủ đo LibreSpeed & trần `CAPPED`) | Web Admin — Servers (Sơn) | `speedtest_servers` | `API-CFG-04`, `API-CFG-05` | `CONFIRMED` |

---

## 3. Kết quả kiểm tra tính nhất quán cuối cùng (Cross-Layer Verification)

| Hạng mục kiểm tra | Kết quả | Chi tiết đối chiếu |
| :--- | :---: | :--- |
| **Bao phủ Web User Features (`WU-F01`–`WU-F26`)** | **26 / 26 (100%)** | Mọi chức năng cần Backend đều có API tương ứng; 6 chức năng thuần Client/LibreSpeed (`WU-F02`, `WU-F06`, `WU-F14`, `WU-F24`, `WU-F25`, `WU-F26`) được ghi rõ không tạo API thừa. |
| **Bao phủ API Endpoints (`API-PUB-01`–`API-CFG-05`)** | **33 / 33 (100%)** | 100% API đều được sử dụng bởi ít nhất 1 Feature Web User hoặc Web Admin; **0 API mồ côi**. |
| **Bao phủ Database Tables (10 bảng lõi)** | **10 / 10 (100%)** | Cả 7 bảng Huy và 3 bảng Sơn đều được đọc/ghi bởi API; **0 bảng mồ côi**, **0 API tham chiếu bảng/trường không tồn tại**. |
| **Nhất quán Quy tắc Bảo mật & Quyền riêng tư** | **Đạt 100%** | Không API nào nhận `lat`/`lng` hoặc lưu IP thô; cờ `FLAGGED`/`flag_reason` và trường `sourceBreakdown` không xuất hiện trong response Web User (`DL-044`, `DL-048`); ngưỡng ≥ 5, `CAPPED`, `PARTIAL`, `REAL` protection và khảo sát `k ≥ 5` xử lý hoàn toàn tại Backend. |
| **Nhất quán Thuật ngữ xuyên suốt 4 giai đoạn** | **Đạt 100%** | Thống nhất tuyệt đối: `DEMO`/`PRODUCTION`, 3 nguồn `REAL`/`SIMULATED`/`PUBLIC` (`DL-048`), `DEMO_COMBINED` (Admin), `ISSUED`/`QUEUED`/`RUNNING`/`COMPLETED`/`PARTIAL`/`EXPIRED`, `VALID`/`FLAGGED`/`INVALID`, `OK`/`CAPPED`/`FAILED`/`NOT_RUN`, `GPS`/`MANUAL`/`NONE`. |
