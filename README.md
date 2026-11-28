# ZonelyCore GTA VI Preview

Zonely’nin GTA VI entegrasyonu için yerel geliştirme önizlemesi. Durum sorgusu ve duyuru akışı bellek içi simülatörde çalışır. Duyurular oyun içinde görünmez. Rockstar veya Cfx GTA VI sunucu arayüzü doğrulandığında gerçek adaptör ayrı olarak eklenecek.

## Yerelde çalıştırma

Node.js 22 veya üzeri gerekir. Haricî paket kurulumu gerekmez. Her iki komut penceresine de yalnız bu test için üretilmiş aynı `ZONELY_PREVIEW_TOKEN` değerini tanımlayın. Örneğin `node -e "console.log(require('node:crypto').randomBytes(24).toString('base64url'))"` ile oluşturabilirsiniz.

İlk pencerede `npm start` çalıştırın. İkinci pencerede şu komutlarla isteğin sonucunu görün.

```text
npm run send -- status
npm run send -- announce "Vice City demo duyurusu"
npm run send -- status
npm test
```

Bağlantı varsayılan olarak `127.0.0.1:27841` üzerinden kurulur. Başka bir yerel port gerekiyorsa iki pencerede de `ZONELY_PREVIEW_PORT` değerini ayarlayın. Sunucu yeniden başladığında örnek durum temizlenir.

## İstek biçimi

`POST /v1/actions` adresine `Authorization: Bearer <token>` ve `Content-Type: application/json` başlıklarıyla JSON gönderilir. `status` için `payload: {}`, `announce` için `payload: { "message": "…" }` kullanılır. Her istekte 8–64 karakterlik `requestId` alanı gerekir.

Bir duyuruyu tekrar gönderirken 10 dakika içinde aynı kimliği ve mesajı kullanırsanız önceki yanıtı alırsınız. Aynı kimlikle farklı bir duyuru `409` döndürür. CLI üzerinden aynı kimliği göndermek için `ZONELY_PREVIEW_REQUEST_ID` değerini ayarlayın.

## Status

Local development preview for the Zonely GTA VI integration. Includes a loopback HTTP bridge and an in-memory simulator for `status` and `announce`. Actual GTA VI server bindings and in-game delivery are pending a documented server API.
