# SƠ ĐỒ MÀN HÌNH VÀ ĐẶC TẢ FIGMA (HƯỚNG B) — WEB USER NET SURVEY

**Phiên bản:** 1.5 (Đồng bộ `DL-048`–`DL-058` & prototype `geo-bundle.js` ngày 13/12/2026)  
**Ngày lập:** 28/11/2026 (Cập nhật: 13/12/2026)  
**Khung thiết kế chính (Primary Frame):** Desktop **`1440 × 900`** (Light Mode, Tiếng Việt). Mobile (`≤ 767px`) và Tablet (`768px – 1199px`) được đặc tả bằng quy tắc Responsive, không tạo Frame Figma tách riêng (`DL-008`).  
**Tài liệu liên kết:** [WEB_USER_FEATURES.md](./WEB_USER_FEATURES.md) · [NET_SURVEY_MASTER_CONTEXT.md](../00-context/NET_SURVEY_MASTER_CONTEXT.md) · [Prototype tương tác](./prototype/index.html)

---

## 1. Hệ thống thiết kế áp dụng cho toàn bộ Frame (`DL-010` — `CONFIRMED`)

### 1.1. Bảng màu (Ocean & Amber — Light Mode cố định)
| Token | Mã màu | Vai trò & Quy tắc sử dụng |
| :--- | :--- | :--- |
| `--color-primary` | `#0c7eb4` | Thương hiệu chủ đạo, tab active, nút chính (Gửi khảo sát, Áp dụng lọc), nhận diện chỉ số **Download** |
| `--color-secondary` | `#6da4aa` | Màu phụ, nút phụ, nhãn phụ, nhận diện chỉ số **Upload** |
| `--color-aqua` | `#a3d4d1` | Viền thẻ Card (`1px`), nền hộp chọn vị trí, đường kẻ bảng, nhận diện chỉ số **Ping** |
| `--color-ochre` | `#e1aa70` | Nhận diện chỉ số **Jitter** |
| `--color-cta` | `#e99a28` | Nút CTA chính **"Bắt đầu đo"** — **BẮT BUỘC dùng chữ màu `#0F293A`** (tương phản WCAG ~6.5:1) |
| `--bg-page` | `#F4F9F9` | Màu nền toàn trang |
| `--bg-card` | `#FFFFFF` | Màu nền Card, Modal, Sidebar, Drawer |
| `--text-main` | `#0F293A` | Chữ chính, tiêu đề card, chữ trên nút CTA `#e99a28` |
| `--text-muted` | `#4A6572` | Chữ mô tả phụ, nhãn đơn vị, placeholder |
| `--status-capped` | `#6D28D9` / nền `#F5F3FF` | Màu tách biệt cho nhãn & cảnh báo **`CAPPED`** (không trùng 5 màu chỉ số) |
| `--status-error` | `#DC2626` / nền `#FEF2F2` | Lỗi nhập liệu, lỗi kết nối, phiên `EXPIRED`, Rate Limit |
| `--status-warning` | `#B45309` / nền `#FFFBEB` | Trạng thái hàng chờ `QUEUED`, cảnh báo `PARTIAL`, chế độ `DEMO` |
| `--status-success` | `#059669` / nền `#ECFDF5` | Trạng thái hoàn tất `OK`, gửi khảo sát thành công |

### 1.2. Hệ thống Font chữ (Google Fonts hỗ trợ Tiếng Việt)
- **Logo & Tiêu đề lớn (H1/H2):** `Pacifico` (hoặc `Dancing Script`) — `28px–36px`, line-height `1.3`.
- **Nội dung, Nút, Form, Bảng dữ liệu:** `Mali` — Body `14px–15px` (Medium `500` / SemiBold `600` / Bold `700`), Caption `12px–13px`.
- **Số đo tốc độ & Mã kỹ thuật (Mbps, ms, H3 Index, Session ID, Đếm ngược):** `JetBrains Mono` với `font-variant-numeric: tabular-nums` để số không bị rung ngang khi nhảy tốc độ.

### 1.3. Lưới bố cục & Breakpoints (Responsive PWA)
- **Desktop (`≥ 1200px`, Frame chuẩn `1440 × 900`):**
  - Top Navigation Bar cố định cao **`64px`**, chiều rộng `100%` (khung nội dung căn giữa tối đa `1280px` cho `WU-S01`/`WU-S03`, tràn `100%` cho `WU-S02` Bản đồ).
  - Padding lề ngoài `24px`, khoảng cách cột `24px`, bo góc Card `16px`, bo góc nút/input `10px`.
- **Tablet (`768px – 1199px`):**
  - Giữ Top Navigation Bar `64px` (gọn nhãn nút phụ); bố cục 2 cột của `WU-S01` thu hẹp tỷ lệ hoặc xếp 1 cột khi `< 960px`; Sidebar lọc bản đồ của `WU-S02` chuyển thành Drawer đóng/mở bên trái (`320px`).
- **Mobile (`≤ 767px`, kiểm thử chuẩn `390 × 844`):**
  - Header rút gọn cao **`56px`** (Logo + Badge `DEMO` + nút Quyền riêng tư/PWA).
  - Thanh điều hướng 3 tab chính chuyển xuống **Bottom Navigation Bar cố định cao `60px`** (`Đo mạng`, `Bản đồ`, `Lịch sử`).
  - Toàn bộ bố cục xếp **1 cột**, vùng chạm tối thiểu `44 × 44px`, bảng Lịch sử chuyển sang danh sách thẻ (Card List), Panel chi tiết bản đồ chuyển thành **Bottom Sheet** trượt từ dưới lên.

---

## 2. Phân loại Kiến trúc Giao diện (Screen vs Modal vs Component vs UI State)

Để tránh phân mảnh màn hình, toàn bộ Web User được tổ chức chặt chẽ thành **3 Màn hình (Screens)**, **5 Hộp thoại (Modals)**, **10 Thành phần tái sử dụng (Components)** và các **Trạng thái giao diện (UI States)** nằm trong từng màn hình:

| Phân loại | Danh sách định danh | Nguyên tắc thiết kế |
| :--- | :--- | :--- |
| **Screen (3)** | `WU-S01` (Đo tốc độ & Khảo sát), `WU-S02` (Bản đồ chất lượng mạng), `WU-S03` (Lịch sử đo cục bộ) | Tương ứng 3 route/tab chính trên thanh điều hướng. |
| **Modal (5)** | `WU-M01` (Consent lần đầu), `WU-M02` (Chính sách quyền riêng tư), `WU-M03` (Tìm Phường/Xã toàn quốc hoặc chạm Tỉnh → Phường → Ô ~175 m trên bản đồ), `WU-M04` (Hộp thoại xác nhận), `WU-M05` (Giải thích thuật ngữ & thông số) | Xuất hiện đè lên màn hình hiện tại, không tạo route độc lập. |
| **Component (10)** | `WU-C01` (Top/Bottom Nav), `WU-C02` (Metric Card), `WU-C03` (Speed Gauge & 4-Phase Stepper), `WU-C04` (Connection Form), `WU-C05` (Location Selector), `WU-C06` (Survey Card), `WU-C07` (Status/Alert Banner), `WU-C08` (Continuous Color Legend), `WU-C09` (Map Area Detail Drawer), `WU-C10` (PWA Install & Offline Bar) | Dùng lại thống nhất về màu, font, kích thước trên mọi màn hình. |
| **UI State** | `SETUP`, `QUEUED`, `RUNNING`, `INTERRUPTED/PARTIAL`, `RESULT`, `LOADING`, `EMPTY`, `ERROR`, `RATE_LIMITED`, `EXPIRED`, `CAPPED`, `READ_ONLY_NO_CONSENT`, `OFFLINE` | Biến đổi hiển thị ngay trong vùng nội dung của Screen thay vì tách thành màn hình rời rạc. |

---

## 3. Sơ đồ điều hướng tổng thể (Mermaid Flowchart)

