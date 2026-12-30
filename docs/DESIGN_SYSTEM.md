# WITTOPIA — Design System Specification

Tài liệu khóa toàn bộ hệ thống màu sắc, độ mờ kính (glassmorphism), viền sáng phản chiếu (specular hairline), bo góc và chuẩn hiển thị Mobile cho ứng dụng **WITTOPIA**.

---

## 1. Hệ thống 2 Theme × 2 Chế độ Sáng/Tối + Hiệu ứng nhẹ

Trạng thái giao diện được lưu bền vững vào `localStorage` (`wittopia_ui_prefs_v1`) và đồng bộ lên thẻ `<html>` qua 3 thuộc tính:
- `data-theme="liquid" | "classic"`
- `data-mode="light" | "dark"`
- `data-lite="false" | "true"` (Hiệu ứng nhẹ cho thiết bị yếu)

---

## 2. Bảng màu & Bề mặt (Color & Glass Tokens)

### A. Theme 1 — Liquid Glass (Nature Mint)
Lấy cảm hứng từ phong cảnh đồi lá xanh mướt ánh nắng sáng + kính mờ bán trong suốt có viền sáng mảnh phản quang.

| Token | Light Mode | Dark Mode | Vai trò |
|---|---|---|---|
| `--wt-canvas-bg` | Scenic sunlit emerald-mint hills (`#D8EEE6` → `#A8D8BA` → `#5E9E72`) | Deep nocturnal teal-emerald valley (`#031214` → `#072A2C` → `#0D403C`) | Nền cố định `fixed inset-0 -z-10` |
| `--wt-nav-bg` | `rgba(10, 62, 56, 0.72)` | `rgba(6, 26, 28, 0.76)` | Thanh Pill Header / Footer kính mờ |
| `--wt-surface-bg` | `linear-gradient(145deg, rgba(16, 82, 68, 0.66), rgba(5, 55, 53, 0.76))` | `linear-gradient(145deg, rgba(7, 36, 38, 0.72), rgba(3, 21, 23, 0.84))` | Khối Bento nền cấu trúc |
| `--wt-card-bg` | `linear-gradient(145deg, rgba(251, 255, 253, 0.86), rgba(238, 249, 245, 0.82))` | `linear-gradient(145deg, rgba(10, 35, 37, 0.86), rgba(6, 24, 26, 0.84))` | Thẻ đề bài / thẻ nổi (độ mờ sâu giữ chữ sắc nét) |
| `--wt-text-primary` | `#043F41` | `#ECF8F6` | Chữ tiêu đề & nội dung đề bài |
| `--wt-text-muted` | `rgba(4, 63, 65, 0.64)` | `rgba(206, 235, 231, 0.68)` | Nhãn phụ & micro-label |
| `--wt-accent` | `#2DD4BF` | `#2DD4BF` | Điểm nhấn tiến độ, nút hành động |
| `--wt-specular-border` | `rgba(255, 255, 255, 0.56)` | `rgba(153, 246, 228, 0.24)` | Viền sáng phản chiếu `1px` |
| `--wt-specular-inner` | `inset 0 1px 0 rgba(255, 255, 255, 0.68)` | `inset 0 1px 0 rgba(153, 246, 228, 0.22)` | Ánh phản quang cạnh trên kính |

### B. Theme 2 — Classic Mint (Tối giản, tương phản cao)
Giữ nguyên bản sắc kiến trúc xanh cổ vịt `#043F41` trên nền mint `#E3EEEC` cùng bóng lá chéo tinh tế.

