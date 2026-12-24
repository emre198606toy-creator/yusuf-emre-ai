# YUSUF EMRE AI — Sürüm 0.6

## Neler var?
- 3–6 yaş için örnek okul öncesi bölümler; varsayılan çocuk yaşı 4.
- Masallar, oyunlar, kitap keşfi, hayvanlar, araçlar, doğa, uzay, meslekler, renkler ve sayılar.
- Türkçe sesli okuma (cihaz/tarayıcı konuşma desteğine bağlı).
- Parola korumalı ebeveyn paneli ve ayrı ebeveyn AI sohbeti.
- Ebeveyn konu açma/kapatma ayarı; sunucu tarafında izin kontrolü.
- Günlük kullanım süresi sınırı, mola hatırlatması ve son 7 günlük kullanım özeti.
- API anahtarı tarayıcıya gönderilmez; yalnızca sunucu ortam değişkeninde tutulur.
- Giriş denemesi ve sohbet isteklerine basit hız sınırı; güvenlik başlıkları ve oturum yenileme.

## Kurulum
1. Node.js 18 veya üstünü kurun.
2. Bu klasörde terminal açın ve `npm install` çalıştırın.
3. `.env.example` dosyasını `.env` olarak kopyalayın.
4. `.env` içine API anahtarı, model adı, ebeveyn parolası ve uzun rastgele oturum sırrı girin.
5. `npm start` komutunu çalıştırın.
6. Tarayıcıdan `http://localhost:3000` adresini açın.

Önemli: `.env` dosyasını kimseyle paylaşmayın. Gerçek bir sunucuda HTTPS zorunludur. Varsayılan model `gpt-4.1-mini` olarak ayarlanmıştır; API hesabınızda erişilebilir değilse hesabınızın desteklediği bir model adıyla değiştirin.

## Kullanım ayarları
Ebeveyn panelinde konular, günlük sınır ve mola aralığı düzenlenebilir. Kullanım raporu son 7 günü gösterir. İlk değerler `.env.example` içinden gelir.

## Güvenlik ve sınırlar
- Çocuk ekranında internet tarayıcısı veya serbest web araması yoktur. `APPROVED_DOMAINS` benzeri bir alan adı listesi bu sürümde etkin bir web erişimi sağlamaz; bu nedenle çocuk dış internete gönderilmez.
- Çocuk AI talimatları ve basit kelime engeli tek başına tam güvenlik filtresi değildir. Dört yaşındaki çocuk gerçek kullanımda bir yetişkin gözetiminde olmalıdır.
- Kullanım ölçümü tarayıcı açık ve görünür durumdayken yaklaşık süre sayar; cihaz uykuya geçişi, ağ kesintisi ve sekme kapatma nedeniyle rapor tam kesin olmayabilir.
- Mola uyarısı tarayıcı açıkken çalışır. Çocuk uygulaması kapalıyken bildirim göndermez.
- Bu paket üretim için bağımsız güvenlik denetiminden geçmemiştir. Canlıya almadan önce HTTPS, kalıcı ve merkezi rate-limit, CSRF koruması, güvenli parola değiştirme/sıfırlama, veri saklama politikası, yedekleme ve uzman incelemesi gerekir.
- MEB onayı veya psikolog/öğretmen incelemesi iddia edilmez; içerikler örnek prototip içeriğidir.
- Bu paket APK değildir ve otomatik olarak internete yayınlanmış değildir.


## Telefona ana ekrana ekleme (PWA)
- Uygulama bir HTTPS adresinde yayınlandıktan sonra Android Chrome'da adresi açın.
- Chrome menüsünden "Ana ekrana ekle" veya "Uygulamayı yükle" seçeneğini kullanın.
- `content://` üzerinden HTML dosyasını açmak PWA kurulum yöntemi değildir; bu paket bir web sunucusundan servis edilmelidir.
- PWA önbelleği yalnızca arayüz dosyalarını saklar. API, ebeveyn girişi ve yapay zekâ için sunucu ve internet bağlantısı gerekir.
- Bu PWA paketi APK değildir. APK üretimi için ayrıca Android projesi ve imzalama/test süreci gerekir.


## Yayına alma (yetişkin hesap sahibiyle birlikte)
Bu proje kaynak kodudur; ZIP dosyasını Chrome'da açmak web sunucusu başlatmaz. Yayına alma adımlarını bir ebeveyn/yetişkin hesap sahibi gerçekleştirmelidir.

1. ZIP'i çıkarın ve içindeki proje dosyalarını bir GitHub deposuna yükleyin.
2. Render hesabında **New → Blueprint** seçip bu depoyu bağlayın. `render.yaml` servis ayarlarını tanımlar.
3. Render'ın Environment bölümünde `OPENAI_API_KEY` alanına API anahtarını, `PARENT_PASSWORD` alanına güçlü ebeveyn parolasını girin. `SESSION_SECRET` otomatik oluşturulur; değerleri çocukla veya herkese açık depoyla paylaşmayın.
4. Dağıtım tamamlanınca Render'ın verdiği HTTPS adresini açın. `/health` sayfası `{"ok":true}` döndürmelidir.
5. Ana sayfayı açın; konu kartları gelmiyorsa `/api/config` yanıtını ve Render loglarını yetişkin kontrol etsin.

### Ücretsiz servis ve veri kalıcılığı uyarısı
Ücretsiz web servisleri boşta kaldığında uyuyabilir ve yeniden başlatılabilir. Bu prototip oturumları, ayarları ve kullanım raporunu yerel SQLite/JSON dosyalarında tutar; kalıcı disk veya harici veritabanı yapılandırılmadıkça yeniden dağıtım/yeniden başlatmada bu veriler kaybolabilir. Bu nedenle üretim kullanımı için kalıcı veritabanı ve yedekleme yapılandırılmalıdır.

### Güvenlik
- API anahtarı yalnızca sunucu ortam değişkeninde tutulur; tarayıcı koduna yazılmaz.
- `render.yaml` sırları depoya koymaz; `sync: false` ile panelden girilmesini ister.
- Bu prototip bağımsız güvenlik denetiminden geçmemiştir. Dört yaşındaki çocuk kullanırken yetişkin gözetimi gerekir.
- Çocuk sohbeti için yaşa uygun talimatlar ve basit filtreler tam güvenlik garantisi değildir. Gerçek kullanımdan önce uzman incelemesi ve kapsamlı güvenlik testleri yapılmalıdır.