```mermaid
flowchart TD
    Start(["Truy cập Web User - Bootstrap WU-F03"]) --> CheckConsent{"Đã đồng ý\nConsent hiện hành?"}

    CheckConsent -- "Chưa đồng ý" --> M01["WU-M01: Modal Đồng ý Quyền riêng tư"]
    M01 -- "Xem chi tiết" --> M02["WU-M02: Popup Chính sách Quyền riêng tư"]
    M02 -- "Đóng" --> M01
    M01 -- "Tôi đồng ý" --> S01["WU-S01: Màn hình Đo mạng (State: SETUP)"]
    M01 -- "Chỉ xem bản đồ (DL-042)" --> S02ReadOnly["WU-S02: Bản đồ cộng đồng (Chế độ chỉ đọc)"]

    CheckConsent -- "Đã đồng ý" --> S01

    %% Luồng chuyển tab chính
    S01 <--> S02["WU-S02: Màn hình Bản đồ chất lượng mạng"]
    S01 <--> S03["WU-S03: Màn hình Lịch sử đo cục bộ"]
    S02 <--> S03
    S02ReadOnly -- "Bấm Đo mạng khi chưa Consent" --> M01

    %% Luồng bên trong WU-S01
    S01 -- "Chọn vị trí thủ công trên bản đồ" --> M03["WU-M03: Modal Tìm Phường/Xã (hoặc chạm Tỉnh -> Phường) -> Ô ~175m"]
    M03 -- "Xác nhận vị trí (Phường + Ô ~175m)" --> S01

    S01 -- "Bấm Bắt đầu đo (Đủ điều kiện)" --> SessionCheck{"Kiểm tra Rate Limit\nvà Slot đồng thời"}
    SessionCheck -- "Vượt Rate Limit / Hàng chờ đầy" --> RateLimit["WU-S01 (State: RATE_LIMITED + Retry-After)"]
    RateLimit -- "Hết đếm ngược" --> S01
    SessionCheck -- "Máy chủ đầy slot (X7)" --> Queued["WU-S01 (State: QUEUED - Poll 3s / Max 60s)"]
    Queued -- "Đến lượt RUNNING" --> Running["WU-S01 (State: RUNNING: Ping -> Jitter -> Down -> Up)"]
    Queued -- "Hủy / Quá 60s" --> S01
    SessionCheck -- "Có slot ngay" --> Running

    Running -- "Gián đoạn / Dừng đo / Reload (Còn 10p)" --> PartialPrompt["WU-S01 (State: INTERRUPTED / PARTIAL)"]
    PartialPrompt -- "Tiếp tục đo" --> Running
    PartialPrompt -- "Hủy phiên" --> S01
    PartialPrompt -- "Xác nhận gửi PARTIAL (>= 1 OK)" --> Result["WU-S01 (State: RESULT + Khảo sát 10p)"]
    Running -- "Hoàn tất 4 pha (Tự động gửi)" --> Result

    Result -- "Xem khu vực trên bản đồ" --> S02
    Result -- "Đo lại" --> S01

    %% Luồng bên trong WU-S02 và WU-S03
    S02 -- "Bấm ô ~175m / Phường-Xã (>= 5 phiên)" --> C09["WU-C09: Panel Chi tiết khu vực"]
    S03 -- "Bấm trực tiếp 1 dòng lịch sử" --> S03Expand["WU-S03 (Accordion mở rộng chi tiết 4 chỉ số & khảo sát)"]
    S03 -- "Xóa 1 mục / Xóa tất cả" --> M04["WU-M04: Modal Xác nhận"]
```

---

## 4. Đặc tả chi tiết từng Màn hình (Screens — Khung Figma `1440 × 900`)

### 4.1. `WU-S01` — Màn hình Đo tốc độ mạng & Khảo sát (Speed Test Workspace)

- **Screen ID:** `WU-S01`
- **Tên:** Màn hình Đo tốc độ mạng & Khảo sát trải nghiệm
- **Mục đích:** Màn hình trung tâm cho phép Web User khai báo kết nối, chọn vị trí ẩn danh, khởi chạy quy trình đo 4 chỉ số qua LibreSpeed, xử lý hàng chờ/gián đoạn, xem kết quả đo (kèm cảnh báo `CAPPED` nếu có) và gửi phiếu khảo sát tùy chọn trong hạn 10 phút.
- **Actor:** Web User
- **Feature ID liên quan:** `WU-F03`, `WU-F04`, `WU-F05`, `WU-F06`, `WU-F07`, `WU-F08`, `WU-F09`, `WU-F10`, `WU-F11`, `WU-F12`, `WU-F13`, `WU-F14`, `WU-F15`, `WU-F16`, `WU-F17`, `WU-F18`, `WU-F21`, `WU-F26`.
- **Điều kiện truy cập:**
  - Nếu chưa đồng ý Consent (`WU-M01`): hiển thị trạng thái khóa nhẹ với nút "Đồng ý quyền riêng tư để bắt đầu đo" (hoặc tự mở `WU-M01`).
  - Nếu đã đồng ý Consent: truy cập đầy đủ.
- **Bố cục trên Frame Desktop `1440 × 900`:**
  - **Vùng Top Bar (`0, 0`, `1440 × 64px`):** `WU-C01` (Logo bên trái, 3 tab điều hướng ở giữa, Badge `DEMO` + nút Cài PWA + link Chính sách bên phải).
  - **Vùng Banner trạng thái (nếu có — cao `44px`):** `WU-C07` (thông báo Offline, khôi phục phiên đo dở dang còn hạn 10 phút, hoặc thông báo Rate Limit).
  - **Vùng nội dung chính (`max-width: 1200px`, căn giữa, padding `24px`, chiều cao khả dụng `~812px`):**
    - *Ở trạng thái `SETUP`:* Chia 2 cột cân đối:
      - **Cột trái (`48%`, `~550px`):** Card 1 — **Khai báo thông tin kết nối** (`WU-C04`) xếp trên Card 2 — **Chọn vị trí ẩn danh** (`WU-C05`).
      - **Cột phải (`52%`, `~600px`):** Card trung tâm — Tiêu đề hướng dẫn + Đồng hồ đo ở trạng thái sẵn sàng (`WU-C03`) + **Nút CTA tròn/lớn "Bắt đầu đo"** (`220 × 56px`, nền `#e99a28`, chữ `#0F293A`, font `Mali Bold 17px`) + thông tin máy chủ đo LibreSpeed đang kết nối + ghi chú ẩn danh.
    - *Ở trạng thái `QUEUED` / `RUNNING` / `INTERRUPTED`:* Vùng trung tâm mở rộng (`max-width: 820px`, căn giữa), khóa form khai báo (hiển thị tóm tắt kết nối & vị trí dạng chip gọn phía trên), tập trung vào đồng hồ đo `WU-C03` + thanh 4 pha `Ping → Jitter → Download → Upload` + bộ đếm thời hạn phiên `10:00`.
    - *Ở trạng thái `RESULT`:* Chia 2 cột trên Desktop:
      - **Cột trái (`55%`, `~630px`):** Thanh tóm tắt phiên (`Session ID` dạng `JetBrains Mono`, thời gian đo, trạng thái `Hoàn chỉnh`/`Một phần`, thông tin kết nối & vị trí) + Cảnh báo `CAPPED` (`WU-C07`, nếu có) + **Lưới 2×2 gồm 4 thẻ chỉ số** (`WU-C02`: Download, Upload, Ping, Jitter) + 2 nút hành động ("Đo lại", "Xem trên bản đồ").
      - **Cột phải (`45%`, `~520px`):** **Card Phiếu khảo sát trải nghiệm** (`WU-C06`) kèm bộ đếm ngược thời hạn nộp `10:00` còn lại (`X4`).
- **Quy tắc Responsive:**
  - *Tablet (`768–1199px`):* Cột trái/phải chuyển thành `46% / 54%`; dưới `960px` xếp dọc 1 cột (Khai báo kết nối → Vị trí → Nút Bắt đầu đo; Kết quả đo → Phiếu khảo sát).
  - *Mobile (`≤ 767px`):* Xếp dọc 1 cột full-width (`padding: 16px`, `padding-bottom: 80px` chừa chỗ cho Bottom Nav); Lưới 4 chỉ số giữ **2×2 gọn**; nút "Bắt đầu đo" full-width cao `52px`.
