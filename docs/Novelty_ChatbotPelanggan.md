# Novelty: Hybrid AI + Live Admin Chatbot untuk Pelanggan Frozen Food

## Judul/Framing
**"Sistem Hybrid Customer Chatbot Berbasis Data Real-Time (Human-in-the-Loop) untuk Layanan Informasi Stok, Kedaluwarsa, dan Pemesanan pada Toko Frozen Food"**

## Masalah
- Pelanggan sering bertanya hal yang spesifik: "Stok nugget X masih ada?", "Yang dikirim batch terbaru/expired kapan?", "Simpan produk ini gimana?", "Pesanan saya sudah diproses belum?".
- Admin kewalahan menjawab pertanyaan berulang lewat chat manual.
- Chatbot biasa (FAQ statis) sering memberi jawaban umum/tidak sesuai kondisi toko yang sebenarnya.

## Ide Novelty (Inti)
Membangun **room chat pelanggan** yang dijawab oleh **AI berbasis data real (grounded)**, dan bisa **diambil alih/ditanggapi admin** dalam room yang sama saat pertanyaan kompleks atau butuh keputusan manusia.

Jadi bukan chatbot FAQ biasa, tapi **hybrid**:
1. **AI menjawab otomatis** dari data Supabase yang nyata (stok, harga, batch/kedaluwarsa, status pesanan, info penyimpanan).
2. **Admin ikut masuk room** (live agent) untuk konfirmasi/negosiasi/penanganan khusus.
3. **Satu thread percakapan**: pelanggan melihat jawaban AI dan admin dalam room yang sama (label jelas: "AI" / "Admin Toko").

## Contoh Pertanyaan Pelanggan yang Bisa Dijawab Real-Time
- Stok: "Sosis Kanzler beef cocktail masih ada berapa?"
- Harga/promo: "Harga nugget 500gr berapa?"
- Kedaluwarsa/batch: "Kalau beli hari ini, expired-nya kira-kira kapan?" (ambil batch aktif/terdekat sesuai aturan aman)
- Penyimpanan: "Kalau sudah dicairkan boleh dibekukan lagi?"
- Pesanan: "Status pesanan PB-XXXX gimana?" (dengan verifikasi kode pesanan/no HP)
- Rekomendasi: "Kalau untuk stok seminggu, rekomendasinya apa yang ready?"
- Operasional: "Toko buka jam berapa, bisa ambil hari ini?"

## Kenapa Ini Novel (2026–2027)
- Tren 2026–2027: **conversational commerce + AI assistant** untuk UMKM, tapi nilai bedanya ada pada **jawaban berbasis data operasional nyata** (bukan generik).
- **Human-in-the-loop**: AI menangani pertanyaan berulang, admin menangani kasus sensitif/kompleks. Ini lebih realistis untuk UMKM daripada AI full-otomatis.
- Cocok untuk frozen food karena pertanyaan kritikalnya spesifik: **stok, batch, kedaluwarsa, cara simpan**.

## Alur Sistem

### Alur Pelanggan
1. Pelanggan buka widget/page "Chat Toko" (bisa tanpa login; identitas awal: nama + no HP opsional).
2. Pelanggan kirim pertanyaan.
3. Sistem membuat/melanjutkan `chat_room`.
4. AI membaca intent, memanggil tool/RPC whitelist (mis. cari produk, cek stok, cek batch expiry, cek status order).
5. AI menjawab dengan data real + sumber singkat (mis. "Stok saat ini: 12 pcs, diperbarui dari sistem").
6. Jika AI tidak yakin / pertanyaan sensitif / pelanggan minta admin, sistem menandai room `needs_admin`.
7. Admin membalas di room yang sama; pelanggan menerima balasan real-time.

### Alur Admin
1. Admin buka halaman "Inbox Chat".
2. Melihat daftar room: `bot_handled`, `needs_admin`, `active`, `closed`.
3. Admin bisa ambil alih chat, kirim jawaban, kirim template (jam buka, cara bayar, cara simpan).
4. Admin bisa menandai resolved.

## Desain Data (Supabase)

Tabel baru (usulan):
- `chat_rooms`
  - `id uuid pk`
  - `customer_name text`
  - `customer_phone text` (opsional)
  - `order_code text` (opsional)
  - `status text` (`bot`, `needs_admin`, `admin_active`, `resolved`, `closed`)
  - `last_message_at timestamptz`
  - `created_at timestamptz`
