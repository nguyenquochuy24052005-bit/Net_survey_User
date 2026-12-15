/* ==========================================================
   NET SURVEY — INTERACTIVE PROTOTYPE LOGIC (GIAI ĐOẠN 1)
   Tuân thủ đầy đủ NET_SURVEY_MASTER_CONTEXT.md & DECISION_LOG.md
   (Mockup thiết kế — không phải code sản phẩm)
   ========================================================== */

const STORAGE_KEYS = {
  CONSENT: 'ns_proto_consent_v1',
  LAST_CONN: 'ns_proto_last_conn_x5',
  HISTORY: 'ns_proto_history_x6',
  ACTIVE_SESSION: 'ns_proto_active_session_v1',
  LIVE_BUCKETS: 'ns_proto_live_buckets_v1',
};

const MAX_HISTORY_ITEMS = 200; // Quy tắc X6
const BANDWIDTH_CAP_MBPS = 100;
const CAPPED_RATIO = 0.95; // >= 95 Mbps

// 7 Hoạt động khảo sát chính thức (DL-036 CONFIRMED) kèm mô tả ngắn dễ hiểu
const DISPLAY_LABELS = {
  isp: { VNPT: 'VNPT', VIETTEL: 'Viettel', MOBIFONE: 'MobiFone', FPT_TELECOM: 'FPT Telecom', OTHER: 'Khác', UNKNOWN: 'Không rõ' },
  conn: { WIFI: 'Wi-Fi', '4G': '4G', '5G': '5G', ETHERNET_LAN: 'Cắm dây LAN', OTHER: 'Khác', UNKNOWN: 'Không rõ' },
  fixed: { FTTH: 'Cáp quang (FTTH)', OTHER_FIXED: 'Loại khác', UNKNOWN: 'Không rõ', NOT_APPLICABLE: 'Không áp dụng' },
};

function fmtIsp(conn) {
  return conn.isp === 'OTHER' ? `Khác (${conn.ispOther})` : (DISPLAY_LABELS.isp[conn.isp] || conn.isp);
}
function fmtConn(val) { return DISPLAY_LABELS.conn[val] || val; }
function fmtFixed(val) { return DISPLAY_LABELS.fixed[val] || val; }

const SURVEY_ACTIVITIES = [
  { code: 'WEB_BROWSING', label: 'Truy cập web và ứng dụng', hint: 'Đọc báo, lướt mạng xã hội, mở app' },
  { code: 'VIDEO_STREAMING', label: 'Xem video trực tuyến', hint: 'YouTube, phim, livestream bị xoay/giật' },
  { code: 'VIDEO_CALL_MEETING', label: 'Họp / Học & gọi video trực tuyến', hint: 'Zoom, Meet, Teams, gọi video Zalo' },
  { code: 'ONLINE_GAMING', label: 'Chơi game trực tuyến', hint: 'Độ trễ Ping cao, giật lag, mất kết nối' },
  { code: 'FILE_UPLOAD', label: 'Tải lên / Gửi tệp tin', hint: 'Gửi ảnh/tệp, Google Drive, đăng video' },
  { code: 'OTHER', label: 'Hoạt động khác', hint: 'VPN, ngân hàng, làm việc từ xa...' },
  { code: 'NO_ISSUE', label: 'Không gặp vấn đề', hint: 'Mạng vẫn dùng bình thường (không chọn kèm mục khác)', exclusive: true },
];

// Danh mục 34 Tỉnh/Thành mới & Dữ liệu thật từ data-seeds/ (geo-bundle.js — DL-049, DL-052, DL-055)
const GEO_DATA = window.NS_GEO || { provincesList: [], provincesGeoJson: { type: 'FeatureCollection', features: [] }, wardsGeoJsonByProvince: {}, h3Cells: [], enums: null };
const PROVINCES_SAMPLE = GEO_DATA.provincesList.length ? GEO_DATA.provincesList : [
  { code: '79', name: 'Thành phố Hồ Chí Minh', wards: [{ code: '26740', name: 'Phường Sài Gòn' }] },
];

// 192 ô lục giác Uber H3 Res 9 thật từ data-seeds/04_seed_simulated_demo.sql (phủ 34/34 Tỉnh/Thành)
const MAP_H3_CELLS = GEO_DATA.h3Cells || [];
const GEO_ENUMS = GEO_DATA.enums || {
  src: ['REAL', 'SIMULATED', 'PUBLIC'],
  isp: ['VNPT', 'VIETTEL', 'MOBIFONE', 'FPT_TELECOM', 'OTHER', 'UNKNOWN'],
  conn: ['WIFI', '4G', '5G', 'ETHERNET_LAN', 'OTHER', 'UNKNOWN'],
};

const DEFAULT_GPS_CENTER = {
  lat: 10.775834,
  lng: 106.702713,
  provinceCode: '79',
  provinceName: 'Thành phố Hồ Chí Minh',
  wardCode: '26740',
  wardName: 'Phường Sài Gòn',
};

function stripViTones(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

// Point-in-Polygon thuần JS cho GeoJSON Polygon / MultiPolygon
function pointInRing(lng, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersect = ((yi > lat) !== (yj > lat)) && (lng < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-12) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInPolygonCoords(lng, lat, polyCoords) {
  if (!polyCoords || !polyCoords.length || !pointInRing(lng, lat, polyCoords[0])) return false;
  for (let h = 1; h < polyCoords.length; h++) {
    if (pointInRing(lng, lat, polyCoords[h])) return false;
  }
  return true;
}

function getFeatureBBox(feature) {
  if (feature.__bbox) return feature.__bbox;
  let minLng = Infinity, minLat = Infinity, maxLng = -Infinity, maxLat = -Infinity;
  const g = feature.geometry;
  const polys = g.type === 'Polygon' ? [g.coordinates] : (g.type === 'MultiPolygon' ? g.coordinates : []);
  polys.forEach((poly) => {
    poly.forEach((ring) => {
      ring.forEach(([lng, lat]) => {
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
      });
    });
  });
  feature.__bbox = [minLng, minLat, maxLng, maxLat];
  return feature.__bbox;
}

function isPointInGeoJsonFeature(lat, lng, feature) {
  if (!feature || !feature.geometry) return false;
  const [minLng, minLat, maxLng, maxLat] = getFeatureBBox(feature);
  if (lng < minLng || lng > maxLng || lat < minLat || lat > maxLat) return false;
  const g = feature.geometry;
  if (g.type === 'Polygon') return pointInPolygonCoords(lng, lat, g.coordinates);
  if (g.type === 'MultiPolygon') return g.coordinates.some((poly) => pointInPolygonCoords(lng, lat, poly));
  return false;
}

function getGeoJsonFeatureCenter(feature) {
  try {
    const b = L.geoJSON(feature).getBounds();
    if (b.isValid()) return b.getCenter();
  } catch (_) {}
  return null;
}

async function resolveAdminUnitFromLatLng(lat, lng) {
  const provFeats = (GEO_DATA.provincesGeoJson && GEO_DATA.provincesGeoJson.features) || [];
  let matchedProv = provFeats.find((f) => isPointInGeoJsonFeature(lat, lng, f)) || null;
  if (!matchedProv && provFeats.length) {
    let bestDist = Infinity;
    provFeats.forEach((f) => {
      const c = getGeoJsonFeatureCenter(f);
      if (!c) return;
      const d = Math.hypot(c.lat - lat, c.lng - lng);
      if (d < bestDist) { bestDist = d; matchedProv = f; }
    });
  }
  if (!matchedProv) return { ...DEFAULT_GPS_CENTER };

  const provCode = matchedProv.properties.code;
  const provName = matchedProv.properties.fullName || matchedProv.properties.name;
  const wardsFc = await ensureProvinceWardsGeoJson(provCode);
  let matchedWard = wardsFc && wardsFc.features
    ? wardsFc.features.find((wf) => isPointInGeoJsonFeature(lat, lng, wf))
    : null;
  if (!matchedWard && wardsFc && wardsFc.features && wardsFc.features.length) {
    let bestWDist = Infinity;
    wardsFc.features.forEach((wf) => {
      const c = getGeoJsonFeatureCenter(wf);
      if (!c) return;
      const d = Math.hypot(c.lat - lat, c.lng - lng);
      if (d < bestWDist) { bestWDist = d; matchedWard = wf; }
    });
  }
  return {
    lat,
    lng,
    provinceCode: provCode,
    provinceName: provName,
    wardCode: matchedWard ? matchedWard.properties.code : '',
    wardName: matchedWard ? (matchedWard.properties.fullName || matchedWard.properties.name) : '',
  };
}

// Sàng lọc trên từng ô Res 9 TRƯỚC để chống tấn công trừ ngược khi gom cụm (DL-026, DL-048)
function computeSingleCellScreenedTotals(item, maxAgeBucket, ispFilterIdx, connFilterIdx) {
  const bySrc = [
    { complete: 0, nPing: 0, sPing: 0, nJit: 0, sJit: 0, nDl: 0, sDl: 0, nUl: 0, sUl: 0, nSurv: 0, sStar: 0 },
    { complete: 0, nPing: 0, sPing: 0, nJit: 0, sJit: 0, nDl: 0, sDl: 0, nUl: 0, sUl: 0, nSurv: 0, sStar: 0 },
    { complete: 0, nPing: 0, sPing: 0, nJit: 0, sJit: 0, nDl: 0, sDl: 0, nUl: 0, sUl: 0, nSurv: 0, sStar: 0 },
  ];

  (item.buckets || []).forEach((b) => {
    const [srcIdx, ispIdx, connIdx, ageBucket, comp, np, sp, nj, sj, nd, sd, nu, su, ns, ss] = b;
    if (ageBucket > maxAgeBucket) return;
    // Khi lọc 1 nhà mạng cụ thể (kể cả Khác/Không rõ), bỏ qua PUBLIC (Ookla không có nhà mạng) để tránh lệch số liệu
    if (ispFilterIdx !== -1 && (srcIdx === 2 || ispIdx !== ispFilterIdx)) return;
    if (connFilterIdx !== -1 && connIdx !== connFilterIdx) return;
    const acc = bySrc[srcIdx];
    if (!acc) return;
    acc.complete += comp;
    acc.nPing += np;
    acc.sPing += sp;
    acc.nJit += nj;
    acc.sJit += sj;
    acc.nDl += nd;
    acc.sDl += sd;
    acc.nUl += nu;
    acc.sUl += su;
    acc.nSurv += ns;
    acc.sStar += ss;
  });

  // Kiểm tra điều kiện REAL >= 5 ngay tại ô gốc Res 9 trước khi cho phép góp vào cụm lớn hơn
  const activeIndices = [1, 2];
  if (bySrc[0].complete >= 5) activeIndices.unshift(0);

  const out = { complete: 0, nPing: 0, sPing: 0, nJit: 0, sJit: 0, nDl: 0, sDl: 0, nUl: 0, sUl: 0, nSurv: 0, sStar: 0 };
  activeIndices.forEach((idx) => {
    const a = bySrc[idx];
    out.complete += a.complete;
    out.nPing += a.nPing;
    out.sPing += a.sPing;
    out.nJit += a.nJit;
    out.sJit += a.sJit;
    out.nDl += a.nDl;
    out.sDl += a.sDl;
    out.nUl += a.nUl;
    out.sUl += a.sUl;
    out.nSurv += a.nSurv;
    out.sStar += a.sStar;
  });
  return out;
}

// Tính thống kê tổng hợp từ danh sách các ô đã sàng lọc cấp Res 9 (DL-026, DL-048)
function aggregateCellBuckets(cellsList, timeDays, ispFilter, connFilter) {
  const maxAgeBucket = timeDays <= 7 ? 0 : (timeDays <= 30 ? 1 : 2);
  const ispFilterIdx = ispFilter && ispFilter !== 'ALL' ? GEO_ENUMS.isp.indexOf(ispFilter) : -1;
  const connFilterIdx = connFilter && connFilter !== 'ALL' ? GEO_ENUMS.conn.indexOf(connFilter) : -1;

  let totalComplete = 0, nPing = 0, sPing = 0, nJitter = 0, sJitter = 0, nDownload = 0, sDl = 0, nUpload = 0, sUl = 0, surveys = 0, sStar = 0;
  cellsList.forEach((item) => {
    const a = computeSingleCellScreenedTotals(item, maxAgeBucket, ispFilterIdx, connFilterIdx);
    totalComplete += a.complete;
    nPing += a.nPing;
    sPing += a.sPing;
    nJitter += a.nJit;
    sJitter += a.sJit;
    nDownload += a.nDl;
    sDl += a.sDl;
    nUpload += a.nUl;
    sUl += a.sUl;
    surveys += a.nSurv;
    sStar += a.sStar;
  });

  if (totalComplete < 5 || nPing === 0) return null;

  // Đảm bảo đồng nhất dữ liệu: số mẫu Ping >= Jitter và Ping >= Download, Upload
  const avgPing = +(sPing / nPing).toFixed(1);
  const avgJitter = nJitter > 0 ? +(sJitter / nJitter).toFixed(1) : null;
  const avgDl = nDownload > 0 ? +(sDl / nDownload).toFixed(1) : 0;
  const avgUl = nUpload > 0 ? +(sUl / nUpload).toFixed(1) : 0;

  return {
    totalComplete,
    nPing,
    nJitter,
    nDownload,
    nUpload,
    download: avgDl,
    upload: avgUl,
    ping: avgPing,
    jitter: avgJitter,
    surveys,
    avgStar: surveys > 0 ? +(sStar / surveys).toFixed(1) : 0,
  };
}

// Tổng hợp Lớp Phường/Xã trực tiếp từ cùng 1 tập dữ liệu MAP_H3_CELLS (100% thống nhất theo DL-055)
function buildWardAggregatesFromCells(rawMatchingCells, timeDays, ispFilter, connFilter) {
  const wardMap = new Map();
  rawMatchingCells.forEach((item) => {
    if (!wardMap.has(item.wardCode)) {
      wardMap.set(item.wardCode, {
        id: item.wardCode,
        provinceCode: item.provinceCode,
        provinceName: item.provinceName,
        wardCode: item.wardCode,
        wardName: `${item.wardName}, ${item.provinceName}`,
        shortWardName: item.wardName,
        cells: [],
      });
    }
    wardMap.get(item.wardCode).cells.push(item);
  });

  const res = [];
  wardMap.forEach((entry) => {
    const stats = aggregateCellBuckets(entry.cells, timeDays, ispFilter, connFilter);
    if (!stats) return;
    res.push({
      item: {
        id: entry.id,
        provinceCode: entry.provinceCode,
        provinceName: entry.provinceName,
        wardCode: entry.wardCode,
        wardName: entry.wardName,
        shortWardName: entry.shortWardName,
      },
      stats,
    });
  });
  return res;
}

// Helper tạo các đối tượng Leaflet + ArcGIS World_Street_Map (chính) & OpenStreetMap (dự phòng) + Khung Việt Nam (DL-049)
const ARCGIS_TILE_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}';
const OSM_FALLBACK_TILE_URL = 'https://tile.openstreetmap.de/{z}/{x}/{y}.png';

function getVietnamMaxBounds() {
  return L.latLngBounds([3.0, 98.0], [27.0, 122.0]); // Khung bao trọn 34 Tỉnh/TP + QĐ. Hoàng Sa + QĐ. Trường Sa
}

function addBaseTileLayerWithFallback(leafletMap) {
  const arcgisLayer = L.tileLayer(ARCGIS_TILE_URL, {
    maxZoom: 18,
    maxNativeZoom: 18,
    attribution: '&copy; Esri &middot; OpenStreetMap contributors',
  }).addTo(leafletMap);

  let consecutiveErrors = 0;
  let switched = false;

  arcgisLayer.on('tileload', () => { consecutiveErrors = 0; });
  arcgisLayer.on('tileerror', () => {
    if (switched) return;
    consecutiveErrors++;
    if (consecutiveErrors >= 4) {
      switched = true;
      if (leafletMap.hasLayer(arcgisLayer)) leafletMap.removeLayer(arcgisLayer);
      L.tileLayer(OSM_FALLBACK_TILE_URL, {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors',
      }).addTo(leafletMap);
    }
  });
  return arcgisLayer;
}

// Phủ lớp làm mờ nhẹ ngoài lãnh thổ Việt Nam (34 Tỉnh/TP & Hoàng Sa - Trường Sa) để nổi bật bản đồ chữ S
let cachedVnHoles = null;
function addVietnamHighlightMask(leafletMap, { drawStroke = true } = {}) {
  if (!leafletMap || !GEO_DATA.provincesGeoJson || !GEO_DATA.provincesGeoJson.features) return null;
  if (!cachedVnHoles) {
    cachedVnHoles = [];
    GEO_DATA.provincesGeoJson.features.forEach((f) => {
      const g = f.geometry;
      if (!g) return;
      const polys = g.type === 'Polygon' ? [g.coordinates] : (g.type === 'MultiPolygon' ? g.coordinates : []);
      polys.forEach((poly) => {
        if (poly[0] && poly[0].length >= 3) {
          cachedVnHoles.push(poly[0].map(([lng, lat]) => [lat, lng]));
        }
      });
    });
  }
  if (!cachedVnHoles.length) return null;
  const worldRing = [[85, -180], [85, 180], [-85, 180], [-85, -180]];
  const maskPoly = L.polygon([worldRing, ...cachedVnHoles], {
    interactive: false,
    stroke: drawStroke,
    color: '#6da4aa',
    weight: 1.0,
    opacity: 0.55,
    fillColor: '#F4F9F9',
    fillOpacity: 0.46,
    fillRule: 'evenodd',
  });
  // Tự động ẩn lớp mờ ngoài lãnh thổ khi phóng cận đường phố (zoom >= 11) để tránh lệch mép bờ biển
  const syncMask = () => {
    if (leafletMap.getZoom() >= 11) {
      if (leafletMap.hasLayer(maskPoly)) leafletMap.removeLayer(maskPoly);
    } else if (!leafletMap.hasLayer(maskPoly)) {
      maskPoly.addTo(leafletMap);
      if (maskPoly.bringToBack) maskPoly.bringToBack();
    }
  };
  leafletMap.on('zoomend', syncMask);
  syncMask();
  return maskPoly;
}

function getNationalViewConfig() {
  if (typeof window !== 'undefined' && window.innerWidth <= 767) {
    return { center: [15.3, 108.8], zoom: 4.5 };
  }
  return { center: [15.2, 108.5], zoom: 5.5 };
}

let userLeafletMap = null;
let userProvinceOutlineLayer = null;
let userDataLayer = null;
let userBoundaryLayer = null;
let userHighlightLayer = null;
let userSovereigntyLayer = null;
let lastRenderedUserH3Res = 4;
let lastRenderedDataWardCodes = new Set();
let userViewportBoundaryTimer = null;
const AUTO_WARD_BOUNDARY_MIN_ZOOM = 9.5;
let lastClusterCoordsMap = new Map();
let mapFocusRequestSeq = 0;
let pickerLeafletMap = null;
let pickerBaseLayer = null;
let pickerHexLayer = null;
let pickerPreviewHexLayer = null;
let pickerSelectedHexLayer = null;
let pickerPendingBoundaryChoice = null;
let pickerSovereigntyLayer = null;
let pickerActiveWardFeature = null;
let pickerCachedSmallCells = null;
let pickerStep = 1; // 1 = Toàn quốc (34 Tỉnh), 2 = Phường/Xã của 1 Tỉnh (dự phòng), 3 = Chạm ô ~175m
let pickerCurrentProvCode = '';
let pickerRequestSeq = 0;
let pickerAllWardsCache = null;
let pickerDropdownResults = [];
let pickerDropdownActiveIdx = -1;
let pickerSelectedDisplayText = '';

function createSovereigntyLayer(leafletMap) {
  const grp = L.layerGroup();
  const isMob = typeof window !== 'undefined' && window.innerWidth <= 767;
  const labels = [
    {
      latlng: isMob ? [16.5, 111.5] : [16.5, 111.8],
      text: 'QĐ. Hoàng Sa (<span class="sov-desktop-detail">TP. Đà Nẵng — </span>Việt Nam)',
      anchor: isMob ? [20, 10] : [0, 10],
    },
    {
      latlng: isMob ? [10.8, 112.4] : [11.2, 113.2],
      text: 'QĐ. Trường Sa (<span class="sov-desktop-detail">Khánh Hòa — </span>Việt Nam)',
      anchor: isMob ? [45, 10] : [95, 10],
    },
  ];
  labels.forEach((lb) => {
    L.marker(lb.latlng, {
      interactive: false,
      icon: L.divIcon({
        className: '',
        html: `<div class="sovereignty-badge">🇻🇳 ${lb.text}</div>`,
        iconSize: null,
        iconAnchor: lb.anchor,
      }),
    }).addTo(grp);
  });
  const syncVis = () => {
    if (leafletMap.getZoom() <= 8) {
      if (!leafletMap.hasLayer(grp)) grp.addTo(leafletMap);
    } else if (leafletMap.hasLayer(grp)) {
      leafletMap.removeLayer(grp);
    }
  };
  leafletMap.on('zoomend', syncVis);
  syncVis();
  return grp;
}

// Tính toàn bộ các ô Uber H3 Res 9 nằm bên trong đa giác GeoJSON của 1 Phường/Xã (DL-055)
function getWardH3Cells(wardFeature) {
  if (!wardFeature || !wardFeature.geometry || typeof h3 === 'undefined') return [];
  const geom = wardFeature.geometry;
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : (geom.type === 'MultiPolygon' ? geom.coordinates : []);
  const cellSet = new Set();
  polys.forEach((polyCoords) => {
    try {
      h3.polygonToCells(polyCoords, 9, true).forEach((c) => cellSet.add(c));
    } catch (_) {}
  });
  // Fallback nếu đa giác quá hẹp không chứa tâm ô Res 9 nào
  if (cellSet.size === 0) {
    try {
      const b = L.geoJSON(wardFeature).getBounds();
      if (b.isValid()) {
        const ctr = b.getCenter();
        h3.gridDisk(h3.latLngToCell(ctr.lat, ctr.lng, 9), 1).forEach((c) => cellSet.add(c));
      }
    } catch (_) {}
  }
  return Array.from(cellSet);
}

const loadedFullProvinceWards = new Set(
  PROVINCES_SAMPLE
    .filter((p) => {
      const fc = GEO_DATA.wardsGeoJsonByProvince && GEO_DATA.wardsGeoJsonByProvince[p.code];
      return fc && Array.isArray(fc.features) && Array.isArray(p.wards) && p.wards.length > 0 && fc.features.length >= p.wards.length;
    })
    .map((p) => p.code)
);

async function ensureProvinceWardsGeoJson(provCode) {
  if (!provCode || provCode === 'ALL') return null;
  if (loadedFullProvinceWards.has(provCode) && GEO_DATA.wardsGeoJsonByProvince[provCode]) {
    return GEO_DATA.wardsGeoJsonByProvince[provCode];
  }
  try {
    const resp = await fetch(`../../../../data-seeds/geojson_by_province/${provCode}_wards.geojson`);
    if (resp.ok) {
      const fc = await resp.json();
      GEO_DATA.wardsGeoJsonByProvince[provCode] = fc;
      loadedFullProvinceWards.add(provCode);
      return fc;
    }
  } catch (_) {}
  return GEO_DATA.wardsGeoJsonByProvince[provCode] || null;
}

function getWardFeatureByCode(provCode, wardCode) {
  const fc = GEO_DATA.wardsGeoJsonByProvince[provCode];
  if (!fc || !fc.features) return null;
  return fc.features.find((f) => f.properties && f.properties.code === wardCode) || null;
}

function getProvinceFeatureByCode(provCode) {
  const fc = GEO_DATA.provincesGeoJson;
  if (!fc || !fc.features) return null;
  return fc.features.find((f) => f.properties && f.properties.code === provCode) || null;
}

// Global App State
const state = {
  consented: false,
  offline: false,
  currentScreen: 'measure',
  measureUiState: 'SETUP', // SETUP | QUEUED | RUNNING | INTERRUPTED | RESULT
  locationMode: 'GPS',
  gpsH3Index: null,
  gpsLocation: null,
  manualH3Index: null,
  manualLocation: null,
  selectedWardInPicker: null,
  selectedHexInPicker: null,

  // Active Session
  activeSession: null,
  measureTimer: null,
  expiryInterval: null,
  queueInterval: null,
  rateLimitInterval: null,
  rateLimitRemaining: 0,

  // Survey draft
  selectedStar: 0,
  selectedActivities: new Set(),

  // Map state
  mapLayer: 'H3',
  mapMetric: 'download',
  mapZoom: 1,
  mapPanX: 0,
  mapPanY: 0,
  isPanning: false,
  panMoved: false,
  selectedMapFeatureId: null,

  // History
  history: [],
  expandedHistoryId: null,
};

// ========== INITIALIZATION ==========
document.addEventListener('DOMContentLoaded', () => {
  initQaVisibility();
  initProvinces();
  initSurveyActivityChips();
  loadConsentState();
  loadRememberedConnection();
  loadHistory();
  loadPersistedLiveBuckets();
  restoreActiveSessionIfValid();
  renderHistory();
  validateSetupForm();

  if (!state.consented) {
    openModal('modal-consent');
  }

  const repositionMapDd = () => {
    const dd = document.getElementById('filter-ward-dropdown');
    if (dd && !dd.classList.contains('hidden')) positionMapWardDropdown();
  };
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', repositionMapDd);
  }
  const mapSidebar = document.getElementById('map-sidebar');
  if (mapSidebar) {
    mapSidebar.addEventListener('scroll', repositionMapDd, { passive: true });
  }
});