- **Thành phần giao diện:** `WU-C01`, `WU-C02`, `WU-C03`, `WU-C04`, `WU-C05`, `WU-C06`, `WU-C07`, `WU-C10`.
- **Dữ liệu cần hiển thị:**
  - *Setup:* Danh sách Nhà mạng (6 mục), Phương thức kết nối (6 mục), Đường truyền cố định (4 mục), lựa chọn nhớ từ lần trước (`X5`), danh mục 34 Tỉnh/Thành & 3.321 Phường/Xã, khu vực ẩn danh ~175 m (từ GPS hoặc chọn trên `WU-M03` bằng tìm kiếm Phường/Xã toàn quốc / chạm bản đồ dự phòng, mã hóa nội bộ bằng Uber H3 Res 9).
  - *Running/Result:* Tên pha hiện tại, giá trị trực tiếp & kết quả cuối 4 chỉ số (`Mbps`, `ms`), trạng thái từng chỉ số (`OK`, `CAPPED`, `FAILED`, `NOT_RUN`), `session_id`, thời gian còn lại của phiên 10 phút, 7 hoạt động khảo sát (`DL-036`).
- **Hành động:** Chọn kết nối; nhập nhà mạng `Khác`; xin GPS / chọn thủ công / mở `WU-M03` / từ chối vị trí; bấm "Bắt đầu đo"; bấm "Hủy chờ" (`QUEUED`); bấm "Dừng đo" (`RUNNING`); bấm "Tiếp tục đo" / "Gửi kết quả hiện có" / "Hủy phiên" (`INTERRUPTED`); chọn sao & hoạt động → bấm "Gửi khảo sát" hoặc "Bỏ qua"; bấm "Đo lại"; bấm "Xem bản đồ".
- **Trạng thái giao diện:**
  - **Loading:** Skeleton form kết nối/tỉnh-thành khi khởi tạo `WU-F03`; spinner trên nút "Bắt đầu đo" khi xin cấp phiên; spinner "Đang gửi kết quả về máy chủ..." sau khi đo xong.
  - **Empty:** Chưa chọn thông tin kết nối bắt buộc (hiển thị gợi ý nhẹ, disable nút "Bắt đầu đo").
  - **Success:** Hoàn tất 4 pha (`COMPLETED`), hiển thị đầy đủ 4 thẻ chỉ số; gửi khảo sát thành công chuyển Card Khảo sát sang thông báo cảm ơn xanh lá.
  - **Error:** Validation lỗi ô nhà mạng `Khác` (dưới 2 ký tự / ký tự cấm / ≥ 9 số); lỗi mất mạng / LibreSpeed không phản hồi (0/4 chỉ số thành công → không gửi bản ghi, hiện nút thử lại); lỗi phiên hết hạn `EXPIRED` (quá 10 phút → khóa gửi kết quả/khảo sát, hiện nút tạo phiên mới).
  - **Trạng thái nghiệp vụ đặc biệt:**
    - `READ_ONLY_NO_CONSENT`: Chặn đo, hiện nút mở `WU-M01`.
    - `RATE_LIMITED`: Banner đỏ/vàng nêu rõ giới hạn bị chạm (Cooldown / Giờ Thiết bị / Giờ IP / Ngày / Khóa mềm) + bộ đếm ngược `Retry-After`.
    - `QUEUED`: Màn chờ lịch sự hiển thị vị trí hàng chờ (vd: `#3 / 10`), đồng hồ đếm ngược 60s, thông báo tự kiểm tra mỗi 3s (`X7`).
    - `RUNNING`: Đồng hồ sống động theo 4 pha `Ping → Jitter → Download → Upload` (`DL-017`).
    - `INTERRUPTED / PARTIAL`: Hiển thị chỉ số đã đo được và chỉ số bị lỗi/chưa chạy; không tự gửi, yêu cầu xác nhận gửi `PARTIAL` hoặc Tiếp tục đo.
    - `CAPPED`: Badge tím "Chạm giới hạn" + banner giải thích bằng ngôn ngữ phổ thông: tốc độ đã gần bằng mức tối đa của máy chủ đo nên không dùng để tính trung bình trên bản đồ (`DL-023`, `DL-054`).
    - `OFFLINE`: Khóa nút "Bắt đầu đo", hiện banner mất kết nối.
- **Quy ước ngôn ngữ giao diện toàn bộ Web User (`DL-054`, `DL-055`):** Mọi nhãn/mô tả trên `WU-S01`, `WU-S02`, `WU-S03` và các modal `WU-M01`–`WU-M05` dùng ngôn ngữ phổ thông, không lộ mã kỹ thuật. Không hiển thị `Geohash`/`H3`/`h3_index`/`Res 9`, `GPS làm thô`, `NONE`, `CAPPED`/`OK`/`FAILED`/`NOT_RUN`/`PARTIAL`/`QUEUED`, `Mã phiên SES-…`, `Nguồn: REAL`, `n=…`, `k ≥ 5`, `ip_hash`, mã màn hình (`WU-M03`) hay mã quyết định/quy tắc (`X3`, `X4`, `X6`, `DL-040`, `DL-041`) cho Web User. Chỉ số giữ tên Việt + tên gốc trong ngoặc (vd: *Tải xuống (Download)*, *Độ trễ (Ping)*, *Độ ổn định (Jitter)*); trạng thái dùng *Hoàn tất / Một phần / Chạm giới hạn / Đã đo / Đo lỗi / Chưa đo / Đang chờ lượt*; vị trí mô tả là *khu vực ~175 m* hoặc tên Phường/Xã. File Figma v2 đồng bộ: `https://www.figma.com/design/XQLfLxgaLK3ObnJPvsoa4v`.
- **Màn hình trước:** `WU-M01` (lần đầu), `WU-S02`, `WU-S03`.
- **Màn hình tiếp theo:** `WU-M03` (chọn Phường trên bản đồ), `WU-S02` (xem bản đồ), `WU-S03` (xem lịch sử), `WU-M04` (xác nhận hủy).
- **Business Rules liên quan:** `BR-01`–`BR-07`, `BR-10`, `X2`–`X5`, `X7`, `DL-012`–`DL-020`, `DL-022`–`DL-023`, `DL-027`–`DL-028`, `DL-030`, `DL-036`–`DL-038`, `DL-042`–`DL-044`.

---

### 4.2. `WU-S02` — Màn hình Bản đồ chất lượng mạng cộng đồng (Quality Map)

