#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Net Survey (Đề tài N2.3) — Trình tạo trọn bộ Dữ liệu Seed Thực tế & Giả lập Chuẩn hóa
Đồng bộ 100% với:
  - DL-048: 3 nguồn dữ liệu (REAL, SIMULATED, PUBLIC; bỏ nguồn VNPT, giữ nhà mạng VNPT)
  - DL-049: GIS 100% 34 Tỉnh/Thành & 3.321 Phường/Xã từ vietnamese-provinces-database v5.2.0
            (WGS84 / SRID 4326, ST_MakeValid, Simplify giữ topology, ST_PointOnSurface)
            + Xuất thêm GeoJSON nhẹ theo từng Tỉnh cho Modal chọn vị trí 2 nấc WU-M03
  - DL-050: Nguồn PUBLIC từ Ookla Open Data (AWS S3 Parquet quý mới nhất 2026-Q3, fixed + mobile,
            Mức 1 toàn quốc tests >= 5, Quadkey -> Uber H3 Res 9 + ward_code, Cách 2A jitter NOT_RUN)
  - DL-051: Bộ 4 nhóm / 11 quy tắc tự động gắn cờ FLAGGED (Gói 3A)
  - DL-052: Nguồn SIMULATED (Gói 4A: 5.000 phiên / 90 ngày, 70% TP.HCM + 30% mở khóa 33 Tỉnh/Thành
            còn lại trùng ô H3 Res 9 Ookla, 1.750 khảo sát N-N, 39 phiên ẩn danh, 20 nhật ký kiểm duyệt)
  - DL-055: Chuyển toàn bộ lưới không gian sang Uber H3 Res 9 (h3_index char(15), ~175 m) &
            thống nhất 100% cả GPS và MANUAL đều có đủ h3_index + ward_code + province_code