function initProvinces() {
  const mapProv = document.getElementById('filter-province');
  PROVINCES_SAMPLE.forEach((p) => {
    const opt2 = document.createElement('option');
    opt2.value = p.code;
    opt2.textContent = p.name;
    mapProv.appendChild(opt2);
  });
  // Mặc định khi mở Bản đồ là Toàn cảnh Việt Nam (ALL)
  mapProv.value = 'ALL';
  populateMapWards();
}

let mapWardDropdownResults = [];
let mapWardDropdownActiveIdx = -1;
let mapWardSelectedDisplayText = '';
let mapRegionRequestSeq = 0;

function populateMapWards() {
  const wardInput = document.getElementById('filter-ward');
  const searchEl = document.getElementById('filter-ward-search');
  if (wardInput) wardInput.value = 'ALL';
  mapWardSelectedDisplayText = '';
  if (searchEl) {
    searchEl.value = '';
    searchEl.disabled = false;
  }
  syncMapWardClearBtn();
  closeMapWardDropdown();
}

function syncMapWardClearBtn() {
  const inputEl = document.getElementById('filter-ward-search');
  const wardEl = document.getElementById('filter-ward');
  const clearBtn = document.getElementById('filter-ward-search-clear');
  if (clearBtn) {
    const hasVal = !!(inputEl && inputEl.value.trim()) || !!(wardEl && wardEl.value !== 'ALL');
    clearBtn.classList.toggle('hidden', !hasVal);
  }
}

function closeMapWardDropdown() {
  const dd = document.getElementById('filter-ward-dropdown');
  const inputEl = document.getElementById('filter-ward-search');
  if (dd) {
    dd.classList.add('hidden');
    dd.classList.remove('open-up');
    dd.style.maxHeight = '';
  }
  if (inputEl) inputEl.setAttribute('aria-expanded', 'false');
  mapWardDropdownActiveIdx = -1;
}

function positionMapWardDropdown() {
  const dd = document.getElementById('filter-ward-dropdown');
  const inputEl = document.getElementById('filter-ward-search');
  if (!dd || !inputEl) return;
  const vh = (window.visualViewport && window.visualViewport.height) || window.innerHeight;
  const rect = inputEl.getBoundingClientRect();
  const topLimit = window.innerWidth <= 767 ? 60 : 68;
  const bottomLimit = window.innerWidth <= 767 ? Math.min(vh - 8, window.innerHeight - 64) : vh - 12;
  const spaceBelow = bottomLimit - rect.bottom;
  const spaceAbove = rect.top - topLimit;
  const openUp = spaceBelow < 210 && spaceAbove > spaceBelow;
  dd.classList.toggle('open-up', openUp);
  const avail = Math.max(120, Math.min(240, (openUp ? spaceAbove : spaceBelow) - 10));
  dd.style.maxHeight = `${Math.floor(avail)}px`;
}

function renderMapWardDropdown(forceEmptyQuery = false) {
  const dd = document.getElementById('filter-ward-dropdown');
  const inputEl = document.getElementById('filter-ward-search');
  if (!dd || !inputEl) return;

  const provCode = document.getElementById('filter-province')?.value || 'ALL';
  const rawQuery = forceEmptyQuery ? '' : inputEl.value;
  const trimmed = rawQuery.trim();
  syncMapWardClearBtn();

  if (!trimmed) {
    if (provCode !== 'ALL') {
      const provWards = getPickerAllWards().filter((w) => w.provCode === provCode);
      const provName = provWards[0]?.provName || provCode;
      const preview = provWards.slice(0, 20);
      mapWardDropdownResults = preview;
      mapWardDropdownActiveIdx = -1;
      const allBtnHtml = `
        <button type="button" class="picker-ward-option pwo-all-option" role="option" aria-selected="false"
          onmousedown="event.preventDefault(); selectMapWardFromDropdown(-1)">
          -- Tất cả Phường / Xã tại ${escapeHtml(provName)} --
        </button>`;
      const itemsHtml = preview
        .map((it, idx) => buildWardOptionHtml(it, '', idx, false, `selectMapWardFromDropdown(${idx})`))
        .join('');
      const moreHtml = provWards.length > 20
        ? `<div class="picker-dropdown-meta">Đang hiện 20 / ${provWards.length} Phường/Xã tại ${escapeHtml(provName)} — gõ tên để lọc hoặc tìm toàn quốc.</div>`
        : '';
      dd.innerHTML = `${allBtnHtml}<div class="picker-dropdown-meta">Phường/Xã tại <strong>${escapeHtml(provName)}</strong> (gõ để tìm toàn quốc)</div>${itemsHtml}${moreHtml}`;
    } else {
      mapWardDropdownResults = [];
      mapWardDropdownActiveIdx = -1;
      dd.innerHTML = '<div class="picker-dropdown-empty">Gõ tên Phường/Xã trên toàn quốc (VD: <em>Sài Gòn</em>, <em>Tân An</em>, <em>Ba Đình</em>...) hoặc chọn Tỉnh/TP ở trên.</div>';
    }
    dd.classList.remove('hidden');
    positionMapWardDropdown();
    inputEl.setAttribute('aria-expanded', 'true');
    return;
  }

  const preferredProv = provCode !== 'ALL' ? provCode : '';
  const { items, total } = searchPickerWards(trimmed, 20, preferredProv);
  mapWardDropdownResults = items;
  mapWardDropdownActiveIdx = items.length ? 0 : -1;

  if (total === 0) {
    dd.innerHTML = '<div class="picker-dropdown-empty">Không tìm thấy Phường/Xã phù hợp. Hãy thử bỏ dấu hoặc nhập thêm tên Tỉnh/TP.</div>';
  } else {
    const rowsHtml = items
      .map((it, idx) => buildWardOptionHtml(it, trimmed, idx, idx === mapWardDropdownActiveIdx, `selectMapWardFromDropdown(${idx})`))
      .join('');
    const metaHtml = total > items.length
      ? `<div class="picker-dropdown-meta">Đang hiện ${items.length} / ${total} kết quả phù hợp — gõ thêm tên Phường/Xã hoặc Tỉnh/TP để thu hẹp.</div>`
      : '';
    dd.innerHTML = rowsHtml + metaHtml;
  }

  dd.classList.remove('hidden');
  positionMapWardDropdown();
  inputEl.setAttribute('aria-expanded', 'true');
}

function updateMapWardDropdownActiveOption() {
  const dd = document.getElementById('filter-ward-dropdown');
  if (!dd) return;
  const opts = dd.querySelectorAll('.picker-ward-option[data-idx]');
  opts.forEach((btn) => {
    const idx = Number(btn.dataset.idx);
    const active = idx === mapWardDropdownActiveIdx;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
    if (active) btn.scrollIntoView({ block: 'nearest' });
  });
}

async function selectMapWardFromDropdown(idx) {
  if (idx === -1) {
    clearMapWardSelection(false);
    return;
  }
  const item = mapWardDropdownResults[idx];
  if (!item) return;

  const reqId = ++mapRegionRequestSeq;
  const provEl = document.getElementById('filter-province');
  const wardEl = document.getElementById('filter-ward');
  const searchEl = document.getElementById('filter-ward-search');

  if (provEl) provEl.value = item.provCode;
  if (wardEl) wardEl.value = item.wardCode;
  mapWardSelectedDisplayText = `${item.wardName} — ${item.provName}`;
  if (searchEl) searchEl.value = mapWardSelectedDisplayText;
  syncMapWardClearBtn();
  closeMapWardDropdown();

  clearUserHighlightLayer();
  await ensureProvinceWardsGeoJson(item.provCode);
  if (reqId !== mapRegionRequestSeq) return;
  renderMap(true);
}

function handleMapWardSearchInput() {
  mapWardSelectedDisplayText = '';
  const inputEl = document.getElementById('filter-ward-search');
  const wardEl = document.getElementById('filter-ward');
  if (inputEl && !inputEl.value.trim() && wardEl && wardEl.value !== 'ALL') {
    wardEl.value = 'ALL';
    clearUserHighlightLayer();
    renderMap(true);
  }
  renderMapWardDropdown(false);
}

function handleMapWardSearchFocus() {
  const inputEl = document.getElementById('filter-ward-search');
  if (!inputEl) return;
  if (window.innerWidth <= 767) {
    inputEl.scrollIntoView({ block: 'start', behavior: 'auto' });
    setTimeout(() => {
      const dd = document.getElementById('filter-ward-dropdown');
      if (dd && !dd.classList.contains('hidden')) positionMapWardDropdown();
    }, 120);
  }
  if (mapWardSelectedDisplayText && inputEl.value === mapWardSelectedDisplayText) {
    inputEl.select();
    renderMapWardDropdown(true);
    return;
  }
  renderMapWardDropdown(false);
}

function clearMapWardSelection(keepFocus = false) {
  mapRegionRequestSeq++;
  const wardEl = document.getElementById('filter-ward');
  const searchEl = document.getElementById('filter-ward-search');
  if (wardEl) wardEl.value = 'ALL';
  mapWardSelectedDisplayText = '';
  if (searchEl) {
    searchEl.value = '';
    if (keepFocus) searchEl.focus();
  }
  syncMapWardClearBtn();
  closeMapWardDropdown();
  clearUserHighlightLayer();
  renderMap(true);
}

function handleMapWardSearchKeydown(ev) {
  const dd = document.getElementById('filter-ward-dropdown');
  const isOpen = dd && !dd.classList.contains('hidden');
  if (ev.key === 'ArrowDown') {
    ev.preventDefault();
    if (!isOpen) { renderMapWardDropdown(false); return; }
    if (mapWardDropdownResults.length) {
      mapWardDropdownActiveIdx = mapWardDropdownActiveIdx < 0
        ? 0
        : (mapWardDropdownActiveIdx + 1) % mapWardDropdownResults.length;
      updateMapWardDropdownActiveOption();
    }
  } else if (ev.key === 'ArrowUp') {
    ev.preventDefault();
    if (!isOpen) { renderMapWardDropdown(false); return; }
    if (mapWardDropdownResults.length) {
      mapWardDropdownActiveIdx = mapWardDropdownActiveIdx <= 0
        ? mapWardDropdownResults.length - 1
        : mapWardDropdownActiveIdx - 1;
      updateMapWardDropdownActiveOption();
    }
  } else if (ev.key === 'Enter') {
    if (isOpen && mapWardDropdownResults.length) {
      ev.preventDefault();
      const targetIdx = mapWardDropdownActiveIdx >= 0 ? mapWardDropdownActiveIdx : 0;
      selectMapWardFromDropdown(targetIdx);
    }
  } else if (ev.key === 'Escape') {
    if (isOpen) {
      ev.preventDefault();
      ev.stopPropagation();
      closeMapWardDropdown();
    }
  }
}

async function handleMapProvinceChange() {
  const reqId = ++mapRegionRequestSeq;
  populateMapWards();
  clearUserHighlightLayer();
  const provCode = document.getElementById('filter-province').value;
  if (provCode && provCode !== 'ALL') {
    await ensureProvinceWardsGeoJson(provCode);
  }
  if (reqId !== mapRegionRequestSeq) return;
  renderMap(true);
}

function initSurveyActivityChips() {
  const container = document.getElementById('activities-list');
  container.innerHTML = '';
  SURVEY_ACTIVITIES.forEach((act) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'act-chip' + (act.exclusive ? ' exclusive' : '');
    btn.dataset.code = act.code;
    btn.title = act.hint || '';
    btn.innerHTML = `<span>${act.label}</span><span class="act-chip-sub">${act.hint || ''}</span>`;
    btn.onclick = () => toggleSurveyActivity(act.code);
    container.appendChild(btn);
  });
}

// ========== CONSENT (WU-F01 / DL-012 / DL-042) ==========
function loadConsentState() {
  state.consented = localStorage.getItem(STORAGE_KEYS.CONSENT) === 'v1';
  updateConsentUi();
}

function acceptConsent() {
  state.consented = true;
  localStorage.setItem(STORAGE_KEYS.CONSENT, 'v1');
  closeModal('modal-consent');
  updateConsentUi();
  showToast('Đã xác nhận quyền riêng tư. Bạn có thể bắt đầu đo mạng!');
}

function declineConsentToMap() {
  state.consented = false;
  localStorage.removeItem(STORAGE_KEYS.CONSENT);
  closeModal('modal-consent');
  updateConsentUi();
  navigateTo('map');
  showToast('Đang xem Bản đồ cộng đồng ở chế độ chỉ đọc.');
}

function updateConsentUi() {
  document.getElementById('no-consent-banner').classList.toggle('hidden', state.consented);
  document.getElementById('map-readonly-banner').classList.toggle('hidden', state.consented);
  validateSetupForm();
}

// ========== NAVIGATION ==========
function navigateTo(screenName, skipMapFit = false) {
  if (screenName === 'measure' && !state.consented) {
    openModal('modal-consent');
  }
  state.currentScreen = screenName;
  document.querySelectorAll('.screen').forEach((el) => el.classList.remove('active'));
  document.getElementById(`screen-${screenName}`).classList.add('active');

  document.querySelectorAll('.nav-tab, .mb-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.screen === screenName);
  });

  // Ẩn Footer lớn trên màn hình Bản đồ toàn khung (đã có hộp liên hệ gọn ở chân Sidebar lọc)
  const footer = document.getElementById('app-footer');
  if (footer) footer.classList.toggle('hidden', screenName === 'map');

  if (screenName === 'map' && !skipMapFit) {
    const reqId = ++mapFocusRequestSeq;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (reqId !== mapFocusRequestSeq || state.currentScreen !== 'map') return;
        ensureUserLeafletMap();
        if (userLeafletMap) {
          userLeafletMap.stop();
          userLeafletMap.invalidateSize({ animate: false, pan: false });
        }
        renderMap(true);
      });
    });
  }
  if (screenName === 'history') renderHistory();
}

function copyContactEmail() {
  const email = 'contact@netsurvey.vn';
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(email).then(
      () => showToast(`📋 Đã sao chép email liên hệ: ${email}`),
      () => showToast(`✉️ Email liên hệ: ${email}`)
    );
  } else {
    showToast(`✉️ Email liên hệ: ${email}`);
  }
}

// ========== CONNECTION FORM (WU-F04 / WU-F05 / WU-F06 / DL-038 / DL-043) ==========
function loadRememberedConnection() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.LAST_CONN) || 'null');
    if (!saved) return;
    document.getElementById('isp-select').value = saved.isp || '';
    handleIspChange();
    if (saved.isp === 'OTHER' && saved.ispOther) {
      document.getElementById('isp-other-input').value = saved.ispOther;
      validateIspOther();
    }
    document.getElementById('conn-type-select').value = saved.connectionType || '';
    handleConnectionTypeChange();
    if (saved.connectionType !== '4G' && saved.connectionType !== '5G' && saved.fixedLineType) {
      document.getElementById('fixed-line-select').value = saved.fixedLineType;
    }
    document.getElementById('remembered-badge').classList.remove('hidden');
  } catch (_) {}
}

function saveRememberedConnection(conn) {
  localStorage.setItem(STORAGE_KEYS.LAST_CONN, JSON.stringify(conn));
  document.getElementById('remembered-badge').classList.remove('hidden');
}

function handleIspChange() {
  const isp = document.getElementById('isp-select').value;
  const otherGroup = document.getElementById('isp-other-group');
  otherGroup.classList.toggle('hidden', isp !== 'OTHER');
  if (isp !== 'OTHER') {
    document.getElementById('isp-other-error').classList.add('hidden');
  } else {
    validateIspOther();
  }
  validateSetupForm();
}

function validateIspOther() {
  const input = document.getElementById('isp-other-input');
  const counter = document.getElementById('isp-other-counter');
  const errEl = document.getElementById('isp-other-error');
  const raw = input.value;
  counter.textContent = `${raw.length}/50`;

  const cleaned = raw.trim().replace(/\s+/g, ' ');
  let err = '';
  if (cleaned.length < 2) {
    err = 'Vui lòng nhập tên nhà mạng từ 2 đến 50 ký tự.';
  } else if (cleaned.length > 50) {
    err = 'Tên nhà mạng không vượt quá 50 ký tự.';
  } else if (/[<>;'"\\@]/.test(cleaned) || /(https?:\/\/|www\.)/i.test(cleaned)) {
    err = 'Không được chứa thẻ HTML, email hoặc đường dẫn URL.';
  } else if (/\d{9,}/.test(cleaned.replace(/\D/g, '')) && /\d{9,}/.test(cleaned)) {
    err = 'Không được nhập chuỗi ≥ 9 chữ số liên tiếp (tránh lộ số điện thoại/PII).';
  } else if (!/^[\p{L}\p{N}\s\-./&()]+$/u.test(cleaned)) {
    err = 'Chỉ cho phép chữ cái Tiếng Việt/Latin, số, khoảng trắng và ký tự - . / & ( ).';
  }

  errEl.textContent = err;
  errEl.classList.toggle('hidden', !err);
  validateSetupForm();
  return !err;
}

// DL-043: Lock fixed_line_type = NOT_APPLICABLE when 4G/5G selected
function handleConnectionTypeChange() {
  const connType = document.getElementById('conn-type-select').value;
  const fixedSelect = document.getElementById('fixed-line-select');
  const lockHint = document.getElementById('fixed-line-lock-hint');

  if (connType === '4G' || connType === '5G') {
    fixedSelect.value = 'NOT_APPLICABLE';
    fixedSelect.disabled = true;
    lockHint.classList.remove('hidden');
  } else {
    fixedSelect.disabled = false;
    lockHint.classList.add('hidden');
    if (fixedSelect.value === 'NOT_APPLICABLE') fixedSelect.value = '';
  }
  validateSetupForm();
}

// ========== LOCATION (WU-F07 / WU-F08 / WU-F09) ==========
function handleLocationModeChange(mode) {
  state.locationMode = mode;
  ['gps', 'manual', 'none'].forEach((m) => {
    document.getElementById(`loc-card-${m}`).classList.toggle('active', mode.toLowerCase() === m);
  });
  document.getElementById('gps-panel').classList.toggle('hidden', mode !== 'GPS');
  document.getElementById('manual-loc-panel').classList.toggle('hidden', mode !== 'MANUAL');
  validateSetupForm();
}

function applyGpsResult(locObj, isFallback = false) {
  const h3Idx = typeof h3 !== 'undefined' ? h3.latLngToCell(locObj.lat, locObj.lng, 9) : '8965b5662abffff';
  state.gpsH3Index = h3Idx;
  state.gpsLocation = {
    h3Index: h3Idx,
    provinceCode: locObj.provinceCode || DEFAULT_GPS_CENTER.provinceCode,
    provinceName: locObj.provinceName || DEFAULT_GPS_CENTER.provinceName,
    wardCode: locObj.wardCode || DEFAULT_GPS_CENTER.wardCode,
    wardName: locObj.wardName || DEFAULT_GPS_CENTER.wardName,
  };
  const statusEl = document.getElementById('gps-status');
  const placeTxt = state.gpsLocation.wardName
    ? `${state.gpsLocation.wardName}, ${state.gpsLocation.provinceName}`
    : state.gpsLocation.provinceName;
  if (statusEl) {
    statusEl.className = 'gps-chip ready';
    statusEl.innerHTML = `✓ Đã xác định khu vực ~175 m: <strong>${placeTxt}</strong>${isFallback ? ' (vị trí mẫu)' : ''} · Không lưu tọa độ nhà`;
  }
  validateSetupForm();
}

function requestSimulatedGps() {
  const statusEl = document.getElementById('gps-status');
  statusEl.className = 'gps-chip';
  statusEl.textContent = 'Đang xin quyền truy cập vị trí từ trình duyệt...';

  if (!navigator.geolocation) {
    applyGpsResult(DEFAULT_GPS_CENTER, true);
    showToast('Trình duyệt không hỗ trợ định vị — đã dùng vị trí mẫu tại Phường Sài Gòn.');
    return;
  }

  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      if (!getVietnamMaxBounds().contains([lat, lng])) {
        applyGpsResult(DEFAULT_GPS_CENTER, true);
        showToast('Vị trí hiện tại ngoài phạm vi Việt Nam — đã dùng khu vực mẫu tại Phường Sài Gòn.');
        return;
      }
      let targetLat = lat;
      let targetLng = lng;
      if (typeof h3 !== 'undefined') {
        const h3Idx = h3.latLngToCell(lat, lng, 9);
        [targetLat, targetLng] = h3.cellToLatLng(h3Idx);
      }
      const resolved = await resolveAdminUnitFromLatLng(targetLat, targetLng);
      applyGpsResult({ ...resolved, lat: targetLat, lng: targetLng }, false);
      showToast('Đã xác định khu vực ~175 m trực tiếp trên thiết bị của bạn.');
    },
    () => {
      applyGpsResult(DEFAULT_GPS_CENTER, true);
      showToast('Chưa cấp quyền định vị — đã dùng khu vực mẫu tại Phường Sài Gòn.');
    },
    { enableHighAccuracy: false, timeout: 5000, maximumAge: 60000 }
  );
}