- **Screen ID:** `WU-S02`
- **Tên:** Bản đồ chất lượng mạng cộng đồng
- **Mục đích:** Trực quan hóa chất lượng mạng tổng hợp ẩn danh trên bản đồ Việt Nam theo **2 góc nhìn thống nhất trên cùng 1 tập dữ liệu (`GPS + MANUAL`, `DL-055`)**: Lớp **Ô lục giác ~175 m (Uber H3 Res 9)** và Lớp **Tổng quan Phường/Xã**, hỗ trợ lọc đa tiêu chí, đảm bảo ngưỡng ≥ 5 phiên và bảo vệ vị trí `REAL`. Theo `DL-048`, Web User **ẩn hoàn toàn** bộ lọc nguồn dữ liệu và bảng *Thành phần nguồn* ở Client (Backend tự gộp mặc định 3 nguồn ở `DEMO` và chỉ `REAL` ở `PRODUCTION`).
- **Actor:** Web User
- **Feature ID liên quan:** `WU-F03`, `WU-F19`, `WU-F20`, `WU-F21`, `WU-F22`, `WU-F23`, `WU-F26`.
- **Điều kiện truy cập:** Truy cập công khai 100%, **kể cả khi người dùng chưa đồng ý Modal Consent** (chế độ chỉ đọc theo `DL-042`).
- **Bố cục trên Frame Desktop `1440 × 900`:**
  - **Vùng Top Bar (`0, 0`, `1440 × 64px`):** `WU-C01` (Tab "Bản đồ mạng" active).
  - **Vùng làm việc tràn khung (`height: calc(100vh - 64px)` = `836px`):**
    - **Sidebar Bộ lọc bên trái (`340 × 836px`, cuộn độc lập, nền `#FFFFFF`, viền phải `#a3d4d1`):**
      1. Banner trạng thái chế độ `DEMO` (nếu `system_mode = DEMO`, `WU-C07`).
      2. **Chuyển góc nhìn bản đồ (Segmented Control 2 nút trên cùng tập dữ liệu `GPS + MANUAL` — `DL-054`, `DL-055`):** `Theo ô ~175 m` *(lục giác H3 Res 9)* | `Theo Phường / Xã` *(tổng hợp 100% các ô trong phường)*.
      3. **Chỉ số tô màu (4 nút pill màu chuẩn):** `Download` (`#0c7eb4`), `Upload` (`#6da4aa`), `Ping` (`#a3d4d1`), `Jitter` (`#e1aa70`).
      4. **Bộ lọc Thời gian:** Preset `7 ngày`, `30 ngày` (mặc định), `90 ngày`, `Tùy chọn` (từ ngày – đến ngày).
      5. **Bộ lọc Khu vực (`DL-057`):** Bố cục gọn 2 ô gồm **Dropdown Tỉnh/Thành phố** (34 tỉnh mới) + **Combobox tìm kiếm Phường/Xã toàn quốc** (bật sẵn ngay từ đầu: gõ tên Phường/Xã để hiện tối đa 20 kết quả có dòng phụ Tỉnh/TP bên dưới và nhấn đậm/badge khi trùng; nếu đã chọn sẵn Tỉnh thì ưu tiên Phường/Xã của Tỉnh đó lên đầu nhưng vẫn cho chọn sang Tỉnh khác và tự động đồng bộ Dropdown Tỉnh/TP; bấm vào ô rỗng khi đang chọn Tỉnh sẽ xổ danh sách Phường/Xã của Tỉnh đó kèm nút `-- Tất cả Phường / Xã --`; kể cả khi Phường `< 5` phiên vẫn phóng tới ranh giới Phường kèm viền nét đứt + thông báo ngưỡng ≥ 5).
      6. **Bộ lọc Kết nối & Nhà mạng:** Dropdown Loại kết nối, Dropdown Nhà mạng (lọc `Khác` theo nhóm).
      7. Thanh hành động cuối Sidebar: Nút **"Áp dụng bộ lọc"** (`#0c7eb4`) + nút **"Đặt lại"**.
      *(Lưu ý `DL-048`: Không hiển thị Bộ lọc Nguồn dữ liệu trên Sidebar Web User — chỉ Web Admin có bộ lọc 3 nguồn `REAL`/`SIMULATED`/`PUBLIC`.)*
    - **Vùng Bản đồ Leaflet bên phải (`1100 × 836px`):**
      - Góc trên trái: Thanh tóm tắt nhanh số khu vực đạt ngưỡng đang hiển thị + bộ lọc đang bật (chips).
      - Góc trên phải: Nút phóng to/thu nhỏ (`+`/`-`), nút về vị trí TP.HCM / Toàn quốc.
      - Góc dưới trái: Chú thích nguồn bản đồ `© OpenStreetMap contributors`.
      - Lớp nhãn chủ quyền cố định trên nền bản đồ: Gắn overlay nhãn Tiếng Việt rõ ràng cho **"Quần đảo Hoàng Sa (TP. Đà Nẵng — Việt Nam)"** và **"Quần đảo Trường Sa (Tỉnh Khánh Hòa — Việt Nam)"**; bật cấu hình `preferCanvas: true` trên Leaflet để tối ưu hiệu năng vẽ đa giác trên thiết bị di động (`DL-049`).
      - Lớp viền ranh giới hành chính nền theo Zoom (`DL-058`): Toàn quốc luôn vẽ viền phân ranh **34 Tỉnh/TP** mảnh (`interactive: false`, giảm độ đậm khi `zoom ≥ 11`, không bấm chọn Tỉnh/Phường trực tiếp trên mặt bản đồ); khi **chưa lọc Tỉnh**, từ `zoom ≥ 9,5` tự động lọc & vẽ viền Phường/Xã của các Tỉnh nằm trong khung nhìn hiện tại (tự cập nhật khi kéo/phóng to); khi **đã lọc 1 Tỉnh/TP**, luôn vẽ viền mờ **100% Phường/Xã** của Tỉnh đó ở mọi mức zoom (`H3` vẽ mảnh, `interactive: false`; `Phường/Xã` vẽ rõ hơn, hover vào Phường `< 5` lượt hiện tooltip trung tính *"Tên Phường (Tên Tỉnh) — Chưa đủ dữ liệu hiển thị (cần ≥ 5 lượt hoàn tất)"* và không mở Drawer `WU-C09`). Chỉ tô màu thống kê cho vùng `≥ 5` lượt hoàn tất (`DL-026`).
      - Góc dưới phải: **Thang màu liên tục tương đối (`WU-C08`)** kèm dòng bắt buộc *"Tương đối, chưa phải ngưỡng KPI — Chỉ hiển thị khu vực ≥ 5 phiên hợp lệ"*.
      - **Panel Chi tiết khu vực (`WU-C09`, `380px`, trượt chồng từ cạnh phải khi click 1 ô/Phường):** Hiển thị tổng số phiên hoàn chỉnh hợp lệ, chi tiết 4 chỉ số + *n*, điểm hài lòng sao (chỉ khi k ≥ 5), và nhãn gọn chế độ hệ thống (`CHẾ ĐỘ DEMO` hoặc `Chính thức`). **Ẩn hoàn toàn bảng phân rã Thành phần nguồn** (`DL-048`). Khi xem cụm gom nhóm `H3` có nút *"🔍 Phóng to xem chi tiết ô ~175 m"*; khi xem ở lớp `Phường/Xã` có nút *"🔍 Xem các ô ~175 m trong Phường này"* (tự chuyển sang lớp `H3`, đồng bộ bộ lọc Tỉnh/Phường và phóng vào ranh giới Phường — giữ nguyên 33 API và quy tắc ẩn danh `≥ 5`).
- **Quy tắc Responsive:**
  - *Tablet (`768–1199px`):* Bản đồ chiếm `100%` chiều rộng; nút nổi **"Bộ lọc (số lọc đang bật)"** ở góc trên trái mở Sidebar lọc dạng Drawer `320px`; Panel chi tiết `WU-C09` dạng Drawer `360px` bên phải.
  - *Mobile (`≤ 767px`):* Thanh chuyển góc nhìn (`Theo ô ~175 m` / `Theo Phường / Xã`) + nút **"Bộ lọc"** ghim gọn trên đầu bản đồ; bấm "Bộ lọc" mở Sheet toàn màn hình; bấm ô bản đồ mở **Bottom Sheet** (`WU-C09`) cao `55%–75%` màn hình; thang màu `WU-C08` rút gọn ngang phía trên Bottom Nav.
