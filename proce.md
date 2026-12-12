# Güneş'in BİLSEM Denemesi — Uygulama Spesifikasyonu

## 1. Proje Özeti
İlkokul düzeyindeki bir çocuk (Güneş) için **tablet odaklı**, dikkat dağıtmayan, PWA (Ana Ekrana Eklenebilir) uyumlu bir BİLSEM deneme web uygulaması. İçerik (soru setleri) kod değişikliği gerekmeden kolayca güncellenebilmelidir.

## 2. Teknik Mimari
- **Yığın:** Saf HTML/CSS/JS veya Vite + React + Tailwind CSS (Backend yok, tamamen statik).
- **PWA Desteği:** `manifest.json` ve temel bir service worker eklenerek tablette tam ekran uygulama gibi açılabilmeli.
- **Veri Yönetimi:** Sorular `data/sets/` altında ayrı JSON dosyaları (örn. `set-01.json`, `set-02.json`) ve bunları listeleyen bir `data/index.json` üzerinden yüklenmeli. Yeni set eklemek sadece yeni bir JSON dosyası atıp `index.json`'a eklemek kadar kolay olmalı.

## 3. Ekranlar ve İşleyiş

### A. Karşılama ve Set Seçim Ekranı
- Güneş'e özel sıcak bir karşılama başlığı.
- Mevcut deneme setlerinin listesi (Set adı, soru sayısı, soru başı süre).
- Büyük, dokunması kolay **"Denemeye Başla"** butonu.

### B. Sınav Ekranı
- **Süre:** Her soru için varsayılan **60 saniye** (JSON'dan set bazlı değiştirilebilir).
- **Görsel Sayaç:** Kalan süreye göre renk değiştiren ilerleme çubuğu ve sayaç (Yeşil: 60–31 sn, Sarı: 30–11 sn, Kırmızı: 10–0 sn).
- **Otomatik Geçiş:** Süre dolduğunda soru "Boş" işaretlenip otomatik olarak sonraki soruya geçmeli.
- **Ebeveyn Kontrolü:** Üst köşede sayacı donduran **Duraklat / Devam Et** butonu.
- **Yanlış Tıklama Koruması:** Şık seçildiğinde hemen geçmemeli; şık vurgulanmalı ve **"Sonraki Soru"** butonuna basılarak onaylanmalı.
- **Soru İçeriği:** Metin tabanlı soruların yanı sıra isteğe bağlı `image` (PNG/SVG yolu veya inline SVG) alanını desteklemeli.

### C. Sonuç ve Çözüm Ekranı
- Deneme bitiminde kısa bir konfeti animasyonu.
- Özet kartları: **Doğru**, **Yanlış**, **Boş** ve **Başarı Yüzdesi**.
- **Çözüm İnceleme:** **"Tüm Sorular"** ve **"Sadece Yanlış ve Boşlar"** filtresi. Her soruda çocuğun cevabı, doğru cevap ve 1-2 cümlelik kısa açıklama gösterilmeli.
- **"Ana Sayfaya Dön"** ve **"Tekrar Çöz"** butonları.

## 4. Soru Seti JSON Şeması
```json
{
  "id": "set-01",
  "title": "Deneme 1 - Karma Mantık",
  "timePerQuestion": 60,
  "questions": [
    {
      "id": 1,
      "category": "Sayı Örüntüsü",
      "question": "4 - 8 - 12 - 16 - ? Soru işareti yerine hangi sayı gelmelidir?",
      "image": null,
      "options": ["18", "20", "22", "24"],
      "answerIndex": 1,
      "explanation": "Sayılar her adımda 4 artıyor: 16 + 4 = 20."
    }
  ]
}