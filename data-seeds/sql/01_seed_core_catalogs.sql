-- ============================================================================
-- NET SURVEY (ĐỀ TÀI N2.3) — SEED DANH MỤC CỐT LÕI & CẤU HÌNH MẶC ĐỊNH
-- Bảng: affected_activities (7 dòng), speedtest_servers (1 node PoC),
--       admins (1 tài khoản khởi tạo mẫu cho môi trường DEV/DEMO), system_configs (16 khóa)
-- ============================================================================

BEGIN;

-- 1. Danh mục 7 hoạt động khảo sát chuẩn hóa (DL-036)
INSERT INTO affected_activities (id, code, display_name_vi, is_exclusive, display_order, is_active)
VALUES
    (1, 'WEB_BROWSING',       'Truy cập web và ứng dụng',        false, 1, true),
    (2, 'VIDEO_STREAMING',    'Xem video trực tuyến',            false, 2, true),
    (3, 'VIDEO_CALL_MEETING', 'Họp / Học & gọi video trực tuyến', false, 3, true),
    (4, 'ONLINE_GAMING',      'Chơi game trực tuyến',            false, 4, true),
    (5, 'FILE_UPLOAD',        'Tải lên / Gửi tệp tin',           false, 5, true),
    (6, 'OTHER',              'Hoạt động khác',                  false, 6, true),
    (7, 'NO_ISSUE',           'Không gặp vấn đề',                true,  7, true)
ON CONFLICT (id) DO UPDATE SET
    code = EXCLUDED.code,
    display_name_vi = EXCLUDED.display_name_vi,
    is_exclusive = EXCLUDED.is_exclusive,
    display_order = EXCLUDED.display_order,
    is_active = EXCLUDED.is_active;

-- 2. Máy chủ đo LibreSpeed tự host mặc định cho PoC (DL-007, DL-022, DL-046)
INSERT INTO speedtest_servers (id, code, name, base_url, region_name, bandwidth_cap_mbps, max_concurrent_override, is_active)
VALUES
    (1, 'vn-hcm-01', 'LibreSpeed Node 01 — TP. Hồ Chí Minh', 'https://speed.netsurvey.vn', 'TP. Hồ Chí Minh', 100.00, NULL, true)
ON CONFLICT (code) DO UPDATE SET
    name = EXCLUDED.name,
    base_url = EXCLUDED.base_url,
    region_name = EXCLUDED.region_name,
    bandwidth_cap_mbps = EXCLUDED.bandwidth_cap_mbps;

SELECT setval(pg_get_serial_sequence('speedtest_servers', 'id'), GREATEST((SELECT COALESCE(MAX(id), 1) FROM speedtest_servers), 1));

-- 3. Tài khoản Admin khởi tạo đầu tiên cho môi trường DEV/DEMO (created_by = NULL theo DL-032)
-- LƯU Ý TRIỂN KHAI PRODUCTION: Ghi đè password_hash từ biến môi trường ADMIN_INITIAL_PASSWORD_HASH!
-- Hash dưới đây là BCrypt của chuỗi placeholder DEV (sẽ đổi ngay sau lần đăng nhập đầu qua API-AUTH-03).
INSERT INTO admins (id, username, password_hash, full_name, is_active, created_by)
VALUES
    (1, 'admin_vnpt', crypt('ChangeMe_DevOnly_2026!', gen_salt('bf', 10)), 'Quản trị viên Hệ thống (N2.3)', true, NULL)
ON CONFLICT (username) DO NOTHING;

SELECT setval(pg_get_serial_sequence('admins', 'id'), GREATEST((SELECT COALESCE(MAX(id), 1) FROM admins), 1));