function setPickerMapHint(msg) {
  const el = document.getElementById('picker-map-hint');
  if (!el) return;
  if (!msg) {
    el.textContent = '';
    el.classList.add('hidden');
  } else {
    el.textContent = msg;
    el.classList.remove('hidden');
  }
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizePickerWardName(name) {
  return String(name || '').replace(/^xã\s+/u, 'Xã ').trim();
}

function extractWardCoreName(wardName) {
  return String(wardName || '')
    .replace(/^(Phường|Xã|Đặc khu|Thị trấn)\s+/iu, '')
    .trim();
}

const PROV_SEARCH_ALIASES = {
  '79': ['hcm', 'tphcm'],
  '01': ['hn'],
  '92': ['ct'],
  '31': ['hp'],
};

function getPickerAllWards() {
  if (pickerAllWardsCache) return pickerAllWardsCache;
  const exactCounts = new Map();
  const coreCounts = new Map();
  const rawItems = [];

  PROVINCES_SAMPLE.forEach((p) => {
    (p.wards || []).forEach((w) => {
      const wardName = normalizePickerWardName(w.name);
      const coreName = extractWardCoreName(wardName);
      const exactKey = wardName.toLowerCase();
      const coreKey = coreName.toLowerCase();
      exactCounts.set(exactKey, (exactCounts.get(exactKey) || 0) + 1);
      coreCounts.set(coreKey, (coreCounts.get(coreKey) || 0) + 1);
      rawItems.push({
        wardCode: w.code,
        wardName,
        provCode: p.code,
        provName: p.name,
        coreName,
        exactKey,
        coreKey,
      });
    });
  });

  pickerAllWardsCache = rawItems.map((it) => {
    const dupCount = Math.max(exactCounts.get(it.exactKey) || 1, coreCounts.get(it.coreKey) || 1);
    const wardLower = it.wardName.toLowerCase();
    const coreLower = it.coreName.toLowerCase();
    const provLower = it.provName.toLowerCase();
    const wardNorm = stripViTones(it.wardName);
    const coreNorm = stripViTones(it.coreName);
    const provNorm = stripViTones(it.provName);
    const provShortWords = provNorm.replace(/^(thanh pho|tinh)\s+/, '').split(/\s+/).filter(Boolean);
    const wardWords = wardNorm.split(/\s+/).filter(Boolean);
    const coreWords = coreNorm.split(/\s+/).filter(Boolean);
    const dynamicProvAliases = [];
    if (provNorm.startsWith('thanh pho ')) dynamicProvAliases.push('tp');
    if (provNorm.includes('da nang') || provNorm.includes('dong nai')) dynamicProvAliases.push('dn');
    const provWords = [
      ...provShortWords,
      ...(PROV_SEARCH_ALIASES[it.provCode] || []),
      ...dynamicProvAliases,
    ];
    return {
      wardCode: it.wardCode,
      wardName: it.wardName,
      provCode: it.provCode,
      provName: it.provName,
      wardLower,
      coreLower,
      wardNorm,
      coreNorm,
      provNorm,
      wardWords,
      coreWords,
      fullWords: [...wardWords, ...provWords],
      accentWords: `${wardLower} ${provLower}`.split(/\s+/).filter(Boolean),
      fullNorm: `${wardNorm} ${provNorm}`,
      isDuplicate: dupCount > 1,
      dupCount,
    };
  });
  return pickerAllWardsCache;
}

function matchTokenInWords(words, token, isLastToken) {
  if (isLastToken) return words.some((w) => w.startsWith(token));
  return words.some((w) => w === token);
}

function allTokensMatchWords(words, tokens) {
  for (let i = 0; i < tokens.length; i++) {
    if (!matchTokenInWords(words, tokens[i], i === tokens.length - 1)) return false;
  }
  return true;
}

function searchPickerWards(rawQuery, limit = 20, preferredProvCode = pickerCurrentProvCode) {
  const all = getPickerAllWards();
  const qClean = String(rawQuery || '').replace(/[-–—,/]+/g, ' ').replace(/\s+/g, ' ').trim();
  const qLower = qClean.toLowerCase();
  const qNorm = stripViTones(qClean);
  if (!qNorm) return { items: [], total: 0 };

  const tokens = qNorm.split(/\s+/).filter(Boolean);
  const accentTokens = qLower.split(/\s+/).filter(Boolean);
  const scored = [];

  all.forEach((it) => {
    let tier = -1;
    if (it.coreLower === qLower || it.wardLower === qLower) tier = 0;
    else if (it.coreLower.startsWith(qLower) || it.wardLower.startsWith(qLower)) tier = 1;
    else if (it.coreNorm === qNorm || it.wardNorm === qNorm) tier = 2;
    else if (it.coreNorm.startsWith(qNorm) || it.wardNorm.startsWith(qNorm)) tier = 3;
    else if (allTokensMatchWords(it.wardWords, tokens)) tier = 4;
    else if (
      tokens.length > 1 &&
      allTokensMatchWords(it.fullWords, tokens) &&
      tokens.some((tok, idx) => matchTokenInWords(it.coreWords, tok, idx === tokens.length - 1))
    ) {
      tier = 5;
    }

    if (tier !== -1) {
      let accentHits = 0;
      if (tier >= 4) {
        for (let i = 0; i < accentTokens.length; i++) {
          if (matchTokenInWords(it.accentWords, accentTokens[i], i === accentTokens.length - 1)) accentHits++;
        }
      }
      scored.push({ it, tier, accentHits });
    }
  });

  scored.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier;
    if (a.accentHits !== b.accentHits) return b.accentHits - a.accentHits;
    if (preferredProvCode) {
      const aIn = a.it.provCode === preferredProvCode ? 0 : 1;
      const bIn = b.it.provCode === preferredProvCode ? 0 : 1;
      if (aIn !== bIn) return aIn - bIn;
    }
    const cmpW = a.it.wardName.localeCompare(b.it.wardName, 'vi');
    if (cmpW !== 0) return cmpW;
    return a.it.provName.localeCompare(b.it.provName, 'vi');
  });

  return {
    items: scored.slice(0, limit).map((s) => s.it),
    total: scored.length,
  };
}

function highlightMatchHtml(text, rawQuery, isProvinceLine = false) {
  const src = String(text || '');
  const qNorm = stripViTones(String(rawQuery || '').replace(/[-–—,/]+/g, ' ').replace(/\s+/g, ' '));
  if (!qNorm) return escapeHtml(src);

  let normStr = '';
  const origStartForNorm = [];
  const origEndForNorm = [];
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    const normCh = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
    for (let k = 0; k < normCh.length; k++) {
      normStr += normCh[k];
      origStartForNorm.push(i);
      origEndForNorm.push(i + 1);
    }
  }

  const expandOrigEnd = (normIdxEnd) => {
    let eIdx = origEndForNorm[normIdxEnd - 1];
    while (eIdx < src.length && /[\u0300-\u036f]/.test(src[eIdx])) eIdx++;
    return eIdx;
  };

  let provPrefixEnd = 0;
  if (isProvinceLine) {
    if (normStr.startsWith('thanh pho ')) provPrefixEnd = 10;
    else if (normStr.startsWith('tinh ')) provPrefixEnd = 5;
  }
  const ranges = [];
  let phrasePos = normStr.indexOf(qNorm, provPrefixEnd);
  while (phrasePos !== -1) {
    if (phrasePos === 0 || normStr[phrasePos - 1] === ' ') {
      ranges.push([origStartForNorm[phrasePos], expandOrigEnd(phrasePos + qNorm.length)]);
      break;
    }
    phrasePos = normStr.indexOf(qNorm, phrasePos + 1);
  }

  if (ranges.length === 0) {
    const wordSpans = [];
    const wordRe = /\S+/g;
    let wm;
    while ((wm = wordRe.exec(normStr)) !== null) {
      wordSpans.push({ word: wm[0], start: wm.index, end: wm.index + wm[0].length });
    }
    const tokens = qNorm.split(/\s+/).filter(Boolean);
    tokens.forEach((tok, idx) => {
      if (isProvinceLine && tok.length < 2) return;
      const isLast = idx === tokens.length - 1;
      wordSpans.forEach((ws) => {
        if (isProvinceLine && ws.start < provPrefixEnd) return;
        const matched = isLast ? ws.word.startsWith(tok) : ws.word === tok;
        if (matched) {
          const normEnd = Math.min(ws.end, ws.start + tok.length);
          ranges.push([origStartForNorm[ws.start], expandOrigEnd(normEnd)]);
        }
      });
    });
  }

  if (ranges.length === 0) return escapeHtml(src);
  ranges.sort((a, b) => a[0] - b[0]);
  const merged = [ranges[0]];
  for (let i = 1; i < ranges.length; i++) {
    const prev = merged[merged.length - 1];
    if (ranges[i][0] <= prev[1]) {
      prev[1] = Math.max(prev[1], ranges[i][1]);
    } else {
      merged.push(ranges[i]);
    }
  }

  let out = '';
  let cursor = 0;
  merged.forEach(([s, e]) => {
    out += escapeHtml(src.slice(cursor, s)) + `<mark>${escapeHtml(src.slice(s, e))}</mark>`;
    cursor = e;
  });
  out += escapeHtml(src.slice(cursor));
  return out;
}

function syncPickerSearchClearBtn() {
  const inputEl = document.getElementById('picker-ward-search');
  const clearBtn = document.getElementById('picker-ward-search-clear');
  if (inputEl && clearBtn) {
    clearBtn.classList.toggle('hidden', !inputEl.value.trim());
  }
}

function closePickerWardDropdown() {
  const dd = document.getElementById('picker-ward-dropdown');
  const inputEl = document.getElementById('picker-ward-search');
  if (dd) dd.classList.add('hidden');
  if (inputEl) inputEl.setAttribute('aria-expanded', 'false');
  pickerDropdownActiveIdx = -1;
}

function renderPickerWardDropdown(forceEmptyQuery = false) {
  const dd = document.getElementById('picker-ward-dropdown');
  const inputEl = document.getElementById('picker-ward-search');
  if (!dd || !inputEl) return;

  const rawQuery = forceEmptyQuery ? '' : inputEl.value;
  const trimmed = rawQuery.trim();
  syncPickerSearchClearBtn();

  if (!trimmed) {
    if (pickerCurrentProvCode) {
      const provWards = getPickerAllWards().filter((w) => w.provCode === pickerCurrentProvCode);
      const provName = provWards[0]?.provName || pickerCurrentProvCode;
      const preview = provWards.slice(0, 20);
      pickerDropdownResults = preview;
      pickerDropdownActiveIdx = -1;
      const itemsHtml = preview.map((it, idx) => buildPickerWardOptionHtml(it, '', idx)).join('');
      const moreHtml = provWards.length > 20
        ? `<div class="picker-dropdown-meta">Đang hiện 20 / ${provWards.length} Phường/Xã tại ${escapeHtml(provName)} — gõ tên để lọc hoặc tìm toàn quốc.</div>`
        : '';
      dd.innerHTML = `<div class="picker-dropdown-meta">Phường/Xã tại <strong>${escapeHtml(provName)}</strong> (gõ để tìm trên toàn quốc)</div>${itemsHtml}${moreHtml}`;
    } else {
      pickerDropdownResults = [];
      pickerDropdownActiveIdx = -1;
      dd.innerHTML = '<div class="picker-dropdown-empty">Gõ tên Phường/Xã trên toàn quốc (VD: <em>Sài Gòn</em>, <em>Tân An</em>, <em>Ba Đình</em>...) — hoặc chạm trực tiếp Tỉnh/TP trên bản đồ bên dưới.</div>';
    }
    dd.classList.remove('hidden');
    inputEl.setAttribute('aria-expanded', 'true');
    return;
  }

  const { items, total } = searchPickerWards(trimmed, 20);
  pickerDropdownResults = items;
  pickerDropdownActiveIdx = items.length ? 0 : -1;

  if (total === 0) {
    dd.innerHTML = '<div class="picker-dropdown-empty">Không tìm thấy Phường/Xã phù hợp. Nếu bạn chưa nhớ tên Phường/Xã mới sau sáp nhập, hãy <strong>chạm trực tiếp vào Tỉnh/TP trên bản đồ bên dưới</strong>.</div>';
  } else {
    const rowsHtml = items.map((it, idx) => buildPickerWardOptionHtml(it, trimmed, idx)).join('');
    const metaHtml = total > items.length
      ? `<div class="picker-dropdown-meta">Đang hiện ${items.length} / ${total} kết quả phù hợp — gõ thêm tên Phường/Xã hoặc Tỉnh/TP để thu hẹp.</div>`
      : '';
    dd.innerHTML = rowsHtml + metaHtml;
  }

  dd.classList.remove('hidden');
  inputEl.setAttribute('aria-expanded', 'true');
}

function buildWardOptionHtml(it, rawQuery, idx, isActive, onMouseDownExpr) {
  const dupBadge = it.isDuplicate
    ? `<span class="pwo-dup-badge">Trùng tên · ${it.dupCount} tỉnh/TP</span>`
    : '';
  const provHtml = highlightMatchHtml(it.provName, rawQuery, true);
  const provLine = it.isDuplicate
    ? `<span class="pwo-prov is-dup">📍 ${provHtml}</span>`
    : `<span class="pwo-prov">${provHtml}</span>`;
  return `
    <button type="button" class="picker-ward-option${isActive ? ' active' : ''}" role="option"
      aria-selected="${isActive}" data-idx="${idx}"
      onmousedown="event.preventDefault(); ${onMouseDownExpr}">
      <div class="pwo-top">
        <span class="pwo-name">${highlightMatchHtml(it.wardName, rawQuery)}</span>
        ${dupBadge}
      </div>
      ${provLine}
    </button>`;
}

function buildPickerWardOptionHtml(it, rawQuery, idx) {
  return buildWardOptionHtml(it, rawQuery, idx, idx === pickerDropdownActiveIdx, `selectPickerWardFromDropdown(${idx})`);
}

function updatePickerDropdownActiveOption() {
  const dd = document.getElementById('picker-ward-dropdown');
  if (!dd) return;
  const opts = dd.querySelectorAll('.picker-ward-option');
  opts.forEach((btn, i) => {
    const active = i === pickerDropdownActiveIdx;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
    if (active) btn.scrollIntoView({ block: 'nearest' });
  });
}

function selectPickerWardFromDropdown(idx) {
  const item = pickerDropdownResults[idx];
  if (!item) return;
  closePickerWardDropdown();
  pickerSelectWard(item.provCode, item.wardCode, true);
}

function handlePickerWardSearchInput() {
  pickerSelectedDisplayText = '';
  renderPickerWardDropdown(false);
}

function handlePickerWardSearchFocus() {
  const inputEl = document.getElementById('picker-ward-search');
  if (!inputEl) return;
  if (pickerSelectedDisplayText && inputEl.value === pickerSelectedDisplayText) {
    inputEl.select();
    renderPickerWardDropdown(true);
    return;
  }
  renderPickerWardDropdown(false);
}

function clearPickerWardSearch() {
  const inputEl = document.getElementById('picker-ward-search');
  pickerSelectedDisplayText = '';
  if (inputEl) {
    inputEl.value = '';
    inputEl.focus();
  }
  renderPickerWardDropdown(true);
}

function handlePickerWardSearchKeydown(ev) {
  const dd = document.getElementById('picker-ward-dropdown');
  const isOpen = dd && !dd.classList.contains('hidden');
  if (ev.key === 'ArrowDown') {
    ev.preventDefault();
    if (!isOpen) { renderPickerWardDropdown(false); return; }
    if (pickerDropdownResults.length) {
      pickerDropdownActiveIdx = (pickerDropdownActiveIdx + 1) % pickerDropdownResults.length;
      updatePickerDropdownActiveOption();
    }
  } else if (ev.key === 'ArrowUp') {
    ev.preventDefault();
    if (!isOpen) { renderPickerWardDropdown(false); return; }
    if (pickerDropdownResults.length) {
      pickerDropdownActiveIdx = pickerDropdownActiveIdx <= 0
        ? pickerDropdownResults.length - 1
        : pickerDropdownActiveIdx - 1;
      updatePickerDropdownActiveOption();
    }
  } else if (ev.key === 'Enter') {
    if (isOpen && pickerDropdownResults.length) {
      ev.preventDefault();
      const targetIdx = pickerDropdownActiveIdx >= 0 ? pickerDropdownActiveIdx : 0;
      selectPickerWardFromDropdown(targetIdx);
    }
  } else if (ev.key === 'Escape') {
    if (isOpen) {
      ev.preventDefault();
      ev.stopPropagation();
      closePickerWardDropdown();
    }
  }
}

// WU-M03: Manual 3-Step H3 Grid Picker Map Modal (ArcGIS/OSM + Viewport Culling H3 Res 9)
function ensurePickerLeafletMap() {
  if (pickerLeafletMap || typeof L === 'undefined') return;
  const host = document.getElementById('picker-leaflet-map');
  if (!host) return;
  pickerLeafletMap = L.map(host, {
    preferCanvas: true,
    zoomControl: true,
    zoomSnap: 0.5,
    minZoom: 4.5,
    maxZoom: 18,
    maxBounds: getVietnamMaxBounds(),
    maxBoundsViscosity: 0.9,
    attributionControl: false,
  }).setView([16.0, 108.0], 5.5);
  addBaseTileLayerWithFallback(pickerLeafletMap);
  addVietnamHighlightMask(pickerLeafletMap);
  pickerSovereigntyLayer = createSovereigntyLayer(pickerLeafletMap);
  pickerBaseLayer = L.layerGroup().addTo(pickerLeafletMap);
  pickerHexLayer = L.layerGroup().addTo(pickerLeafletMap);
  pickerPreviewHexLayer = L.layerGroup().addTo(pickerLeafletMap);
  pickerSelectedHexLayer = L.layerGroup().addTo(pickerLeafletMap);

  let pickerMoveTimer = null;
  pickerLeafletMap.on('moveend zoomend', () => {
    if (pickerStep === 3 && pickerActiveWardFeature && !pickerCachedSmallCells) {
      clearTimeout(pickerMoveTimer);
      pickerMoveTimer = setTimeout(() => { renderPickerHexLayer(); }, 120);
    }
  });

  pickerLeafletMap.on('click', (e) => {
    if (pickerStep !== 3 || !state.selectedWardInPicker || !pickerActiveWardFeature || typeof h3 === 'undefined') return;
    const h3Idx = h3.latLngToCell(e.latlng.lat, e.latlng.lng, 9);
    const [cLat, cLng] = h3.cellToLatLng(h3Idx);
    const centerInside = isPointInGeoJsonFeature(cLat, cLng, pickerActiveWardFeature);
    if (centerInside) {
      clearPickerBoundaryPrompt();
      drawPickerSelectedHex(h3Idx);
      if (pickerLeafletMap.getZoom() < 12.5) {
        pickerLeafletMap.setView([cLat, cLng], 13.5, { animate: false });
      }
      return;
    }

    const clickedInsideCurrentWard = isPointInGeoJsonFeature(e.latlng.lat, e.latlng.lng, pickerActiveWardFeature);
    const neighborUnit = findStrictAdminUnitAtPoint(cLat, cLng);

    if (clickedInsideCurrentWard) {
      const nearestInsideH3 = findNearestValidWardHex(h3Idx, e.latlng.lat, e.latlng.lng, pickerActiveWardFeature);
      showPickerBoundaryPrompt({
        mode: 'SLIVER',
        tappedH3: h3Idx,
        nearestInsideH3,
        neighborUnit,
      });
    } else if (neighborUnit) {
      showPickerBoundaryPrompt({
        mode: 'OUTSIDE',
        tappedH3: h3Idx,
        nearestInsideH3: null,
        neighborUnit,
      });
    } else {
      clearPickerBoundaryPrompt();
      showToast('Vị trí nằm ngoài ranh giới hành chính Việt Nam — vui lòng chạm vào ô lưới bên trong Phường/Xã.');
    }
  });
}

function findStrictAdminUnitAtPoint(lat, lng) {
  const provFeats = (GEO_DATA.provincesGeoJson && GEO_DATA.provincesGeoJson.features) || [];
  const matchedProv = provFeats.find((f) => isPointInGeoJsonFeature(lat, lng, f)) || null;
  if (!matchedProv || !matchedProv.properties) return null;

  const provCode = matchedProv.properties.code;
  const provObj = PROVINCES_SAMPLE.find((p) => p.code === provCode);
  const provName = provObj ? provObj.name : (matchedProv.properties.fullName || matchedProv.properties.name || provCode);

  const wardsFc = GEO_DATA.wardsGeoJsonByProvince && GEO_DATA.wardsGeoJsonByProvince[provCode];
  const matchedWard = wardsFc && Array.isArray(wardsFc.features)
    ? (wardsFc.features.find((wf) => isPointInGeoJsonFeature(lat, lng, wf)) || null)
    : null;
  if (!matchedWard || !matchedWard.properties) return null;

  const wardCode = matchedWard.properties.code;
  const wardName = normalizePickerWardName(matchedWard.properties.fullName || matchedWard.properties.name || wardCode);
  return { provinceCode: provCode, provinceName: provName, wardCode, wardName };
}