- **Thành phần giao diện:** `WU-C01`, `WU-C02`, `WU-C07`, `WU-C08`, `WU-C09`, `WU-C10`.
- **Dữ liệu cần hiển thị:** Danh sách ô lục giác Uber H3 Res 9 (~175 m, gộp `GPS + MANUAL`) hoặc ranh giới GeoJSON Phường/Xã (gộp `GPS + MANUAL`) đạt ngưỡng ≥ 5 phiên; tổng số phiên hợp lệ; giá trị trung bình 4 chỉ số + số mẫu từng chỉ số; điểm hài lòng trung bình & số phiếu khảo sát `k` (chỉ khi `k ≥ 5`). *(Không nhận/hiển thị `sourceBreakdown` trên Web User — `DL-048`).*
- **Hành động:** Chuyển lớp bản đồ; đổi chỉ số tô màu; lọc thời gian/khu vực/kết nối/nhà mạng; đặt lại bộ lọc; zoom/pan bản đồ; bấm chọn ô/Phường mở `WU-C09`; bấm nút **"Đo tốc độ mạng của bạn"** chuyển về `WU-S01` để đo kết nối hiện tại của thiết bị (không gây hiểu nhầm là đo từ xa khu vực đang xem).
- **Trạng thái giao diện:**
  - **Loading:** Lớp phủ nhẹ (progress bar mỏng đầu bản đồ + shimmer ở panel chi tiết) khi gọi API lọc lại bản đồ.
  - **Empty (`UNDER_THRESHOLD`):** Khi không có ô/Phường nào đạt ngưỡng ≥ 5 sau khi lọc — hiển thị thẻ nổi giữa bản đồ giải thích: *"Không có khu vực nào đạt tối thiểu 5 phiên đo hợp lệ với bộ lọc hiện tại (nhằm bảo vệ quyền riêng tư vị trí)"* kèm nút **"Đặt lại bộ lọc"**.
  - **Success:** Các ô lục giác ~175 m hoặc vùng Phường/Xã hiển thị rõ màu tương đối trên nền OSM, click mở chi tiết mượt mà.
  - **Error:** Lỗi tải dữ liệu bản đồ từ API → Banner báo lỗi + nút "Thử tải lại".
  - **Trạng thái nghiệp vụ đặc biệt:**
    - `DEMO_MODE`: Hiển thị banner/nhãn nhẹ `CHẾ ĐỘ DEMO`; Backend tự động gộp mặc định 3 nguồn (`REAL + SIMULATED + PUBLIC`), tự loại phần `REAL` nếu riêng `REAL < 5` để bảo vệ quyền riêng tư (`DL-026`), và **không trả `sourceBreakdown` ra Client** (`DL-048`).
    - `PRODUCTION_MODE`: Backend chỉ trả dữ liệu thực tế `REAL` (`X1`); ẩn banner `DEMO`.
    - `SURVEY_HIDDEN_UNDER_5`: Trong `WU-C09`, nếu số phiếu khảo sát `k < 5`, ẩn điểm sao trung bình (hoặc ghi nhẹ *"Chưa đủ 5 phiếu khảo sát để hiển thị"*).
    - `READ_ONLY_NO_CONSENT`: Nếu chưa đồng ý Consent, hiện thanh gợi ý nhỏ *"Bạn đang xem ở chế độ chỉ đọc — Đồng ý quyền riêng tư để tham gia đo mạng"*.
- **Màn hình trước:** `WU-M01` (nếu chọn "Chỉ xem bản đồ"), `WU-S01`, `WU-S03`.
- **Màn hình tiếp theo:** `WU-S01` (bấm tab Đo mạng hoặc nút "Đo ngay"), `WU-S03`, `WU-M01` (nếu chưa Consent mà bấm đo).
- **Business Rules liên quan:** `BR-03`, `BR-06`, `X1`, `DL-021`, `DL-023`–`DL-026`, `DL-041`, `DL-042`, `DL-048`, `DL-058`.

---

### 4.3. `WU-S03` — Màn hình Lịch sử đo cục bộ (Local Measurement History)

- **Screen ID:** `WU-S03`
- **Tên:** Lịch sử đo trên thiết bị này
- **Mục đích:** Cho phép người dùng xem lại tối đa **200 kết quả đo gần nhất** được lưu cục bộ trên trình duyệt (`X6`), xem chi tiết từng lần đo và xóa từng mục hoặc xóa toàn bộ lịch sử.
- **Actor:** Web User
- **Feature ID liên quan:** `WU-F24`, `WU-F25`, `WU-F26`.
- **Điều kiện truy cập:** Truy cập công khai mọi lúc (hoạt động cả khi **Offline** do dữ liệu lưu cục bộ trên trình duyệt).
- **Bố cục trên Frame Desktop `1440 × 900`:**
  - **Vùng Top Bar (`0, 0`, `1440 × 64px`):** `WU-C01` (Tab "Lịch sử đo" active).
  - **Vùng nội dung chính (`max-width: 1200px`, căn giữa, padding `24px`):**
    - **Header trang (`height: 72px`):** Tiêu đề *"Lịch sử đo của bạn"* + bộ đếm dung lượng cục bộ (vd: `12 / 200 bản ghi — Chỉ lưu trên trình duyệt này`) + nút **"Xóa toàn bộ lịch sử"** (viền đỏ, bên phải).
    - **Thanh lọc nhanh cục bộ (`height: 48px`):** Lọc nhanh theo trạng thái (`Tất cả`, `Hoàn chỉnh`, `Một phần`, `Có CAPPED`) và Nhà mạng.
    - **Bảng danh sách lịch sử dạng dòng mở rộng — Expandable Accordion Table (Desktop Table, nền `#FFFFFF`, viền `#a3d4d1`, bo góc `16px`):**
      - Các cột tinh gọn (không cần nút "Xem" thừa): `▸` (biểu tượng mở rộng) | `Thời gian` (`JetBrains Mono`) | `Nhà mạng & Kết nối` | `Vị trí` | `Download` | `Upload` | `Ping / Jitter` | `Trạng thái & Khảo sát` | `Xóa`.
      - **Khi bấm trực tiếp vào một dòng:** Dòng chi tiết mở rộng ngay bên dưới hiển thị: `Session ID`, 4 thẻ chỉ số kèm trạng thái riêng (`OK`/`CAPPED`/`FAILED`/`NOT_RUN` — `WU-C02`), giải thích cảnh báo `CAPPED` (nếu có), loại đường truyền cố định, chi tiết hoạt động khảo sát đã gửi, và nút nhanh *"Xem bản đồ"* (nếu có vị trí).
      - Phân trang cục bộ (20 dòng/trang) hoặc cuộn mượt.
- **Quy tắc Responsive:**
  - *Tablet (`768–1199px`):* Bảng giữ gọn 6 cột (gộp Ping/Jitter và rút gọn cột Vị trí), giữ nguyên thao tác bấm dòng mở rộng Accordion.
  - *Mobile (`≤ 767px`):* Chuyển hoàn toàn từ Bảng sang **Danh sách Thẻ dọc có thể chạm mở rộng (Expandable History Cards)** — mặc định gọn 4 số liệu 2×2 + badge trạng thái + icon Thùng rác; chạm vào thẻ xổ thêm 4 thẻ trạng thái chi tiết, thông tin đường truyền và hoạt động khảo sát ngay bên trong thẻ.
- **Thành phần giao diện:** `WU-C01`, `WU-C02`, `WU-C07`, `WU-C10`, `WU-M04`.
- **Dữ liệu cần hiển thị:** Danh sách tối đa 200 bản ghi lưu cục bộ (mỗi bản ghi: `session_id`, `measured_at`, `isp`, `isp_other_name`, `connection_type`, `fixed_line_type`, `location_summary`, 4 chỉ số + 4 trạng thái, `session_status`, `survey_submitted`, `survey_rating`, `survey_activities`).
- **Hành động:** Lọc nhanh danh sách cục bộ; bấm trực tiếp 1 dòng/thẻ để mở rộng hoặc thu gọn chi tiết (Accordion); bấm Xóa 1 dòng → mở `WU-M04`; bấm Xóa toàn bộ → mở `WU-M04`; bấm "Đo ngay" khi rỗng → chuyển sang `WU-S01`.
- **Trạng thái giao diện:**
  - **Loading:** Skeleton 5 dòng trong lúc đọc dữ liệu từ bộ nhớ trình duyệt.
  - **Empty:** Minh họa gọn + thông báo *"Bạn chưa có lịch sử đo nào trên thiết bị này"* + nút CTA **"Thực hiện phép đo đầu tiên"** (`#e99a28`, chữ `#0F293A`) chuyển sang `WU-S01`.
  - **Success:** Danh sách hiển thị sắp xếp mới nhất lên đầu kèm nhãn `CAPPED` / `PARTIAL` / `★ Đã khảo sát`.
  - **Error:** Trình duyệt chặn bộ nhớ cục bộ (chế độ ẩn danh hạn chế) → Banner thông báo không thể lưu lịch sử cục bộ.
  - **Trạng thái nghiệp vụ đặc biệt:**
    - `ROLLING_LIMIT_200`: Khi đạt 200 bản ghi, hiển thị chú thích nhỏ *"Đã đạt giới hạn 200 bản ghi; lần đo mới sẽ tự động thay thế bản ghi cũ nhất (X6)"*.
    - `OFFLINE`: Vẫn xem và xóa lịch sử bình thường; hiển thị badge nhẹ *"Đang ngoại tuyến — Dữ liệu lịch sử cục bộ vẫn khả dụng"*.