"""

from __future__ import annotations

import hashlib
import json
import math
import os
import random
import re
import sys
import urllib.request
import uuid
import zipfile
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

import duckdb
import h3
import shapely
from shapely import STRtree
from shapely.geometry import MultiPolygon, Point, Polygon, mapping, shape
from shapely.wkt import dumps as wkt_dumps

# ============================================================================
# CẤU HÌNH ĐƯỜNG DẪN & HẠT GIỐNG CỐ ĐỊNH (DETERMINISTIC SEED)
# ============================================================================

RANDOM_SEED = 20260412
GIS_TAG = "v5.2.0"
OOKLA_YEAR = 2026
OOKLA_QUARTER = 3
OOKLA_DATE = "2026-07-01"

ROOT_DIR = Path(__file__).resolve().parent.parent  # <repo-root>/data-seeds
SQL_DIR = ROOT_DIR / "sql"
GEOJSON_OUT_DIR = ROOT_DIR / "geojson_by_province"

DEFAULT_CACHE_DIR = Path(
    os.environ.get(
        "NETSURVEY_RAW_CACHE",
        str(ROOT_DIR / ".cache"),
    )
)

H3_RESOLUTION = 9
H3_RES9_REGEX = re.compile(r"^89[0-9a-f]{13}$")


# ============================================================================
# TIỆN ÍCH MÃ HÓA UBER H3 RES 9 (15 KÝ TỰ HEX, CẠNH ~175m) & SQL ESCAPING
# ============================================================================

def encode_h3_res9(lat: float, lon: float) -> str:
    """Chuyển tọa độ (lat, lon) WGS84 sang mã ô lục giác Uber H3 Res 9 (15 ký tự hex)."""
    cell = h3.latlng_to_cell(lat, lon, H3_RESOLUTION)
    assert H3_RES9_REGEX.match(cell), f"Invalid H3 Res 9 index generated: {cell}"
    return cell


def sql_str(val: str | None) -> str:
    if val is None:
        return "NULL"
    escaped = val.replace("'", "''")
    return f"'{escaped}'"


def sql_num(val: float | int | None, decimals: int = 2) -> str:
    if val is None:
        return "NULL"
    if isinstance(val, int):
        return str(val)
    return f"{val:.{decimals}f}"


def sql_bool(val: bool) -> str:
    return "true" if val else "false"


def ensure_multipolygon(geom: Any) -> MultiPolygon:
    """Chuẩn hóa hình học hợp lệ sang MultiPolygon (loại bỏ điểm/đường rác nếu ST_MakeValid sinh ra)."""
    valid = shapely.make_valid(geom)
    polys: list[Polygon] = []

    def _collect(g: Any) -> None:
        if g.is_empty:
            return
        if isinstance(g, Polygon):
            polys.append(g)
        elif isinstance(g, MultiPolygon):
            for part in g.geoms:
                if not part.is_empty:
                    polys.append(part)
        elif hasattr(g, "geoms"):
            for part in g.geoms:
                _collect(part)

    _collect(valid)
    if not polys:
        raise ValueError("Geometry contains no valid polygonal parts")
    return MultiPolygon(polys)


def round_geojson_coords(obj: Any, decimals: int = 5) -> Any:
    """Làm tròn tọa độ GeoJSON tới 5 chữ số thập phân (~1.1 m) để giảm mạnh dung lượng tải trình duyệt."""
    if isinstance(obj, float):
        return round(obj, decimals)
    if isinstance(obj, list):
        return [round_geojson_coords(x, decimals) for x in obj]
    if isinstance(obj, dict):
        return {k: round_geojson_coords(v, decimals) for k, v in obj.items()}
    return obj


# ============================================================================
# BƯỚC 1: XỬ LÝ DỮ LIỆU GIS 34 TỈNH & 3.321 PHƯỜNG/XÃ (DL-049)
# ============================================================================

def download_if_missing(cache_dir: Path) -> tuple[Path, Path]:
    cache_dir.mkdir(parents=True, exist_ok=True)
    units_path = cache_dir / "vn_units.json"
    zip_path = cache_dir / "vn_provinces_wards_geojson.zip"

    base_raw = f"https://raw.githubusercontent.com/thanglequoc/vietnamese-provinces-database/{GIS_TAG}"
    if not units_path.exists():
        print(f"[GIS] Tải danh mục 34 tỉnh / 3.321 phường từ {GIS_TAG}...")
        urllib.request.urlretrieve(
            f"{base_raw}/json/vn_only_simplified_json_generated_data_vn_units_minified.json",
            units_path,
        )
    if not zip_path.exists():
        print(f"[GIS] Tải gói ranh giới GeoJSON 3.355 đơn vị từ {GIS_TAG}...")
        urllib.request.urlretrieve(
            f"{base_raw}/json/vn_provinces_wards_geojson.zip",
            zip_path,
        )
    return units_path, zip_path


def build_gis_seeds(cache_dir: Path) -> tuple[dict[str, dict[str, Any]], dict[str, dict[str, Any]], list[Any]]:
    """
    Xuất:
      - sql/02_seed_administrative_units_gis.sql (34 PROVINCE + 3.321 WARD)
      - geojson_by_province/vn_34_provinces.geojson + {province_code}_wards.geojson (cho WU-M03)
    Trả về (provinces_by_code, wards_by_code, ward_raw_geoms_list) phục vụ Spatial Join bước 2.
    """
    units_path, zip_path = download_if_missing(cache_dir)
    vn_units = json.loads(units_path.read_text(encoding="utf-8"))

    provinces_meta: dict[str, dict[str, Any]] = {}
    wards_meta: dict[str, dict[str, Any]] = {}

    for p in vn_units:
        p_code = str(p["Code"]).strip()
        p_full = str(p["FullName"]).strip()
        # Tách tên ngắn gọn từ FullName nếu chưa có trường Name riêng
        p_short = re.sub(r"^(Thành phố|Tỉnh)\s+", "", p_full).strip()
        provinces_meta[p_code] = {
            "code": p_code,
            "parent_code": None,
            "unit_level": "PROVINCE",
            "name": p_short,
            "full_name": p_full,
            "centroid_wkt": None,
            "boundary_wkt": None,
            "simplified_geom": None,
        }
        for w in p.get("Wards", []):
            w_code = str(w["Code"]).strip()
            w_full = str(w["FullName"]).strip()
            w_short = re.sub(r"^(Phường|Xã|Đặc khu|Thị trấn)\s+", "", w_full).strip()
            wards_meta[w_code] = {
                "code": w_code,
                "parent_code": p_code,
                "unit_level": "WARD",
                "name": w_short,
                "full_name": w_full,
                "centroid_wkt": None,
                "boundary_wkt": None,
                "raw_geom": None,
                "simplified_geom": None,
                "rep_lat": None,
                "rep_lon": None,
            }

    print(f"[GIS] Đọc và tiền xử lý hình học từ {zip_path.name} ({len(provinces_meta)} Tỉnh, {len(wards_meta)} Phường/Xã)...")
    with zipfile.ZipFile(zip_path, "r") as zf:
        for entry in zf.namelist():
            if not entry.endswith(".geojson"):
                continue
            fc = json.loads(zf.read(entry).decode("utf-8"))
            feat = fc["features"][0]
            props = feat.get("properties", {})
            code = str(props.get("code") or feat.get("id")).strip()
            raw_mp = ensure_multipolygon(shape(feat["geometry"]))
            rep_pt = raw_mp.representative_point()  # Tương đương PostGIS ST_PointOnSurface

            if "/wards/" in entry:
                if code in wards_meta:
                    simp = ensure_multipolygon(raw_mp.simplify(0.00035, preserve_topology=True))
                    wards_meta[code]["raw_geom"] = raw_mp
                    wards_meta[code]["simplified_geom"] = simp
                    wards_meta[code]["rep_lon"] = round(rep_pt.x, 6)
                    wards_meta[code]["rep_lat"] = round(rep_pt.y, 6)
                    wards_meta[code]["centroid_wkt"] = f"POINT({rep_pt.x:.5f} {rep_pt.y:.5f})"
                    wards_meta[code]["boundary_wkt"] = wkt_dumps(simp, rounding_precision=5)
            else:
                if code in provinces_meta:
                    simp = ensure_multipolygon(raw_mp.simplify(0.0008, preserve_topology=True))
                    provinces_meta[code]["simplified_geom"] = simp
                    provinces_meta[code]["centroid_wkt"] = f"POINT({rep_pt.x:.5f} {rep_pt.y:.5f})"
                    provinces_meta[code]["boundary_wkt"] = wkt_dumps(simp, rounding_precision=5)

    # Xuất GeoJSON chia theo từng tỉnh cho Modal WU-M03 (3-step Map Drill-down: Tỉnh -> Phường -> Ô H3 Res 9)
    GEOJSON_OUT_DIR.mkdir(parents=True, exist_ok=True)
    prov_features = []
    for p_code in sorted(provinces_meta.keys()):
        pm = provinces_meta[p_code]
        if pm["simplified_geom"] is not None:
            prov_features.append({
                "type": "Feature",
                "properties": {
                    "code": pm["code"],
                    "name": pm["name"],
                    "fullName": pm["full_name"],
                },
                "geometry": round_geojson_coords(mapping(pm["simplified_geom"]), 4),
            })

    (GEOJSON_OUT_DIR / "vn_34_provinces.geojson").write_text(
        json.dumps({"type": "FeatureCollection", "features": prov_features}, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    wards_by_prov: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for w_code in sorted(wards_meta.keys()):
        wm = wards_meta[w_code]
        wards_by_prov[wm["parent_code"]].append(wm)

    for p_code, w_list in wards_by_prov.items():
        w_features = []
        for wm in w_list:
            if wm["simplified_geom"] is not None:
                w_features.append({
                    "type": "Feature",
                    "properties": {
                        "code": wm["code"],
                        "parentCode": wm["parent_code"],
                        "name": wm["name"],
                        "fullName": wm["full_name"],
                    },
                    "geometry": round_geojson_coords(mapping(wm["simplified_geom"]), 5),
                })
        (GEOJSON_OUT_DIR / f"{p_code}_wards.geojson").write_text(
            json.dumps({"type": "FeatureCollection", "features": w_features}, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )

    # Xuất SQL 02_seed_administrative_units_gis.sql
    SQL_DIR.mkdir(parents=True, exist_ok=True)
    sql_out = SQL_DIR / "02_seed_administrative_units_gis.sql"
    prov_with_geom = sum(1 for p in provinces_meta.values() if p["boundary_wkt"])
    ward_with_geom = sum(1 for w in wards_meta.values() if w["boundary_wkt"])
    print(f"[GIS] Đã xử lý xong: {prov_with_geom}/{len(provinces_meta)} Tỉnh có polygon, {ward_with_geom}/{len(wards_meta)} Phường/Xã có polygon.")

    with sql_out.open("w", encoding="utf-8", newline="\n") as f:
        f.write("-- ============================================================================\n")
        f.write("-- NET SURVEY (N2.3) — SEED ĐƠN VỊ HÀNH CHÍNH 2 CẤP & RANH GIỚI POSTGIS (DL-049)\n")
        f.write(f"-- Nguồn: vietnamese-provinces-database {GIS_TAG} (MIT License, WGS84 / SRID 4326)\n")
        f.write(f"-- Quy mô: {len(provinces_meta)} Tỉnh/Thành phố + {len(wards_meta)} Phường/Xã/Đặc khu\n")
        f.write("-- Đã tiền xử lý: ST_MakeValid + SimplifyPreserveTopology + ST_PointOnSurface\n")
        f.write("-- ============================================================================\n\n")
        f.write("BEGIN;\n\n")

        # 1. Insert 34 Provinces
        f.write("-- 1. Cấp Tỉnh / Thành phố trực thuộc Trung ương (34 đơn vị)\n")
        p_rows = []
        for p_code in sorted(provinces_meta.keys()):
            pm = provinces_meta[p_code]
            c_expr = f"ST_GeomFromText('{pm['centroid_wkt']}', 4326)" if pm["centroid_wkt"] else "NULL"
            b_expr = f"ST_GeomFromText('{pm['boundary_wkt']}', 4326)" if pm["boundary_wkt"] else "NULL"
            p_rows.append(
                f"    ({sql_str(pm['code'])}, NULL, 'PROVINCE', {sql_str(pm['name'])}, {sql_str(pm['full_name'])}, {c_expr}, {b_expr}, true)"
            )
        f.write(
            "INSERT INTO administrative_units (code, parent_code, unit_level, name, full_name, centroid_geom, boundary_geom, is_active)\nVALUES\n"
            + ",\n".join(p_rows)
            + "\nON CONFLICT (code) DO UPDATE SET\n"
            "    name = EXCLUDED.name,\n"
            "    full_name = EXCLUDED.full_name,\n"
            "    centroid_geom = EXCLUDED.centroid_geom,\n"
            "    boundary_geom = EXCLUDED.boundary_geom,\n"
            "    updated_at = now();\n\n"
        )

        # 2. Insert 3,321 Wards in batches of 200
        f.write("-- 2. Cấp Phường / Xã / Đặc khu (3.321 đơn vị)\n")
        sorted_w_codes = sorted(wards_meta.keys())
        batch_size = 200
        for i in range(0, len(sorted_w_codes), batch_size):
            chunk = sorted_w_codes[i : i + batch_size]
            w_rows = []
            for w_code in chunk:
                wm = wards_meta[w_code]
                c_expr = f"ST_GeomFromText('{wm['centroid_wkt']}', 4326)" if wm["centroid_wkt"] else "NULL"
                b_expr = f"ST_GeomFromText('{wm['boundary_wkt']}', 4326)" if wm["boundary_wkt"] else "NULL"
                w_rows.append(
                    f"    ({sql_str(wm['code'])}, {sql_str(wm['parent_code'])}, 'WARD', {sql_str(wm['name'])}, {sql_str(wm['full_name'])}, {c_expr}, {b_expr}, true)"
                )
            f.write(
                "INSERT INTO administrative_units (code, parent_code, unit_level, name, full_name, centroid_geom, boundary_geom, is_active)\nVALUES\n"
                + ",\n".join(w_rows)
                + "\nON CONFLICT (code) DO UPDATE SET\n"
                "    parent_code = EXCLUDED.parent_code,\n"
                "    name = EXCLUDED.name,\n"
                "    full_name = EXCLUDED.full_name,\n"
                "    centroid_geom = EXCLUDED.centroid_geom,\n"
                "    boundary_geom = EXCLUDED.boundary_geom,\n"
                "    updated_at = now();\n\n"
            )

        f.write("COMMIT;\n")

    return provinces_meta, wards_meta, sorted_w_codes


# ============================================================================
# BƯỚC 2: TRÍCH LỌC DỮ LIỆU THẬT OOKLA OPEN DATA TOÀN QUỐC MỨC 1 (DL-050)
# ============================================================================

def fetch_ookla_vietnam_bbox(cache_dir: Path) -> list[dict[str, Any]]:
    """Truy vấn trực tiếp Ookla Open Data 2026-Q3 trên AWS S3 bằng DuckDB HTTP Range Pushdown."""
    cache_file = cache_dir / f"ookla_vn_bbox_{OOKLA_YEAR}q{OOKLA_QUARTER}_min5.json"
    if cache_file.exists():
        print(f"[OOKLA] Đọc cache trích lọc BBOX Việt Nam từ {cache_file.name}...")
        return json.loads(cache_file.read_text(encoding="utf-8"))

    con = duckdb.connect()
    con.execute("INSTALL httpfs; LOAD httpfs;")
    records: list[dict[str, Any]] = []

    for net_type in ("fixed", "mobile"):
        url = (
            f"https://ookla-open-data.s3.amazonaws.com/parquet/performance/"
            f"type={net_type}/year={OOKLA_YEAR}/quarter={OOKLA_QUARTER}/"
            f"{OOKLA_DATE}_performance_{net_type}_tiles.parquet"
        )
        print(f"[OOKLA] Đang truy vấn DuckDB từ AWS S3 ({net_type}, {OOKLA_YEAR}-Q{OOKLA_QUARTER}, tests >= 5)...")
        query = f"""
            SELECT quadkey, tile_x, tile_y, avg_d_kbps, avg_u_kbps, avg_lat_ms, tests, devices
            FROM read_parquet('{url}')
            WHERE tile_x BETWEEN 102.14 AND 109.47
              AND tile_y BETWEEN 8.18 AND 23.39
              AND tests >= 5
              AND avg_d_kbps > 0
              AND avg_u_kbps > 0
              AND avg_lat_ms >= 0
            ORDER BY quadkey
        """
        rows = con.execute(query).fetchall()
        print(f"[OOKLA]   -> Tập {net_type}: thu được {len(rows)} ô trong khung BBOX.")
        for r in rows:
            records.append({
                "net_type": net_type,
                "quadkey": r[0],
                "lon": float(r[1]),
                "lat": float(r[2]),
                "avg_d_kbps": int(r[3]),
                "avg_u_kbps": int(r[4]),
                "avg_lat_ms": int(r[5]),
                "tests": int(r[6]),
                "devices": int(r[7]),
            })

    cache_file.write_text(json.dumps(records, ensure_ascii=False), encoding="utf-8")
    return records


def build_public_ookla_seeds(
    cache_dir: Path,
    wards_meta: dict[str, dict[str, Any]],
    rng: random.Random,
) -> tuple[list[dict[str, Any]], int]:
    """
    Đối chiếu không gian (STRtree Point-in-Polygon) từng ô Ookla với 3.321 Phường/Xã Việt Nam,
    chuyển tâm ô Quadkey -> Uber H3 Res 9 (15 ký tự hex), xuất sql/03_seed_public_ookla.sql (Cách 2A, DL-055).
    """
    raw_ookla = fetch_ookla_vietnam_bbox(cache_dir)

    ward_codes_with_geom = [c for c, w in wards_meta.items() if w["raw_geom"] is not None]
    ward_geoms = [wards_meta[c]["raw_geom"] for c in ward_codes_with_geom]
    tree = STRtree(ward_geoms)

    print(f"[OOKLA] Đang chạy Spatial Join (Point-in-Polygon) cho {len(raw_ookla)} ô trên {len(ward_geoms)} đa giác Phường/Xã...")
    matched_tiles: list[dict[str, Any]] = []
    prov_counter: Counter[str] = Counter()

    for item in raw_ookla:
        pt = Point(item["lon"], item["lat"])
        cand_idxs = tree.query(pt, predicate="intersects")
        if len(cand_idxs) == 0:
            continue  # Loại bỏ hoàn toàn các ô rơi sang Lào, Campuchia, Trung Quốc hoặc biển quốc tế!

        w_code = ward_codes_with_geom[int(cand_idxs[0])]
        p_code = wards_meta[w_code]["parent_code"]
        h3_cell = encode_h3_res9(item["lat"], item["lon"])

        conn_type = "WIFI" if item["net_type"] == "fixed" else "MOBILE_4G"
        fixed_type = "UNKNOWN" if item["net_type"] == "fixed" else "NOT_APPLICABLE"

        dl_mbps = round(item["avg_d_kbps"] / 1000.0, 2)
        ul_mbps = round(item["avg_u_kbps"] / 1000.0, 2)
        ping_ms = round(float(item["avg_lat_ms"]), 2)
        if ping_ms <= 0:
            ping_ms = 1.00

        # Phân bố thời điểm đo đồng đều trong 28 ngày gần nhất để mặc định lọc 30 ngày trong DEMO luôn có mặt
        age_minutes = rng.randint(60, 28 * 24 * 60)

        matched_tiles.append({
            "quadkey": item["quadkey"],
            "net_type": item["net_type"],
            "h3_index": h3_cell,
            "province_code": p_code,
            "ward_code": w_code,
            "connection_type": conn_type,
            "fixed_line_type": fixed_type,
            "ping_ms": ping_ms,
            "download_mbps": dl_mbps,
            "upload_mbps": ul_mbps,
            "tests": item["tests"],
            "age_minutes": age_minutes,
        })
        prov_counter[p_code] += 1

    print(
        f"[OOKLA] Khớp thành công {len(matched_tiles)} bản ghi PUBLIC chính xác trong lãnh thổ Việt Nam, "
        f"phủ {len(prov_counter)}/34 Tỉnh/Thành!"
    )

    sql_out = SQL_DIR / "03_seed_public_ookla.sql"
    with sql_out.open("w", encoding="utf-8", newline="\n") as f:
        f.write("-- ============================================================================\n")
        f.write("-- NET SURVEY (N2.3) — SEED DỮ LIỆU CÔNG KHAI PUBLIC TỪ OOKLA OPEN DATA (DL-050 & DL-055)\n")
        f.write(f"-- Nguồn gốc: Ookla Open Data ({OOKLA_YEAR}-Q{OOKLA_QUARTER}, CC BY-NC-SA 4.0, fixed + mobile, tests >= 5)\n")
        f.write(f"-- Hệ lưới: Uber H3 Res 9 (h3_index char(15), cạnh ~175 m)\n")
        f.write(f"-- Tổng số bản ghi trong lãnh thổ Việt Nam: {len(matched_tiles)} (phủ {len(prov_counter)}/34 Tỉnh/Thành)\n")
        f.write("-- Cách 2A: jitter_status = 'NOT_RUN', jitter_ms = NULL, is_complete_for_threshold = false\n")
        f.write("-- ============================================================================\n\n")
        f.write("BEGIN;\n\n")
        f.write("DELETE FROM measurements WHERE source = 'PUBLIC';\n\n")

        batch_size = 500
        for idx in range(0, len(matched_tiles), batch_size):
            chunk = matched_tiles[idx : idx + batch_size]
            rows_sql = []
            for m_idx, rec in enumerate(chunk, start=idx + 1):
                ts_expr = f"(now() - interval '{rec['age_minutes']} minutes')"
                rows_sql.append(
                    f"    ({m_idx}, NULL, NULL, 'PUBLIC', 'UNKNOWN', NULL, "
                    f"{sql_str(rec['connection_type'])}, {sql_str(rec['fixed_line_type'])}, "
                    f"'GPS', {sql_str(rec['h3_index'])}, {sql_str(rec['province_code'])}, {sql_str(rec['ward_code'])}, "
                    f"{sql_num(rec['ping_ms'])}, 'OK', NULL, 'NOT_RUN', "
                    f"{sql_num(rec['download_mbps'])}, 'OK', {sql_num(rec['upload_mbps'])}, 'OK', "
                    f"false, 'VALID', NULL, {ts_expr}, {ts_expr}, {ts_expr})"
                )
            f.write(
                "INSERT INTO measurements (\n"
                "    id, session_id, server_id, source, isp, isp_other_name,\n"
                "    connection_type, fixed_line_type, location_type, h3_index, province_code, ward_code,\n"
                "    ping_ms, ping_status, jitter_ms, jitter_status,\n"
                "    download_mbps, download_status, upload_mbps, upload_status,\n"
                "    is_complete_for_threshold, validation_status, flag_reason,\n"
                "    measured_at, created_at, updated_at\n"
                ") VALUES\n"
                + ",\n".join(rows_sql)
                + ";\n\n"
            )

        f.write(
            "SELECT setval(pg_get_serial_sequence('measurements', 'id'), "
            "GREATEST((SELECT COALESCE(MAX(id), 1) FROM measurements), 1));\n\n"
        )
        f.write("COMMIT;\n")

    return matched_tiles, len(matched_tiles)


# ============================================================================
# BƯỚC 3: SINH DỮ LIỆU GIẢ LẬP SIMULATED GÓI 4A — 5.000 PHIÊN (DL-052 & DL-051)
# ============================================================================

ISP_WEIGHTS = [
    ("VIETTEL", 0.38),
    ("VNPT", 0.32),
    ("FPT_TELECOM", 0.18),
    ("MOBIFONE", 0.08),
    ("OTHER", 0.03),
    ("UNKNOWN", 0.01),
]

ISP_OTHER_VARIANTS = [
    "SCTV Internet",
    "sctv internet",
    "CMC Telecom",
    "cmc telecom",
    "NetNam Fiber",
    "netnam fiber",
    "SPT Saigon Postel",
]

CONN_WEIGHTS = [
    ("WIFI", 0.55),
    ("MOBILE_4G", 0.25),
    ("MOBILE_5G", 0.10),
    ("ETHERNET_LAN", 0.08),
    ("OTHER", 0.01),
    ("UNKNOWN", 0.01),
]

FLAG_REASONS_11 = [
    "ANOMALY_PING_LT_1MS",
    "ANOMALY_OVER_SERVER_CAP",
    "ANOMALY_ZERO_VALUE",
    "ANOMALY_EXTREME_LATENCY",
    "ANOMALY_JITTER_GT_PING",
    "ANOMALY_MOBILE_UNREALISTIC",
    "ANOMALY_UPLOAD_ASYMMETRIC",
    "DUPLICATE_10M",
    "BURST_SAME_IP_HASH",
    "BOT_PERIODIC_INTERVAL",
    "OUTLIER_AREA_EXTREME",
]

BEHAVIORAL_RULES = {"DUPLICATE_10M", "BURST_SAME_IP_HASH", "BOT_PERIODIC_INTERVAL"}


def weighted_choice(rng: random.Random, pairs: list[tuple[str, float]]) -> str:
    r = rng.random()
    acc = 0.0
    for val, w in pairs:
        acc += w
        if r <= acc:
            return val
    return pairs[-1][0]


def clamp(v: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, v))


def validate_measurement_row(row: dict[str, Any]) -> None:
    """Kiểm tra nghiêm ngặt toàn bộ 8 PostgreSQL CHECK constraints của bảng measurements."""
    if row["source"] == "REAL":
        assert row["session_id"] is not None and row["server_id"] is not None
    if row["isp"] == "OTHER":
        assert row["isp_other_name"] is not None and 2 <= len(row["isp_other_name"].strip()) <= 50
    else:
        assert row["isp_other_name"] is None
    if row["connection_type"] in ("MOBILE_4G", "MOBILE_5G"):
        assert row["fixed_line_type"] == "NOT_APPLICABLE"

    loc = row["location_type"]
    if loc == "GPS":
        assert row["h3_index"] is not None and H3_RES9_REGEX.match(row["h3_index"])
    elif loc == "MANUAL":
        assert (
            row["h3_index"] is not None
            and H3_RES9_REGEX.match(row["h3_index"])
            and row["province_code"] is not None
            and row["ward_code"] is not None
        )
    elif loc == "NONE":
        assert row["h3_index"] is None and row["province_code"] is None and row["ward_code"] is None
    else:
        raise AssertionError(f"Unknown location_type {loc}")

    assert (
        row["ping_status"] == "OK"
        or row["jitter_status"] == "OK"
        or row["download_status"] in ("OK", "CAPPED")
        or row["upload_status"] in ("OK", "CAPPED")
    )

    for k in ("ping_ms", "jitter_ms", "download_mbps", "upload_mbps"):
        if row[k] is not None:
            assert row[k] >= 0.0, f"Negative metric {k}={row[k]}"

    assert (row["ping_status"] == "OK") == (row["ping_ms"] is not None)
    assert (row["jitter_status"] == "OK") == (row["jitter_ms"] is not None)
    assert (row["download_status"] in ("OK", "CAPPED")) == (row["download_mbps"] is not None)
    assert (row["upload_status"] in ("OK", "CAPPED")) == (row["upload_mbps"] is not None)

    expected_complete = (
        row["ping_status"] == "OK"
        and row["jitter_status"] == "OK"
        and row["download_status"] == "OK"
        and row["upload_status"] == "OK"
    )
    assert row["is_complete_for_threshold"] == expected_complete


def build_simulated_seeds(
    provinces_meta: dict[str, dict[str, Any]],
    wards_meta: dict[str, dict[str, Any]],
    ookla_tiles: list[dict[str, Any]],
    start_meas_id: int,
    rng: random.Random,
) -> dict[str, Any]:
    """
    Sinh chính xác:
      - 5.000 dòng measurements (source = 'SIMULATED'):
          * 3.500 dòng (70%) tại TP. Hồ Chí Minh (chia 3 tầng chất lượng + 10 ô < 5 phiên)
          * 1.500 dòng (30%) rải khắp 33 Tỉnh/Thành còn lại trùng khớp các ô H3 Res 9 nhiều lượt đo nhất của Ookla
      - 45 dòng measurement_sessions ẩn danh phục vụ 3 mã FLAGGED hành vi
      - 1.750 dòng surveys (35%) + survey_affected_activities (chuẩn N-N, tôn trọng NO_ISSUE độc lập)
      - 20 dòng moderation_logs mẫu cho tài khoản admin_vnpt (id = 1)
    """
    # Tìm mã tỉnh TP. Hồ Chí Minh trong danh mục 34 tỉnh
    hcm_code = next(
        (c for c, p in provinces_meta.items() if "Hồ Chí Minh" in p["full_name"]),
        "79",
    )
    other_prov_codes = sorted(c for c in provinces_meta.keys() if c != hcm_code)

    # Gom các ô Ookla (độc nhất theo h3_index) theo từng tỉnh và theo từng phường, ưu tiên ô có nhiều tests nhất
    ookla_cells_by_prov: dict[str, dict[str, dict[str, Any]]] = defaultdict(dict)
    ookla_cells_by_ward: dict[str, list[str]] = defaultdict(list)
    for t in ookla_tiles:
        p = t["province_code"]
        w = t["ward_code"]
        cell_id = t["h3_index"]
        cur = ookla_cells_by_prov[p].get(cell_id)
        if cur is None or t["tests"] > cur["tests"]:
            ookla_cells_by_prov[p][cell_id] = {
                "h3_index": cell_id,
                "province_code": p,
                "ward_code": w,
                "tests": t["tests"],
            }
        if cell_id not in ookla_cells_by_ward[w]:
            ookla_cells_by_ward[w].append(cell_id)

    def resolve_manual_h3(ward_obj: dict[str, Any]) -> str:
        """Trả mã ô Uber H3 Res 9 nằm trong đa giác Phường/Xã phục vụ MANUAL 3 bước (DL-055)."""
        cands = ookla_cells_by_ward.get(ward_obj["code"])
        if cands:
            return cands[0]
        assert ward_obj["rep_lat"] is not None and ward_obj["rep_lon"] is not None
        return encode_h3_res9(ward_obj["rep_lat"], ward_obj["rep_lon"])

    # Xây dựng cụm neo tại TP.HCM (48 ô chính >= 5 phiên chia 3 tầng + 10 ô < 5 phiên kiểm chứng ngưỡng ẩn)
    hcm_sorted_cells = sorted(
        ookla_cells_by_prov[hcm_code].values(),
        key=lambda x: (-x["tests"], x["h3_index"]),
    )
    # Fallback nếu cần bổ sung từ tâm phường TP.HCM
    hcm_wards = sorted([w for w in wards_meta.values() if w["parent_code"] == hcm_code], key=lambda x: x["code"])
    if len(hcm_sorted_cells) < 60:
        for w in hcm_wards:
            if w["rep_lat"] is not None:
                cell_id = encode_h3_res9(w["rep_lat"], w["rep_lon"])
                if cell_id not in ookla_cells_by_prov[hcm_code]:
                    hcm_sorted_cells.append({
                        "h3_index": cell_id,
                        "province_code": hcm_code,
                        "ward_code": w["code"],
                        "tests": 1,
                    })

    hcm_main_cells = hcm_sorted_cells[:48]
    hcm_sparse_cells = hcm_sorted_cells[48:58]  # 10 ô cố ý giữ 2..4 phiên trong 30 ngày để kiểm chứng luật ẩn < 5!
    sparse_h3_set = {c["h3_index"] for c in hcm_sparse_cells}

    # Gán tầng chất lượng (1: Cao, 2: Trung bình khá, 3: Nghẽn vùng ven) cho 48 ô chính & danh sách phường MANUAL
    for idx, cell in enumerate(hcm_main_cells):
        if idx < 17:
            cell["tier"] = 1
        elif idx < 36:
            cell["tier"] = 2
        else:
            cell["tier"] = 3
    for cell in hcm_sparse_cells:
        cell["tier"] = 2

    hcm_manual_wards = []
    for idx, w in enumerate(hcm_wards[:36]):
        w_copy = dict(w)
        w_copy["tier"] = 1 if idx < 12 else (2 if idx < 26 else 3)
        m_h3 = resolve_manual_h3(w_copy)
        # Tránh trùng vào 10 ô sparse TP.HCM để giữ nguyên kiểm thử ngưỡng < 5 trong 30 ngày!
        if m_h3 in sparse_h3_set and w_copy["rep_lat"] is not None:
            m_h3 = encode_h3_res9(w_copy["rep_lat"] + 0.002, w_copy["rep_lon"])
        w_copy["h3_index"] = m_h3
        hcm_manual_wards.append(w_copy)

    # Xây dựng cụm neo cho toàn bộ 33 Tỉnh/Thành còn lại (mỗi tỉnh 2 cụm GPS trùng ô H3 Ookla + 1 cụm MANUAL 3 bước)
    nat_gps_clusters: list[dict[str, Any]] = []
    nat_manual_wards: list[dict[str, Any]] = []
    for p_idx, p_code in enumerate(other_prov_codes):
        p_cells = sorted(
            ookla_cells_by_prov[p_code].values(),
            key=lambda x: (-x["tests"], x["h3_index"]),
        )
        p_wards = sorted([w for w in wards_meta.values() if w["parent_code"] == p_code], key=lambda x: x["code"])
        if len(p_cells) < 2:
            for w in p_wards[:3]:
                if w["rep_lat"] is not None:
                    cell_id = encode_h3_res9(w["rep_lat"], w["rep_lon"])
                    p_cells.append({
                        "h3_index": cell_id,
                        "province_code": p_code,
                        "ward_code": w["code"],
                        "tests": 1,
                    })
        for c_i, cell in enumerate(p_cells[:2]):
            cell_copy = dict(cell)
            cell_copy["tier"] = (p_idx + c_i) % 3 + 1
            nat_gps_clusters.append(cell_copy)
        if p_wards:
            mw = dict(p_wards[0])
            mw["tier"] = (p_idx % 3) + 1
            mw["h3_index"] = resolve_manual_h3(mw)
            nat_manual_wards.append(mw)

    # Phân bổ 5.000 dòng theo đúng kịch bản DL-052:
    # - Trạng thái: 4.300 VALID hoàn chỉnh, 200 CAPPED, 250 PARTIAL, 150 FLAGGED (11 mã), 100 INVALID
    case_types = (
        ["VALID_COMPLETE"] * 4300
        + ["CAPPED"] * 200
        + ["PARTIAL"] * 250
        + ["FLAGGED"] * 150
        + ["INVALID"] * 100
    )
    assert len(case_types) == 5000

    # Phân bổ thời gian trượt (1.000 dòng 0..7d, 2.000 dòng 7..30d, 2.000 dòng 30..90d)
    def pick_age_minutes(window_tag: str | None = None) -> tuple[int, bool]:
        tag = window_tag
        if tag is None:
            r = rng.random()
            tag = "7d" if r < 0.20 else ("30d" if r < 0.60 else "90d")
        if tag == "7d":
            days = rng.randint(0, 6)
        elif tag == "30d":
            days = rng.randint(7, 29)
        else:
            days = rng.randint(30, 89)
        # Chọn giờ trong ngày (tăng mật độ giờ tối 19h-22h)
        is_peak = rng.random() < 0.35
        if is_peak:
            hour_offset = rng.randint(19 * 60, 22 * 60 + 30)
        else:
            hour_offset = rng.randint(60, 18 * 60 + 59)
        return days * 1440 + hour_offset, is_peak

    def gen_metrics_by_tier(tier: int, conn_type: str, is_peak: bool) -> tuple[float, float, float, float]:
        if tier == 1:
            dl = rng.gauss(78.0, 7.5)
            ul = rng.gauss(64.0, 7.0)
            ping = rng.gauss(11.5, 2.2)
            jit = rng.gauss(2.4, 0.7)
        elif tier == 2:
            dl = rng.gauss(49.0, 8.5)
            ul = rng.gauss(36.0, 6.5)
            ping = rng.gauss(20.5, 3.8)
            jit = rng.gauss(4.8, 1.2)
        else:
            dl = rng.gauss(22.0, 5.5)
            ul = rng.gauss(14.5, 4.0)
            ping = rng.gauss(39.0, 7.5)
            jit = rng.gauss(10.8, 2.5)

        if conn_type == "MOBILE_4G":
            dl *= 0.78
            ul *= 0.58
            ping = max(9.5, ping + 6.5)
            jit += 1.8
        elif conn_type == "MOBILE_5G":
            dl *= 1.08
            ul *= 0.75
            ping = max(8.5, ping + 2.0)

        if is_peak:
            dl *= rng.uniform(0.76, 0.86)
            ul *= rng.uniform(0.80, 0.88)
            ping *= rng.uniform(1.22, 1.40)
            jit *= rng.uniform(1.25, 1.45)

        dl = round(clamp(dl, 3.50, 93.80), 2)
        ul = round(clamp(ul, 2.00, 91.50), 2)
        ping = round(clamp(ping, 3.20, 140.00), 2)
        jit = round(clamp(jit, 0.40, min(ping * 1.6, 45.00)), 2)
        return ping, jit, dl, ul

    def pick_isp_and_conn(force_conn: str | None = None) -> tuple[str, str | None, str, str]:
        isp = weighted_choice(rng, ISP_WEIGHTS)
        isp_other = rng.choice(ISP_OTHER_VARIANTS) if isp == "OTHER" else None
        conn = force_conn if force_conn else weighted_choice(rng, CONN_WEIGHTS)
        if conn in ("MOBILE_4G", "MOBILE_5G"):
            fixed = "NOT_APPLICABLE"
        elif conn in ("WIFI", "ETHERNET_LAN"):
            fixed = "FTTH" if rng.random() < 0.88 else ("OTHER_FIXED" if rng.random() < 0.5 else "UNKNOWN")
        else:
            fixed = "UNKNOWN"
        return isp, isp_other, conn, fixed

    # Chuẩn bị danh sách khe vị trí (3.500 TP.HCM + 1.500 tại 33 Tỉnh/Thành còn lại; 3.250 GPS, 1.500 MANUAL, 250 NONE)
    loc_slots: list[dict[str, Any]] = []

    # A. 10 ô thưa (< 5 phiên trong 30 ngày) tại TP.HCM: mỗi ô đúng 3 phiên trong 30d + 3 phiên trong 31..90d!
    # Khi lọc 30 ngày -> chỉ có 3 phiên (ẩn!); khi mở rộng 90 ngày -> đạt 6 phiên (hiện sáng lên!)
    for sc in hcm_sparse_cells:
        for _ in range(3):
            loc_slots.append({"region": "HCM", "loc_type": "GPS", "cell": sc, "tier": sc["tier"], "win": "30d", "force_valid": True})
        for _ in range(3):
            loc_slots.append({"region": "HCM", "loc_type": "GPS", "cell": sc, "tier": sc["tier"], "win": "90d", "force_valid": True})

    # B. Mở khóa 100% 33 Tỉnh/Thành còn lại trên cả lớp GPS (66 cụm x 14 phiên = 924) + lớp MANUAL (33 phường x 15 phiên = 495) + 81 NONE = 1.500 dòng ngoài TP.HCM!
    for nc in nat_gps_clusters:
        # Đảm bảo ít nhất 9 phiên nằm trong cửa sổ 30 ngày để tỉnh nào mở mặc định 30d cũng đạt >= 5 phiên!
        for j in range(14):
            win = "7d" if j < 3 else ("30d" if j < 10 else "90d")
            loc_slots.append({"region": "NAT", "loc_type": "GPS", "cell": nc, "tier": nc["tier"], "win": win, "force_valid": j < 8})

    # Nếu số tỉnh ngoài TP.HCM khác 33 (phòng hờ), cân đối chính xác 1.500 dòng NAT
    nat_gps_count = len([s for s in loc_slots if s["region"] == "NAT"])
    nat_manual_target = 495
    for idx_m in range(nat_manual_target):
        mw = nat_manual_wards[idx_m % len(nat_manual_wards)]
        win = "7d" if (idx_m % 15) < 3 else ("30d" if (idx_m % 15) < 10 else "90d")
        loc_slots.append({
            "region": "NAT",
            "loc_type": "MANUAL",
            "h3_index": mw["h3_index"],
            "province_code": mw["parent_code"],
            "ward_code": mw["code"],
            "tier": mw["tier"],
            "win": win,
            "force_valid": (idx_m % 15) < 7,
        })
    nat_none_target = 1500 - nat_gps_count - nat_manual_target
    for _ in range(nat_none_target):
        loc_slots.append({"region": "NAT", "loc_type": "NONE", "tier": 2, "win": None, "force_valid": False})

    # C. Phần còn lại của TP.HCM để tổng GPS = 3.250, MANUAL = 1.500, NONE = 250 và HCM = 3.500!
    cur_gps = sum(1 for s in loc_slots if s["loc_type"] == "GPS")
    cur_manual = sum(1 for s in loc_slots if s["loc_type"] == "MANUAL")
    cur_none = sum(1 for s in loc_slots if s["loc_type"] == "NONE")

    rem_gps = 3250 - cur_gps
    rem_manual = 1500 - cur_manual
    rem_none = 250 - cur_none
    assert rem_gps > 0 and rem_manual > 0 and rem_none >= 0

    for i in range(rem_gps):
        cell = hcm_main_cells[i % len(hcm_main_cells)]
        loc_slots.append({"region": "HCM", "loc_type": "GPS", "cell": cell, "tier": cell["tier"], "win": None, "force_valid": False})
    for i in range(rem_manual):
        mw = hcm_manual_wards[i % len(hcm_manual_wards)]
        loc_slots.append({
            "region": "HCM",
            "loc_type": "MANUAL",
            "h3_index": mw["h3_index"],
            "province_code": hcm_code,
            "ward_code": mw["code"],
            "tier": mw["tier"],
            "win": None,
            "force_valid": False,
        })
    for _ in range(rem_none):
        loc_slots.append({"region": "HCM", "loc_type": "NONE", "tier": 2, "win": None, "force_valid": False})

    assert len(loc_slots) == 5000

    # Ghép các slot force_valid vào nhóm VALID_COMPLETE trước, phần còn lại xáo trộn ngẫu nhiên cố định
    forced_slots = [s for s in loc_slots if s["force_valid"]]
    free_slots = [s for s in loc_slots if not s["force_valid"]]
    rng.shuffle(free_slots)

    rem_cases = (
        ["VALID_COMPLETE"] * (4300 - len(forced_slots))
        + ["CAPPED"] * 200
        + ["PARTIAL"] * 250
        + ["FLAGGED"] * 150
        + ["INVALID"] * 100
    )
    rng.shuffle(rem_cases)

    paired = [(s, "VALID_COMPLETE") for s in forced_slots] + list(zip(free_slots, rem_cases))

    # Gán 11 mã FLAGGED chia đều cho 150 dòng FLAGGED (~13-14 dòng mỗi mã)
    flagged_reasons_pool = [FLAG_REASONS_11[i % len(FLAG_REASONS_11)] for i in range(150)]
    rng.shuffle(flagged_reasons_pool)
    flag_idx = 0

    sessions_rows: list[dict[str, Any]] = []
    meas_rows: list[dict[str, Any]] = []

    # Pool hash cố định cho 3 mã hành vi (DUPLICATE_10M, BURST_SAME_IP_HASH, BOT_PERIODIC_INTERVAL)
    dup_dev_hash = hashlib.sha256(b"netsurvey-sim-dup-device-01").hexdigest()
    dup_ip_hash = hashlib.sha256(b"netsurvey-sim-dup-ip-01").hexdigest()
    burst_ip_hash = hashlib.sha256(b"netsurvey-sim-burst-shared-ip").hexdigest()
    bot_dev_hash = hashlib.sha256(b"netsurvey-sim-cron-bot-device").hexdigest()
    bot_ip_hash = hashlib.sha256(b"netsurvey-sim-cron-bot-ip").hexdigest()
    bot_seq = 0

    for offset, (slot, ctype) in enumerate(paired):
        m_id = start_meas_id + offset
        age_min, is_peak = pick_age_minutes(slot["win"])
        tier = slot["tier"]

        loc_type = slot["loc_type"]
        if loc_type == "GPS":
            h3_val = slot["cell"]["h3_index"]
            p_code = slot["cell"]["province_code"]
            w_code = slot["cell"]["ward_code"]
        elif loc_type == "MANUAL":
            h3_val = slot["h3_index"]
            p_code = slot["province_code"]
            w_code = slot["ward_code"]
        else:
            h3_val = None
            p_code = None
            w_code = None

        isp, isp_other, conn, fixed = pick_isp_and_conn()
        ping, jit, dl, ul = gen_metrics_by_tier(tier, conn, is_peak)
        p_st, j_st, d_st, u_st = "OK", "OK", "OK", "OK"
        val_status = "VALID"
        flag_reason: str | None = None
        sess_id: str | None = None
        srv_id: int | None = 1

        if ctype == "CAPPED":
            cap_mode = offset % 3
            if cap_mode == 0:
                dl = round(rng.uniform(95.10, 99.90), 2)
                d_st = "CAPPED"
            elif cap_mode == 1:
                ul = round(rng.uniform(95.10, 99.90), 2)
                u_st = "CAPPED"
            else:
                dl = round(rng.uniform(95.50, 99.95), 2)
                ul = round(rng.uniform(95.10, 99.80), 2)
                d_st = "CAPPED"
                u_st = "CAPPED"

        elif ctype == "PARTIAL":
            part_mode = offset % 3
            if part_mode == 0:
                # Dừng ở pha Upload
                ul = None
                u_st = "NOT_RUN" if rng.random() < 0.7 else "FAILED"
            elif part_mode == 1:
                # Mới xong Ping + Jitter, rớt mạng ở Download
                dl = None
                d_st = "FAILED"
                ul = None
                u_st = "NOT_RUN"
            else:
                # Mới xong Ping, gián đoạn ngay Jitter
                jit = None
                j_st = "NOT_RUN"
                dl = None
                d_st = "NOT_RUN"
                ul = None
                u_st = "NOT_RUN"

        elif ctype == "FLAGGED":
            val_status = "FLAGGED"
            rule = flagged_reasons_pool[flag_idx]
            flag_idx += 1
            flag_reason = rule

            if rule == "ANOMALY_PING_LT_1MS":
                ping = round(rng.uniform(0.12, 0.85), 2)
            elif rule == "ANOMALY_OVER_SERVER_CAP":
                dl = round(rng.uniform(125.0, 260.0), 2)
            elif rule == "ANOMALY_ZERO_VALUE":
                jit = 0.00
            elif rule == "ANOMALY_EXTREME_LATENCY":
                if rng.random() < 0.6:
                    ping = round(rng.uniform(1650.0, 3800.0), 2)
                else:
                    jit = round(rng.uniform(540.0, 980.0), 2)
            elif rule == "ANOMALY_JITTER_GT_PING":
                ping = round(rng.uniform(12.0, 35.0), 2)
                jit = round(ping * rng.uniform(2.3, 3.8), 2)
            elif rule == "ANOMALY_MOBILE_UNREALISTIC":
                isp, isp_other, conn, fixed = pick_isp_and_conn(force_conn="MOBILE_4G")
                if rng.random() < 0.5:
                    dl = round(rng.uniform(315.0, 480.0), 2)
                    ping = round(rng.uniform(12.0, 22.0), 2)
                else:
                    ping = round(rng.uniform(2.5, 6.8), 2)
                    jit = round(rng.uniform(0.5, 2.0), 2)
            elif rule == "ANOMALY_UPLOAD_ASYMMETRIC":
                dl = round(rng.uniform(3.5, 9.5), 2)
                ul = round(dl * rng.uniform(5.4, 8.2), 2)
                if ul < 22.0:
                    ul = 25.50
            elif rule == "OUTLIER_AREA_EXTREME":
                dl = round(rng.uniform(0.25, 1.10), 2)
                ping = round(rng.uniform(180.0, 320.0), 2)
            elif rule in BEHAVIORAL_RULES:
                # Tạo bản ghi measurement_sessions ẩn danh khớp khóa ngoại để Admin mở Drawer WA-M01 kiểm tra
                sess_uuid = str(uuid.UUID(int=rng.getrandbits(128), version=4))
                sess_id = sess_uuid
                if rule == "DUPLICATE_10M":
                    dev_h, ip_h = dup_dev_hash, dup_ip_hash
                    ping, jit, dl, ul = 14.20, 2.80, 62.50, 48.10
                    age_min = 180 + (offset % 8)
                elif rule == "BURST_SAME_IP_HASH":
                    dev_h = hashlib.sha256(f"burst-incognito-{offset}".encode()).hexdigest()
                    ip_h = burst_ip_hash
                    age_min = 320 + (offset % 12)
                else:
                    dev_h, ip_h = bot_dev_hash, bot_ip_hash
                    bot_seq += 1
                    age_min = 600 + bot_seq * 5  # Đều tăm tắp cách nhau đúng 5 phút (stddev = 0 < 2s)

                sessions_rows.append({
                    "id": sess_uuid,
                    "device_token_hash": dev_h,
                    "ip_hash": ip_h,
                    "server_id": 1,
                    "consent_version": "v1",
                    "status": "COMPLETED",
                    "user_agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0",
                    "device_type": "DESKTOP",
                    "age_minutes": age_min,
                })

        elif ctype == "INVALID":
            val_status = "INVALID"
            flag_reason = rng.choice(["DUPLICATE_10M", "ANOMALY_PING_LT_1MS", "BURST_SAME_IP_HASH", None])

        is_complete = (p_st == "OK" and j_st == "OK" and d_st == "OK" and u_st == "OK")
        row = {
            "id": m_id,
            "session_id": sess_id,
            "server_id": srv_id,
            "source": "SIMULATED",
            "isp": isp,
            "isp_other_name": isp_other,
            "connection_type": conn,
            "fixed_line_type": fixed,
            "location_type": loc_type,
            "h3_index": h3_val,
            "province_code": p_code,
            "ward_code": w_code,
            "ping_ms": ping,
            "ping_status": p_st,
            "jitter_ms": jit,
            "jitter_status": j_st,
            "download_mbps": dl,
            "download_status": d_st,
            "upload_mbps": ul,
            "upload_status": u_st,
            "is_complete_for_threshold": is_complete,
            "validation_status": val_status,
            "flag_reason": flag_reason,
            "age_minutes": age_min,
        }
        validate_measurement_row(row)
        meas_rows.append(row)

    # Sinh chính xác 1.750 phiếu khảo sát (35% của 5.000) + bảng N-N survey_affected_activities
    # Chừa riêng 6 ô TP.HCM chỉ được gắn tối đa 3 phiếu khảo sát (k = 3 < 5) để kiểm chứng luật ẩn sao DL-041!
    low_survey_h3 = {c["h3_index"] for c in hcm_main_cells[-6:]}
    survey_counts_per_h3: Counter[str] = Counter()

    eligible_for_survey = [r for r in meas_rows if r["validation_status"] in ("VALID", "FLAGGED")]
    rng.shuffle(eligible_for_survey)

    surveys_rows: list[dict[str, Any]] = []
    survey_acts_rows: list[tuple[int, int, int]] = []
    s_id = 1

    for r in eligible_for_survey:
        if len(surveys_rows) >= 1750:
            break
        h3_val = r["h3_index"]
        if h3_val in low_survey_h3 and survey_counts_per_h3[h3_val] >= 3:
            continue
        if h3_val:
            survey_counts_per_h3[h3_val] += 1

        dl_v = r["download_mbps"] or 15.0
        ping_v = r["ping_ms"] or 45.0

        if dl_v >= 55.0 and ping_v <= 22.0:
            rating = rng.choices([5, 4, 3], weights=[0.58, 0.34, 0.08])[0]
        elif dl_v >= 30.0 and ping_v <= 35.0:
            rating = rng.choices([4, 3, 5, 2], weights=[0.42, 0.33, 0.15, 0.10])[0]
        else:
            rating = rng.choices([2, 1, 3], weights=[0.46, 0.36, 0.18])[0]

        if rating >= 4 and rng.random() < 0.72:
            act_ids = [7]  # NO_ISSUE độc lập loại trừ 6 hoạt động còn lại (DL-036)
        else:
            k_acts = rng.choices([1, 2, 3], weights=[0.48, 0.37, 0.15])[0]
            pool = [3, 4, 2, 1, 5, 6] if ping_v > 28.0 else [2, 1, 5, 3, 4, 6]
            act_ids = sorted(rng.sample(pool, k=k_acts))
            assert 7 not in act_ids

        surveys_rows.append({
            "id": s_id,
            "measurement_id": r["id"],
            "session_id": r["session_id"],
            "satisfaction_rating": rating,
            "age_minutes": max(1, r["age_minutes"] - 1),
        })
        for aid in act_ids:
            survey_acts_rows.append((s_id, aid, max(1, r["age_minutes"] - 1)))
        s_id += 1

    assert len(surveys_rows) == 1750

    # Sinh chính xác 20 dòng moderation_logs mẫu cho Admin (id = 1)
    invalid_rows = [r for r in meas_rows if r["validation_status"] == "INVALID"]
    valid_reviewed_rows = [r for r in meas_rows if r["validation_status"] == "VALID"][:5]

    mod_logs_rows: list[dict[str, Any]] = []
    mod_reasons_invalid = [
        "Phát hiện gửi lặp bất thường từ cùng ip_hash trong cửa sổ ngắn (kiểm duyệt mẫu DEMO).",
        "Thông số độ trễ Ping < 1 ms không khả thi qua mạng truy nhập công cộng.",
        "Tốc độ vượt quá giới hạn vật lý cổng máy chủ đo, loại khỏi thống kê bản đồ.",
    ]
    for idx_log, ir in enumerate(invalid_rows[:15], start=1):
        prev_st = "FLAGGED" if ir["flag_reason"] else "VALID"
        mod_logs_rows.append({
            "id": idx_log,
            "measurement_id": ir["id"],
            "admin_id": 1,
            "previous_status": prev_st,
            "new_status": "INVALID",
            "reason": mod_reasons_invalid[idx_log % len(mod_reasons_invalid)],
            "age_minutes": max(1, ir["age_minutes"] - 10),
        })
    for idx_log, vr in enumerate(valid_reviewed_rows, start=16):
        mod_logs_rows.append({
            "id": idx_log,
            "measurement_id": vr["id"],
            "admin_id": 1,
            "previous_status": "FLAGGED",
            "new_status": "VALID",
            "reason": "Đã đối chiếu khu vực lân cận, xác nhận thuê bao gói tốc độ cao hợp lệ.",
            "age_minutes": max(1, vr["age_minutes"] - 10),
        })
    assert len(mod_logs_rows) == 20

    # Ghi ra file SQL 04_seed_simulated_demo.sql
    sql_out = SQL_DIR / "04_seed_simulated_demo.sql"
    with sql_out.open("w", encoding="utf-8", newline="\n") as f:
        f.write("-- ============================================================================\n")
        f.write("-- NET SURVEY (N2.3) — SEED DỮ LIỆU GIẢ LẬP SIMULATED GÓI 4A (DL-052, DL-051 & DL-055)\n")
        f.write(f"-- Deterministic Seed: {RANDOM_SEED} | Hệ lưới: Uber H3 Res 9 (h3_index char(15))\n")
        f.write("-- Quy mô: 5.000 measurements (70% TP.HCM + 30% mở khóa 33 Tỉnh/Thành còn lại),\n")
        f.write(f"--         {len(sessions_rows)} measurement_sessions ẩn danh, 1.750 surveys, 20 moderation_logs\n")
        f.write("-- Mốc thời gian trượt: now() - interval '...' (luôn tươi mới khi chạy bất kỳ ngày nào)\n")
        f.write("-- ============================================================================\n\n")
        f.write("BEGIN;\n\n")

        # 1. measurement_sessions
        f.write(f"-- 1. Phiên đo ẩn danh mẫu phục vụ kiểm duyệt 3 quy tắc hành vi ({len(sessions_rows)} dòng)\n")
        s_sql = []
        for sr in sessions_rows:
            issued = f"(now() - interval '{sr['age_minutes'] + 2} minutes')"
            started = f"(now() - interval '{sr['age_minutes'] + 1} minutes')"
            lease = f"({started} + interval '90 seconds')"
            expires = f"({issued} + interval '10 minutes')"
            completed = f"(now() - interval '{sr['age_minutes']} minutes')"
            s_sql.append(
                f"    ({sql_str(sr['id'])}, {sql_str(sr['device_token_hash'])}, {sql_str(sr['ip_hash'])}, "
                f"1, 'v1', 'COMPLETED', {sql_str(sr['user_agent'])}, {sql_str(sr['device_type'])}, "
                f"{issued}, NULL, {started}, {lease}, {expires}, {completed})"
            )
        f.write(
            "INSERT INTO measurement_sessions (\n"
            "    id, device_token_hash, ip_hash, server_id, consent_version, status,\n"
            "    user_agent, device_type, issued_at, queued_at, started_at, lease_expires_at, expires_at, completed_at\n"
            ") VALUES\n"
            + ",\n".join(s_sql)
            + "\nON CONFLICT (id) DO NOTHING;\n\n"
        )

        # 2. measurements (5.000 rows in batches of 500)
        f.write("-- 2. Kết quả đo giả lập SIMULATED (5.000 dòng)\n")
        for idx in range(0, len(meas_rows), 500):
            chunk = meas_rows[idx : idx + 500]
            m_sql = []
            for r in chunk:
                ts = f"(now() - interval '{r['age_minutes']} minutes')"
                m_sql.append(
                    f"    ({r['id']}, {sql_str(r['session_id'])}, {sql_num(r['server_id'], 0)}, 'SIMULATED', "
                    f"{sql_str(r['isp'])}, {sql_str(r['isp_other_name'])}, "
                    f"{sql_str(r['connection_type'])}, {sql_str(r['fixed_line_type'])}, "
                    f"{sql_str(r['location_type'])}, {sql_str(r['h3_index'])}, {sql_str(r['province_code'])}, {sql_str(r['ward_code'])}, "
                    f"{sql_num(r['ping_ms'])}, {sql_str(r['ping_status'])}, "
                    f"{sql_num(r['jitter_ms'])}, {sql_str(r['jitter_status'])}, "
                    f"{sql_num(r['download_mbps'])}, {sql_str(r['download_status'])}, "
                    f"{sql_num(r['upload_mbps'])}, {sql_str(r['upload_status'])}, "
                    f"{sql_bool(r['is_complete_for_threshold'])}, {sql_str(r['validation_status'])}, {sql_str(r['flag_reason'])}, "
                    f"{ts}, {ts}, {ts})"
                )
            f.write(
                "INSERT INTO measurements (\n"
                "    id, session_id, server_id, source, isp, isp_other_name,\n"
                "    connection_type, fixed_line_type, location_type, h3_index, province_code, ward_code,\n"
                "    ping_ms, ping_status, jitter_ms, jitter_status,\n"
                "    download_mbps, download_status, upload_mbps, upload_status,\n"
                "    is_complete_for_threshold, validation_status, flag_reason,\n"
                "    measured_at, created_at, updated_at\n"
                ") VALUES\n"
                + ",\n".join(m_sql)
                + "\nON CONFLICT (id) DO NOTHING;\n\n"
            )

        f.write(
            "SELECT setval(pg_get_serial_sequence('measurements', 'id'), "
            "GREATEST((SELECT COALESCE(MAX(id), 1) FROM measurements), 1));\n\n"
        )

        # 3. surveys (1.750 rows)
        f.write("-- 3. Phiếu khảo sát trải nghiệm gắn 1-0..1 với kết quả đo (1.750 dòng)\n")
        for idx in range(0, len(surveys_rows), 500):
            chunk = surveys_rows[idx : idx + 500]
            sv_sql = []
            for sv in chunk:
                ts = f"(now() - interval '{sv['age_minutes']} minutes')"
                sv_sql.append(
                    f"    ({sv['id']}, {sv['measurement_id']}, {sql_str(sv['session_id'])}, {sv['satisfaction_rating']}, {ts})"
                )
            f.write(
                "INSERT INTO surveys (id, measurement_id, session_id, satisfaction_rating, submitted_at)\nVALUES\n"
                + ",\n".join(sv_sql)
                + "\nON CONFLICT (id) DO NOTHING;\n\n"
            )

        f.write(
            "SELECT setval(pg_get_serial_sequence('surveys', 'id'), "
            "GREATEST((SELECT COALESCE(MAX(id), 1) FROM surveys), 1));\n\n"
        )

        # 4. survey_affected_activities (N-N)
        f.write(f"-- 4. Bảng liên kết nhiều-nhiều survey_affected_activities ({len(survey_acts_rows)} dòng)\n")
        for idx in range(0, len(survey_acts_rows), 1000):
            chunk = survey_acts_rows[idx : idx + 1000]
            sa_sql = [
                f"    ({sid}, {aid}, (now() - interval '{amin} minutes'))"
                for (sid, aid, amin) in chunk
            ]
            f.write(
                "INSERT INTO survey_affected_activities (survey_id, activity_id, created_at)\nVALUES\n"
                + ",\n".join(sa_sql)
                + "\nON CONFLICT (survey_id, activity_id) DO NOTHING;\n\n"
            )

        # 5. moderation_logs (20 rows)
        f.write("-- 5. Nhật ký kiểm duyệt mẫu bất biến trên Web Admin (20 dòng)\n")
        ml_sql = [
            f"    ({ml['id']}, {ml['measurement_id']}, {ml['admin_id']}, "
            f"{sql_str(ml['previous_status'])}, {sql_str(ml['new_status'])}, "
            f"{sql_str(ml['reason'])}, (now() - interval '{ml['age_minutes']} minutes'))"
            for ml in mod_logs_rows
        ]
        f.write(
            "INSERT INTO moderation_logs (id, measurement_id, admin_id, previous_status, new_status, reason, created_at)\nVALUES\n"
            + ",\n".join(ml_sql)
            + "\nON CONFLICT (id) DO NOTHING;\n\n"
        )
        f.write(
            "SELECT setval(pg_get_serial_sequence('moderation_logs', 'id'), "
            "GREATEST((SELECT COALESCE(MAX(id), 1) FROM moderation_logs), 1));\n\n"
        )

        f.write("COMMIT;\n")

    # Thống kê kiểm chứng
    provs_unlocked_30d = {
        r["province_code"]
        for r in meas_rows
        if r["validation_status"] == "VALID"
        and r["is_complete_for_threshold"]
        and r["age_minutes"] <= 30 * 1440
        and r["province_code"] is not None
    }
    flag_dist = Counter(r["flag_reason"] for r in meas_rows if r["validation_status"] == "FLAGGED")

    return {
        "total_simulated": len(meas_rows),
        "hcm_rows": sum(1 for r in meas_rows if r["province_code"] == hcm_code) + sum(1 for s in loc_slots if s["region"] == "HCM" and s["loc_type"] == "NONE"),
        "sessions_count": len(sessions_rows),
        "surveys_count": len(surveys_rows),
        "survey_activities_links": len(survey_acts_rows),
        "moderation_logs_count": len(mod_logs_rows),
        "provinces_covered_30d": len(provs_unlocked_30d),
        "flagged_distinct_rules": len(flag_dist),
        "flagged_breakdown": dict(sorted(flag_dist.items())),
    }


def main() -> None:
    rng = random.Random(RANDOM_SEED)
    print(f"=== NET SURVEY (N2.3) SEED PIPELINE | SEED={RANDOM_SEED} ===")
    print(f"Cache dir: {DEFAULT_CACHE_DIR}")

    provinces_meta, wards_meta, _ = build_gis_seeds(DEFAULT_CACHE_DIR)
    ookla_tiles, max_public_id = build_public_ookla_seeds(DEFAULT_CACHE_DIR, wards_meta, rng)
    sim_stats = build_simulated_seeds(
        provinces_meta=provinces_meta,
        wards_meta=wards_meta,
        ookla_tiles=ookla_tiles,
        start_meas_id=max_public_id + 1,
        rng=rng,
    )

    manifest = {
        "random_seed": RANDOM_SEED,
        "spatial_grid": "uber-h3-res9",
        "gis_source": f"thanglequoc/vietnamese-provinces-database@{GIS_TAG}",
        "provinces_count": len(provinces_meta),
        "wards_count": len(wards_meta),
        "ookla_quarter": f"{OOKLA_YEAR}-Q{OOKLA_QUARTER}",
        "public_ookla_rows": len(ookla_tiles),
        "simulated_stats": sim_stats,
    }
    (ROOT_DIR / "seed_manifest.json").write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    print("\n=== HOÀN TẤT XUẤT TRỌN BỘ DỮ LIỆU SEED ===")
    print(json.dumps(manifest, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