function findNearestValidWardHex(tappedH3, clickLat, clickLng, wardFeature) {
  if (!wardFeature || typeof h3 === 'undefined') return null;
  for (let k = 1; k <= 4; k++) {
    let ring = [];
    try {
      ring = h3.gridDisk(tappedH3, k);
    } catch (_) {
      ring = [];
    }
    let bestId = null;
    let bestDist = Infinity;
    ring.forEach((cellId) => {
      const [cLat, cLng] = h3.cellToLatLng(cellId);
      if (!isPointInGeoJsonFeature(cLat, cLng, wardFeature)) return;
      const d = Math.hypot(cLat - clickLat, cLng - clickLng);
      if (d < bestDist) {
        bestDist = d;
        bestId = cellId;
      }
    });
    if (bestId) return bestId;
  }

  const allCells = pickerCachedSmallCells || getWardH3Cells(wardFeature);
  let fallbackId = null;
  let fallbackDist = Infinity;
  allCells.forEach((cellId) => {
    const [cLat, cLng] = h3.cellToLatLng(cellId);
    const d = Math.hypot(cLat - clickLat, cLng - clickLng);
    if (d < fallbackDist) {
      fallbackDist = d;
      fallbackId = cellId;
    }
  });
  return fallbackId;
}

function clearPickerBoundaryPrompt() {
  pickerPendingBoundaryChoice = null;
  if (pickerPreviewHexLayer) pickerPreviewHexLayer.clearLayers();
  const el = document.getElementById('picker-boundary-prompt');
  if (el) {
    el.classList.add('hidden');
    el.innerHTML = '';
  }
}

function drawPickerPreviewHex(h3Idx) {
  if (!pickerPreviewHexLayer || typeof h3 === 'undefined' || !h3Idx) return;
  pickerPreviewHexLayer.clearLayers();
  L.polygon(h3.cellToBoundary(h3Idx), {
    interactive: false,
    color: '#e99a28',
    weight: 2.4,
    dashArray: '5 4',
    fillColor: '#e99a28',
    fillOpacity: 0.16,
  }).addTo(pickerPreviewHexLayer);
}

function showPickerBoundaryPrompt(choiceObj) {
  const el = document.getElementById('picker-boundary-prompt');
  if (!el || !choiceObj) return;
  pickerPendingBoundaryChoice = choiceObj;
  drawPickerPreviewHex(choiceObj.tappedH3);

  const curWard = escapeHtml(state.selectedWardInPicker?.name || 'Phường/Xã đang chọn');
  const nb = choiceObj.neighborUnit;
  const nbWard = nb ? escapeHtml(nb.wardName) : '';
  const nbProv = nb ? escapeHtml(nb.provinceName) : '';

  let msgHtml = '';
  let actionsHtml = '';

  if (choiceObj.mode === 'SLIVER') {
    if (nb) {
      msgHtml = `⚠️ Vị trí bạn chạm nằm sát đường ranh giới giữa <strong>${curWard}</strong> và <strong>${nbWard}</strong>. Bạn muốn chọn theo cách nào?`;
      const nearestBtn = choiceObj.nearestInsideH3
        ? `<button type="button" class="btn btn-primary btn-sm" onclick="applyPickerBoundaryChooseNearest()">Chọn ô gần nhất trong ${curWard}</button>`
        : '';
      actionsHtml = `
        ${nearestBtn}
        <button type="button" class="btn btn-outline btn-sm" onclick="applyPickerBoundarySwitchWard()">Chuyển sang ô này (${nbWard})</button>
      `;
    } else {
      msgHtml = `⚠️ Vị trí bạn chạm nằm sát mép ngoài ranh giới <strong>${curWard}</strong> (tâm ô rơi ra ngoài đất liền).`;
      const nearestBtn = choiceObj.nearestInsideH3
        ? `<button type="button" class="btn btn-primary btn-sm" onclick="applyPickerBoundaryChooseNearest()">Chọn ô gần nhất trong ${curWard}</button>`
        : '';
      actionsHtml = `
        ${nearestBtn}
        <button type="button" class="btn btn-ghost btn-sm" onclick="dismissPickerBoundaryPrompt()">Đóng</button>
      `;
    }
  } else if (choiceObj.mode === 'OUTSIDE' && nb) {
    msgHtml = `📍 Điểm bạn chạm thuộc <strong>${nbWard}, ${nbProv}</strong> (ngoài <strong>${curWard}</strong> đang chọn). Bạn có muốn chuyển sang khu vực này?`;
    actionsHtml = `
      <button type="button" class="btn btn-primary btn-sm" onclick="applyPickerBoundarySwitchWard()">Chuyển sang ${nbWard} &amp; chọn ô này</button>
      <button type="button" class="btn btn-outline btn-sm" onclick="dismissPickerBoundaryPrompt()">Giữ nguyên ${curWard}</button>
    `;
  }

  el.innerHTML = `<p class="picker-boundary-prompt-msg">${msgHtml}</p><div class="picker-boundary-prompt-actions">${actionsHtml}</div>`;
  el.classList.remove('hidden');
}

function applyPickerBoundaryChooseNearest() {
  const choice = pickerPendingBoundaryChoice;
  if (!choice || !choice.nearestInsideH3) {
    clearPickerBoundaryPrompt();
    return;
  }
  const targetH3 = choice.nearestInsideH3;
  const curWardName = state.selectedWardInPicker?.name || 'Phường/Xã đang chọn';
  clearPickerBoundaryPrompt();
  drawPickerSelectedHex(targetH3);
  if (pickerLeafletMap && pickerLeafletMap.getZoom() < 12.5 && typeof h3 !== 'undefined') {
    const [cLat, cLng] = h3.cellToLatLng(targetH3);
    pickerLeafletMap.setView([cLat, cLng], 13.5, { animate: false });
  }
  showToast(`Đã chọn ô ~175 m gần nhất thuộc ${curWardName}.`);
}

async function applyPickerBoundarySwitchWard() {
  const choice = pickerPendingBoundaryChoice;
  if (!choice || !choice.neighborUnit) {
    clearPickerBoundaryPrompt();
    return;
  }
  const { tappedH3, neighborUnit } = choice;
  clearPickerBoundaryPrompt();
  await pickerSelectWard(neighborUnit.provinceCode, neighborUnit.wardCode, true);
  if (pickerStep === 3 && state.selectedWardInPicker?.code === neighborUnit.wardCode) {
    drawPickerSelectedHex(tappedH3);
    if (pickerLeafletMap && pickerLeafletMap.getZoom() < 12.5 && typeof h3 !== 'undefined') {
      const [cLat, cLng] = h3.cellToLatLng(tappedH3);
      pickerLeafletMap.setView([cLat, cLng], 13.5, { animate: false });
      renderPickerHexLayer();
    }
    showToast(`Đã chuyển sang ${neighborUnit.wardName} và chọn ô ~175 m.`);
  }
}

function dismissPickerBoundaryPrompt() {
  clearPickerBoundaryPrompt();
}

function drawPickerHexCellPolygon(cellId) {
  const hex = L.polygon(h3.cellToBoundary(cellId), {
    color: '#0c7eb4',
    weight: 1,
    opacity: 0.65,
    fillColor: '#ffffff',
    fillOpacity: 0.08,
  }).addTo(pickerHexLayer);
  hex.on('mouseover', () => hex.setStyle({ fillColor: '#e99a28', fillOpacity: 0.25, weight: 1.8 }));
  hex.on('mouseout', () => hex.setStyle({ fillColor: '#ffffff', fillOpacity: 0.08, weight: 1 }));
  hex.on('click', (ev) => {
    L.DomEvent.stopPropagation(ev);
    drawPickerSelectedHex(cellId);
  });
}

function renderPickerHexLayer() {
  if (!pickerHexLayer || !pickerLeafletMap || !pickerActiveWardFeature || typeof h3 === 'undefined') return;
  pickerHexLayer.clearLayers();

  if (pickerCachedSmallCells) {
    setPickerMapHint(null);
    pickerCachedSmallCells.forEach((cellId) => drawPickerHexCellPolygon(cellId));
    return;
  }

  // Xã/Đặc khu rộng: dùng Viewport Culling để vẽ mượt 100% không bị cắt cụt
  const z = pickerLeafletMap.getZoom();
  if (z < 12.5) {
    setPickerMapHint('🔍 Khu vực rộng — phóng to hoặc chạm thẳng vào nơi bạn đang đứng để chọn ô ~175 m');
    return;
  }

  setPickerMapHint(null);
  const b = pickerLeafletMap.getBounds().pad(0.15);
  const sw = b.getSouthWest();
  const ne = b.getNorthEast();
  const rectRing = [
    [sw.lng, sw.lat],
    [ne.lng, sw.lat],
    [ne.lng, ne.lat],
    [sw.lng, ne.lat],
    [sw.lng, sw.lat],
  ];
  let viewportCells = [];
  try {
    viewportCells = h3.polygonToCells([rectRing], 9, true);
  } catch (_) {}

  viewportCells.forEach((cellId) => {
    const [cLat, cLng] = h3.cellToLatLng(cellId);
    if (isPointInGeoJsonFeature(cLat, cLng, pickerActiveWardFeature)) {
      drawPickerHexCellPolygon(cellId);
    }
  });
}

function drawPickerSelectedHex(h3Idx) {
  if (!pickerSelectedHexLayer || typeof h3 === 'undefined') return;
  clearPickerBoundaryPrompt();
  pickerSelectedHexLayer.clearLayers();
  const boundary = h3.cellToBoundary(h3Idx);
  L.polygon(boundary, {
    color: '#0F293A',
    weight: 2.5,
    fillColor: '#e99a28',
    fillOpacity: 0.62,
  }).addTo(pickerSelectedHexLayer);
  state.selectedHexInPicker = h3Idx;
  const w = state.selectedWardInPicker;
  document.getElementById('ward-picker-label').textContent = `${w.name}, ${w.provName} · Đã chọn ô lục giác ~175 m (ẩn vị trí nhà)`;
  document.getElementById('btn-confirm-ward').disabled = false;
}

function renderPickerStep1Provinces() {
  pickerRequestSeq++;
  pickerStep = 1;
  pickerCurrentProvCode = '';
  pickerSelectedDisplayText = '';
  pickerActiveWardFeature = null;
  pickerCachedSmallCells = null;
  state.selectedWardInPicker = null;
  state.selectedHexInPicker = null;
  setPickerMapHint(null);
  clearPickerBoundaryPrompt();
  closePickerWardDropdown();
  if (pickerSelectedHexLayer) pickerSelectedHexLayer.clearLayers();
  if (pickerHexLayer) pickerHexLayer.clearLayers();
  if (pickerBaseLayer) pickerBaseLayer.clearLayers();
  document.getElementById('picker-step-badge').textContent = 'Bước 1/2: Chọn Phường/Xã';
  document.getElementById('picker-back-btn').classList.add('hidden');
  const searchEl = document.getElementById('picker-ward-search');
  if (searchEl) { searchEl.value = ''; searchEl.disabled = false; }
  syncPickerSearchClearBtn();
  document.getElementById('ward-picker-label').textContent = 'Chưa chọn (gõ tên Phường/Xã ở trên hoặc chạm chọn Tỉnh/TP trên bản đồ)';
  document.getElementById('btn-confirm-ward').disabled = true;

  if (!pickerLeafletMap) return;
  L.geoJSON(GEO_DATA.provincesGeoJson, {
    style: { color: '#0c7eb4', weight: 1.2, fillColor: '#a3d4d1', fillOpacity: 0.22 },
    onEachFeature: (feature, layer) => {
      const p = feature.properties;
      layer.bindTooltip(p.fullName || p.name, { sticky: true, className: 'ns-map-tooltip' });
      layer.on('mouseover', () => layer.setStyle({ fillOpacity: 0.48, weight: 2 }));
      layer.on('mouseout', () => layer.setStyle({ fillOpacity: 0.22, weight: 1.2 }));
      layer.on('click', () => pickerSelectProvince(p.code));
    },
  }).addTo(pickerBaseLayer);
  // Góc nhìn chuẩn bao trọn đất liền Việt Nam + Biển đảo (không bị đảo xa ép tụt zoom 4)
  pickerLeafletMap.setView([16.0, 108.0], 5.5, { animate: false });
}

async function pickerSelectProvince(provCode) {
  if (!provCode) { renderPickerStep1Provinces(); return; }
  const reqId = ++pickerRequestSeq;
  pickerStep = 2;
  pickerCurrentProvCode = provCode;
  pickerSelectedDisplayText = '';
  pickerActiveWardFeature = null;
  pickerCachedSmallCells = null;
  state.selectedWardInPicker = null;
  state.selectedHexInPicker = null;
  setPickerMapHint(null);
  clearPickerBoundaryPrompt();
  closePickerWardDropdown();
  if (pickerSelectedHexLayer) pickerSelectedHexLayer.clearLayers();
  if (pickerHexLayer) pickerHexLayer.clearLayers();
  if (pickerBaseLayer) pickerBaseLayer.clearLayers();

  const provObj = PROVINCES_SAMPLE.find((p) => p.code === provCode);
  const searchEl = document.getElementById('picker-ward-search');
  if (searchEl) { searchEl.value = ''; searchEl.disabled = false; }
  syncPickerSearchClearBtn();

  document.getElementById('picker-step-badge').textContent = 'Bước 1/2: Chọn Phường/Xã';
  const backBtn = document.getElementById('picker-back-btn');
  backBtn.textContent = '← Xem 34 Tỉnh/TP';
  backBtn.classList.remove('hidden');
  document.getElementById('ward-picker-label').textContent = `${provObj ? provObj.name : provCode} — Đang tải ranh giới Phường/Xã...`;
  document.getElementById('btn-confirm-ward').disabled = true;

  if (!pickerLeafletMap) return;
  const wardsFc = await ensureProvinceWardsGeoJson(provCode);
  // Bảo vệ nếu người dùng đã chuyển sang bước/tỉnh khác trong lúc đang fetch
  if (reqId !== pickerRequestSeq || pickerStep !== 2 || pickerCurrentProvCode !== provCode) return;

  document.getElementById('ward-picker-label').textContent = `${provObj ? provObj.name : provCode} — Chạm chọn Phường/Xã trên bản đồ hoặc gõ tìm ở trên`;
  if (wardsFc && wardsFc.features && wardsFc.features.length) {
    const gjLayer = L.geoJSON(wardsFc, {
      style: { color: '#0c7eb4', weight: 1.1, fillColor: '#a3d4d1', fillOpacity: 0.18 },
      onEachFeature: (feature, layer) => {
        const w = feature.properties;
        layer.bindTooltip(w.fullName || w.name, { sticky: true, className: 'ns-map-tooltip' });
        layer.on('mouseover', () => layer.setStyle({ fillColor: '#0c7eb4', fillOpacity: 0.35, weight: 2 }));
        layer.on('mouseout', () => layer.setStyle({ fillColor: '#a3d4d1', fillOpacity: 0.18, weight: 1.1 }));
        layer.on('click', () => pickerSelectWard(provCode, w.code, false));
      },
    }).addTo(pickerBaseLayer);
    if (provCode === '79') {
      pickerLeafletMap.setView([10.785, 106.70], 11.5, { animate: false });
    } else {
      const b = gjLayer.getBounds();
      if (b.isValid()) pickerLeafletMap.fitBounds(b, { padding: [16, 16], maxZoom: 12, animate: false });
    }
  } else {
    if (window.location.protocol === 'file:') {
      setPickerMapHint('⚠️ Đang mở bằng file:// nên trình duyệt chặn tải ranh giới 31 tỉnh. Hãy mở qua http://127.0.0.1:8765');
    }
    const pFeat = getProvinceFeatureByCode(provCode);
    if (pFeat) {
      const gjLayer = L.geoJSON(pFeat, {
        style: { color: '#0c7eb4', weight: 2, fillColor: '#a3d4d1', fillOpacity: 0.16 },
      }).addTo(pickerBaseLayer);
      pickerLeafletMap.fitBounds(gjLayer.getBounds(), { padding: [16, 16], maxZoom: 11, animate: false });
    }
  }
}

async function pickerSelectWard(provCode, wardCode, _fromSearch = false) {
  if (!provCode || !wardCode) return;
  const reqId = ++pickerRequestSeq;
  const provObj = PROVINCES_SAMPLE.find((p) => p.code === provCode);
  const wardObj = provObj && provObj.wards.find((w) => w.code === wardCode);
  const provName = provObj ? provObj.name : provCode;
  const wardName = normalizePickerWardName(wardObj ? wardObj.name : wardCode);

  pickerStep = 3;
  pickerCurrentProvCode = provCode;
  pickerActiveWardFeature = null;
  pickerCachedSmallCells = null;
  state.selectedWardInPicker = {
    prov: provCode,
    provName,
    code: wardCode,
    name: wardName,
  };
  state.selectedHexInPicker = null;
  closePickerWardDropdown();
  clearPickerBoundaryPrompt();
  setPickerMapHint(null);

  pickerSelectedDisplayText = `${wardName} — ${provName}`;
  const searchEl = document.getElementById('picker-ward-search');
  if (searchEl) {
    searchEl.value = pickerSelectedDisplayText;
    searchEl.disabled = false;
  }
  syncPickerSearchClearBtn();

  document.getElementById('picker-step-badge').textContent = 'Bước 2/2: Chạm chọn ô ~175 m';
  const backBtn = document.getElementById('picker-back-btn');
  backBtn.textContent = '← Chọn Phường khác';
  backBtn.classList.remove('hidden');
  document.getElementById('ward-picker-label').textContent = `${wardName}, ${provName} — Đang tải ranh giới Phường/Xã...`;
  document.getElementById('btn-confirm-ward').disabled = true;

  if (!pickerLeafletMap) return;
  await ensureProvinceWardsGeoJson(provCode);
  if (reqId !== pickerRequestSeq || pickerStep !== 3 || state.selectedWardInPicker?.code !== wardCode) return;

  pickerBaseLayer.clearLayers();
  pickerHexLayer.clearLayers();
  pickerSelectedHexLayer.clearLayers();

  const wFeat = getWardFeatureByCode(provCode, wardCode);
  if (wFeat) {
    pickerActiveWardFeature = wFeat;
    document.getElementById('ward-picker-label').textContent = `${wardName}, ${provName} — Chạm vào 1 ô lục giác ~175 m bên trong ranh giới Phường/Xã`;
    const wLayer = L.geoJSON(wFeat, {
      interactive: false,
      style: { color: '#0c7eb4', weight: 2.5, fillColor: '#0c7eb4', fillOpacity: 0.06 },
    }).addTo(pickerBaseLayer);
    const b = wLayer.getBounds();
    if (b.isValid()) {
      pickerLeafletMap.fitBounds(b, { padding: [20, 20], maxZoom: 15, animate: false });
      const sw = b.getSouthWest();
      const ne = b.getNorthEast();
      const isCompact = (ne.lat - sw.lat) <= 0.08 && (ne.lng - sw.lng) <= 0.08;
      if (isCompact) {
        const cells = getWardH3Cells(wFeat);
        pickerCachedSmallCells = cells.length <= 320 ? cells : null;
      }
    }
    renderPickerHexLayer();
  } else if (window.location.protocol === 'file:') {
    document.getElementById('ward-picker-label').textContent = `${wardName}, ${provName}`;
    setPickerMapHint('⚠️ Đang mở bằng file:// nên không tải được ranh giới phường ngoài TP.HCM/HN/ĐN.');
  }
}

function pickerStepBack() {
  if (pickerStep === 3 && pickerCurrentProvCode) {
    pickerSelectProvince(pickerCurrentProvCode);
  } else {
    renderPickerStep1Provinces();
  }
}

function openWardPickerModal() {
  clearPickerBoundaryPrompt();
  openModal('modal-ward-picker');
  setTimeout(async () => {
    ensurePickerLeafletMap();
    if (pickerLeafletMap) pickerLeafletMap.invalidateSize();
    const preProv = state.manualLocation?.provinceCode || '';
    const preWard = state.manualLocation?.wardCode || '';
    const preH3 = state.manualH3Index || '';
    if (preProv && preWard) {
      await pickerSelectWard(preProv, preWard, true);
      if (preH3 && pickerStep === 3 && state.selectedWardInPicker?.code === preWard) {
        drawPickerSelectedHex(preH3);
      }
    } else {
      renderPickerStep1Provinces();
    }
  }, 80);
}

function confirmWardPicker() {
  if (!state.selectedWardInPicker || !state.selectedHexInPicker) return;
  state.manualH3Index = state.selectedHexInPicker;
  state.manualLocation = {
    provinceCode: state.selectedWardInPicker.prov,
    provinceName: state.selectedWardInPicker.provName,
    wardCode: state.selectedWardInPicker.code,
    wardName: state.selectedWardInPicker.name,
    h3Index: state.selectedHexInPicker,
  };
  const cellStatus = document.getElementById('manual-cell-status');
  if (cellStatus) {
    cellStatus.className = 'gps-chip ready';
    cellStatus.textContent = `✓ ${state.selectedWardInPicker.name}, ${state.selectedWardInPicker.provName} (ô ~175 m)`;
  }
  closeModal('modal-ward-picker');
  validateSetupForm();
  showToast(`Đã chọn vị trí thủ công (~175 m): ${state.selectedWardInPicker.name}`);
}

function validateSetupForm() {
  const btn = document.getElementById('btn-start-measure');
  const hint = document.getElementById('start-validation-hint');

  if (state.offline) {
    btn.disabled = true;
    hint.textContent = 'Đang không có kết nối mạng — bạn chưa thể đo lúc này.';
    return false;
  }
  if (!state.consented) {
    btn.disabled = true;
    hint.textContent = 'Bạn cần đồng ý chính sách quyền riêng tư trước khi bắt đầu đo.';
    return false;
  }
  if (state.rateLimitRemaining > 0) {
    btn.disabled = true;
    hint.textContent = `Bạn đo quá nhanh, vui lòng chờ ${state.rateLimitRemaining} giây rồi đo lại.`;
    return false;
  }

  const isp = document.getElementById('isp-select').value;
  const conn = document.getElementById('conn-type-select').value;
  const fixed = document.getElementById('fixed-line-select').value;

  if (!isp || !conn || !fixed) {
    btn.disabled = true;
    hint.textContent = 'Vui lòng chọn nhà mạng, cách kết nối và loại internet để bắt đầu.';
    return false;
  }
  if (isp === 'OTHER') {
    const cleaned = document.getElementById('isp-other-input').value.trim().replace(/\s+/g, ' ');
    if (cleaned.length < 2 || !document.getElementById('isp-other-error').classList.contains('hidden')) {
      btn.disabled = true;
      hint.textContent = 'Vui lòng nhập tên nhà mạng khác (2–50 ký tự).';
      return false;
    }
  }
  if (state.locationMode === 'MANUAL') {
    if (!state.manualLocation || !state.manualH3Index) {
      btn.disabled = true;
      hint.textContent = 'Vui lòng chọn Phường/Xã và chạm chọn 1 ô ~175 m trên bản đồ (hoặc chọn Không chia sẻ vị trí).';
      return false;
    }
  }

  btn.disabled = false;
  hint.textContent = state.locationMode === 'GPS' && !state.gpsH3Index
    ? 'Mẹo: Chúng tôi sẽ tự lấy khu vực ~175 m của bạn khi bạn bấm Bắt đầu đo.'
    : 'Sẵn sàng! Nhấn để bắt đầu đo mạng.';
  return true;
}