- **Màn hình trước:** `WU-S01`, `WU-S02`.
- **Màn hình tiếp theo:** `WU-M04` (xác nhận xóa), `WU-S01`, `WU-S02`.
- **Business Rules liên quan:** `DL-029`, `X6`, `BR-10`.

---

## 5. Đặc tả chi tiết các Hộp thoại (Modals)

### 5.1. `WU-M01` — Modal Đồng ý Quyền riêng tư lần đầu (First-time Consent)
- **Mục đích:** Xin sự đồng ý bắt buộc trước khi thu thập kết quả đo tốc độ và khảo sát trải nghiệm (`DL-012`), đồng thời tôn trọng quyền xem Bản đồ chỉ đọc nếu người dùng từ chối (`DL-042`).
- **Actor & Feature ID:** Web User · `WU-F01`, `WU-F02`.
- **Kích thước & Bố cục:** Desktop `560px` rộng (căn giữa, nền mờ `rgba(15, 41, 58, 0.45)`); Mobile `calc(100% - 32px)`.
- **Thành phần giao diện:** Icon khiên bảo mật (`#0c7eb4`), Tiêu đề `Pacifico`/`Mali Bold`, danh sách 3 cam kết ngắn gọn (Không thu IP thô; Không thu tọa độ GPS gốc — chỉ làm mờ thành ô khu vực ~175 m; Quyền GPS tách riêng & không bắt buộc), link mở `WU-M02` (*"Xem Chính sách quyền riêng tư chi tiết"*), 2 nút hành động:
  - Nút chính: **"Tôi đồng ý & Bắt đầu"** (`#e99a28`, chữ `#0F293A`).
  - Nút phụ: **"Đóng — Chỉ xem bản đồ"** (viền `#6da4aa`, chữ `#0F293A`).
- **Trạng thái:** Mở tự động lần đầu hoặc khi chưa đồng ý mà bấm sang chức năng đo; không đóng bằng click nền ngoài ở lần đầu (người dùng phải chọn 1 trong 2 nút rõ ràng).
- **Điều hướng:** Đồng ý → `WU-S01`; Từ chối → `WU-S02` (chế độ chỉ đọc); Link chính sách → `WU-M02`.

### 5.2. `WU-M02` — Modal Chính sách Quyền riêng tư (Privacy Policy)
- **Mục đích:** Hiển thị toàn văn Chính sách quyền riêng tư theo Nghị định 13/2023/NĐ-CP (`DL-012`, `DL-014`).
- **Actor & Feature ID:** Web User · `WU-F02`.
- **Kích thước & Bố cục:** Desktop `680 × 560px` (vùng văn bản cuộn bên trong); Mobile `92%` chiều rộng, `85vh` chiều cao.
- **Nội dung hiển thị:** (1) Chủ thể xử lý dữ liệu (nhóm nghiên cứu đề tài N2.3 — đánh dấu `PENDING` câu chữ pháp lý cuối cùng theo `DL-040`); (2) Dữ liệu thu thập (4 chỉ số, kết nối tự khai báo, mã ô khu vực ~175 m / Phường-Xã, `ip_hash`, metadata thiết bị); (3) Cam kết KHÔNG thu thập (không IP thô, không GPS `lat`/`lng`, không đăng nhập/PII, không free-text khảo sát); (4) Nguyên tắc ngưỡng ẩn danh ≥ 5 phiên; (5) Thời hạn lưu giữ (vô thời hạn trong giai đoạn PoC); (6) **Thông tin liên hệ & góp ý** (email nhóm phát triển, không lưu form góp ý vào DB để giữ sạch phạm vi & bảo vệ PII).
- **Hành động:** Cuộn đọc, bấm "Đóng" quay lại màn hình/Modal trước đó.

### 5.3. `WU-M03` — Modal Chọn khu vực trên bản đồ (Tìm Phường/Xã toàn quốc & H3 Grid Picker — `DL-055`, `DL-057`)
- **Mục đích:** Hỗ trợ người dùng không bật GPS chọn vị trí thủ công nhanh qua **ô tìm kiếm Phường/Xã toàn quốc** (giữ lối chạm **Tỉnh/TP → Phường/Xã** trực tiếp trên bản đồ làm dự phòng), sau đó **chạm chọn 1 ô lục giác ~175 m** để thống nhất 100% chuẩn Uber H3 Res 9 mà vẫn bảo vệ tuyệt đối quyền riêng tư (`DL-020`, `DL-049`, `DL-055`, `DL-057`). *(Bộ lọc Khu vực của màn hình Bản đồ `WU-S02` cũng áp dụng cùng combobox tìm Phường/Xã toàn quốc nhưng giữ Dropdown Tỉnh/TP).*
- **Actor & Feature ID:** Web User · `WU-F08`.
- **Kích thước & Bố cục:** Desktop `860 × 640px` (trên: badge bước 1/2 → 2/2 + **Combobox tìm kiếm Phường/Xã toàn quốc** kèm dropdown nổi lên trên bản đồ + nút Quay lại ngữ cảnh; giữa: khung bản đồ Leaflet `preferCanvas: true` cao `420px`; dưới: tóm tắt Phường/Xã & trạng thái ô ~175 m đã chọn + nút Hủy / Xác nhận). Mobile: Full-screen modal, thanh tìm kiếm tràn ngang cùng nút Quay lại.
- **Cơ chế tương tác 2 lối song song (Tìm nhanh toàn quốc làm chính + Chạm bản đồ 34 Tỉnh → Phường dự phòng):**
  1. **Bước 1 — Chọn Phường/Xã (qua Tìm kiếm hoặc Chạm bản đồ):**
     - *Lối chính (Tìm kiếm toàn quốc):* Người dùng gõ tên Phường/Xã (hỗ trợ có dấu/không dấu hoặc gộp `Phường + Tỉnh`, vd: `"tan an can tho"`) → hiển thị dropdown tối đa **20 kết quả** phù hợp (ưu tiên khớp chính xác/tiền tố có dấu lên đầu). **Mọi dòng đều hiển thị tên Tỉnh/TP ở dòng phụ bên dưới** để dễ đối chiếu; riêng các Phường/Xã **trùng tên toàn quốc được tô đậm dòng Tỉnh/TP kèm badge `Trùng tên · N tỉnh/TP`**. Chọn 1 dòng sẽ gọi `API-PUB-04` (nếu chưa cache Tỉnh đó) và phóng khít (`fitBounds`) vào đa giác Phường/Xã đó.
     - *Lối dự phòng (Chạm bản đồ cho người quên tên mới sau sáp nhập):* Khi mới mở Modal, bản đồ hiển thị lớp `vn_34_provinces.geojson` (~150 KB); người dùng chạm 1 Tỉnh/TP → gọi `API-PUB-04` tải ranh giới các Phường/Xã của Tỉnh đó → chạm chọn 1 Phường/Xã trên bản đồ (ô tìm kiếm tự động gợi ý các phường trong Tỉnh đang xem).
  2. **Bước 2 — Chạm chọn ô khu vực ~175 m (Bắt buộc để bấm Xác nhận):** Khi bản đồ đã phóng khít vào ranh giới Phường/Xã (hiện rõ tên đường, ngã tư OSM), người dùng chạm vào một ô lưới có **tâm ô nằm trong ranh giới Phường/Xã** đã chọn → Client dùng `h3-js` (`latLngToCell(lat, lng, 9)`) mã hóa điểm chạm thành `h3_index` Res 9, **vẽ highlight duy nhất 1 ô lục giác ~175 m** bao quanh vị trí chạm (kèm chú thích *"Khu vực bạn chọn (~175 m) — không lưu tọa độ nhà"*) và hủy ngay tọa độ điểm chạm. Nếu người dùng chạm vào **khe rìa sát biên** (điểm chạm nằm trong Phường đang chọn nhưng tâm ô rơi sang Phường hàng xóm) hoặc chạm **ra ngoài sang Phường lân cận**, hệ thống **không tự ý đổi ngầm** mà vẽ viền xem trước nét đứt và hiện **thanh thông báo inline ngay trong Modal** hỏi lựa chọn: *chọn ô ~175 m hợp lệ gần nhất trong Phường hiện tại* hoặc *chuyển sang Phường chứa tâm ô* (hoặc *giữ nguyên Phường hiện tại*).
