# Auto Studio — Giọng AI Adam, Tạo QR PayOS & Chỉnh Ảnh TikTok

Tool chạy **100% offline/local trên laptop**, hoàn toàn **miễn phí, không giới hạn số lượng**, tự tận dụng GPU NVIDIA của máy người dùng.

---

## 1. Yêu cầu trên laptop mới

- **Hệ điều hành:** Windows 10 / 11 (64-bit)
- **Dung lượng ổ cứng trống:** khoảng **6–8 GB** (cho PyTorch + model AI giọng tiếng Việt)
- **Card đồ họa (GPU):**
  - Có card **NVIDIA (GTX / RTX)** → tạo giọng Adam cực nhanh (**2–3 giây/đoạn**).
  - Không có card rời (chạy CPU) → vẫn cài và chạy bình thường, chỉ chậm hơn (~15–30 giây/đoạn).

### Những thứ cần tải trước trên laptop mới
1. **Python 3.11 (64-bit):** Tải tại https://www.python.org/downloads/release/python-3119/
   > **Quan trọng:** Khi cài Python, nhớ tích chọn ô **`Add python.exe to PATH`** ở màn hình đầu tiên.
   > *(Nếu quên cài trước, file `CAI_DAT.bat` cũng sẽ tự thử cài Python 3.11 giúp bạn qua `winget`).*
2. **Git for Windows** *(tùy chọn)*: Tải tại https://git-scm.com/download/win nếu muốn tải code bằng lệnh `git clone`.
   > Nếu không muốn cài Git, chỉ cần lên GitHub bấm **Code → Download ZIP** rồi giải nén.

> **KHÔNG cần tải thủ công:** FFmpeg, CUDA Toolkit, PyTorch hay Model AI — tất cả sẽ được `CAI_DAT.bat` tự động tải và cấu hình.

---

## 2. Cách cài đặt (chỉ làm 1 lần duy nhất)

1. Tải dự án về máy (bằng `git clone <link-repo>` hoặc giải nén file ZIP vào một thư mục ngắn gọn, ví dụ `D:\AUTO`).
2. Bấm đúp file **`CAI_DAT.bat`** và chờ khoảng **3–5 phút** (tùy tốc độ mạng). Script sẽ tự làm toàn bộ:
   - Tạo môi trường ảo `venv/`
   - Tự kiểm tra laptop có card NVIDIA hay không để cài **PyTorch CUDA 12.4** (hoặc **PyTorch CPU**)
   - Cài các thư viện cần thiết trong `requirements.txt` (`f5-tts`, `gTTS`, `qrcode`, `imageio-ffmpeg`, `soundfile`, `requests`...)
   - Tự tải model giọng tiếng Việt **F5-TTS Vietnamese** (~1.35 GB) về `models/f5_vi/`
3. Khi thấy thông báo **`CAI DAT THANH CONG!`** là xong.

---

## 3. Cách sử dụng hằng ngày

- Bấm đúp **`MO_TOOL.bat`** → trình duyệt tự mở tại **`http://127.0.0.1:8765`**.

### Các tính năng chính
- **Giọng AI (Mặc định):**
  - Hỗ trợ **Giọng Adam** (chạy local trên máy) và **Chị Google** (`gTTS`).
  - Hỗ trợ thẻ cảm xúc tiếng Việt (`Hét lớn`, `Hào hứng`, `Kể chuyện`, `Tò mò`, `Ngạc nhiên`, `Vui vẻ`, `Khích lệ`, `Thân thiện`, `Tự tin`).
  - **Tách Frame tự động** theo dòng trống, chèn thêm frame vào giữa, chỉnh sửa ghi đè frame cũ (có nhãn `Đã sửa`), lịch sử cây đa cấp (`Ngày → Video → Frame`), tải lẻ MP3 / tải ZIP / lưu vào `fileSave/`.
- **Tạo QR (PayOS & Tài khoản VA):**
  - Sinh mã VietQR + số tài khoản ảo (VA) tự động, kiểm tra trạng thái thanh toán.
  - Trên laptop mới: mở tab **Tạo QR → Cấu hình PayOS Key** và dán `Client ID`, `API Key`, `Checksum Key` 1 lần *(key chỉ lưu trên máy bạn, không nằm trên Git)*.
- **Ảnh:**
  - Chỉnh trực tiếp ảnh gốc (sáng, tương phản, màu, xoay, zoom, xem trước toàn màn hình), che mờ bill chuyển khoản, kiểm tra & sửa từ vi phạm chính sách TikTok.