// ========== SPEED TEST ENGINE (Ping -> Jitter -> Download -> Upload) ==========
function switchMeasureState(uiState) {
  state.measureUiState = uiState;
  ['setup', 'queued', 'running', 'interrupted', 'result'].forEach((s) => {
    document.getElementById(`measure-state-${s}`).classList.toggle('hidden', s.toUpperCase() !== uiState);
  });
}

function getSelectedLocationPayload() {
  if (state.locationMode === 'GPS') {
    if (!state.gpsH3Index || !state.gpsLocation) {
      applyGpsResult(DEFAULT_GPS_CENTER, true);
    }
    const g = state.gpsLocation;
    const placeTxt = g.wardName ? `${g.wardName}, ${g.provinceName}` : g.provinceName;
    return {
      type: 'GPS',
      h3Index: g.h3Index,
      provinceCode: g.provinceCode,
      provinceName: g.provinceName,
      wardCode: g.wardCode,
      wardName: g.wardName,
      label: `${placeTxt} (ước lượng ~175 m)`,
    };
  }
  if (state.locationMode === 'MANUAL') {
    const m = state.manualLocation || {};
    return {
      type: 'MANUAL',
      h3Index: state.manualH3Index,
      provinceCode: m.provinceCode || '',
      provinceName: m.provinceName || '',
      wardCode: m.wardCode || '',
      wardName: m.wardName || '',
      label: `${m.wardName || ''}, ${m.provinceName || ''} (ô ~175 m tự chọn)`,
    };
  }
  return { type: 'NONE', label: 'Không chia sẻ vị trí' };
}

function startMeasurementFlow() {
  if (!validateSetupForm()) return;
  document.getElementById('recover-banner').classList.add('hidden');

  const scenario = document.getElementById('qa-measure-scenario').value;
  if (scenario === 'RATE_LIMIT') {
    triggerRateLimit();
    return;
  }

  const isp = document.getElementById('isp-select').value;
  const ispOther = isp === 'OTHER' ? document.getElementById('isp-other-input').value.trim().replace(/\s+/g, ' ') : null;
  const connectionType = document.getElementById('conn-type-select').value;
  const fixedLineType = document.getElementById('fixed-line-select').value;
  saveRememberedConnection({ isp, ispOther, connectionType, fixedLineType });

  const loc = getSelectedLocationPayload();
  const sessionId = 'SES-' + Math.random().toString(36).substring(2, 8).toUpperCase();

  state.activeSession = {
    id: sessionId,
    scenario,
    createdAt: Date.now(),
    expiresAt: Date.now() + 10 * 60 * 1000, // 10 phút (DL-019)
    connection: { isp, ispOther, connectionType, fixedLineType },
    location: loc,
    phaseIndex: 0,
    metrics: {
      ping: { value: null, status: 'NOT_RUN' },
      jitter: { value: null, status: 'NOT_RUN' },
      download: { value: null, status: 'NOT_RUN' },
      upload: { value: null, status: 'NOT_RUN' },
    },
    surveySubmitted: false,
    surveyRating: null,
    surveyActivities: [],
  };

  startSessionExpiryTicker();
  saveActiveSession();

  if (scenario === 'QUEUED' || scenario === 'QUEUED_TIMEOUT') {
    enterQueuedState();
  } else {
    beginRunningPhases();
  }
}

function saveActiveSession() {
  try {
    if (!state.activeSession || state.activeSession.status) {
      sessionStorage.removeItem(STORAGE_KEYS.ACTIVE_SESSION);
      return;
    }
    const copy = { ...state.activeSession };
    delete copy._liveBucketRef;
    sessionStorage.setItem(STORAGE_KEYS.ACTIVE_SESSION, JSON.stringify(copy));
  } catch (_) {}
}

function clearActiveSession() {
  try { sessionStorage.removeItem(STORAGE_KEYS.ACTIVE_SESSION); } catch (_) {}
}

function restoreActiveSessionIfValid() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEYS.ACTIVE_SESSION);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (!saved || Date.now() >= saved.expiresAt || saved.status) {
      clearActiveSession();
      return;
    }
    const hasAnyMetric = Object.values(saved.metrics || {}).some((m) => m.status === 'OK');
    if (!hasAnyMetric) {
      clearActiveSession();
      return;
    }
    state.activeSession = saved;
    document.getElementById('recover-banner').classList.remove('hidden');
    startSessionExpiryTicker();
  } catch (_) {}
}

function triggerRateLimit() {
  const cooldown = 15;
  state.rateLimitRemaining = cooldown;
  const banner = document.getElementById('rate-limit-banner');
  const msg = document.getElementById('rate-limit-msg');
  const cd = document.getElementById('rate-limit-countdown');
  banner.classList.remove('hidden');
  msg.innerHTML = `<strong>Chạm giới hạn tần suất:</strong> Vui lòng chờ hết khoảng nghỉ (${cooldown} giây) trước khi thực hiện lượt đo mới.`;
  cd.textContent = formatSec(state.rateLimitRemaining);
  validateSetupForm();

  clearInterval(state.rateLimitInterval);
  state.rateLimitInterval = setInterval(() => {
    state.rateLimitRemaining--;
    cd.textContent = formatSec(Math.max(0, state.rateLimitRemaining));
    validateSetupForm();
    if (state.rateLimitRemaining <= 0) {
      clearInterval(state.rateLimitInterval);
      banner.classList.add('hidden');
      document.getElementById('qa-measure-scenario').value = 'NORMAL';
      validateSetupForm();
      showToast('Hết thời gian chờ — Bạn có thể đo lại!');
    }
  }, 1000);
}

// X7: QUEUED state (Poll 3s, Max 60s)
function enterQueuedState() {
  switchMeasureState('QUEUED');
  const isTimeoutScenario = state.activeSession?.scenario === 'QUEUED_TIMEOUT';
  const maxQueue = 20;
  let pos = isTimeoutScenario ? 14 : 2;
  let secs = isTimeoutScenario ? 5 : 60;
  document.getElementById('queue-pos-val').textContent = `#${pos} / ${maxQueue}`;
  document.getElementById('queue-timer-val').textContent = formatSec(secs);

  clearInterval(state.queueInterval);
  state.queueInterval = setInterval(() => {
    secs--;
    document.getElementById('queue-timer-val').textContent = formatSec(Math.max(0, secs));
    if (isTimeoutScenario) {
      if (secs <= 0) {
        clearInterval(state.queueInterval);
        clearInterval(state.expiryInterval);
        state.activeSession = null;
        document.getElementById('qa-measure-scenario').value = 'NORMAL';
        switchMeasureState('SETUP');
        validateSetupForm();
        showToast('Máy chủ đo vẫn đang bận quá 60 giây. Bạn vui lòng thử lại sau ít phút.');
      }
      return;
    }
    if (secs === 57) {
      pos = 1;
      document.getElementById('queue-pos-val').textContent = `#${pos} / ${maxQueue}`;
    }
    if (secs <= 54) {
      clearInterval(state.queueInterval);
      showToast('Đã tới lượt — bắt đầu đo mạng của bạn!');
      beginRunningPhases();
    }
  }, 1000);
}

function cancelQueuedSession() {
  clearInterval(state.queueInterval);
  clearInterval(state.expiryInterval);
  state.activeSession = null;
  clearActiveSession();
  switchMeasureState('SETUP');
  showToast('Đã hủy xếp hàng chờ.');
}

function beginRunningPhases() {
  const s = state.activeSession;
  if (!s) return;
  switchMeasureState('RUNNING');
  document.getElementById('recover-banner').classList.add('hidden');
  document.getElementById('running-session-id').textContent = s.id;

  const ispLabel = fmtIsp(s.connection);
  const connLabel = fmtConn(s.connection.connectionType);
  document.getElementById('running-context-chips').innerHTML = `
    <span class="badge badge-aqua">${ispLabel}</span>
    <span class="badge badge-aqua">${connLabel}</span>
    <span class="badge badge-muted">${s.location.label}</span>
  `;

  updateRunningStepperUI();
  runNextPhase();
}

const PHASES = [
  { key: 'ping', label: 'Đang đo độ trễ (Ping)...', unit: 'ms', color: '#a3d4d1', maxScale: 100 },
  { key: 'jitter', label: 'Đang đo độ ổn định (Jitter)...', unit: 'ms', color: '#e1aa70', maxScale: 30 },
  { key: 'download', label: 'Đang đo tốc độ tải xuống...', unit: 'Mbps', color: '#0c7eb4', maxScale: 110 },
  { key: 'upload', label: 'Đang đo tốc độ tải lên...', unit: 'Mbps', color: '#6da4aa', maxScale: 110 },
];

function runNextPhase() {
  const s = state.activeSession;
  if (!s || state.measureUiState !== 'RUNNING') return;

  while (s.phaseIndex < PHASES.length && s.metrics[PHASES[s.phaseIndex].key].status === 'OK') {
    s.phaseIndex++;
  }

  if (s.phaseIndex >= PHASES.length) {
    finalizeAndSubmit('COMPLETED');
    return;
  }

  const phase = PHASES[s.phaseIndex];
  updateRunningStepperUI();

  let targetVal = 0;
  if (phase.key === 'ping') targetVal = +(10 + Math.random() * 14).toFixed(1);
  if (phase.key === 'jitter') targetVal = +(1.5 + Math.random() * 4.5).toFixed(1);
  if (phase.key === 'download') {
    targetVal = s.scenario === 'CAPPED_DL' ? +(96.2 + Math.random() * 2.8).toFixed(1) : +(58 + Math.random() * 28).toFixed(1);
  }
  if (phase.key === 'upload') {
    targetVal = s.scenario === 'CAPPED_UL' ? +(95.8 + Math.random() * 3.1).toFixed(1) : +(42 + Math.random() * 26).toFixed(1);
  }

  const arc = document.getElementById('live-gauge-arc');
  document.getElementById('live-gauge-phase').textContent = phase.label;
  document.getElementById('live-gauge-unit').textContent = phase.unit;
  arc.setAttribute('stroke', phase.color);

  let ticks = 0;
  const totalTicks = 14;
  clearInterval(state.measureTimer);
  state.measureTimer = setInterval(() => {
    ticks++;
    const progress = ticks / totalTicks;
    const jittered = +(targetVal * (0.65 + 0.35 * progress) + (Math.random() - 0.5) * 2).toFixed(1);
    const displayVal = Math.max(0.5, jittered);
    document.getElementById('live-gauge-val').textContent = displayVal.toFixed(1);
    const ratio = Math.min(1, displayVal / phase.maxScale);
    arc.setAttribute('stroke-dashoffset', (345.5 * (1 - ratio)).toFixed(1));

    if (ticks >= totalTicks) {
      clearInterval(state.measureTimer);
      s.metrics[phase.key] = { value: targetVal, status: 'OK' };
      s.phaseIndex++;
      saveActiveSession();
      updateRunningStepperUI();
      setTimeout(runNextPhase, 250);
    }
  }, 110);
}

function updateRunningStepperUI() {
  const s = state.activeSession;
  if (!s) return;
  PHASES.forEach((p, idx) => {
    const el = document.getElementById(`step-${p.key}`);
    const valEl = document.getElementById(`step-val-${p.key}`);
    const m = s.metrics[p.key];
    el.className = 'step-item';
    if (m.status === 'OK') {
      el.classList.add('done');
      valEl.textContent = `${m.value} ${p.unit}`;
    } else if (m.status === 'FAILED') {
      el.classList.add('failed');
      valEl.textContent = 'Lỗi';
    } else if (idx === s.phaseIndex && state.measureUiState === 'RUNNING') {
      el.classList.add('active');
      valEl.textContent = '...';
    } else {
      valEl.textContent = '--';
    }
  });
}

function interruptMeasurement() {
  clearInterval(state.measureTimer);
  const s = state.activeSession;
  if (!s) return;
  if (s.phaseIndex < PHASES.length) {
    const curKey = PHASES[s.phaseIndex].key;
    if (s.metrics[curKey].status === 'NOT_RUN') {
      s.metrics[curKey].status = 'FAILED';
    }
  }
  saveActiveSession();
  showInterruptedState();
}

function showInterruptedState() {
  const s = state.activeSession;
  if (!s) return;
  document.getElementById('recover-banner').classList.add('hidden');
  switchMeasureState('INTERRUPTED');

  const okCount = Object.values(s.metrics).filter((m) => m.status === 'OK').length;
  document.getElementById('btn-submit-partial').disabled = okCount === 0;

  const grid = document.getElementById('interrupted-metrics-grid');
  grid.innerHTML = ['ping', 'jitter', 'download', 'upload'].map((k) => renderMetricCardHtml(k, s.metrics[k])).join('');
}

function resumeMeasurement() {
  const s = state.activeSession;
  if (!s) return;
  if (Date.now() >= s.expiresAt) {
    showToast('Phiên đo đã quá hạn 10 phút. Vui lòng tạo phiên mới.');
    resetToSetup();
    return;
  }
  // Reset failed phase back to NOT_RUN so it runs again
  Object.keys(s.metrics).forEach((k) => {
    if (s.metrics[k].status === 'FAILED') s.metrics[k].status = 'NOT_RUN';
  });
  s.phaseIndex = 0;
  beginRunningPhases();
}

function confirmCancelSession() {
  openConfirmModal(
    'Hủy phiên đo hiện tại?',
    'Các chỉ số vừa đo dở dang sẽ không được gửi lên hệ thống.',
    () => {
      clearInterval(state.measureTimer);
      clearInterval(state.expiryInterval);
      state.activeSession = null;
      clearActiveSession();
      document.getElementById('recover-banner').classList.add('hidden');
      switchMeasureState('SETUP');
      showToast('Đã hủy phiên đo.');
    }
  );
}

function submitPartialResult() {
  finalizeAndSubmit('PARTIAL');
}

function attachLiveBucketToMap(entry) {
  if (!entry || !entry.h3Index || !Array.isArray(entry.bucket)) return null;
  let targetCell = MAP_H3_CELLS.find((c) => c.id === entry.h3Index);
  if (!targetCell) {
    targetCell = {
      id: entry.h3Index,
      provinceCode: entry.provinceCode || '79',
      provinceName: entry.provinceName || 'Thành phố Hồ Chí Minh',
      wardCode: entry.wardCode || '26740',
      wardName: entry.wardName || 'Khu vực mới đo',
      ispMatch: [],
      connMatch: [],
      daysAgo: 0,
      gpsRatio: 1.0,
      sources: { REAL: { complete: 0, partialDl: 0, dl: 0, ul: 0, ping: 0, jitter: 0, surveys: 0, avgStar: 0 }, SIMULATED: { complete: 0, partialDl: 0, dl: 0, ul: 0, ping: 0, jitter: 0, surveys: 0, avgStar: 0 }, PUBLIC: { complete: 0, partialDl: 0, dl: 0, ul: 0, ping: 0, jitter: 0, surveys: 0, avgStar: 0 } },
      buckets: [],
    };
    MAP_H3_CELLS.push(targetCell);
  }
  targetCell.buckets = targetCell.buckets || [];
  targetCell.buckets.push(entry.bucket);
  return entry.bucket;
}

function loadPersistedLiveBuckets() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.LIVE_BUCKETS);
    if (!raw) return;
    const entries = JSON.parse(raw);
    if (Array.isArray(entries)) {
      entries.forEach((entry) => attachLiveBucketToMap(entry));
    }
  } catch (_) {}
}

function savePersistedLiveBucket(entry) {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.LIVE_BUCKETS);
    const list = raw ? JSON.parse(raw) : [];
    list.push(entry);
    localStorage.setItem(STORAGE_KEYS.LIVE_BUCKETS, JSON.stringify(list.slice(-100)));
  } catch (_) {}
}

function updatePersistedLiveBucketSurvey(sessionId, rating) {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.LIVE_BUCKETS);
    if (!raw) return;
    const list = JSON.parse(raw);
    const hit = list.find((e) => e.sessionId === sessionId);
    if (hit && Array.isArray(hit.bucket)) {
      hit.bucket[13] += 1;
      hit.bucket[14] += rating;
      localStorage.setItem(STORAGE_KEYS.LIVE_BUCKETS, JSON.stringify(list));
    }
  } catch (_) {}
}

// Backend-simulated evaluation of CAPPED (>= 95% of 100 Mbps) & saving to local history (X6) + cập nhật +1 bản đồ bền vững
function finalizeAndSubmit(sessionStatus) {
  const s = state.activeSession;
  if (!s) return;
  clearInterval(state.measureTimer);
  clearActiveSession();
  document.getElementById('recover-banner').classList.add('hidden');

  // Server evaluates CAPPED on Download & Upload (DL-022 / DL-023)
  const capThreshold = BANDWIDTH_CAP_MBPS * CAPPED_RATIO;
  const cappedDirs = [];
  if (s.metrics.download.status === 'OK' && s.metrics.download.value >= capThreshold) {
    s.metrics.download.status = 'CAPPED';
    cappedDirs.push('Download');
  }
  if (s.metrics.upload.status === 'OK' && s.metrics.upload.value >= capThreshold) {
    s.metrics.upload.status = 'CAPPED';
    cappedDirs.push('Upload');
  }

  s.status = sessionStatus;
  s.measuredAt = new Date().toLocaleString('vi-VN');
  s.cappedDirs = cappedDirs;

  // Cộng +1 bản ghi REAL trực tiếp vào dữ liệu bản đồ & lưu localStorage để giữ nguyên khi F5
  if (s.location && s.location.type !== 'NONE' && s.location.h3Index) {
    const m = s.metrics;
    const isCompleteValid = sessionStatus === 'COMPLETED' && m.download.status !== 'CAPPED' && m.upload.status !== 'CAPPED';
    const ispIdx = Math.max(0, GEO_ENUMS.isp.indexOf(s.connection.isp));
    const connIdx = Math.max(0, GEO_ENUMS.conn.indexOf(s.connection.connectionType));
    const newBucket = [
      0, // REAL
      ispIdx,
      connIdx,
      0, // ageBucket <= 7 ngày
      isCompleteValid ? 1 : 0,
      m.ping.status === 'OK' ? 1 : 0,
      m.ping.status === 'OK' ? +(m.ping.value || 0).toFixed(1) : 0,
      m.jitter.status === 'OK' ? 1 : 0,
      m.jitter.status === 'OK' ? +(m.jitter.value || 0).toFixed(1) : 0,
      m.download.status === 'OK' ? 1 : 0,
      m.download.status === 'OK' ? +(m.download.value || 0).toFixed(1) : 0,
      m.upload.status === 'OK' ? 1 : 0,
      m.upload.status === 'OK' ? +(m.upload.value || 0).toFixed(1) : 0,
      0,
      0,
    ];
    const entry = {
      sessionId: s.id,
      h3Index: s.location.h3Index,
      provinceCode: s.location.provinceCode || '79',
      provinceName: s.location.provinceName || 'Thành phố Hồ Chí Minh',
      wardCode: s.location.wardCode || '26740',
      wardName: s.location.wardName || 'Khu vực mới đo',
      bucket: newBucket,
    };
    s._liveBucketRef = attachLiveBucketToMap(entry);
    savePersistedLiveBucket(entry);
    if (userLeafletMap && state.currentScreen === 'map') renderMap(false);
  }

  // Save to local history (Rolling 200 items — X6)
  state.history.unshift({
    id: s.id,
    measuredAt: s.measuredAt,
    status: s.status,
    connection: { ...s.connection },
    location: { ...s.location },
    metrics: JSON.parse(JSON.stringify(s.metrics)),
    cappedDirs: [...cappedDirs],
    surveySubmitted: false,
    surveyRating: null,
    surveyActivities: [],
  });
  if (state.history.length > MAX_HISTORY_ITEMS) {
    state.history = state.history.slice(0, MAX_HISTORY_ITEMS);
  }
  persistHistory();
  renderResultScreen();
  showToast(sessionStatus === 'COMPLETED' ? 'Đã lưu kết quả đo của bạn!' : 'Đã gửi kết quả đo một phần của bạn!');
}

function renderResultScreen() {
  const s = state.activeSession;
  switchMeasureState('RESULT');

  document.getElementById('res-session-id').textContent = s.id;
  document.getElementById('res-timestamp').textContent = s.measuredAt;

  const badge = document.getElementById('res-session-badge');
  badge.className = s.status === 'COMPLETED' ? 'badge badge-success' : 'badge badge-warning';
  badge.textContent = s.status === 'COMPLETED' ? 'HOÀN TẤT' : 'ĐO MỘT PHẦN';

  const cappedBanner = document.getElementById('res-capped-banner');
  if (s.cappedDirs.length > 0) {
    document.getElementById('capped-dirs').textContent = s.cappedDirs.map((d) => (d === 'Download' ? 'tải xuống' : 'tải lên')).join(' và ');
    cappedBanner.classList.remove('hidden');
  } else {
    cappedBanner.classList.add('hidden');
  }

  document.getElementById('res-metrics-grid').innerHTML = ['download', 'upload', 'ping', 'jitter']
    .map((k) => renderMetricCardHtml(k, s.metrics[k]))
    .join('');

  const ispText = fmtIsp(s.connection);
  document.getElementById('res-meta-summary').innerHTML = `
    <div><span class="text-muted">Nhà mạng:</span> <strong>${ispText}</strong></div>
    <div><span class="text-muted">Kết nối:</span> <strong>${fmtConn(s.connection.connectionType)} · ${fmtFixed(s.connection.fixedLineType)}</strong></div>
    <div><span class="text-muted">Khu vực của bạn:</span> <strong>${s.location.label}</strong></div>
  `;
  const viewMapBtn = document.getElementById('btn-result-view-map');
  if (viewMapBtn) {
    viewMapBtn.classList.toggle('hidden', s.location.type === 'NONE');
  }

  // Reset Survey UI & timer box
  state.selectedStar = 0;
  state.selectedActivities.clear();
  updateSurveyStarsUI();
  updateSurveyActivityChipsUI();
  const timerBox = document.querySelector('#survey-card .survey-timer-box');
  if (timerBox) {
    const remSec = Math.max(0, Math.floor((s.expiresAt - Date.now()) / 1000));
    timerBox.innerHTML = `<span class="text-xs text-muted">Còn hạn</span><strong id="survey-countdown" class="mono">${formatSec(remSec)}</strong>`;
  }
  document.getElementById('survey-error').classList.add('hidden');
  document.getElementById('survey-form-body').classList.remove('hidden');
  document.getElementById('survey-done-body').classList.add('hidden');
}