- **Trạng thái:** Dropdown gợi ý rỗng/không tìm thấy (nhắc chạm trực tiếp Tỉnh/TP trên bản đồ); Loading ranh giới; Thanh thông báo inline 2 lựa chọn khi chạm khe rìa sát biên hoặc sang phường lân cận (`DL-058`); Cảnh báo nhẹ nếu chạm hẳn ra ngoài lãnh thổ Việt Nam; Nút **"Xác nhận vị trí"** chỉ mở khóa khi đã có cả Phường/Xã và Ô lục giác ~175 m hợp lệ.
- **Hành động:** Gõ tìm & chọn Phường/Xã (hoặc chạm Tỉnh → Phường trên bản đồ), điều hướng bàn phím (`↑`/`↓`/`Enter`/`Esc`), chạm chọn 1 ô lục giác ~175 m trên bản đồ (chạm lại để đổi ô), bấm "Xác nhận vị trí" để điền đủ `province_code`, `ward_code`, `h3_index` về `WU-S01`.

### 5.4. `WU-M04` — Modal Xác nhận thao tác (Confirmation Dialog)
- **Mục đích:** Ngăn thao tác nhầm khi xóa lịch sử cục bộ hoặc hủy phiên đang đo/chờ.
- **Actor & Feature ID:** Web User · `WU-F11`, `WU-F13`, `WU-F25`.
- **Kích thước:** Desktop `420px`; Mobile `90%`.
- **Thành phần:** Tiêu đề cảnh báo, nội dung giải thích ngắn gọn (ví dụ: *"Xóa lịch sử trên thiết bị không ảnh hưởng dữ liệu thống kê đã gửi lên hệ thống"*), nút "Hủy bỏ" và nút xác nhận màu cảnh báo/đỏ.

### 5.5. `WU-M05` — Modal Giải thích thuật ngữ & thông số (Glossary Help)
- **Mục đích:** Giải thích ngắn gọn, dễ hiểu bằng ngôn ngữ phổ thông cho người dùng không chuyên về các thuật ngữ/thông số trong hệ thống (`Download`, `Upload`, `Ping`, `Jitter`, `FTTH`, `Khu vực ẩn danh ~175 m`, `Chạm giới hạn`, `Đo một phần`, `Chế độ thử nghiệm`, ngưỡng ≥ 5 phiên), đồng thời bổ trợ cùng các tooltip `?` trực tiếp trên thẻ chỉ số và phiếu khảo sát.
- **Actor & Feature ID:** Web User · Hỗ trợ trải nghiệm cho `WU-F04`, `WU-F07`, `WU-F16`, `WU-F17`, `WU-F18`, `WU-F19`.
- **Kích thước & Bố cục:** Desktop `780px` rộng (lưới 2 cột thẻ giải thích); Mobile `94%` rộng (1 cột cuộn).
- **Cách mở:** Nút **`📖 Thuật ngữ`** trên Top Bar (`WU-C01`) hoặc liên kết giải thích ngay trong phần Đo mạng / Phiếu khảo sát (`WU-S01`).

---

## 6. Thư viện Thành phần tái sử dụng (Reusable Components)

| Component ID | Tên Component | Kích thước chuẩn (Desktop) | Đặc tả trực quan & Hành vi | Dùng tại |
| :--- | :--- | :--- | :--- | :--- |
| **WU-C01** | Top / Bottom Navigation Bar & Contact Footer | Desktop: Top `1440 × 64px` + Footer `56px` (ghim sát đáy trang) · Mobile: Top `56px` + Bottom `60px` | Top Bar nền `#FFFFFF`, viền dưới `#a3d4d1` (Logo `Net Survey` font `Pacifico`, 3 tab, badge `CHẾ ĐỘ DEMO`, nút Cài PWA, nút `Thuật ngữ` `WU-M05`, nút `Quyền riêng tư` `WU-M02`). Footer Liên hệ & Góp ý (hiển thị sát đáy trang tại `WU-S01`, `WU-S03` và bản gọn ở chân Sidebar `WU-S02`) chỉ gồm thông tin dự án + email liên hệ kèm nút sao chép nhanh (không lặp lại nút Thuật ngữ/Quyền riêng tư và không phát sinh bảng DB). | `WU-S01`, `WU-S02`, `WU-S03` |
| **WU-C02** | Metric Card (Thẻ chỉ số mạng) | `min-width: 140px`, padding `16px`, bo góc `12px` | Thanh màu đỉnh `4px` theo chỉ số (`#0c7eb4` Down, `#6da4aa` Up, `#a3d4d1` Ping, `#e1aa70` Jitter). Giá trị số `JetBrains Mono Bold 24–28px tabular-nums`, đơn vị `Mbps`/`ms`, badge trạng thái (`OK`, `CAPPED` tím, `FAILED` đỏ, `NOT_RUN` xám). | `WU-S01`, `WU-S03` (dòng mở rộng), `WU-C09` |
| **WU-C03** | Speed Gauge & 4-Phase Stepper | Vòng cung SVG `260 × 170px` + thanh 4 bước ngang | Hiển thị tốc độ/độ trễ thời gian thực ở tâm bằng `JetBrains Mono Bold 40px`. Dưới vòng cung là 4 bước tuần tự `1. Ping → 2. Jitter → 3. Download → 4. Upload` với trạng thái Chờ / Đang đo (pulse) / Xong / Lỗi. | `WU-S01` |
| **WU-C04** | Connection Form | Full width cột trái (`~550px`), bo góc `16px` | 3 trường bắt buộc (`isp`, `connection_type`, `fixed_line_type`). Tự động mở ô `isp_other_name` (`2–50` ký tự + bộ đếm) khi chọn `Khác`. Tự động khóa `fixed_line_type = Không áp dụng` khi chọn `4G`/`5G` (`DL-043`). Nhãn nhẹ *"Đã nhớ từ lần đo trước"* (`X5`). | `WU-S01` |
| **WU-C05** | Location Selector | Full width cột trái (`~550px`), bo góc `16px` | 3 thẻ lựa chọn Radio rõ ràng: (1) Dùng vị trí hiện tại (~175 m) → mã hóa nội bộ H3 Res 9 + cam kết không gửi tọa độ nhà; (2) Tự chọn vị trí (Tìm Phường/Xã toàn quốc hoặc chạm bản đồ trên `WU-M03` → chọn ô lục giác ~175 m); (3) Không chia sẻ vị trí. | `WU-S01` |
| **WU-C06** | Survey Card | Rộng `~520px`, nền `#FFFFFF`, viền `#a3d4d1`, bo góc `16px` | Header kèm đồng hồ đếm ngược hạn 10 phút (`JetBrains Mono`, `X4`); dải liên kết mở nhanh `WU-M05` giải thích thuật ngữ; hàng 5 ngôi sao lớn (`40 × 40px`, bắt buộc, kèm chú thích `1★ Rất kém → 5★ Rất hài lòng`); lưới 7 nút chọn nhiều (`DL-036`) kèm dòng ví dụ ngắn dưới mỗi hoạt động và logic loại trừ 2 chiều cho `Không gặp vấn đề` (`X3`); nút "Gửi khảo sát" (`#0c7eb4`) & "Bỏ qua". | `WU-S01` |
| **WU-C07** | Status / Alert Banner | Chiều rộng `100%`, padding `12px 16px`, bo góc `10px` | 4 biến thể màu tách biệt: `CAPPED` (tím `#F5F3FF`), `QUEUED`/`DEMO`/`PARTIAL` (vàng `#FFFBEB`), `ERROR`/`RATE_LIMIT`/`OFFLINE` (đỏ `#FEF2F2`), `SUCCESS` (xanh `#ECFDF5`). Hỗ trợ đồng hồ đếm ngược `Retry-After` hoặc nút hành động phụ. | `WU-S01`, `WU-S02`, `WU-S03` |
| **WU-C08** | Map Continuous Color Legend | Rộng `260px`, nền `#FFFFFF/95`, bo góc `12px` | Thanh gradient liên tục từ thấp đến cao cho chỉ số đang chọn, nhãn giá trị min–max (`JetBrains Mono`) và dòng chú giải cố định: *"Tương đối, chưa phải ngưỡng KPI"*. | `WU-S02` |
| **WU-C09** | Map Area Detail Drawer | Desktop: Panel phải `380px` · Mobile: Bottom Sheet | Tên Phường/Xã hoặc khu vực ~175 m (ẩn mã kỹ thuật `h3_index` theo `DL-054`), tổng số phiên đo hợp lệ; 4 thẻ chỉ số gọn kèm số mẫu từng chỉ số; khối Mức hài lòng sao (chỉ hiển thị khi `k ≥ 5` phiếu khảo sát); nhãn chế độ gọn (`DEMO`/`Chính thức`) — **ẩn hoàn toàn bảng phân rã nguồn (`DL-048`)**. | `WU-S02` |
| **WU-C10** | PWA Install & Offline Bar | Nút gọn trên Header + thanh thông báo trượt | Tự kích hoạt nút "Cài ứng dụng" khi có sự kiện `beforeinstallprompt`; hiển thị banner ngoại tuyến khi mất kết nối mạng. | Toàn ứng dụng |

