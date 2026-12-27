# ⚽ PitchMind FM — Web Football Tactics & Season Manager (2026/27)

> **Live Demo:** https://pitchmind.vinhnp070124.workers.dev  
> **Backend API Health:** https://pitchmind-fm-api.onrender.com/api/health

**PitchMind FM** là web game quản lý bóng đá và mô phỏng chiến thuật 4 lớp lấy cảm hứng từ *Football Manager*, hỗ trợ **chơi & lưu tiến trình theo tài khoản trên đám mây (5 ô sự nghiệp/tài khoản)**, mô phỏng song song **11 giải VĐQG (214 CLB, 5.543 cầu thủ cập nhật 27/12/2026)** cùng thể thức **UEFA Champions League & Europa League Thụy Sĩ 36 đội**.

---

## Tính năng nổi bật

- **Chiến thuật 4 lớp & Đội hình 2 bản thể (In Possession / Out of Possession):**
  - Tự do kéo thả vị trí cầu thủ trên sa bàn 18 vùng riêng cho lúc **Có bóng (IP)** và **Không bóng (OOP)**.
  - 45+ vai trò hiện đại (*Inverted Wing-Back, Inverted Full-Back, Libero, Half-Back, Segundo Volante, Mezzala, Shadow Striker, Raumdeuter, False 9...*).
  - Bộ kiểm định không gian thời gian thực (*Spatial Audit*: Rest Defence 3-2/2-3, cân bằng 5 hành lang, Zone 14) + thiết lập **Tình huống Cố định (Set Pieces)** chi tiết.
- **Sân đấu 2D Broadcast & Bình luận trực tiếp (mặc định 2 phút / 90 phút trận):**
  - Quỹ đạo bóng đa chạm 3–4 đường chuyền có nhịp khống chế bước một (*First Touch*), đánh số thứ tự đường chuyền, độ cao bóng bổng (`ballZ`), vòng tròn thể lực, **Cover Shadow Cone**.
  - **Biểu đồ Thế trận (Momentum Wave 0–90')**, **Bản đồ cú sút (xG Shot Map)**, thay người 1-click, **Touchline Shouts**, **Team Talks**, AI tự điều chỉnh chiến thuật cuối trận và **Âm thanh sân vận động tổng hợp bằng Web Audio API**.
- **Thế giới bóng đá sống song song 11 giải đấu:**
  - 9 giải châu Âu (Premier League, La Liga, Serie A, Bundesliga, Ligue 1, Liga Portugal, Eredivisie, Belgian Pro League, Trendyol Süper Lig) + **ROSHN Saudi League** + **MLS**.
  - **Cúp C1 & C2 thể thức Thụy Sĩ 36 đội** (8 lượt phân hạng → Play-off → Vòng 1/8 → Tứ kết → Bán kết → Chung kết), Cúp Quốc gia, **Quả Bóng Vàng / Chiếc Giày Vàng / Cậu Bé Vàng**, **Đại chiến Derby & Họp báo trước trận**.
- **Chuyển nhượng, Scout ẩn chỉ số (Fog of War) & Phát triển cầu thủ trẻ:**
  - Đàm phán 2 bước, điều khoản phá vỡ hợp đồng, AI chủ động gửi lời hỏi mua, mượn / cho mượn cầu thủ trẻ (1.6x XP), 6 giáo án kỹ năng hàng tuần, 20 Player Traits (Công/Thủ/Thủ môn), FFP phạt trừ điểm & cấm chuyển nhượng.
- **Tài khoản & Lưu Cloud 5 ô sự nghiệp (Full-Stack Secure Architecture):**
  - Chế độ kép (Dual-Mode): Tự động đồng bộ lên **Render Node.js API + Supabase PostgreSQL** (lưu vĩnh viễn qua nhiều thiết bị) và dự phòng **Kho tài khoản mã hóa cục bộ PBKDF2 + IndexedDB** khi chạy độc lập.

---

## Kiến trúc & Bảo mật

| Tầng | Công nghệ & Cơ chế bảo vệ |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Tailwind CSS v4, Zustand, Vite 6 (vendor chunk splitting, tắt sourcemap production, React Error Boundary, LCP preload, CLS dimensions) |
| **Hosting Frontend** | Cloudflare Workers Static Assets + HTTP Security Headers (`CSP`, `HSTS`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `COOP`, `CORP`, `Permissions-Policy`) |
| **Backend API** | Node.js thuần không thư viện ngoài (`server/index.mjs` trên Render): băm mật khẩu `PBKDF2-SHA512` (120.000 vòng) + `timingSafeEqual`, phiên `HMAC-SHA256` đựng trong cookie `HttpOnly; SameSite=None; Secure; Partitioned`, xác thực `X-CSRF-Token`, Fetch Metadata Isolation (`Sec-Fetch-Site`), Sliding-Window Rate Limiter (`429`), chống Path Traversal & Anti-Cheat Leaderboard |
| **Database** | Supabase PostgreSQL (`server/supabase_schema.sql`) bật **Row Level Security (RLS)** khóa 100% truy cập công khai |
| **Save Integrity** | Kiểm tra toàn vẹn **SHA-256 (Web Crypto API)**, lọc chống Prototype Pollution (`__proto__`/`constructor`) & lọc URL chống XSS |

---

## Chạy cục bộ & Kiểm thử

```bash
# Cài đặt thư viện frontend
npm install

# Chạy bộ 11 Unit & Security Integration Tests (Engine + Crypto + Live HTTP API + Supabase Adapter)
npm test

# Chạy máy chủ Backend API cục bộ (cổng 8787)
npm run server

# Chạy giao diện Dev (cổng 5173, tự proxy /api -> 8787)
npm run dev

# Build bản Production
npm run build
```