function renderMetricCardHtml(key, data) {
  const meta = {
    download: { title: 'Tải xuống (Download)', unit: 'Mbps', cls: 'm-download', hint: 'Tốc độ tải xuống — ảnh hưởng xem video, lướt web' },
    upload: { title: 'Tải lên (Upload)', unit: 'Mbps', cls: 'm-upload', hint: 'Tốc độ tải lên — ảnh hưởng gọi video, gửi tệp' },
    ping: { title: 'Độ trễ (Ping)', unit: 'ms', cls: 'm-ping', hint: 'Mạng phản hồi nhanh hay chậm — càng thấp càng nhạy' },
    jitter: { title: 'Độ ổn định (Jitter)', unit: 'ms', cls: 'm-jitter', hint: 'Mạng có ổn định không — càng thấp càng ít giật, lag' },
  }[key];

  const badgeMap = {
    OK: '<span class="badge badge-success">Đã đo</span>',
    CAPPED: '<span class="badge badge-capped" title="Tốc độ đã gần bằng mức tối đa của máy chủ đo">Chạm giới hạn</span>',
    FAILED: '<span class="badge badge-error">Đo lỗi</span>',
    NOT_RUN: '<span class="badge badge-muted">Chưa đo</span>',
  };

  const valText = data.value !== null ? data.value.toFixed(1) : '--';
  return `
    <div class="metric-card ${meta.cls}">
      <div class="mc-top">
        <span class="mc-name">${meta.title} <span class="info-tip" tabindex="0" data-tip="${meta.hint}">?</span></span>
        ${badgeMap[data.status] || ''}
      </div>
      <div>
        <span class="mc-val mono">${valText}</span>
        <span class="mc-unit mono">${data.value !== null ? meta.unit : ''}</span>
      </div>
      <div class="mc-sub">${meta.hint}</div>
    </div>
  `;
}

// ========== SURVEY (WU-F18 / DL-027 / DL-036 / X3 / X4) ==========
function selectStar(n) {
  state.selectedStar = n;
  updateSurveyStarsUI();
}

function updateSurveyStarsUI() {
  const labels = ['', '1 — Rất kém', '2 — Kém', '3 — Bình thường', '4 — Tốt', '5 — Rất hài lòng'];
  document.querySelectorAll('.star-btn').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.star) <= state.selectedStar);
  });
  document.getElementById('star-label').textContent = state.selectedStar ? labels[state.selectedStar] : 'Chưa chọn';
}

function toggleSurveyActivity(code) {
  if (code === 'NO_ISSUE') {
    if (state.selectedActivities.has('NO_ISSUE')) {
      state.selectedActivities.delete('NO_ISSUE');
    } else {
      state.selectedActivities.clear();
      state.selectedActivities.add('NO_ISSUE');
    }
  } else {
    state.selectedActivities.delete('NO_ISSUE');
    if (state.selectedActivities.has(code)) {
      state.selectedActivities.delete(code);
    } else {
      state.selectedActivities.add(code);
    }
  }
  updateSurveyActivityChipsUI();
}

function updateSurveyActivityChipsUI() {
  document.querySelectorAll('.act-chip').forEach((btn) => {
    btn.classList.toggle('selected', state.selectedActivities.has(btn.dataset.code));
  });
}

function submitSurvey() {
  const s = state.activeSession;
  const errEl = document.getElementById('survey-error');
  if (!s || Date.now() >= s.expiresAt) {
    showSurveyExpired();
    return;
  }
  if (state.selectedStar < 1) {
    errEl.textContent = 'Vui lòng chọn mức độ hài lòng từ 1 đến 5 sao.';
    errEl.classList.remove('hidden');
    return;
  }
  if (state.selectedActivities.size === 0) {
    errEl.textContent = 'Vui lòng chọn ít nhất 1 hoạt động bị ảnh hưởng, hoặc chọn "Không gặp vấn đề".';
    errEl.classList.remove('hidden');
    return;
  }

  errEl.classList.add('hidden');
  s.surveySubmitted = true;
  s.surveyRating = state.selectedStar;
  s.surveyActivities = Array.from(state.selectedActivities);
  if (s._liveBucketRef) {
    s._liveBucketRef[13] += 1;
    s._liveBucketRef[14] += s.surveyRating;
    updatePersistedLiveBucketSurvey(s.id, s.surveyRating);
  }

  // Sync to local history item
  const hItem = state.history.find((h) => h.id === s.id);
  if (hItem) {
    hItem.surveySubmitted = true;
    hItem.surveyRating = s.surveyRating;
    hItem.surveyActivities = [...s.surveyActivities];
    persistHistory();
  }

  stopSurveyCountdown('✓ Đã gửi', 'badge-success');
  document.getElementById('survey-form-body').classList.add('hidden');
  const doneEl = document.getElementById('survey-done-body');
  doneEl.removeAttribute('style');
  doneEl.className = 'survey-done';
  doneEl.innerHTML = `
    <div style="font-size:28px;">🎉</div>
    <strong>Cảm ơn bạn đã gửi khảo sát!</strong>
    <p style="margin:6px 0 0; font-size:13px;">Đánh giá <strong>${s.surveyRating}/5 ★</strong> của bạn đã được gửi kèm lượt đo <span class="mono">${s.id}</span>.</p>
  `;
  doneEl.classList.remove('hidden');
  showToast('Đã gửi phiếu khảo sát thành công!');
}

function skipSurvey() {
  if (state.activeSession) state.activeSession.surveySkipped = true;
  stopSurveyCountdown('Đã bỏ qua', 'badge-muted');
  document.getElementById('survey-form-body').classList.add('hidden');
  const doneEl = document.getElementById('survey-done-body');
  doneEl.removeAttribute('style');
  doneEl.className = 'survey-done';
  doneEl.style.background = '#F8FAFC';
  doneEl.style.borderColor = '#CBD5E1';
  doneEl.style.color = '#475569';
  doneEl.innerHTML = 'Bạn đã bỏ qua khảo sát cho lượt đo này. Kết quả đo của bạn vẫn được lưu đầy đủ.';
  doneEl.classList.remove('hidden');
}

function showSurveyExpired() {
  stopSurveyCountdown('Hết hạn', 'badge-error');
  document.getElementById('survey-form-body').classList.add('hidden');
  const doneEl = document.getElementById('survey-done-body');
  doneEl.removeAttribute('style');
  doneEl.className = 'survey-done expired';
  doneEl.innerHTML = '⏱️ Lượt đo này đã quá 10 phút nên không thể gửi khảo sát nữa.';
  doneEl.classList.remove('hidden');
}

function stopSurveyCountdown(label, badgeClass) {
  clearInterval(state.expiryInterval);
  const timerBox = document.querySelector('#survey-card .survey-timer-box');
  if (timerBox) {
    timerBox.innerHTML = `<span class="badge ${badgeClass}">${label}</span>`;
  }
}

function startSessionExpiryTicker() {
  clearInterval(state.expiryInterval);
  state.expiryInterval = setInterval(() => {
    const s = state.activeSession;
    if (!s || s.surveySubmitted || s.surveySkipped) {
      clearInterval(state.expiryInterval);
      return;
    }
    const remSec = Math.max(0, Math.floor((s.expiresAt - Date.now()) / 1000));
    const txt = formatSec(remSec);
    document.getElementById('running-expiry').textContent = txt;
    document.getElementById('interrupted-expiry').textContent = txt;
    const scEl = document.getElementById('survey-countdown');
    if (scEl) scEl.textContent = txt;
    if (remSec <= 0) {
      clearInterval(state.expiryInterval);
      clearActiveSession();
      document.getElementById('recover-banner').classList.add('hidden');
      if (state.measureUiState === 'RESULT' && !s.surveySubmitted && !s.surveySkipped) {
        showSurveyExpired();
      }
    }
  }, 1000);
}

function resetToSetup() {
  clearInterval(state.measureTimer);
  clearInterval(state.expiryInterval);
  state.activeSession = null;
  clearActiveSession();
  switchMeasureState('SETUP');
  validateSetupForm();
}

// ========== QUALITY MAP (WU-S02 / DL-023..DL-026 / DL-041 / DL-048 / DL-055) ==========
function getUserTargetH3Res(zoom) {
  if (zoom >= 12) return 9;
  if (zoom >= 11) return 8;
  if (zoom >= 10) return 7;
  if (zoom >= 9) return 6;
  if (zoom >= 8) return 5;
  return 4;
}

function getClusterRadiusLabel(res) {
  return {
    9: '~175 m',
    8: '~460 m',
    7: '~1,4 km',
    6: '~3,7 km',
    5: '~9,8 km',
    4: '~26 km',
  }[res] || '~175 m';
}

function setMapLayer(layer) {
  state.mapLayer = layer;
  document.getElementById('layer-btn-h3').classList.toggle('active', layer === 'H3');
  document.getElementById('layer-btn-ward').classList.toggle('active', layer === 'WARD');
  document.getElementById('layer-desc').textContent =
    layer === 'H3'
      ? 'Hiển thị theo ô lục giác ~175 m và tự động gom cụm gọn khi bạn thu nhỏ bản đồ.'
      : 'Hiển thị tổng quan theo ranh giới Phường/Xã (tổng hợp 100% các ô trong phường).';
  clearUserHighlightLayer();
  closeMapDetail();
  renderMap();
}

function setMapMetric(metric) {
  state.mapMetric = metric;
  document.querySelectorAll('.metric-pill').forEach((b) => {
    b.classList.toggle('active', b.dataset.metric === metric);
  });
  renderMap();
}

function lerpRgbStops(stops, t) {
  const clamp = Math.max(0, Math.min(1, t));
  const scaled = clamp * (stops.length - 1);
  const idx = Math.min(stops.length - 2, Math.floor(scaled));
  const frac = scaled - idx;
  const [r1, g1, b1] = stops[idx];
  const [r2, g2, b2] = stops[idx + 1];
  const r = Math.round(r1 + (r2 - r1) * frac);
  const g = Math.round(g1 + (g2 - g1) * frac);
  const b = Math.round(b1 + (b2 - b1) * frac);
  return `rgb(${r}, ${g}, ${b})`;
}

function interpolateMetricColor(metric, val, minV, maxV) {
  const t = maxV === minV ? 0.6 : Math.max(0, Math.min(1, (val - minV) / (maxV - minV)));
  if (metric === 'download') return lerpRgbStops([[215, 239, 247], [12, 126, 180]], 0.2 + 0.8 * t);
  if (metric === 'upload') return lerpRgbStops([[220, 238, 235], [74, 137, 144]], 0.2 + 0.8 * t);
  if (metric === 'ping') return lerpRgbStops([[43, 138, 137], [163, 212, 209], [225, 170, 112]], t);
  return lerpRgbStops([[74, 137, 144], [163, 212, 209], [225, 170, 112], [217, 119, 6]], t);
}

function ensureUserLeafletMap() {
  if (userLeafletMap || typeof L === 'undefined') return;
  const host = document.getElementById('user-leaflet-map');
  if (!host || host.offsetWidth === 0 || host.offsetHeight === 0) return;
  const natCfg = getNationalViewConfig();
  userLeafletMap = L.map(host, {
    preferCanvas: true,
    zoomControl: false,
    zoomSnap: 0.5,
    minZoom: 4.5,
    maxZoom: 18,
    maxBounds: getVietnamMaxBounds(),
    maxBoundsViscosity: 0.9,
    attributionControl: false,
  }).setView(natCfg.center, natCfg.zoom);

  addBaseTileLayerWithFallback(userLeafletMap);
  addVietnamHighlightMask(userLeafletMap, { drawStroke: false });

  if (GEO_DATA.provincesGeoJson && GEO_DATA.provincesGeoJson.features) {
    const getProvOutlineStyle = () => {
      const z = userLeafletMap.getZoom();
      return z >= 11
        ? { color: '#6da4aa', weight: 0.8, opacity: 0.28, fillOpacity: 0 }
        : { color: '#6da4aa', weight: 1.0, opacity: 0.6, fillOpacity: 0 };
    };
    userProvinceOutlineLayer = L.geoJSON(GEO_DATA.provincesGeoJson, {
      interactive: false,
      style: getProvOutlineStyle,
    }).addTo(userLeafletMap);
    userLeafletMap.on('zoomend', () => {
      if (userProvinceOutlineLayer) userProvinceOutlineLayer.setStyle(getProvOutlineStyle());
    });
  }

  userSovereigntyLayer = createSovereigntyLayer(userLeafletMap);
  userBoundaryLayer = L.layerGroup().addTo(userLeafletMap);
  userDataLayer = L.layerGroup().addTo(userLeafletMap);
  userHighlightLayer = L.layerGroup().addTo(userLeafletMap);

  // Tự động gom cụm ô lục giác Res 4 -> 9 & tự động hiện viền Phường/Xã theo mức zoom / khung nhìn
  lastRenderedUserH3Res = getUserTargetH3Res(userLeafletMap.getZoom());
  userLeafletMap.on('zoomend', () => {
    syncWardZoomHint();
    const provFilter = document.getElementById('filter-province')?.value || 'ALL';
    if (state.mapLayer === 'H3') {
      const nowRes = getUserTargetH3Res(userLeafletMap.getZoom());
      if (nowRes !== lastRenderedUserH3Res) {
        lastRenderedUserH3Res = nowRes;
        renderMap(false);
        return;
      }
    }
    if (provFilter === 'ALL') {
      renderUserBoundaryLayers('ALL', 'ALL', 1, lastRenderedDataWardCodes, true);
    }
  });
  userLeafletMap.on('moveend', () => {
    const provFilter = document.getElementById('filter-province')?.value || 'ALL';
    if (provFilter !== 'ALL' || userLeafletMap.getZoom() < AUTO_WARD_BOUNDARY_MIN_ZOOM) return;
    clearTimeout(userViewportBoundaryTimer);
    userViewportBoundaryTimer = setTimeout(() => {
      const curProv = document.getElementById('filter-province')?.value || 'ALL';
      if (curProv === 'ALL' && userLeafletMap && userLeafletMap.getZoom() >= AUTO_WARD_BOUNDARY_MIN_ZOOM) {
        renderUserBoundaryLayers('ALL', 'ALL', 1, lastRenderedDataWardCodes, true);
      }
    }, 120);
  });
}

function featureIntersectsLatLngBounds(feature, bounds) {
  if (!feature || !bounds) return false;
  const [minLng, minLat, maxLng, maxLat] = getFeatureBBox(feature);
  return !(maxLng < bounds.getWest() || minLng > bounds.getEast() || maxLat < bounds.getSouth() || minLat > bounds.getNorth());
}

function addWardBoundaryFeaturesToLayer(features, dataWardCodes) {
  if (!userBoundaryLayer || !features || !features.length) return;
  if (state.mapLayer === 'H3') {
    L.geoJSON(
      { type: 'FeatureCollection', features },
      {
        interactive: false,
        style: { color: '#6da4aa', weight: 0.75, opacity: 0.38, fillOpacity: 0 },
      }
    ).addTo(userBoundaryLayer);
  } else if (state.mapLayer === 'WARD') {
    const underThresholdFeatures = features.filter(
      (f) => !dataWardCodes.has(f.properties && f.properties.code)
    );
    if (underThresholdFeatures.length > 0) {
      const baseWardStyle = {
        color: '#6da4aa',
        weight: 0.9,
        opacity: 0.55,
        fillColor: '#F4F9F9',
        fillOpacity: 0.08,
      };
      L.geoJSON(
        { type: 'FeatureCollection', features: underThresholdFeatures },
        {
          interactive: true,
          style: baseWardStyle,
          onEachFeature: (feature, layer) => {
            const props = feature.properties || {};
            const wName = props.fullName || props.name || 'Phường/Xã';
            const pObj = PROVINCES_SAMPLE.find((p) => p.code === props.parentCode);
            const pName = pObj ? pObj.name : (props.parentCode || '');
            layer.bindTooltip(
              `<strong>${escapeHtml(wName)}</strong>${pName ? ` (${escapeHtml(pName)})` : ''}<br/><span style="color:#4A6572;">Chưa đủ dữ liệu hiển thị (cần ≥ 5 lượt hoàn tất)</span>`,
              { sticky: true, className: 'ns-map-tooltip' }
            );
            layer.on('mouseover', () => {
              layer.setStyle({ weight: 1.5, opacity: 0.85, fillColor: '#a3d4d1', fillOpacity: 0.2 });
            });
            layer.on('mouseout', () => {
              layer.setStyle(baseWardStyle);
            });
          },
        }
      ).addTo(userBoundaryLayer);
    }
  }
}

function renderUserBoundaryLayers(provFilter, wardFilter, computedLen, dataWardCodes, bringDataToFront = false) {
  if (!userBoundaryLayer) return;
  userBoundaryLayer.clearLayers();

  if (provFilter !== 'ALL') {
    const provWardsFc = GEO_DATA.wardsGeoJsonByProvince && GEO_DATA.wardsGeoJsonByProvince[provFilter];
    if (provWardsFc && Array.isArray(provWardsFc.features) && provWardsFc.features.length) {
      addWardBoundaryFeaturesToLayer(provWardsFc.features, dataWardCodes);
    }

    const pFeat = getProvinceFeatureByCode(provFilter);
    if (pFeat) {
      L.geoJSON(pFeat, {
        interactive: false,
        style: { color: '#0c7eb4', weight: 1.6, opacity: 0.75, dashArray: '5 4', fillOpacity: 0 },
      }).addTo(userBoundaryLayer);
    }
    if (wardFilter !== 'ALL') {
      const wFeat = getWardFeatureByCode(provFilter, wardFilter);
      if (wFeat) {
        L.geoJSON(wFeat, {
          interactive: false,
          style: {
            color: '#0c7eb4',
            weight: 2.2,
            dashArray: '6 4',
            fillColor: '#a3d4d1',
            fillOpacity: computedLen === 0 ? 0.16 : 0.04,
          },
        }).addTo(userBoundaryLayer);
      }
    }
  } else if (userLeafletMap && userLeafletMap.getZoom() >= AUTO_WARD_BOUNDARY_MIN_ZOOM) {
    const padBounds = userLeafletMap.getBounds().pad(0.08);
    const provFeats = (GEO_DATA.provincesGeoJson && GEO_DATA.provincesGeoJson.features) || [];
    const visibleWardFeatures = [];
    provFeats.forEach((pf) => {
      if (!featureIntersectsLatLngBounds(pf, padBounds)) return;
      const pCode = pf.properties && pf.properties.code;
      const wFc = pCode && GEO_DATA.wardsGeoJsonByProvince && GEO_DATA.wardsGeoJsonByProvince[pCode];
      if (!wFc || !Array.isArray(wFc.features)) return;
      wFc.features.forEach((wf) => {
        if (featureIntersectsLatLngBounds(wf, padBounds)) {
          visibleWardFeatures.push(wf);
        }
      });
    });
    if (visibleWardFeatures.length > 0) {
      addWardBoundaryFeaturesToLayer(visibleWardFeatures, dataWardCodes);
    }
  }

  if (bringDataToFront) {
    if (userDataLayer) userDataLayer.eachLayer((l) => l.bringToFront && l.bringToFront());
    if (userHighlightLayer) userHighlightLayer.eachLayer((l) => l.bringToFront && l.bringToFront());
  }
}

function clearUserHighlightLayer() {
  if (userHighlightLayer) userHighlightLayer.clearLayers();
}

function renderUserHighlightHex(h3Idx) {
  if (!userHighlightLayer || !isValidH3Index(h3Idx)) return;
  userHighlightLayer.clearLayers();
  const hex = L.polygon(h3.cellToBoundary(h3Idx), {
    color: '#e99a28',
    weight: 2.8,
    dashArray: '6 4',
    fillColor: '#e99a28',
    fillOpacity: 0.25,
  }).addTo(userHighlightLayer);
  hex.bindTooltip('Vị trí phiên đo của bạn (chưa đủ 5 lượt để hiện thống kê)', {
    permanent: true,
    direction: 'top',
    className: 'ns-map-tooltip',
  }).openTooltip();
}

function centerMapWithDrawerOffset(latlng, zoom, drawerOpen) {
  if (!userLeafletMap || !latlng) return;
  userLeafletMap.setView(latlng, zoom, { animate: false });
  if (drawerOpen && window.innerWidth >= 1024) {
    const pt = userLeafletMap.project(latlng, zoom);
    const shifted = userLeafletMap.unproject(L.point(pt.x + 190, pt.y), zoom);
    userLeafletMap.setView(shifted, zoom, { animate: false });
  }
}

function syncWardZoomHint() {
  const hint = document.getElementById('map-ward-hint');
  if (!hint || !userLeafletMap) return;
  const provFilter = document.getElementById('filter-province')?.value || 'ALL';
  const shouldShow = state.mapLayer === 'WARD' && provFilter === 'ALL' && userLeafletMap.getZoom() < AUTO_WARD_BOUNDARY_MIN_ZOOM;
  hint.classList.toggle('hidden', !shouldShow);
}