| Token | Light Mode | Dark Mode | Vai trò |
|---|---|---|---|
| `--wt-canvas-bg` | `#E3EEEC` (gradient `#E8F2F0 → #DAE8E6`) | `#071718` (gradient `#091E20 → #041112`) | Nền canvas |
| `--wt-nav-bg` | `#043F41` | `#0A2C2E` | Thanh Pill Header / Footer |
| `--wt-surface-bg` | `linear-gradient(135deg, #043F41, #064C4F, #033234)` | `linear-gradient(135deg, #0B2E30, #0E3B3E, #062022)` | Khối Bento nền cấu trúc |
| `--wt-card-bg` | `linear-gradient(135deg, #F5FAFA, #E9F3F1)` | `linear-gradient(135deg, #102B2D, #0C2325)` | Thẻ nổi & thẻ câu hỏi |
| `--wt-text-primary` | `#043F41` | `#EAF6F4` | Chữ chính trên thẻ |
| `--wt-text-muted` | `rgba(4, 63, 65, 0.62)` | `rgba(186, 224, 219, 0.68)` | Nhãn phụ |
| `--wt-specular-border` | `rgba(255, 255, 255, 0.30)` | `rgba(94, 234, 212, 0.22)` | Viền mảnh kỹ thuật `1px` |

---

## 3. Độ mờ kính & Chế độ Hiệu ứng nhẹ (Blur & Lite Mode)

| Lớp bề mặt | Liquid Glass (Chuẩn) | Lite Mode (`data-lite="true"`) |
|---|---|---|
| Pill Navigation | `backdrop-filter: blur(20px) saturate(1.35)` | `backdrop-filter: none`, nền đặc opacity `0.95` |
| Bento Surface | `backdrop-filter: blur(18px) saturate(1.3)` | `backdrop-filter: none`, nền đặc opacity `0.94` |
| Elevated Question Card | `backdrop-filter: blur(26px) saturate(1.45)` | `backdrop-filter: none`, nền đặc opacity `0.97` |
| Hạt sáng / Lá trôi | CSS `transform` + `opacity` (GPU only, `will-change: transform`) | Tắt hoàn toàn (`display: none`) |

---

## 4. Bo góc & Hình khối (Radii & Geometry)

- **Hero / Bento Container:** `30px` (`rounded-[30px]`) kết hợp góc khuyết lõm (`NotchedBox`, `notchRadius: 16px–20px`).
- **Elevated Card:** `26px–28px` (`rounded-[26px]`).
- **Answer Option / Input Row:** `16px–20px` (`rounded-2xl`), nút bấm dạng viên thuốc `9999px` (`rounded-full`).
- **Action Button trong góc khuyết:** `18px–20px` (`rounded-[18px]`).
- **Viền phản sáng:** `1px solid var(--wt-specular-border)` kèm `box-shadow: var(--wt-specular-inner)`.

---

## 5. Typography (Giữ nguyên nạp qua `<link>` Google Fonts)

- **Display / Số lớn / Mã phòng:** `"Oswald"`, uppercase, condensed bold.
- **UI & Đề bài:** `"Be Vietnam Pro"`, tối ưu dấu tiếng Việt.
- **Công thức Toán/Lý/Hóa:** `KaTeX` (`MathText`), chống tràn ngang bằng `overflow-x-auto` cục bộ cho block math.
- **Micro-label:** `10px`, uppercase, `tracking-[0.22em]–[0.26em]`, tối đa 1–3 từ.

---

## 6. Chuẩn Mobile & Safe Area

- **Viewport:** `viewport-fit=cover` trong `src/app/layout.tsx`.
- **Safe Area iPhone:** Áp dụng `env(safe-area-inset-top)`, `env(safe-area-inset-bottom)`, `env(safe-area-inset-left/right)` cho thanh dính trên đỉnh, thanh điều hướng cố định dưới đáy và Bottom Sheet.
- **Chống tràn ngang:** `overflow-x: clip / hidden` trên `html`, `body` và container gốc.
- **Màn hình làm bài Mobile (`ExamSession`):**
  - Thanh đồng hồ + tiến độ thu gọn `sticky top-0 z-30`.
  - Cỡ chữ câu hỏi tối thiểu `16px` (`text-base`), đáp án `15px` (`text-[15px]`).
  - Vùng chạm mọi phương án chọn & nút hành động cao tối thiểu `48px–52px` (`min-h-[52px]`).
  - Thanh điều hướng cố định mép dưới màn hình (`Câu trước` · `Gắn cờ` · `Bảng câu` · `Câu sau`) dễ bấm bằng ngón cái.
  - Bảng danh sách câu hỏi mở dạng **Bottom Sheet** trượt mượt từ dưới lên bằng Framer Motion.