-- 4. 16 khóa cấu hình hệ thống động mặc định (DL-025, DL-030, DL-037, DL-045, DL-051 + chốt GĐ2 12/12/2026)
INSERT INTO system_configs (config_key, config_value, value_type, description, updated_by)
VALUES
    ('system_mode',                  'DEMO',   'STRING',  'Chế độ vận hành toàn hệ thống (cố định DEMO — chỉ đọc ở giai đoạn PoC)', NULL),
    ('min_sample_threshold',         '5',      'INTEGER', 'Ngưỡng tối thiểu số phiên hoàn chỉnh hợp lệ để hiển thị khu vực trên bản đồ', NULL),
    ('capped_threshold_ratio',       '0.95',   'DECIMAL', 'Tỷ lệ so với bandwidth_cap_mbps để đánh dấu chạm trần CAPPED (mặc định 95%)', NULL),
    ('consent_version',              'v1',     'STRING',  'Phiên bản Chính sách quyền riêng tư hiện hành yêu cầu người dùng đồng ý', NULL),
    ('session_ttl_minutes',          '10',     'INTEGER', 'Thời gian hiệu lực tối đa của một phiên đo và nộp khảo sát (phút)', NULL),
    ('demo_cooldown_seconds',        '15',     'INTEGER', 'Thời gian nghỉ tối thiểu giữa 2 lần đo liên tiếp — DEMO (giây)', NULL),
    ('demo_device_hourly_limit',     '20',     'INTEGER', 'Giới hạn số phiên đo tối đa mỗi thiết bị trong 60 phút trượt — DEMO', NULL),
    ('demo_ip_hourly_limit',         '60',     'INTEGER', 'Giới hạn số phiên đo tối đa mỗi ip_hash trong 60 phút trượt — DEMO', NULL),
    ('demo_device_daily_limit',      '60',     'INTEGER', 'Giới hạn số phiên đo tối đa mỗi thiết bị trong 24 giờ — DEMO', NULL),
    ('demo_max_concurrent_sessions', '3',      'INTEGER', 'Số phiên đo RUNNING đồng thời tối đa trên máy chủ đo — DEMO', NULL),
    ('demo_max_queue_size',          '20',     'INTEGER', 'Số phiên tối đa xếp hàng chờ QUEUED trước khi từ chối tạm thời — DEMO', NULL),
    ('demo_soft_lockout_minutes',    '5',      'INTEGER', 'Thời gian khóa mềm khi spam > 5 request bị từ chối trong 1 phút — DEMO (phút)', NULL),
    ('queue_timeout_seconds',        '60',     'INTEGER', 'Thời gian chờ tối đa trong hàng đợi QUEUED trước khi tự hủy (giây)', NULL),
    ('queue_poll_interval_seconds',  '3',      'INTEGER', 'Chu kỳ Client hỏi trạng thái hàng chờ QUEUED (giây)', NULL),
    ('running_lease_seconds',        '90',     'INTEGER', 'Thời gian giữ chỗ slot RUNNING tối đa để tự thu hồi nếu đóng trình duyệt (giây)', NULL),
    ('anomaly_rules', '{"min_ping_ms":1.0,"max_speed_mult":1.2,"zero_jitter_streak":3,"max_ping_ms":1500,"max_jitter_ms":500,"jitter_ping_min_ms":5.0,"max_jitter_ping_ratio":2.0,"max_4g_dl_mbps":300,"min_4g_ping_ms":8.0,"ul_asym_min_mbps":20,"max_ul_dl_ratio":5.0,"dup_window_min":10,"dup_eps":0.1,"burst_window_min":15,"burst_devices":5,"burst_samples":10,"bot_min_runs":5,"bot_std_sec":2.0,"outlier_min_n":10,"outlier_z":3.0}', 'JSON', 'Bộ 20 tham số ngưỡng cho 4 nhóm / 11 quy tắc tự động gắn cờ FLAGGED (DL-051)', NULL)
ON CONFLICT (config_key) DO UPDATE SET
    config_value = EXCLUDED.config_value,
    value_type = EXCLUDED.value_type,
    description = EXCLUDED.description;

DELETE FROM system_configs WHERE config_key LIKE 'prod_%';

COMMIT;
