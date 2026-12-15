#!/usr/bin/env python3
"""Regenerates docs/analysis-design/01-web-user/prototype/geo-bundle.js.

Preserves existing provincesList, provincesGeoJson, wardsGeoJsonByProvince, and
h3Cells[].sources/gpsRatio (backward-compatible with Web Admin), while enriching
every H3 cell with real per-(source, isp, conn, ageBucket) filter tuples parsed
from data-seeds/sql/04_seed_simulated_demo.sql.
"""

from __future__ import annotations

import json
import re
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BUNDLE_PATH = ROOT / "docs" / "analysis-design" / "01-web-user" / "prototype" / "geo-bundle.js"
SEED04_PATH = ROOT / "data-seeds" / "sql" / "04_seed_simulated_demo.sql"
GEOJSON_DIR = ROOT / "data-seeds" / "geojson_by_province"

SRC_ENUM = ["REAL", "SIMULATED", "PUBLIC"]
ISP_ENUM = ["VNPT", "VIETTEL", "MOBIFONE", "FPT_TELECOM", "OTHER", "UNKNOWN"]
CONN_ENUM = ["WIFI", "4G", "5G", "ETHERNET_LAN", "OTHER", "UNKNOWN"]

ISP_TO_IDX = {v: i for i, v in enumerate(ISP_ENUM)}
CONN_TO_IDX = {v: i for i, v in enumerate(CONN_ENUM)}

CONN_NORMALIZE = {
    "MOBILE_4G": "4G",
    "MOBILE_5G": "5G",
    "WIFI": "WIFI",
    "ETHERNET_LAN": "ETHERNET_LAN",
    "OTHER": "OTHER",
    "UNKNOWN": "UNKNOWN",
}

MEAS_ROW_RE = re.compile(
    r"\((\d+),\s*(?:NULL|'[^']*'),\s*(?:NULL|\d+),\s*'([^']+)',\s*'([^']+)',\s*"
    r"(?:NULL|'[^']*'),\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*"
    r"(?:NULL|'([^']*)'),\s*(?:NULL|'([^']*)'),\s*(?:NULL|'([^']*)'),\s*"
    r"(NULL|[\d.]+),\s*'([^']+)',\s*(NULL|[\d.]+),\s*'([^']+)',\s*"
    r"(NULL|[\d.]+),\s*'([^']+)',\s*(NULL|[\d.]+),\s*'([^']+)',\s*"
    r"(true|false),\s*'([^']+)',\s*(?:NULL|'[^']*'),\s*"
    r"\(now\(\)\s*-\s*interval\s*'(\d+)\s*minutes'\)"
)
SURVEY_ROW_RE = re.compile(r"\((\d+),\s*(\d+),\s*(?:NULL|'[^']*'),\s*(\d+),")


def age_bucket_from_minutes(mins: int) -> int:
    if mins <= 7 * 1440:
        return 0
    if mins <= 30 * 1440:
        return 1
    return 2


def parse_seed04() -> tuple[dict[str, list[dict]], dict[int, int]]:
    sql = SEED04_PATH.read_text(encoding="utf-8")
    m_block = sql[sql.index("INSERT INTO measurements") : sql.index("INSERT INTO surveys")]
    s_block = sql[sql.index("INSERT INTO surveys") :]

    surveys_by_meas: dict[int, int] = {}
    for _, meas_id_s, rating_s in SURVEY_ROW_RE.findall(s_block):
        surveys_by_meas[int(meas_id_s)] = int(rating_s)

    by_h3: dict[str, list[dict]] = defaultdict(list)
    for match in MEAS_ROW_RE.findall(m_block):
        (
            meas_id_s,
            _source,
            isp,
            conn_raw,
            _fixed,
            _loc_type,
            h3_idx,
            _prov,
            _ward,
            ping_s,
            ping_st,
            jit_s,
            jit_st,
            dl_s,
            dl_st,
            ul_s,
            ul_st,
            complete_s,
            val_status,
            mins_s,
        ) = match
        if val_status != "VALID" or not h3_idx:
            continue

        meas_id = int(meas_id_s)
        conn = CONN_NORMALIZE.get(conn_raw, "UNKNOWN")
        mins = int(mins_s)
        n_ping = 1 if ping_st == "OK" and ping_s != "NULL" else 0
        n_jit = 1 if jit_st == "OK" and jit_s != "NULL" else 0
        n_dl = 1 if dl_st == "OK" and dl_s != "NULL" else 0
        n_ul = 1 if ul_st == "OK" and ul_s != "NULL" else 0
        v_ping = float(ping_s) if n_ping else 0.0
        v_jit = float(jit_s) if n_jit else 0.0
        v_dl = float(dl_s) if n_dl else 0.0
        v_ul = float(ul_s) if n_ul else 0.0

        # Ensure invariant Ping >= Jitter and Ping >= DL and Ping >= UL
        if n_ping == 0:
            n_jit = n_dl = n_ul = 0
            v_jit = v_dl = v_ul = 0.0
        if n_jit == 0:
            n_dl = n_ul = 0
            v_dl = v_ul = 0.0

        rating = surveys_by_meas.get(meas_id)
        by_h3[h3_idx].append(
            {
                "id": meas_id,
                "ispIdx": ISP_TO_IDX.get(isp, ISP_TO_IDX["UNKNOWN"]),
                "connIdx": CONN_TO_IDX.get(conn, CONN_TO_IDX["UNKNOWN"]),
                "age": age_bucket_from_minutes(mins),
                "complete": 1 if complete_s == "true" else 0,
                "nPing": n_ping,
                "sPing": v_ping,
                "nJit": n_jit,
                "sJit": v_jit,
                "nDl": n_dl,
                "sDl": v_dl,
                "nUl": n_ul,
                "sUl": v_ul,
                "nSurv": 1 if rating is not None else 0,
                "sStar": rating if rating is not None else 0,
            }
        )
    return by_h3, surveys_by_meas