function buildClusteredH3Features(rawMatchingCells, targetRes, timeDays, ispFilter, connFilter) {
  lastClusterCoordsMap.clear();
  if (targetRes >= 9 || typeof h3 === 'undefined') {
    const out = [];
    rawMatchingCells.forEach((item) => {
      const stats = aggregateCellBuckets([item], timeDays, ispFilter, connFilter);
      if (!stats) return;
      out.push({
        item: {
          ...item,
          clusterRes: 9,
          displayTitle: `${item.wardName}, ${item.provinceName}`,
          displaySub: 'Ô khu vực lục giác ~175 m (ẩn vị trí nhà)',
        },
        stats,
      });
    });
    return out;
  }

  const clusterMap = new Map();
  rawMatchingCells.forEach((item) => {
    let parentId = item.id;
    try {
      parentId = h3.cellToParent(item.id, targetRes);
    } catch (_) {}
    if (!clusterMap.has(parentId)) {
      clusterMap.set(parentId, {
        id: parentId,
        provinceCode: item.provinceCode,
        provinceName: item.provinceName,
        provinceNames: [],
        wardCodes: new Set(),
        wardNames: [],
        cells: [],
        childCoords: [],
      });
    }
    const grp = clusterMap.get(parentId);
    grp.cells.push(item);
    grp.childCoords.push(h3.cellToLatLng(item.id));
    if (!grp.provinceNames.includes(item.provinceName)) {
      grp.provinceNames.push(item.provinceName);
    }
    if (!grp.wardCodes.has(item.wardCode)) {
      grp.wardCodes.add(item.wardCode);
      grp.wardNames.push(item.wardName);
    }
  });

  const radiusLabel = getClusterRadiusLabel(targetRes);
  const res = [];
  clusterMap.forEach((grp) => {
    const stats = aggregateCellBuckets(grp.cells, timeDays, ispFilter, connFilter);
    if (!stats) return;
    lastClusterCoordsMap.set(grp.id, { res: targetRes, coords: grp.childCoords });
    let displayTitle;
    if (grp.provinceNames.length > 1) {
      const extraProv = grp.provinceNames.length - 2;
      displayTitle = extraProv > 0
        ? `${grp.provinceNames.slice(0, 2).join(', ')} (+${extraProv} tỉnh/TP)`
        : grp.provinceNames.join(', ');
    } else {
      const extraWards = grp.wardNames.length - 2;
      const wardPreview = extraWards > 0
        ? `${grp.wardNames.slice(0, 2).join(', ')} (+${extraWards} khu vực)`
        : grp.wardNames.join(', ');
      displayTitle = `${wardPreview}, ${grp.provinceName}`;
    }
    res.push({
      item: {
        id: grp.id,
        provinceCode: grp.provinceCode,
        provinceName: grp.provinceName,
        wardCode: grp.cells[0].wardCode,
        wardName: displayTitle,
        clusterRes: targetRes,
        displayTitle,
        displaySub: `Khu vực gom nhóm (~${radiusLabel.replace(/^~/, '')}) · Gồm ${grp.cells.length} khu vực con`,
      },
      stats,
    });
  });
  return res;
}

function renderMap(shouldFitBounds = false) {
  ensureUserLeafletMap();
  const timeDays = Number(document.getElementById('filter-time').value);
  const provFilter = document.getElementById('filter-province').value;
  const wardFilter = document.getElementById('filter-ward').value;
  const connFilter = document.getElementById('filter-conn').value;
  const ispFilter = document.getElementById('filter-isp').value;

  const rawMatchingCells = MAP_H3_CELLS.filter((item) => {
    if (provFilter !== 'ALL' && item.provinceCode !== provFilter) return false;
    if (wardFilter !== 'ALL' && item.wardCode !== wardFilter) return false;
    return true;
  });

  // Điều chỉnh tầm nhìn TRƯỚC khi gom cụm để biết cấp lục giác theo mức zoom
  if (shouldFitBounds && userLeafletMap) {
    if (state.mapLayer === 'H3' && provFilter === '79' && wardFilter === 'ALL') {
      userLeafletMap.setView([10.778, 106.701], 13, { animate: false });
    } else if (provFilter === 'ALL') {
      const natCfg = getNationalViewConfig();
      userLeafletMap.setView(natCfg.center, natCfg.zoom, { animate: false });
    } else {
      const targetCoords = [];
      rawMatchingCells.forEach((item) => {
        if (state.mapLayer === 'H3' && typeof h3 !== 'undefined') {
          targetCoords.push(h3.cellToLatLng(item.id));
        } else if (state.mapLayer === 'WARD') {
          const wFeat = getWardFeatureByCode(item.provinceCode, item.wardCode);
          if (wFeat) {
            const b = L.geoJSON(wFeat).getBounds();
            if (b.isValid()) { targetCoords.push(b.getSouthWest()); targetCoords.push(b.getNorthEast()); }
          }
        }
      });
      if (targetCoords.length) {
        userLeafletMap.fitBounds(L.latLngBounds(targetCoords), {
          padding: [36, 36],
          maxZoom: state.mapLayer === 'H3' ? 14 : 13,
          animate: false,
        });
      } else {
        const fallbackFeat = wardFilter !== 'ALL'
          ? (getWardFeatureByCode(provFilter, wardFilter) || getProvinceFeatureByCode(provFilter))
          : getProvinceFeatureByCode(provFilter);
        if (fallbackFeat) {
          const fb = L.geoJSON(fallbackFeat).getBounds();
          if (fb.isValid()) {
            userLeafletMap.fitBounds(fb, {
              padding: [36, 36],
              maxZoom: wardFilter !== 'ALL' ? 14 : 11,
              animate: false,
            });
          }
        }
      }
    }
  }

  const targetRes = state.mapLayer === 'H3' && userLeafletMap
    ? getUserTargetH3Res(userLeafletMap.getZoom())
    : 9;
  lastRenderedUserH3Res = targetRes;

  const computedRaw = state.mapLayer === 'H3'
    ? buildClusteredH3Features(rawMatchingCells, targetRes, timeDays, ispFilter, connFilter)
    : buildWardAggregatesFromCells(rawMatchingCells, timeDays, ispFilter, connFilter);
  const computed = state.mapMetric === 'jitter'
    ? computedRaw.filter((c) => c.stats.nJitter > 0 && c.stats.jitter !== null)
    : computedRaw;

  const summaryPill = document.getElementById('map-summary-pill');
  if (summaryPill) {
    if (state.mapLayer === 'WARD') {
      summaryPill.innerHTML = `Đang hiển thị <strong class="mono" id="map-visible-count">${computed.length}</strong> Phường/Xã đủ dữ liệu · <span class="text-xs text-muted">Kéo thả để di chuyển bản đồ</span>`;
    } else if (targetRes === 9) {
      summaryPill.innerHTML = `Đang hiển thị <strong class="mono" id="map-visible-count">${computed.length}</strong> khu vực ~175 m đủ dữ liệu · <span class="text-xs text-muted">Thu nhỏ để gom nhóm vùng rộng</span>`;
    } else {
      summaryPill.innerHTML = `Đang gom nhóm <strong class="mono" id="map-visible-count">${computed.length}</strong> khu vực (${getClusterRadiusLabel(targetRes)}) · <span class="text-xs text-muted">Phóng to để xem chi tiết ~175 m</span>`;
    }
  }
  syncWardZoomHint();
  document.getElementById('map-empty-overlay').classList.toggle('hidden', computed.length > 0);

  // Update Continuous Color Legend (WU-C08)
  const metricNames = {
    download: {
      label: 'Tải xuống trung bình (Mbps)',
      unit: 'Mbps',
      grad: 'linear-gradient(90deg, #D7EFF7 0%, #0c7eb4 100%)',
      minSuffix: '',
      maxSuffix: '',
    },
    upload: {
      label: 'Tải lên trung bình (Mbps)',
      unit: 'Mbps',
      grad: 'linear-gradient(90deg, #DCEEEB 0%, #4A8990 100%)',
      minSuffix: '',
      maxSuffix: '',
    },
    ping: {
      label: 'Độ trễ trung bình (ms)',
      unit: 'ms',
      grad: 'linear-gradient(90deg, #2B8A89 0%, #a3d4d1 50%, #e1aa70 100%)',
      minSuffix: ' · Nhanh',
      maxSuffix: ' · Chậm',
    },
    jitter: {
      label: 'Độ ổn định trung bình (ms)',
      unit: 'ms',
      grad: 'linear-gradient(90deg, #4A8990 0%, #a3d4d1 35%, #e1aa70 70%, #D97706 100%)',
      minSuffix: ' · Ổn định',
      maxSuffix: ' · Dao động',
    },
  }[state.mapMetric];

  document.getElementById('legend-metric-name').textContent = metricNames.label;
  document.getElementById('legend-bar').style.background = metricNames.grad;

  if (userDataLayer) userDataLayer.clearLayers();
  if (userBoundaryLayer) userBoundaryLayer.clearLayers();

  const renderedDataWardCodes = new Set(state.mapLayer === 'WARD' ? computed.map((c) => c.item.wardCode) : []);
  lastRenderedDataWardCodes = renderedDataWardCodes;

  // Vẽ viền nền Phường/Xã (theo Tỉnh đang lọc hoặc tự động theo khung nhìn khi zoom >= 9.5) + viền Tỉnh/Phường đang chọn (DL-058)
  renderUserBoundaryLayers(provFilter, wardFilter, computed.length, renderedDataWardCodes, false);

  if (computed.length === 0) {
    document.getElementById('legend-min').textContent = '--';
    document.getElementById('legend-max').textContent = '--';
    closeMapDetail();
    return;
  }

  const vals = computed.map((c) => c.stats[state.mapMetric]);
  const minV = Math.min(...vals);
  const maxV = Math.max(...vals);
  document.getElementById('legend-min').textContent = `${minV} ${metricNames.unit}${metricNames.minSuffix}`;
  document.getElementById('legend-max').textContent = `${maxV} ${metricNames.unit}${metricNames.maxSuffix}`;

  if (userLeafletMap && userDataLayer) {
    computed.forEach(({ item, stats }) => {
      const val = stats[state.mapMetric];
      const fill = interpolateMetricColor(state.mapMetric, val, minV, maxV);
      const isSel = state.selectedMapFeatureId === item.id;

      if (state.mapLayer === 'H3' && typeof h3 !== 'undefined') {
        const boundary = h3.cellToBoundary(item.id);
        const poly = L.polygon(boundary, {
          color: isSel ? '#e99a28' : '#0c7eb4',
          weight: isSel ? 3 : (targetRes <= 7 ? 2.0 : 1.6),
          fillColor: fill,
          fillOpacity: isSel ? 0.88 : (targetRes <= 7 ? 0.82 : 0.72),
        }).addTo(userDataLayer);

        const tipLabel = targetRes < 9
          ? `<strong>${item.displayTitle}</strong> (${getClusterRadiusLabel(targetRes)})<br/>${val} ${metricNames.unit} · ${stats.totalComplete} lượt hoàn tất`
          : `<strong>${item.wardName}</strong><br/>${val} ${metricNames.unit} · ${stats.totalComplete} lượt hoàn tất`;
        poly.bindTooltip(tipLabel, { sticky: true, className: 'ns-map-tooltip' });
        poly.on('click', (ev) => {
          L.DomEvent.stopPropagation(ev);
          clearUserHighlightLayer();
          openMapDetail(item, stats);
          renderMap(false);
        });
      } else if (state.mapLayer === 'WARD') {
        const wFeat = getWardFeatureByCode(item.provinceCode, item.wardCode);
        if (wFeat) {
          const gj = L.geoJSON(wFeat, {
            style: {
              color: isSel ? '#e99a28' : '#0c7eb4',
              weight: isSel ? 3 : 1.5,
              fillColor: fill,
              fillOpacity: isSel ? 0.82 : 0.62,
            },
          }).addTo(userDataLayer);
          gj.bindTooltip(
            `<strong>${item.shortWardName}</strong> (${item.provinceName})<br/>${val} ${metricNames.unit} · ${stats.totalComplete} lượt hoàn tất`,
            { sticky: true, className: 'ns-map-tooltip' }
          );
          gj.on('click', (ev) => {
            L.DomEvent.stopPropagation(ev);
            clearUserHighlightLayer();
            openMapDetail(item, stats);
            renderMap(false);
          });
        }
      }
    });
  }

  // Refresh open drawer if feature still visible
  if (state.selectedMapFeatureId) {
    const found = computed.find((c) => c.item.id === state.selectedMapFeatureId);
    if (found) {
      openMapDetail(found.item, found.stats);
    } else {
      closeMapDetail();
    }
  }
}

function zoomIntoClusterCell(h3Idx) {
  if (!userLeafletMap || typeof h3 === 'undefined') return;
  const info = lastClusterCoordsMap.get(h3Idx);
  closeMapDetail();
  if (info && info.coords && info.coords.length) {
    const b = L.latLngBounds(info.coords);
    const curZoom = userLeafletMap.getZoom();
    const targetMaxZoom = info.res <= 5 ? Math.max(curZoom + 3, 10) : 13.5;
    if (b.isValid()) {
      userLeafletMap.fitBounds(b, { padding: [44, 44], maxZoom: targetMaxZoom, animate: false });
      if (userLeafletMap.getZoom() <= curZoom + 0.5) {
        userLeafletMap.setView(b.getCenter(), Math.min(13.5, curZoom + 2), { animate: false });
      }
      renderMap(false);
      return;
    }
  }
  userLeafletMap.setView(h3.cellToLatLng(h3Idx), 13.5, { animate: false });
  renderMap(false);
}

async function drillDownWardToH3(provCode, wardCode) {
  if (!provCode || !wardCode) return;
  const reqId = ++mapRegionRequestSeq;
  const provObj = PROVINCES_SAMPLE.find((p) => p.code === provCode);
  const wardObj = provObj && provObj.wards.find((w) => w.code === wardCode);
  const provName = provObj ? provObj.name : provCode;
  const wardName = normalizePickerWardName(wardObj ? wardObj.name : wardCode);

  const provEl = document.getElementById('filter-province');
  const wardEl = document.getElementById('filter-ward');
  const searchEl = document.getElementById('filter-ward-search');
  if (provEl) provEl.value = provCode;
  if (wardEl) wardEl.value = wardCode;
  mapWardSelectedDisplayText = `${wardName} — ${provName}`;
  if (searchEl) searchEl.value = mapWardSelectedDisplayText;
  syncMapWardClearBtn();
  closeMapWardDropdown();

  state.mapLayer = 'H3';
  document.getElementById('layer-btn-h3').classList.add('active');
  document.getElementById('layer-btn-ward').classList.remove('active');
  document.getElementById('layer-desc').textContent =
    'Hiển thị theo ô lục giác ~175 m và tự động gom cụm gọn khi bạn thu nhỏ bản đồ.';

  clearUserHighlightLayer();
  closeMapDetail();

  await ensureProvinceWardsGeoJson(provCode);
  if (reqId !== mapRegionRequestSeq) return;
  renderMap(true);
  if (userLeafletMap && userLeafletMap.getZoom() < 12) {
    userLeafletMap.setZoom(12.5, { animate: false });
    renderMap(false);
  }
}

function openMapDetail(item, stats) {
  state.selectedMapFeatureId = item.id;
  const drawer = document.getElementById('map-detail-drawer');
  drawer.classList.remove('hidden');

  const isCluster = state.mapLayer === 'H3' && item.clusterRes && item.clusterRes < 9;
  document.getElementById('drawer-type-badge').textContent =
    state.mapLayer === 'H3'
      ? (isCluster ? `Khu vực ${getClusterRadiusLabel(item.clusterRes)}` : 'Khu vực ~175 m')
      : 'Tổng quan Phường / Xã';
  document.getElementById('drawer-title').textContent = item.displayTitle || item.wardName;
  document.getElementById('drawer-sub').textContent =
    state.mapLayer === 'H3'
      ? (item.displaySub || 'Ô khu vực lục giác ~175 m (ẩn vị trí nhà)')
      : 'Tổng hợp toàn bộ lượt đo trong Phường/Xã';

  // Survey summary block: ONLY show rating when k >= 5 (DL-041)
  const surveyHtml =
    stats.surveys >= 5
      ? `<div class="survey-summary-box">
           <div>
             <div class="text-xs text-muted">Mức độ hài lòng trung bình</div>
             <strong style="font-size:18px; color:#B45309;">★ ${stats.avgStar} / 5.0</strong>
           </div>
           <span class="badge badge-warning mono">${stats.surveys} đánh giá</span>
         </div>`
      : `<div class="survey-summary-box hidden-k">
           🔒 Chưa hiển thị điểm hài lòng (cần ít nhất 5 lượt đánh giá trong khu vực này).
         </div>`;

  // DL-048: Ẩn hoàn toàn phần thống kê Thành phần nguồn & nhãn chế độ DEMO trên Web User — chỉ hiện tổng số lượt đo hoàn tất
  const summaryHtml = `
    <div class="source-breakdown">
      <div class="sb-title" style="margin-bottom:0;">
        <span>Tổng số lượt đo</span>
        <span class="badge badge-aqua mono">${stats.totalComplete} lượt hoàn tất</span>
      </div>
    </div>`;

  const zoomClusterBtn = isCluster && typeof h3 !== 'undefined'
    ? `<button class="btn btn-outline btn-sm" style="width:100%;" onclick="zoomIntoClusterCell('${item.id}')">${item.clusterRes <= 5 ? '🔍 Phóng to xem chi tiết hơn' : '🔍 Phóng to xem chi tiết ô ~175 m'}</button>`
    : (state.mapLayer === 'WARD' && item.provinceCode && item.wardCode
      ? `<button class="btn btn-outline btn-sm" style="width:100%;" onclick="drillDownWardToH3('${escapeHtml(item.provinceCode)}', '${escapeHtml(item.wardCode)}')">🔍 Xem các ô ~175 m trong Phường này</button>`
      : '');

  const jitterNoteHtml = stats.nJitter < stats.nDownload
    ? `<p class="field-hint" style="margin:0; color:#4A6572;">ℹ️ Một số nguồn dữ liệu tốc độ công khai chỉ ghi nhận Tải xuống, Tải lên và Độ trễ (không có Độ ổn định).</p>`
    : '';

  document.getElementById('drawer-body').innerHTML = `
    <div class="metrics-grid-2x2">
      <div class="metric-card m-download">
        <div class="mc-top"><span class="mc-name">Tải xuống (Download)</span></div>
        <div><span class="mc-val mono">${stats.download}</span><span class="mc-unit mono">Mbps</span></div>
        <div class="mc-sub">${stats.nDownload} lượt đo hợp lệ</div>
      </div>
      <div class="metric-card m-upload">
        <div class="mc-top"><span class="mc-name">Tải lên (Upload)</span></div>
        <div><span class="mc-val mono">${stats.upload}</span><span class="mc-unit mono">Mbps</span></div>
        <div class="mc-sub">${stats.nUpload} lượt đo hợp lệ</div>
      </div>
      <div class="metric-card m-ping">
        <div class="mc-top"><span class="mc-name">Độ trễ (Ping)</span></div>
        <div><span class="mc-val mono">${stats.ping}</span><span class="mc-unit mono">ms</span></div>
        <div class="mc-sub">${stats.nPing} lượt đo hợp lệ</div>
      </div>
      <div class="metric-card m-jitter">
        <div class="mc-top"><span class="mc-name">Độ ổn định (Jitter)</span></div>
        <div><span class="mc-val mono">${stats.jitter !== null ? stats.jitter : '--'}</span><span class="mc-unit mono">${stats.jitter !== null ? 'ms' : ''}</span></div>
        <div class="mc-sub">${stats.nJitter} lượt đo hợp lệ</div>
      </div>
    </div>
    ${jitterNoteHtml}
    ${surveyHtml}
    ${summaryHtml}
    ${zoomClusterBtn}
    <p class="field-hint">Giá trị trung bình từ các lượt đo hợp lệ (không tính các lượt chạm giới hạn máy chủ). Không xếp loại Tốt/Trung bình/Kém.</p>
    <button class="btn btn-cta" style="width:100%;" onclick="navigateTo('measure')">⚡ Đo tốc độ mạng của bạn</button>
  `;
}

function closeMapDetail() {
  state.selectedMapFeatureId = null;
  document.getElementById('map-detail-drawer').classList.add('hidden');
}

function isValidH3Index(val) {
  if (typeof val !== 'string' || !val || typeof h3 === 'undefined') return false;
  try {
    return typeof h3.isValidCell === 'function' ? h3.isValidCell(val) : /^8[0-9a-f]{14}$/i.test(val);
  } catch (_) {
    return false;
  }
}

function containsWholePhrase(haystackNorm, phraseNorm) {
  if (!haystackNorm || !phraseNorm) return false;
  const clean = haystackNorm.replace(/[-–—,/().]+/g, ' ').replace(/\s+/g, ' ').trim();
  return ` ${clean} `.includes(` ${phraseNorm} `);
}

function normalizeHistoryLocation(loc, sessionId = '') {
  if (!loc || loc.type === 'NONE') return loc;

  if (sessionId === 'SES-DEMO01' && (!isValidH3Index(loc.h3Index) || String(loc.label || '').includes('Bến Nghé'))) {
    return {
      type: 'GPS',
      h3Index: '8965b5662bbffff',
      provinceCode: '79',
      provinceName: 'Thành phố Hồ Chí Minh',
      wardCode: '26740',
      wardName: 'Phường Sài Gòn',
      label: 'Phường Sài Gòn, Thành phố Hồ Chí Minh (ước lượng ~175 m)',
    };
  }
  if (sessionId === 'SES-DEMO02' && (!isValidH3Index(loc.h3Index) || loc.h3Index === '8965b566033ffff')) {
    return {
      type: 'MANUAL',
      h3Index: '8941422b087ffff',
      provinceCode: '31',
      provinceName: 'Thành phố Hải Phòng',
      wardCode: '11383',
      wardName: 'Phường Lê Chân',
      label: 'Phường Lê Chân, Thành phố Hải Phòng (ô ~175 m tự chọn)',
    };
  }

  const out = { ...loc };
  let provCode = String(out.provinceCode || out.prov || out.province || '').trim();
  let wardCode = String(out.wardCode || out.ward || '').trim();
  let h3Index = String(out.h3Index || '').trim();
  if (!isValidH3Index(h3Index)) h3Index = '';

  const labelNorm = stripViTones(out.label || '');

  if (!provCode && labelNorm) {
    const labelParts = String(out.label || '').split(',');
    const provPartNorm = stripViTones(
      (labelParts.length > 1 ? labelParts[labelParts.length - 1] : '').replace(/\([^)]*\)/g, '')
    ).trim();
    const provSearchScope = provPartNorm ? [provPartNorm, labelNorm] : [labelNorm];
    const provAliasMap = [
      ['79', ['tp hcm', 'tphcm', 'ho chi minh']],
      ['01', ['ha noi']],
      ['48', ['da nang']],
      ['31', ['hai phong']],
      ['92', ['can tho']],
    ];
    for (let s = 0; s < provSearchScope.length && !provCode; s++) {
      const targetTxt = provSearchScope[s];
      for (let i = 0; i < provAliasMap.length; i++) {
        const [code, aliases] = provAliasMap[i];
        if (aliases.some((a) => containsWholePhrase(targetTxt, a))) {
          provCode = code;
          break;
        }
      }
      if (!provCode) {
        const hitProv = PROVINCES_SAMPLE.find((p) => {
          const full = stripViTones(p.name);
          const shortN = stripViTones(p.name.replace(/^(Thành phố|Tỉnh)\s+/iu, ''));
          return containsWholePhrase(targetTxt, full) || (shortN && containsWholePhrase(targetTxt, shortN));
        });
        if (hitProv) provCode = hitProv.code;
      }
    }
  }

  if (!wardCode && labelNorm) {
    if (labelNorm.includes('ben nghe')) {
      provCode = provCode || '79';
      wardCode = '26740';
    } else {
      const allWards = getPickerAllWards();
      const scopeWards = (provCode ? allWards.filter((w) => w.provCode === provCode) : allWards)
        .slice()
        .sort((a, b) => b.wardNorm.length - a.wardNorm.length);
      const wardPartNorm = stripViTones(String(out.label || '').split(',')[0] || '').replace(/\([^)]*\)/g, '').trim();
      let candidates = wardPartNorm
        ? scopeWards.filter((w) => w.wardNorm === wardPartNorm || w.coreNorm === wardPartNorm)
        : [];
      if (candidates.length === 0) {
        const phraseHits = scopeWards.filter((w) => containsWholePhrase(labelNorm, w.wardNorm));
        if (phraseHits.length > 0) {
          const maxLen = phraseHits[0].wardNorm.length;
          candidates = phraseHits.filter((w) => w.wardNorm.length === maxLen);
        }
      }
      let hitWard = null;
      if (provCode) {
        hitWard = candidates[0] || null;
      } else if (candidates.length === 1 && !candidates[0].isDuplicate) {
        hitWard = candidates[0];
      }
      if (hitWard) {
        provCode = hitWard.provCode;
        wardCode = hitWard.wardCode;
      }
    }
  }

  if (provCode) {
    const pObj = PROVINCES_SAMPLE.find((p) => p.code === provCode);
    if (pObj) {
      out.provinceCode = pObj.code;
      out.provinceName = out.provinceName || pObj.name;
      if (wardCode) {
        const wObj = pObj.wards.find((w) => w.code === wardCode);
        if (wObj) {
          out.wardCode = wObj.code;
          out.wardName = out.wardName || normalizePickerWardName(wObj.name);
        }
      }
    }
  }
  if (h3Index) out.h3Index = h3Index;
  else delete out.h3Index;
  return out;
}