---

## 7. Ma trận kiểm tra bao phủ: Feature ID → Screen / Modal / Component

| Feature ID | Tên chức năng tóm tắt | Screen / Modal / Component phụ trách | Ghi chú xử lý |
| :--- | :--- | :--- | :--- |
| `WU-F01` | Modal đồng ý quyền riêng tư lần đầu | `WU-M01`, `WU-S01`, `WU-S02` | Từ chối → `WU-S02` chỉ đọc (`DL-042`) |
| `WU-F02` | Xem Chính sách quyền riêng tư | `WU-M02`, `WU-C01` | Mở từ `WU-M01` hoặc Header/Footer |
| `WU-F03` | Khởi tạo Device Token & Bootstrap | Xử lý nền + `WU-C01` | HttpOnly Cookie + nhận `system_mode` |
| `WU-F04` | Khai báo kết nối bắt buộc trước khi đo | `WU-S01`, `WU-C04` | Khóa `fixed_line_type` khi chọn 4G/5G |
| `WU-F05` | Nhập & kiểm tra tên nhà mạng `Khác` | `WU-S01`, `WU-C04` | 2–50 ký tự, whitelist chống XSS/PII |
| `WU-F06` | Ghi nhớ thông tin kết nối gần nhất (X5) | `WU-S01`, `WU-C04` | Lưu cục bộ trình duyệt |
| `WU-F07` | Lấy GPS & mã hóa H3 Res 9 tại Client | `WU-S01`, `WU-C05` | Chỉ gửi `h3_index` Res 9 (~175 m) |
| `WU-F08` | Chọn vị trí thủ công (Tìm Phường/Xã hoặc chạm bản đồ) | `WU-S01`, `WU-C05`, `WU-M03` | Tìm Phường/Xã toàn quốc (kèm Tỉnh/TP, nhấn đậm khi trùng) hoặc chạm Tỉnh → Phường → Chạm ô lục giác ~175 m (`DL-057`) |
| `WU-F09` | Đo không chia sẻ vị trí (`NONE`) | `WU-S01`, `WU-C05` | Vẫn đo & lưu, không lên bản đồ |
| `WU-F10` | Khởi tạo & kích hoạt phiên 10 phút | `WU-S01`, `WU-C03` | Kiểm tra Rate Limit & Slot đồng thời |
| `WU-F11` | Hàng chờ quá tải (`QUEUED` — X7) | `WU-S01` (State `QUEUED`), `WU-C07`, `WU-M04` | Poll 3s, tối đa 60s |
| `WU-F12` | Thông báo Rate Limit & đếm ngược | `WU-S01` (State `RATE_LIMITED`), `WU-C07` | Hiển thị `Retry-After` chính xác |
| `WU-F13` | Lưu tạm & khôi phục phiên gián đoạn | `WU-S01` (State `INTERRUPTED`), `WU-C07`, `WU-M04` | Tiếp tục / Gửi `PARTIAL` / Hủy |
| `WU-F14` | Đo tự động 4 chỉ số bằng 1 nút | `WU-S01` (State `RUNNING`), `WU-C03` | Gọi trực tiếp LibreSpeed (`Ping→Jitter→Down→Up`) |
| `WU-F15` | Gửi kết quả đo về Backend | `WU-S01` (Xử lý chuyển trạng thái) | Tự gửi `COMPLETED`, xác nhận gửi `PARTIAL` |
| `WU-F16` | Hiển thị chi tiết kết quả đo | `WU-S01` (State `RESULT`), `WU-C02` | 4 thẻ chỉ số màu chuẩn, ẩn `FLAGGED` |
| `WU-F17` | Hiển thị cảnh báo `CAPPED` | `WU-S01` (State `RESULT`), `WU-C02`, `WU-C07` | Tách màu trạng thái riêng |
| `WU-F18` | Phiếu khảo sát trải nghiệm sau đo | `WU-S01` (State `RESULT`), `WU-C06` | 1–5 sao, 7 hoạt động, hạn 10p (X3, X4) |
| `WU-F19` | Bản đồ 2 góc nhìn thống nhất & thang màu | `WU-S02`, `WU-C08` | Ô lục giác ~175 m (H3 Res 9) & Phường/Xã (cùng gộp `GPS + MANUAL`, `DL-055`) |
| `WU-F20` | Panel chi tiết ô / Phường-Xã | `WU-S02`, `WU-C09`, `WU-C02` | Tổng phiên + 4 chỉ số + sao khi k≥5; ẩn nguồn ở Client (`DL-048`) |
| `WU-F21` | Hiển thị trạng thái `DEMO`/`PRODUCTION` | `WU-C01`, `WU-C07`, `WU-S02` | Huy hiệu nhận diện rõ khi ở `DEMO` |
| `WU-F22` | Bộ lọc bản đồ đa tiêu chí | `WU-S02` (Sidebar lọc: Dropdown Tỉnh/TP + Combobox Phường/Xã toàn quốc) | Tính lại ngưỡng ≥ 5 sau lọc; vẫn phóng tới ranh giới Phường nếu `< 5` (`DL-057`) |
| `WU-F23` | Tổng hợp mặc định theo `DEMO`/`PRODUCTION` (ẩn nguồn) | Xử lý nền + `WU-S02` (Banner chế độ) | Ẩn bộ lọc & phân rã nguồn trên Web User (`DL-048`); lọc 3 nguồn chỉ ở Web Admin |
| `WU-F24` | Lưu & xem lịch sử đo cục bộ (X6) | `WU-S03` (Accordion mở rộng dòng), `WU-C02` | Tối đa 200 mục quay vòng |
| `WU-F25` | Xóa lịch sử đo cục bộ | `WU-S03`, `WU-M04` | Xóa từng mục hoặc xóa tất cả |
| `WU-F26` | Cài đặt PWA & thông báo Offline | `WU-C01`, `WU-C10`, `WU-C07` | Hỗ trợ xem lịch sử khi ngoại tuyến |
