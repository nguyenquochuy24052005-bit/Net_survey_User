-- ============================================================================
-- NET SURVEY (ĐỀ TÀI N2.3) — POSTGRESQL 16+ & POSTGIS 3+ SCHEMA DDL
-- Đồng bộ 100% với docs/analysis-design/02-database/DATABASE_ERD.dbml (DL-001..DL-055 + chốt GĐ2 12/12/2026)
-- Gồm đúng 10 bảng lõi, 96 cột, 14 khóa ngoại, 12 PostgreSQL ENUMs & GiST/B-Tree Indexes
-- ============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;

-- ============================================================================
-- 1. ENUMS (12 PostgreSQL ENUM Types)
-- ============================================================================

DO $$ BEGIN
    CREATE TYPE admin_unit_level_enum AS ENUM ('PROVINCE', 'WARD');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE device_type_enum AS ENUM ('MOBILE', 'DESKTOP', 'TABLET', 'OTHER');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE session_status_enum AS ENUM ('ISSUED', 'QUEUED', 'RUNNING', 'COMPLETED', 'PARTIAL', 'EXPIRED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    -- DL-048: 3 nguồn dữ liệu gốc (REAL, SIMULATED, PUBLIC; đã loại nguồn VNPT)
    CREATE TYPE data_source_enum AS ENUM ('REAL', 'SIMULATED', 'PUBLIC');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    -- DL-048: Giữ nguyên nhà mạng VNPT trong isp_enum
    CREATE TYPE isp_enum AS ENUM ('VNPT', 'VIETTEL', 'MOBIFONE', 'FPT_TELECOM', 'OTHER', 'UNKNOWN');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE connection_type_enum AS ENUM ('MOBILE_4G', 'MOBILE_5G', 'WIFI', 'ETHERNET_LAN', 'OTHER', 'UNKNOWN');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE fixed_line_type_enum AS ENUM ('FTTH', 'OTHER_FIXED', 'UNKNOWN', 'NOT_APPLICABLE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE location_type_enum AS ENUM ('GPS', 'MANUAL', 'NONE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE bandwidth_metric_status_enum AS ENUM ('OK', 'CAPPED', 'FAILED', 'NOT_RUN');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE latency_metric_status_enum AS ENUM ('OK', 'FAILED', 'NOT_RUN');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE validation_status_enum AS ENUM ('VALID', 'FLAGGED', 'INVALID');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE config_value_type_enum AS ENUM ('STRING', 'INTEGER', 'DECIMAL', 'BOOLEAN', 'JSON');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================================
-- 2. BẢNG LÕI PHÂN HỆ HUY (7 BẢNG) & PHÂN HỆ SƠN (3 BẢNG)
-- ============================================================================

-- [1/10] speedtest_servers (Huy)
CREATE TABLE IF NOT EXISTS speedtest_servers (
    id                      bigserial     PRIMARY KEY,
    code                    varchar(50)   NOT NULL UNIQUE,
    name                    varchar(120)  NOT NULL,
    base_url                varchar(255)  NOT NULL,
    region_name             varchar(100)  NOT NULL,
    bandwidth_cap_mbps      numeric(8,2)  NOT NULL DEFAULT 100.00,
    max_concurrent_override integer       NULL,
    is_active               boolean       NOT NULL DEFAULT true,
    created_at              timestamptz   NOT NULL DEFAULT now(),
    updated_at              timestamptz   NOT NULL DEFAULT now(),
    CONSTRAINT chk_servers_cap_positive CHECK (bandwidth_cap_mbps > 0),
    CONSTRAINT chk_servers_concurrent_positive CHECK (max_concurrent_override IS NULL OR max_concurrent_override > 0)
);
CREATE INDEX IF NOT EXISTS idx_speedtest_servers_active ON speedtest_servers (is_active);

-- [2/10] administrative_units (Huy — DL-021, DL-049)
CREATE TABLE IF NOT EXISTS administrative_units (
    code          varchar(20)                   PRIMARY KEY,
    parent_code   varchar(20)                   NULL REFERENCES administrative_units(code) ON DELETE RESTRICT,
    unit_level    admin_unit_level_enum         NOT NULL,
    name          varchar(120)                  NOT NULL,
    full_name     varchar(160)                  NOT NULL,
    centroid_geom geometry(Point, 4326)         NULL,
    boundary_geom geometry(MultiPolygon, 4326)  NULL,
    is_active     boolean                       NOT NULL DEFAULT true,
    created_at    timestamptz                   NOT NULL DEFAULT now(),
    updated_at    timestamptz                   NOT NULL DEFAULT now(),
    CONSTRAINT chk_admin_units_hierarchy CHECK (
        (unit_level = 'PROVINCE' AND parent_code IS NULL)
        OR (unit_level = 'WARD' AND parent_code IS NOT NULL)
    )
);
CREATE INDEX IF NOT EXISTS idx_admin_units_level_parent ON administrative_units (unit_level, parent_code);
CREATE INDEX IF NOT EXISTS idx_admin_units_boundary_gist ON administrative_units USING gist (boundary_geom);

-- [3/10] measurement_sessions (Huy — DL-014, DL-019, DL-037)
CREATE TABLE IF NOT EXISTS measurement_sessions (
    id                uuid                PRIMARY KEY DEFAULT gen_random_uuid(),
    device_token_hash char(64)            NOT NULL,
    ip_hash           char(64)            NOT NULL,
    server_id         bigint              NOT NULL REFERENCES speedtest_servers(id) ON DELETE RESTRICT,
    consent_version   varchar(20)         NOT NULL,
    status            session_status_enum NOT NULL DEFAULT 'ISSUED',
    user_agent        varchar(512)        NULL,
    device_type       device_type_enum    NOT NULL DEFAULT 'OTHER',
    issued_at         timestamptz         NOT NULL DEFAULT now(),
    queued_at         timestamptz         NULL,
    started_at        timestamptz         NULL,
    lease_expires_at  timestamptz         NULL,
    expires_at        timestamptz         NOT NULL,
    completed_at      timestamptz         NULL,
    CONSTRAINT chk_sessions_expires_after_issued CHECK (expires_at > issued_at),
    CONSTRAINT chk_sessions_lease_after_started CHECK (
        lease_expires_at IS NULL OR (started_at IS NOT NULL AND lease_expires_at >= started_at)
    )
);
CREATE INDEX IF NOT EXISTS idx_sessions_device_issued ON measurement_sessions (device_token_hash, issued_at);
CREATE INDEX IF NOT EXISTS idx_sessions_ip_issued ON measurement_sessions (ip_hash, issued_at);
CREATE INDEX IF NOT EXISTS idx_sessions_server_status ON measurement_sessions (server_id, status);
CREATE INDEX IF NOT EXISTS idx_sessions_status_expires ON measurement_sessions (status, expires_at);

-- [4/10] measurements (Huy — DL-022..DL-026, DL-038, DL-043, DL-044, DL-046, DL-048, DL-050..DL-055)
CREATE TABLE IF NOT EXISTS measurements (
    id                        bigserial                     PRIMARY KEY,
    session_id                uuid                          NULL UNIQUE REFERENCES measurement_sessions(id) ON DELETE RESTRICT,
    server_id                 bigint                        NULL REFERENCES speedtest_servers(id) ON DELETE RESTRICT,
    source                    data_source_enum              NOT NULL DEFAULT 'REAL',
    isp                       isp_enum                      NOT NULL DEFAULT 'UNKNOWN',
    isp_other_name            varchar(50)                   NULL,
    connection_type           connection_type_enum          NOT NULL DEFAULT 'UNKNOWN',
    fixed_line_type           fixed_line_type_enum          NOT NULL DEFAULT 'UNKNOWN',
    location_type             location_type_enum            NOT NULL,
    h3_index                  char(15)                      NULL,
    province_code             varchar(20)                   NULL REFERENCES administrative_units(code) ON DELETE RESTRICT,
    ward_code                 varchar(20)                   NULL REFERENCES administrative_units(code) ON DELETE RESTRICT,
    ping_ms                   numeric(8,2)                  NULL,
    ping_status               latency_metric_status_enum    NOT NULL DEFAULT 'NOT_RUN',
    jitter_ms                 numeric(8,2)                  NULL,
    jitter_status             latency_metric_status_enum    NOT NULL DEFAULT 'NOT_RUN',
    download_mbps             numeric(10,2)                 NULL,
    download_status           bandwidth_metric_status_enum  NOT NULL DEFAULT 'NOT_RUN',
    upload_mbps               numeric(10,2)                 NULL,
    upload_status             bandwidth_metric_status_enum  NOT NULL DEFAULT 'NOT_RUN',
    is_complete_for_threshold boolean                       NOT NULL DEFAULT false,
    validation_status         validation_status_enum        NOT NULL DEFAULT 'VALID',
    flag_reason               varchar(255)                  NULL,
    measured_at               timestamptz                   NOT NULL DEFAULT now(),
    created_at                timestamptz                   NOT NULL DEFAULT now(),
    updated_at                timestamptz                   NOT NULL DEFAULT now(),
    CONSTRAINT chk_meas_real_has_session CHECK (
        (source <> 'REAL') OR (session_id IS NOT NULL AND server_id IS NOT NULL)
    ),
    CONSTRAINT chk_meas_isp_other CHECK (
        (isp = 'OTHER' AND isp_other_name IS NOT NULL AND char_length(btrim(isp_other_name)) BETWEEN 2 AND 50)
        OR (isp <> 'OTHER' AND isp_other_name IS NULL)
    ),
    CONSTRAINT chk_meas_mobile_fixed_line CHECK (
        (connection_type NOT IN ('MOBILE_4G', 'MOBILE_5G')) OR (fixed_line_type = 'NOT_APPLICABLE')
    ),
    CONSTRAINT chk_meas_location_consistency CHECK (
        (location_type = 'GPS' AND h3_index IS NOT NULL AND h3_index ~ '^89[0-9a-f]{13}$')
        OR (location_type = 'MANUAL' AND h3_index IS NOT NULL AND h3_index ~ '^89[0-9a-f]{13}$' AND province_code IS NOT NULL AND ward_code IS NOT NULL)
        OR (location_type = 'NONE' AND h3_index IS NULL AND province_code IS NULL AND ward_code IS NULL)
    ),
    CONSTRAINT chk_meas_at_least_one_metric CHECK (
        ping_status IN ('OK')
        OR jitter_status IN ('OK')
        OR download_status IN ('OK', 'CAPPED')
        OR upload_status IN ('OK', 'CAPPED')
    ),
    CONSTRAINT chk_meas_metric_non_negative CHECK (
        (ping_ms IS NULL OR ping_ms >= 0)
        AND (jitter_ms IS NULL OR jitter_ms >= 0)
        AND (download_mbps IS NULL OR download_mbps >= 0)
        AND (upload_mbps IS NULL OR upload_mbps >= 0)
    ),
    CONSTRAINT chk_meas_metric_value_status_sync CHECK (
        ((ping_status = 'OK') = (ping_ms IS NOT NULL))
        AND ((jitter_status = 'OK') = (jitter_ms IS NOT NULL))
        AND ((download_status IN ('OK', 'CAPPED')) = (download_mbps IS NOT NULL))
        AND ((upload_status IN ('OK', 'CAPPED')) = (upload_mbps IS NOT NULL))
    ),
    CONSTRAINT chk_meas_threshold_flag CHECK (
        is_complete_for_threshold = (
            ping_status = 'OK'
            AND jitter_status = 'OK'
            AND download_status = 'OK'
            AND upload_status = 'OK'
        )
    )
);
CREATE INDEX IF NOT EXISTS idx_meas_map_h3 ON measurements (source, validation_status, h3_index, measured_at);
CREATE INDEX IF NOT EXISTS idx_meas_map_ward ON measurements (source, validation_status, ward_code, measured_at);
CREATE INDEX IF NOT EXISTS idx_meas_admin_ranking ON measurements (validation_status, ward_code, measured_at);
CREATE INDEX IF NOT EXISTS idx_meas_admin_h3_ranking ON measurements (validation_status, h3_index, measured_at);
CREATE INDEX IF NOT EXISTS idx_meas_filter_conn ON measurements (isp, connection_type, measured_at);
CREATE INDEX IF NOT EXISTS idx_meas_admin_list ON measurements (validation_status, source, measured_at);
CREATE INDEX IF NOT EXISTS idx_meas_measured_at ON measurements (measured_at);

-- [5/10] surveys (Huy — DL-027, DL-041)
CREATE TABLE IF NOT EXISTS surveys (
    id                  bigserial   PRIMARY KEY,
    measurement_id      bigint      NOT NULL UNIQUE REFERENCES measurements(id) ON DELETE RESTRICT,
    session_id          uuid        NULL UNIQUE REFERENCES measurement_sessions(id) ON DELETE RESTRICT,
    satisfaction_rating smallint    NOT NULL,
    submitted_at        timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT chk_surveys_rating_range CHECK (satisfaction_rating BETWEEN 1 AND 5)
);
CREATE INDEX IF NOT EXISTS idx_surveys_submitted_at ON surveys (submitted_at);

-- [6/10] affected_activities (Huy — DL-036)
CREATE TABLE IF NOT EXISTS affected_activities (
    id              smallint     PRIMARY KEY,
    code            varchar(32)  NOT NULL UNIQUE,
    display_name_vi varchar(100) NOT NULL,
    is_exclusive    boolean      NOT NULL DEFAULT false,
    display_order   smallint     NOT NULL UNIQUE,
    is_active       boolean      NOT NULL DEFAULT true
);

-- [7/10] survey_affected_activities (Huy — DL-028)
CREATE TABLE IF NOT EXISTS survey_affected_activities (
    survey_id   bigint      NOT NULL REFERENCES surveys(id) ON DELETE CASCADE,
    activity_id smallint    NOT NULL REFERENCES affected_activities(id) ON DELETE RESTRICT,
    created_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (survey_id, activity_id)
);
CREATE INDEX IF NOT EXISTS idx_survey_activities_activity_id ON survey_affected_activities (activity_id);

-- [8/10] admins (Sơn — DL-002, DL-013, DL-032)
CREATE TABLE IF NOT EXISTS admins (
    id            bigserial    PRIMARY KEY,
    username      varchar(50)  NOT NULL UNIQUE,
    password_hash varchar(255) NOT NULL,
    full_name     varchar(100) NOT NULL,
    is_active     boolean      NOT NULL DEFAULT true,
    created_by    bigint       NULL REFERENCES admins(id) ON DELETE RESTRICT,
    last_login_at timestamptz  NULL,
    created_at    timestamptz  NOT NULL DEFAULT now(),
    updated_at    timestamptz  NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_admins_active ON admins (is_active);

-- [9/10] moderation_logs (Sơn — DL-032)
CREATE TABLE IF NOT EXISTS moderation_logs (
    id              bigserial              PRIMARY KEY,
    measurement_id  bigint                 NOT NULL REFERENCES measurements(id) ON DELETE RESTRICT,
    admin_id        bigint                 NOT NULL REFERENCES admins(id) ON DELETE RESTRICT,
    previous_status validation_status_enum NOT NULL,
    new_status      validation_status_enum NOT NULL,
    reason          varchar(500)           NOT NULL,
    created_at      timestamptz            NOT NULL DEFAULT now(),
    CONSTRAINT chk_mod_logs_status_changed CHECK (previous_status <> new_status),
    CONSTRAINT chk_mod_logs_reason_nonempty CHECK (char_length(btrim(reason)) >= 3)
);
CREATE INDEX IF NOT EXISTS idx_mod_logs_measurement_time ON moderation_logs (measurement_id, created_at);
CREATE INDEX IF NOT EXISTS idx_mod_logs_admin_time ON moderation_logs (admin_id, created_at);

-- [10/10] system_configs (Sơn — DL-025, DL-030, DL-037, DL-045, DL-051)
CREATE TABLE IF NOT EXISTS system_configs (
    config_key   varchar(64)            PRIMARY KEY,
    config_value varchar(500)           NOT NULL,
    value_type   config_value_type_enum NOT NULL,
    description  varchar(300)           NOT NULL,
    updated_by   bigint                 NULL REFERENCES admins(id) ON DELETE RESTRICT,
    updated_at   timestamptz            NOT NULL DEFAULT now()
);

COMMIT;