async function openMapAtLocation(loc, sessionId = '') {
  if (!loc || loc.type === 'NONE') {
    navigateTo('map');
    return;
  }
  const reqId = ++mapFocusRequestSeq;
  const resolved = normalizeHistoryLocation(loc, sessionId);

  state.mapLayer = 'H3';
  document.getElementById('layer-btn-h3').classList.add('active');
  document.getElementById('layer-btn-ward').classList.remove('active');
  document.getElementById('layer-desc').textContent = 'Hiển thị theo ô lục giác ~175 m và tự động gom cụm gọn khi bạn thu nhỏ bản đồ.';

  document.getElementById('filter-time').value = '90';
  document.getElementById('filter-conn').value = 'ALL';
  document.getElementById('filter-isp').value = 'ALL';
  document.getElementById('filter-province').value = resolved.provinceCode || 'ALL';
  populateMapWards();
  state.selectedMapFeatureId = null;

  navigateTo('map', true);

  if (resolved.provinceCode) {
    await ensureProvinceWardsGeoJson(resolved.provinceCode);
    if (reqId !== mapFocusRequestSeq) return;
  }

  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  if (reqId !== mapFocusRequestSeq || state.currentScreen !== 'map') return;

  ensureUserLeafletMap();
  if (!userLeafletMap) return;
  userLeafletMap.stop();
  userLeafletMap.invalidateSize({ animate: false, pan: false });
  clearUserHighlightLayer();

  if (isValidH3Index(resolved.h3Index)) {
    let center = null;
    try {
      center = h3.cellToLatLng(resolved.h3Index);
    } catch (_) {
      center = null;
    }
    if (center) {
      userLeafletMap.setView(center, 14, { animate: false });
      renderMap(false);
      const cellItem = MAP_H3_CELLS.find((c) => c.id === resolved.h3Index);
      const stats = cellItem ? aggregateCellBuckets([cellItem], 90, 'ALL', 'ALL') : null;
      if (cellItem && stats) {
        openMapDetail({
          ...cellItem,
          clusterRes: 9,
          displayTitle: `${cellItem.wardName}, ${cellItem.provinceName}`,
          displaySub: 'Ô khu vực lục giác ~175 m (ẩn vị trí nhà)',
        }, stats);
        renderMap(false);
        centerMapWithDrawerOffset(center, 14, true);
      } else {
        closeMapDetail();
        renderUserHighlightHex(resolved.h3Index);
        centerMapWithDrawerOffset(center, 14, false);
        showToast('Đã chuyển tới vị trí bạn vừa đo — ô này chưa đủ 5 lượt để tô màu thống kê.');
      }
      return;
    }
  }

  // Fallback đa tầng cho bản ghi cũ không có h3Index hợp lệ
  const wFeat = resolved.provinceCode && resolved.wardCode
    ? getWardFeatureByCode(resolved.provinceCode, resolved.wardCode)
    : null;
  const pFeat = resolved.provinceCode ? getProvinceFeatureByCode(resolved.provinceCode) : null;
  const fallbackFeat = wFeat || pFeat;

  if (fallbackFeat) {
    const fb = L.geoJSON(fallbackFeat).getBounds();
    if (fb.isValid()) {
      userLeafletMap.fitBounds(fb, {
        padding: [36, 36],
        maxZoom: wFeat ? 14 : 11,
        animate: false,
      });
      renderMap(false);
      if (wFeat && (userHighlightLayer || userBoundaryLayer)) {
        L.geoJSON(wFeat, {
          interactive: false,
          style: { color: '#e99a28', weight: 2.5, dashArray: '6 4', fillColor: '#e99a28', fillOpacity: 0.12 },
        }).addTo(userHighlightLayer || userBoundaryLayer);
      }
      showToast(wFeat
        ? 'Bản ghi cũ chỉ lưu cấp Phường/Xã — đã phóng tới ranh giới Phường/Xã tương ứng.'
        : 'Bản ghi cũ chỉ lưu cấp Tỉnh/TP — đã phóng tới khu vực Tỉnh/Thành phố tương ứng.');
      return;
    }
  }

  renderMap(true);
  showToast('Bản ghi cũ thiếu dữ liệu khu vực chi tiết — đang hiển thị bản đồ chung.');
}

function viewActiveResultOnMap() {
  if (!state.activeSession) { navigateTo('map'); return; }
  openMapAtLocation(state.activeSession.location);
}

function openMapAtHistoryItem(id) {
  const item = state.history.find((h) => h.id === id);
  openMapAtLocation(item ? item.location : null, item ? item.id : '');
}

function expandMapTimeTo90() {
  document.getElementById('filter-time').value = '90';
  renderMap(true);
}

function resetMapFilters() {
  mapRegionRequestSeq++;
  document.getElementById('filter-time').value = '30';
  document.getElementById('filter-province').value = 'ALL';
  populateMapWards();
  document.getElementById('filter-ward').value = 'ALL';
  document.getElementById('filter-conn').value = 'ALL';
  document.getElementById('filter-isp').value = 'ALL';
  clearUserHighlightLayer();
  renderMap(true);
}

function toggleMapFilterDrawer(open) {
  document.getElementById('map-sidebar').classList.toggle('open', open);
}

function zoomMap(delta) {
  ensureUserLeafletMap();
  if (!userLeafletMap) return;
  if (delta > 0) userLeafletMap.zoomIn();
  else userLeafletMap.zoomOut();
}

function resetMapZoom() {
  ensureUserLeafletMap();
  if (!userLeafletMap) return;
  clearUserHighlightLayer();
  renderMap(true);
}

// ========== LOCAL HISTORY (WU-S03 / X6) ==========
function loadHistory() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.HISTORY);
    if (raw) {
      state.history = JSON.parse(raw);
      let migrated = false;
      state.history.forEach((h) => {
        if (!h || !h.location) return;
        const prevJson = JSON.stringify(h.location);
        const nextLoc = normalizeHistoryLocation(h.location, h.id);
        if (JSON.stringify(nextLoc) !== prevJson) {
          h.location = nextLoc;
          migrated = true;
        }
      });
      if (migrated) persistHistory();
      return;
    }
  } catch (_) {}

  // Seed 2 sample items so reviewer sees table & CAPPED/PARTIAL immediately
  state.history = [
    {
      id: 'SES-DEMO01',
      measuredAt: '28/11/2026 07:45:12',
      status: 'COMPLETED',
      connection: { isp: 'VNPT', ispOther: null, connectionType: 'WIFI', fixedLineType: 'FTTH' },
      location: { type: 'GPS', h3Index: '8965b5662bbffff', provinceCode: '79', provinceName: 'Thành phố Hồ Chí Minh', wardCode: '26740', wardName: 'Phường Sài Gòn', label: 'Phường Sài Gòn, Thành phố Hồ Chí Minh (ước lượng ~175 m)' },
      metrics: {
        download: { value: 97.4, status: 'CAPPED' },
        upload: { value: 78.2, status: 'OK' },
        ping: { value: 11.2, status: 'OK' },
        jitter: { value: 2.1, status: 'OK' },
      },
      cappedDirs: ['Download'],
      surveySubmitted: true,
      surveyRating: 5,
      surveyActivities: ['NO_ISSUE'],
    },
    {
      id: 'SES-DEMO02',
      measuredAt: '27/11/2026 21:18:04',
      status: 'PARTIAL',
      connection: { isp: 'VIETTEL', ispOther: null, connectionType: '5G', fixedLineType: 'NOT_APPLICABLE' },
      location: { type: 'MANUAL', h3Index: '8941422b087ffff', provinceCode: '31', provinceName: 'Thành phố Hải Phòng', wardCode: '11383', wardName: 'Phường Lê Chân', label: 'Phường Lê Chân, Thành phố Hải Phòng (ô ~175 m tự chọn)' },
      metrics: {
        download: { value: 54.6, status: 'OK' },
        upload: { value: null, status: 'NOT_RUN' },
        ping: { value: 18.4, status: 'OK' },
        jitter: { value: 4.5, status: 'OK' },
      },
      cappedDirs: [],
      surveySubmitted: false,
      surveyRating: null,
      surveyActivities: [],
    },
  ];
  persistHistory();
}

function persistHistory() {
  localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(state.history));
  document.getElementById('history-count-pill').textContent = state.history.length;
  document.getElementById('history-capacity-label').textContent = `${state.history.length} / ${MAX_HISTORY_ITEMS}`;
}

function renderHistory() {
  persistHistory();
  const filter = document.getElementById('history-filter-status').value;
  const list = state.history.filter((h) => {
    if (filter === 'ALL') return true;
    if (filter === 'CAPPED') return h.cappedDirs && h.cappedDirs.length > 0;
    return h.status === filter;
  });

  const isEmpty = list.length === 0;
  document.getElementById('history-empty').classList.toggle('hidden', !isEmpty);
  document.getElementById('history-table-wrap').classList.toggle('hidden', isEmpty);
  document.getElementById('history-cards-wrap').classList.toggle('hidden', isEmpty);
  document.getElementById('btn-clear-history').disabled = state.history.length === 0;

  const tbody = document.getElementById('history-tbody');
  const cards = document.getElementById('history-cards-wrap');
  tbody.innerHTML = '';
  cards.innerHTML = '';

  list.forEach((item) => {
    const isExpanded = state.expandedHistoryId === item.id;
    const ispText = fmtIsp(item.connection);
    const dlText = item.metrics.download.value !== null ? `${item.metrics.download.value} Mbps` : '--';
    const ulText = item.metrics.upload.value !== null ? `${item.metrics.upload.value} Mbps` : '--';
    const pjText = `${item.metrics.ping.value ?? '--'} / ${item.metrics.jitter.value ?? '--'} ms`;

    const badges = [
      item.status === 'COMPLETED' ? '<span class="badge badge-success">Hoàn tất</span>' : '<span class="badge badge-warning">Một phần</span>',
      item.cappedDirs?.length ? '<span class="badge badge-capped">Chạm giới hạn</span>' : '',
      item.surveySubmitted ? `<span class="badge badge-aqua">★ ${item.surveyRating}/5</span>` : '',
    ].join(' ');

    const tr = document.createElement('tr');
    tr.className = 'history-row-clickable' + (isExpanded ? ' expanded' : '');
    tr.onclick = () => toggleHistoryExpand(item.id);
    tr.innerHTML = `
      <td style="text-align:center;"><span class="expand-chevron">▸</span></td>
      <td class="mono">${item.measuredAt}</td>
      <td><strong>${ispText}</strong> <span class="text-xs text-muted">· ${fmtConn(item.connection.connectionType)}</span></td>
      <td>${item.location.label}</td>
      <td class="mono"><strong>${dlText}</strong></td>
      <td class="mono">${ulText}</td>
      <td class="mono">${pjText}</td>
      <td>${badges}</td>
      <td style="text-align:center;">
        <button class="btn btn-ghost btn-sm" onclick="event.stopPropagation(); confirmDeleteHistoryItem('${item.id}')" title="Xóa bản ghi này">🗑️</button>
      </td>
    `;
    tbody.appendChild(tr);

    if (isExpanded) {
      const detailTr = document.createElement('tr');
      detailTr.className = 'history-detail-row';
      detailTr.innerHTML = `<td colspan="9">${buildHistoryExpandedHtml(item, ispText)}</td>`;
      tbody.appendChild(detailTr);
    }

    // Mobile Expandable Card
    const card = document.createElement('div');
    card.className = 'h-card' + (isExpanded ? ' expanded' : '');
    card.onclick = () => toggleHistoryExpand(item.id);
    card.innerHTML = `
      <div class="card-header" style="margin-bottom:8px;">
        <div>
          <span class="expand-chevron" style="margin-right:6px;">▸</span>
          <strong class="mono">${item.measuredAt}</strong>
          <div class="text-xs text-muted">${ispText} · ${fmtConn(item.connection.connectionType)}</div>
        </div>
        <div style="display:flex; align-items:center; gap:6px;">
          ${badges}
          <button class="btn btn-ghost btn-sm" onclick="event.stopPropagation(); confirmDeleteHistoryItem('${item.id}')" title="Xóa">🗑️</button>
        </div>
      </div>
      <div class="metrics-grid-2x2" style="gap:8px;">
        <div class="text-xs">Down: <strong class="mono">${dlText}</strong></div>
        <div class="text-xs">Up: <strong class="mono">${ulText}</strong></div>
        <div class="text-xs">Ping/Jitter: <strong class="mono">${pjText}</strong></div>
        <div class="text-xs">${item.location.label}</div>
      </div>
      ${isExpanded ? `<div class="h-card-expand" onclick="event.stopPropagation()">${buildHistoryExpandedHtml(item, ispText)}</div>` : ''}
    `;
    cards.appendChild(card);
  });
}

function toggleHistoryExpand(id) {
  state.expandedHistoryId = state.expandedHistoryId === id ? null : id;
  renderHistory();
}

function buildHistoryExpandedHtml(item, ispText) {
  const actLabels = (item.surveyActivities || []).map(
    (code) => SURVEY_ACTIVITIES.find((a) => a.code === code)?.label || code
  );
  const cappedNote = item.cappedDirs?.length
    ? `<div class="alert-banner alert-capped compact" style="margin-bottom:0;">
         <span>⚠️ Tốc độ <strong>${item.cappedDirs.map((d) => (d === 'Download' ? 'tải xuống' : 'tải lên')).join(' và ')}</strong> đã chạm giới hạn của máy chủ đo nên không được tính vào trung bình trên bản đồ. Các chỉ số còn lại vẫn hợp lệ.</span>
       </div>`
    : '';
  const mapBtn =
    item.location.type !== 'NONE'
      ? `<button class="btn btn-outline btn-sm" onclick="event.stopPropagation(); openMapAtHistoryItem('${item.id}')">🗺️ Xem trên bản đồ</button>`
      : '';

  return `
    <div class="history-detail-panel">
      ${cappedNote}
      <div class="metrics-grid-4">
        ${['download', 'upload', 'ping', 'jitter'].map((k) => renderMetricCardHtml(k, item.metrics[k])).join('')}
      </div>
      <div class="meta-box" style="margin-top:0;">
        <div><span class="text-muted">Loại internet:</span> <strong>${fmtFixed(item.connection.fixedLineType)}</strong></div>
        <div><span class="text-muted">Nhà mạng &amp; Kết nối:</span> <strong>${ispText} · ${fmtConn(item.connection.connectionType)}</strong></div>
        <div><span class="text-muted">Đánh giá đã gửi:</span> <strong>${
          item.surveySubmitted ? `★ ${item.surveyRating}/5 — ${actLabels.join(', ')}` : 'Chưa gửi đánh giá'
        }</strong></div>
      </div>
      <div class="history-detail-footer">
        <span class="text-xs text-muted">📍 Khu vực: <strong>${item.location.label}</strong></span>
        ${mapBtn}
      </div>
    </div>
  `;
}

function confirmDeleteHistoryItem(id) {
  openConfirmModal(
    'Xóa bản ghi lịch sử này?',
    'Bản ghi sẽ bị xóa khỏi trình duyệt của bạn. Dữ liệu thống kê ẩn danh đã gửi lên hệ thống không bị ảnh hưởng.',
    () => {
      state.history = state.history.filter((h) => h.id !== id);
      persistHistory();
      renderHistory();
      showToast('Đã xóa bản ghi lịch sử.');
    }
  );
}

function confirmClearAllHistory() {
  openConfirmModal(
    'Xóa toàn bộ lịch sử đo cục bộ?',
    `Toàn bộ ${state.history.length} bản ghi trên trình duyệt này sẽ bị xóa vĩnh viễn.`,
    () => {
      state.history = [];
      persistHistory();
      renderHistory();
      showToast('Đã xóa toàn bộ lịch sử đo cục bộ.');
    }
  );
}

// ========== QA SIMULATOR ==========
function toggleOfflineMode(forceVal) {
  state.offline = typeof forceVal === 'boolean' ? forceVal : !state.offline;
  document.getElementById('offline-banner').classList.toggle('hidden', !state.offline);
  validateSetupForm();
  showToast(state.offline ? 'Mô phỏng mất kết nối mạng (Offline).' : 'Đã kết nối lại mạng.');
}

function resetConsentForQa() {
  state.consented = false;
  localStorage.removeItem(STORAGE_KEYS.CONSENT);
  updateConsentUi();
  openModal('modal-consent');
}

function simulatePwaInstall() {
  showToast('📲 Mô phỏng hộp thoại trình duyệt: "Cài đặt ứng dụng Net Survey (PWA) vào màn hình chính?"');
}

function initQaVisibility() {
  const wrap = document.getElementById('qa-menu-wrap');
  if (!wrap) return;
  if (window.location.search.includes('qa=1')) {
    wrap.classList.remove('hidden');
  }
  const footerTrigger = document.getElementById('footer-brand-trigger');
  if (footerTrigger) {
    let taps = 0;
    let tapTimer = null;
    footerTrigger.addEventListener('click', () => {
      taps++;
      clearTimeout(tapTimer);
      tapTimer = setTimeout(() => { taps = 0; }, 1200);
      if (taps >= 3) {
        taps = 0;
        const showing = wrap.classList.contains('hidden');
        wrap.classList.toggle('hidden');
        showToast(showing ? 'Đã bật bảng Kịch bản kiểm thử.' : 'Đã ẩn bảng Kịch bản kiểm thử.');
      }
    });
  }
}

document.addEventListener('keydown', (ev) => {
  if (ev.altKey && ev.key && ev.key.toLowerCase() === 'q') {
    ev.preventDefault();
    const wrap = document.getElementById('qa-menu-wrap');
    if (wrap) {
      const showing = wrap.classList.contains('hidden');
      wrap.classList.toggle('hidden');
      showToast(showing ? 'Đã bật thanh Kịch bản kiểm thử (Alt+Q).' : 'Đã ẩn thanh Kịch bản kiểm thử.');
    }
    return;
  }
  if (ev.key === 'Escape') {
    const pickerDd = document.getElementById('picker-ward-dropdown');
    if (pickerDd && !pickerDd.classList.contains('hidden')) {
      closePickerWardDropdown();
      return;
    }
    const mapDd = document.getElementById('filter-ward-dropdown');
    if (mapDd && !mapDd.classList.contains('hidden')) {
      closeMapWardDropdown();
      return;
    }
    ['modal-confirm', 'modal-ward-picker', 'modal-glossary', 'modal-policy'].forEach((id) => {
      const el = document.getElementById(id);
      if (el && !el.classList.contains('hidden')) closeModal(id);
    });
  }
});

function handleBackdropClose(ev, id) {
  if (ev.target === ev.currentTarget) {
    closeModal(id);
  }
}

function toggleQaDock() {
  document.getElementById('qa-dock').classList.toggle('hidden');
}

document.addEventListener('click', (ev) => {
  const dock = document.getElementById('qa-dock');
  const wrap = ev.target && ev.target.closest ? ev.target.closest('.qa-menu-wrap') : null;
  if (dock && !dock.classList.contains('hidden') && !wrap) {
    dock.classList.add('hidden');
  }
  const pickerDd = document.getElementById('picker-ward-dropdown');
  const pickerWrap = ev.target && ev.target.closest ? ev.target.closest('#picker-search-wrap') : null;
  if (pickerDd && !pickerDd.classList.contains('hidden') && !pickerWrap) {
    closePickerWardDropdown();
  }
  const mapDd = document.getElementById('filter-ward-dropdown');
  const mapWrap = ev.target && ev.target.closest ? ev.target.closest('#map-ward-search-wrap') : null;
  if (mapDd && !mapDd.classList.contains('hidden') && !mapWrap) {
    closeMapWardDropdown();
  }
});

// ========== MODAL & HELPERS ==========
function openModal(id) {
  document.getElementById(id).classList.remove('hidden');
}

function closeModal(id) {
  if (id === 'modal-ward-picker') {
    closePickerWardDropdown();
    clearPickerBoundaryPrompt();
  }
  document.getElementById(id).classList.add('hidden');
}

function openConfirmModal(title, message, onOk) {
  document.getElementById('confirm-title').textContent = title;
  document.getElementById('confirm-message').textContent = message;
  const okBtn = document.getElementById('confirm-ok-btn');
  okBtn.onclick = () => {
    closeModal('modal-confirm');
    onOk();
  };
  openModal('modal-confirm');
}

function showToast(msg) {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

function formatSec(totalSec) {
  const m = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  return `${m}:${s}`;
}
