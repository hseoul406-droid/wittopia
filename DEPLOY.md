# QUZIA — Hướng dẫn cấu hình Supabase & Deploy Vercel

## 1. Tạo dự án Supabase & chạy SQL bảo mật
1. Tạo project mới tại [supabase.com](https://supabase.com).
2. Vào **SQL Editor -> New Query**, dán toàn bộ nội dung file `supabase/schema.sql` và bấm **Run**.
   - File này tạo 5 bảng (`profiles`, `exams`, `questions`, `question_answers`, `submissions`), khóa chặt đáp án ở `question_answers` (RLS chặn hoàn toàn học sinh), gắn trigger chống sửa điểm từ F12 và bật **Realtime** cho `submissions` & `exams`.

## 2. Bật Auth cho Giáo viên & Học sinh
1. Vào **Authentication -> Providers**:
   - **Email**: Bật (dùng cho Giáo viên đăng nhập).
   - **Google** *(tùy chọn)*: Bật và điền Client ID / Secret nếu muốn đăng nhập 1 chạm.
2. Vào **Authentication -> Settings** (hoặc **Sign In / Providers -> User Signups**):
   - Bật **Allow anonymous sign-ins** (để học sinh vào thi nhanh không cần tạo tài khoản, vẫn có UID riêng chống spam & giới hạn lượt nộp).
3. Tạo tài khoản Giáo viên trong **Authentication -> Users -> Add user**, sau đó cấp quyền bằng 1 trong 2 cách:
   - **Cách A (nhanh nhất):** Khai báo email trong biến `TEACHER_EMAILS` ở `.env.local` / Vercel.
   - **Cách B (tầng Database):** Chạy lệnh SQL:
     ```sql
     update public.profiles set role = 'teacher' where email = 'teacher@quzia.edu.vn';
     ```

## 3. Dán key vào `.env.local` (Chạy local)
Copy `.env.local.example` thành `.env.local` và điền key từ **Supabase -> Project Settings -> API**:
```bash
cp .env.local.example .env.local
```
- `NEXT_PUBLIC_SUPABASE_URL` -> Project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` -> `anon` `public` key
- `SUPABASE_SERVICE_ROLE_KEY` -> `service_role` `secret` key *(chỉ dùng phía server `/api/submit-exam` & `/api/teacher/*`)*
- `GEMINI_API_KEY` -> API Key từ [aistudio.google.com](https://aistudio.google.com) *(chỉ dùng phía server `/api/parse-exam` — không có `NEXT_PUBLIC_`)*
- `GEMINI_MODEL` -> tùy chọn, mặc định `gemini-helium`
- `TEACHER_EMAILS` -> danh sách email giáo viên, cách nhau bằng dấu phẩy
- `QUZIA_AUTH_SECRET` -> chuỗi bí mật ngẫu nhiên bất kỳ

Chạy kiểm thử local:
```bash
npm install
npm run dev
```

## 4. Deploy lên Vercel
1. Push thư mục `quzia` lên GitHub / GitLab.
2. Vào [vercel.com](https://vercel.com) -> **Add New Project** -> chọn repo `quzia`.
3. Trong mục **Environment Variables**, thêm đầy đủ 5 biến từ `.env.local`.
4. Bấm **Deploy**.
5. Sau khi có domain (VD `https://quzia.vercel.app`), vào **Supabase -> Authentication -> URL Configuration**:
   - **Site URL**: `https://quzia.vercel.app`
   - **Redirect URLs**: thêm `https://quzia.vercel.app/auth/callback` (cho Google Auth).

---

### Ghi chú luồng truy cập
- **Trang chủ (`/`)**: Dành riêng cho Học sinh. Icon chiếc khiên nhỏ ở góc phải header dẫn tới `/teacher/login`.
- **Quản trị (`/teacher` hoặc `/admin`)**: Tự động chuyển hướng về `/` nếu học sinh hoặc người chưa đăng nhập quyền Giáo viên truy cập thẳng.
- **Chế độ Preview trước khi dán key Supabase**: Khi chưa có `.env.local`, hệ thống chạy chế độ `DEMO AUTH` (tài khoản mẫu `teacher@quzia.edu.vn` / `quzia2026`), vẫn kiểm tra phân quyền route và chấm điểm hoàn toàn phía server `/api/submit-exam`.