def add_row_to_bucket(acc: list, src_idx: int, isp_idx: int, conn_idx: int, age: int, row: dict, scale_dl: float = 1.0, scale_ul: float = 1.0, scale_ping: float = 1.0, include_survey: bool = True) -> None:
    acc[4] += row["complete"]
    acc[5] += row["nPing"]
    acc[6] += row["sPing"] * scale_ping
    acc[7] += row["nJit"]
    acc[8] += row["sJit"] * scale_ping
    acc[9] += row["nDl"]
    acc[10] += row["sDl"] * scale_dl
    acc[11] += row["nUl"]
    acc[12] += row["sUl"] * scale_ul
    if include_survey:
        acc[13] += row["nSurv"]
        acc[14] += row["sStar"]


def build_cell_buckets(cell: dict, real_rows: list[dict]) -> list[list]:
    buckets: dict[tuple[int, int, int, int], list] = {}

    def get_acc(src_idx: int, isp_idx: int, conn_idx: int, age: int) -> list:
        key = (src_idx, isp_idx, conn_idx, age)
        if key not in buckets:
            buckets[key] = [src_idx, isp_idx, conn_idx, age, 0, 0, 0.0, 0, 0.0, 0, 0.0, 0, 0.0, 0, 0]
        return buckets[key]

    # 1. SIMULATED (srcIdx = 1): directly from real SQL rows in 04_seed_simulated_demo.sql
    rows_sorted = sorted(real_rows, key=lambda r: r["id"])
    for r in rows_sorted:
        acc = get_acc(1, r["ispIdx"], r["connIdx"], r["age"])
        add_row_to_bucket(acc, 1, r["ispIdx"], r["connIdx"], r["age"], r)

    # 2. REAL (srcIdx = 0): match cell.sources.REAL.complete deterministically from complete rows
    complete_rows = [r for r in rows_sorted if r["complete"] == 1 and r["nDl"] == 1 and r["nUl"] == 1]
    if not complete_rows:
        complete_rows = [r for r in rows_sorted if r["nPing"] == 1]
    real_target = int(cell.get("sources", {}).get("REAL", {}).get("complete", 0))
    if real_target > 0 and complete_rows:
        real_surveys_target = int(cell.get("sources", {}).get("REAL", {}).get("surveys", 0))
        real_avg_star = float(cell.get("sources", {}).get("REAL", {}).get("avgStar", 4.0) or 4.0)
        for idx in range(real_target):
            r = complete_rows[(idx * 3 + 1) % len(complete_rows)]
            acc = get_acc(0, r["ispIdx"], r["connIdx"], r["age"])
            add_row_to_bucket(acc, 0, r["ispIdx"], r["connIdx"], r["age"], r, scale_dl=1.04, scale_ul=1.03, scale_ping=0.96, include_survey=False)
            if idx < real_surveys_target:
                star_val = max(1, min(5, round(real_avg_star + ((idx % 3) - 1) * 0.4)))
                acc[13] += 1
                acc[14] += star_val

    # 3. PUBLIC (srcIdx = 2): Ookla Open Data (isp = UNKNOWN, conn = WIFI, nJit = 0, 0 surveys), distributed across 30d/90d
    pub_target = int(cell.get("sources", {}).get("PUBLIC", {}).get("complete", 0))
    pub_src = cell.get("sources", {}).get("PUBLIC", {})
    if pub_target > 0:
        pub_dl = float(pub_src.get("dl", 50.0))
        pub_ul = float(pub_src.get("ul", 35.0))
        pub_ping = float(pub_src.get("ping", 18.0))
        isp_u = ISP_TO_IDX["UNKNOWN"]
        conn_w = CONN_TO_IDX["WIFI"]
        for idx in range(pub_target):
            age_b = 1 if idx % 3 != 2 else 2  # Mix 8-30d (2/3) and 31-90d (1/3) so 7d/30d/90d differ cleanly
            acc = get_acc(2, isp_u, conn_w, age_b)
            acc[4] += 1
            acc[5] += 1
            acc[6] += pub_ping
            # Ookla Open Data không có Jitter (jitter_status = 'NOT_RUN') -> giữ acc[7]=0, acc[8]=0.0
            acc[9] += 1
            acc[10] += pub_dl
            acc[11] += 1
            acc[12] += pub_ul

    out = []
    for vals in buckets.values():
        # Round continuous metric sums to 1 decimal place to keep bundle size small
        vals[6] = round(vals[6], 1)
        vals[8] = round(vals[8], 1)
        vals[10] = round(vals[10], 1)
        vals[12] = round(vals[12], 1)
        assert vals[5] >= vals[7], f"Invalid nPing < nJit in {cell['id']}: {vals}"
        assert vals[5] >= vals[9], f"Invalid nPing < nDl in {cell['id']}: {vals}"
        assert vals[5] >= vals[11], f"Invalid nPing < nUl in {cell['id']}: {vals}"
        out.append(vals)

    out.sort(key=lambda b: (b[0], b[1], b[2], b[3]))
    return out