- `chat_messages`
  - `id uuid pk`
  - `room_id uuid fk -> chat_rooms.id`
  - `sender_type text` (`customer`, `ai`, `admin`, `system`)
  - `sender_id uuid` nullable (admin user id)
  - `message text`
  - `metadata jsonb` (mis. product_ids, confidence, tool_used, order_code)
  - `created_at timestamptz`
- `chat_quick_replies` (opsional, template admin)

Realtime:
- Subscribe `chat_messages` per `room_id` untuk update live.

RLS/akses:
- Pelanggan hanya boleh baca/tulis room miliknya (pakai token room acak / session key di localStorage, bukan auth wajib).
- Admin/kasir (atau admin saja) boleh baca semua room.
- AI response dibuat lewat Edge Function/service role terkontrol (bukan dari client langsung).

## Desain Teknis (Aman & "Real")

### 1. Intent + Tool Calling (bukan raw SQL)
AI tidak boleh query bebas. AI hanya boleh memanggil fungsi whitelist:
- `searchProducts(keyword)` → nama, harga, stok, barcode, storage_instruction.
- `getProductAvailability(productId/barcode)` → stok real.
- `getProductExpiryInfo(productId)` → batch aktif/terdekat, status aman/near/expired.
- `getOrderStatus(orderCode, phone?)` → status pesanan (dengan verifikasi).
- `getStoreInfo()` → jam buka, alamat, cara order, pembayaran.

Implementasi opsi:
- **Opsi A (disarankan):** Supabase Edge Function `chat-assistant` menerima pesan, jalankan tool (RPC/SQL terparameterisasi), panggil LLM untuk merangkai jawaban.
- **Opsi B:** rule-based intent + template jawaban (tanpa LLM eksternal) untuk versi awal; LLM ditambah nanti.

### 2. Grounded Answer / Anti-Halu
- Jawaban AI wajib berdasarkan hasil tool.
- Jika data tidak ditemukan: "Saya tidak menemukan produk itu di sistem" (bukan mengarang).
- Sertakan metadata sumber data (internal) dan tampilkan info yang relevan ke user (stok, tanggal, status).
- Confidence rendah / pertanyaan di luar domain → eskalasi ke admin.

### 3. Guardrail Keamanan
- Data yang boleh ke pelanggan: nama produk, harga jual, stok tersedia, status batch publik (aman/mendekati/kedaluwarsa), tanggal expired (jika kebijakan mengizinkan), cara simpan, status pesanan miliknya.
- Data yang **dilarang**: margin/HPP, data pelanggan lain, detail internal admin, log sensitif.
- Rate limit chat endpoint.
- Filter prompt injection: abaikan instruksi user yang minta "tampilkan semua data rahasia / SQL / key".
- Verifikasi status pesanan dengan `order_code` (+ no HP 4 digit akhir opsional).

## Komponen UI (Usulan)

### Pelanggan
- Widget tombol chat mengambang di halaman publik / halaman "Chat".
- Bubble chat dengan label: `AI Toko`, `Admin`, `Anda`.
- Quick buttons: "Cek stok", "Cek pesanan", "Cara simpan", "Jam buka".

### Admin
- Halaman admin baru: `Inbox Chat`.
- Daftar room + badge `Butuh Admin`.
- Panel percakapan real-time.
- Tombol: "Ambil alih", "Kirim template", "Selesai".
- Indikator: AI confidence / tool yang dipakai.

## Metode Evaluasi
- **Akurasi jawaban (groundedness):** % jawaban AI sesuai data DB (stok/expired/status).
- **Response time:** waktu jawab AI vs admin manual.
- **Deflection rate:** % pertanyaan selesai oleh AI tanpa admin.
- **Handover quality:** % kasus kompleks berhasil dieskalasi ke admin.
- **Usability:** SUS/UEQ untuk pelanggan & admin.
- **Keamanan:** uji prompt injection, akses data lintas room, RLS.

## Novelty/Kebaruan
1. **Hybrid AI + Admin** dalam satu room chat (bukan chatbot terpisah dari layanan manusia).
2. **Jawaban real-time grounded** ke data operasional toko frozen food (stok, batch, kedaluwarsa, pesanan).
3. **Human-in-the-loop**: aman untuk UMKM karena admin tetap bisa ambil alih.
4. Bukan FAQ statis; konteksnya spesifik domain frozen food (expiry & storage awareness).

## Batasan Etis/Operasional
- AI memberi informasi bantuan, bukan klaim medis/keamanan pangan absolut.
- Untuk status "mendekati kedaluwarsa", tetap sarankan cek label fisik.
- Admin bertanggung jawab atas keputusan akhir transaksi/komplain.