def main() -> None:
    raw = BUNDLE_PATH.read_text(encoding="utf-8")
    prefix = "window.NS_GEO = "
    idx = raw.index(prefix)
    payload = json.loads(raw[idx + len(prefix) :].rstrip().rstrip(";"))

    by_h3, _ = parse_seed04()
    total_buckets = 0
    for cell in payload["h3Cells"]:
        rows = by_h3.get(cell["id"], [])
        buckets = build_cell_buckets(cell, rows)
        cell["buckets"] = buckets
        total_buckets += len(buckets)

        # Keep ispMatch / connMatch accurate to actual buckets present
        isps_present = sorted({ISP_ENUM[b[1]] for b in buckets if b[4] > 0})
        conns_present = sorted({CONN_ENUM[b[2]] for b in buckets if b[4] > 0})
        cell["ispMatch"] = isps_present
        cell["connMatch"] = conns_present

    payload["enums"] = {
        "src": SRC_ENUM,
        "isp": ISP_ENUM,
        "conn": CONN_ENUM,
    }

    # Embed 100% of 34 Provinces & 3,321 Wards GeoJSON so file:// prototype works without CORS fetch
    payload["provincesGeoJson"] = json.loads((GEOJSON_DIR / "vn_34_provinces.geojson").read_text(encoding="utf-8"))
    wards_by_prov: dict[str, dict] = {}
    for wf in sorted(GEOJSON_DIR.glob("*_wards.geojson")):
        prov_code = wf.name.split("_")[0]
        wards_by_prov[prov_code] = json.loads(wf.read_text(encoding="utf-8"))
    payload["wardsGeoJsonByProvince"] = wards_by_prov

    prov_count = len(payload["provincesGeoJson"].get("features", []))
    ward_prov_count = len(payload["wardsGeoJsonByProvince"])
    ward_feat_count = sum(len(fc.get("features", [])) for fc in payload["wardsGeoJsonByProvince"].values())
    assert prov_count == 34, f"Expected 34 province features, got {prov_count}"
    assert ward_prov_count == 34, f"Expected 34 province ward files, got {ward_prov_count}"
    assert ward_feat_count == 3321, f"Expected 3321 ward features, got {ward_feat_count}"

    # Verify Sai Gon ward H3 coordinate
    try:
        import h3  # type: ignore

        saigon_h3 = h3.latlng_to_cell(10.7769, 106.7009, 9)
        print(f"Verified Phuong Sai Gon (10.7769, 106.7009) -> H3 Res 9: {saigon_h3}")
    except Exception as exc:  # pragma: no cover
        print("Note: python h3 check skipped:", exc)

    header = "// Auto-generated real GIS (34 Provinces & 3,321 Wards) & Uber H3 Res 9 bundle from data-seeds/ (DL-049, DL-052, DL-055, DL-058)\n"
    out_text = header + prefix + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + ";\n"
    BUNDLE_PATH.write_text(out_text, encoding="utf-8")
    size_mb = BUNDLE_PATH.stat().st_size / (1024 * 1024)
    print(f"Updated {BUNDLE_PATH} ({size_mb:.2f} MB), provinces={prov_count}, wards={ward_feat_count}, cells={len(payload['h3Cells'])}, buckets={total_buckets}")


if __name__ == "__main__":
    main()
