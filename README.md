# İzin Yönetim Uygulaması

Rol tabanlı yetkilendirmeye (Owner, Manager, Employee) sahip tam yığın (full-stack) izin talep ve onay yönetim sistemi.

## Teknoloji Yığını

- **Backend:** ASP.NET Core 10 Web API, Entity Framework Core, ASP.NET Core Identity, JWT Bearer Authentication, SignalR (canlı bildirimler), RabbitMQ (kalıcı e-posta kuyruğu), Redis (önbellekleme), Npgsql (PostgreSQL), MailKit (SMTP), Bogus (seed veri), Health Checks & Rate Limiting
- **Frontend:** React 19, TypeScript, Vite 8, Nginx (production static sunum + `/api` & `/hubs` reverse proxy)
- **Veritabanı, Cache & Mesaj Kuyruğu:** PostgreSQL 16 + Redis 7 + RabbitMQ 3.13 (Management UI)
- **Altyapı & CI:** Docker, Docker Compose, GitHub Actions

## Proje Yapısı

```text
izin-yonetim-uygulamasi/
├── .github/
│   └── workflows/
│       └── ci.yml                  # Backend, Frontend ve Docker build doğrulama hattı
├── backend/
│   ├── Dockerfile                  # .NET 10 multi-stage Docker imajı
│   ├── .dockerignore
│   └── IzinYonetim.Api/            # ASP.NET Core 10 Web API projesi
├── frontend/
│   ├── Dockerfile                  # Node 24 build + Nginx static sunum imajı
│   ├── nginx.conf                  # SPA yönlendirme ve /api reverse proxy
│   ├── .dockerignore
│   └── src/                        # React + TypeScript kaynak kodları
├── docker-compose.yml              # PostgreSQL (healthcheck), Backend, Frontend
├── .env.example                    # Örnek ortam değişkenleri şablonu
└── README.md
```

---

## Kurulum ve Çalıştırma

### 1. Docker Compose ile Çalıştırma (Önerilen)

**Gereksinimler:** Docker Engine & Docker Compose v2

1. Ortam değişkeni dosyasını oluşturun (`.env` yoksa şablondan kopyalayın):
   ```bash
   cp .env.example .env
   ```
   > PowerShell için: `Copy-Item .env.example .env`

2. Tüm servisleri derleyip başlatın:
   ```bash
   docker compose up --build -d
   ```

3. Servis adresleri:
   - **Frontend:** http://localhost:3000
   - **Canlı Çift Oturum SignalR Demosu (HTML / TCP):** http://localhost:3000/socket-demo.html
   - **Backend API:** http://localhost:5251
   - **Health Check (PostgreSQL + RabbitMQ + Redis + Bellek):** http://localhost:5251/health
   - **RabbitMQ Management Paneli:** http://localhost:15672 (`izinuser` / `izinpass123`)
   - **Redis:** `localhost:6379`
   - **PostgreSQL:** `localhost:5432`

   > Backend ayağa kalktığında EF Core migration'larını otomatik uygular ve veritabanı boşsa örnek kullanıcılar ile 20 adet izin talebini (`DbSeeder`) otomatik olarak ekler.

4. Servisleri durdurmak için:
   ```bash
   docker compose down
   ```
   Veritabanı verilerini de temizlemek için:
   ```bash
   docker compose down -v
   ```

---

### 2. Yerel (Local) Geliştirme Ortamında Çalıştırma

**Gereksinimler:** .NET 10 SDK, Node.js 24+, PostgreSQL 16+

1. **PostgreSQL** servisinin çalıştığından ve `backend/IzinYonetim.Api/appsettings.json` içindeki bağlantı bilgisinin (`DefaultConnection`) uyumlu olduğundan emin olun.
   > Sadece veritabanını Docker üzerinden başlatmak isterseniz: `docker compose up -d postgres`

2. **Backend'i başlatın:**
   ```bash
   cd backend/IzinYonetim.Api
   dotnet restore
   dotnet run
   ```
   API varsayılan olarak `http://localhost:5251` adresinde çalışır.

3. **Frontend'i başlatın:**
   ```bash
   cd frontend
   npm ci
   npm run dev
   ```
   Vite geliştirme sunucusu varsayılan olarak `http://localhost:5173` adresinde çalışır.

---

## Ortam Değişkenleri (`.env`)

`.env.example` dosyasındaki tüm yapılandırma parametreleri:

| Değişken | Varsayılan Değer | Açıklama |
| --- | --- | --- |
| `POSTGRES_DB` | `izindb` | PostgreSQL veritabanı adı |
| `POSTGRES_USER` | `postgres` | PostgreSQL kullanıcı adı |
| `POSTGRES_PASSWORD` | `postgres` | PostgreSQL şifresi |
| `POSTGRES_PORT` | `5432` | Host üzerinde açılan PostgreSQL portu |
| `RABBITMQ_USER` | `izinuser` | RabbitMQ kullanıcı adı |
| `RABBITMQ_PASS` | `izinpass123` | RabbitMQ şifresi |
| `RABBITMQ_PORT` | `5672` | RabbitMQ AMQP portu |
| `RABBITMQ_MGMT_PORT` | `15672` | RabbitMQ Management web arayüzü portu |
| `RABBITMQ_QUEUE_NAME` | `leave-email-notifications` | Kalıcı e-posta görev kuyruğu adı |
| `ASPNETCORE_ENVIRONMENT` | `Development` | ASP.NET Core çalışma ortamı (`Development` / `Production`) |
| `BACKEND_PORT` | `5251` | Host üzerinde açılan Backend API portu |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173,http://localhost:3000` | İzin verilen frontend origin listesi |
| `RATE_LIMIT_PERMIT` | `60` | Kullanıcı/IP başına dakikalık maksimum istek sayısı |
| `JWT_KEY` | `SuperGizliIzinYonetimJwtAnahtari2026EnAz32Karakter!` | JWT imzalama gizli anahtarı (en az 32 karakter) |
| `JWT_ISSUER` | `IzinYonetimApi` | JWT `iss` (issuer) değeri |
| `JWT_AUDIENCE` | `IzinYonetimClient` | JWT `aud` (audience) değeri |
| `SMTP_HOST` | `localhost` | E-posta bildirimleri için SMTP sunucu adresi |
| `SMTP_PORT` | `1025` | SMTP portu |
| `SMTP_USERNAME` | *(boş)* | SMTP kullanıcı adı (gerekliyse) |
| `SMTP_PASSWORD` | *(boş)* | SMTP şifresi (gerekliyse) |
| `SMTP_FROM_EMAIL` | `noreply@izinyonetim.local` | Gönderen e-posta adresi |
| `SMTP_FROM_NAME` | `İzin Yönetim Sistemi` | Gönderen görünen adı |
| `SMTP_USE_SSL` | `false` | SMTP SSL/TLS kullanımı (`true` / `false`) |
| `FRONTEND_PORT` | `3000` | Host üzerinde açılan Frontend portu |
| `VITE_API_URL` | `http://localhost:5251` | Frontend build aşamasında kullanılan Backend API adresi |

> **Not:** SMTP sunucusuna erişilemese bile API çalışmaya devam eder; gönderim hatası yalnızca loglanır.

---

## Test Kullanıcıları

Uygulama ilk kez başlatıldığında `DbSeeder` tarafından 1 Patron, 2 Müdür ve 10 Personel (toplam 13 kullanıcı) ile 20 örnek izin talebi otomatik oluşturulur.

**Tüm test kullanıcılarının ortak şifresi:** `Sifre123!`

| E-posta | Rol | Bağlı Olduğu Müdür | Yetki Kapsamı |
| --- | --- | --- | --- |
| `patron@sirket.com` | `Owner` | — | Tüm izin taleplerini görür; kendisi dışındaki tüm talepleri onaylar/reddeder |
| `mudur1@sirket.com` | `Manager` | — | `personel1`–`personel5` taleplerini görür ve onaylar/reddeder (kendi iznini onaylayamaz) |
| `mudur2@sirket.com` | `Manager` | — | `personel6`–`personel10` taleplerini görür ve onaylar/reddeder (kendi iznini onaylayamaz) |
| `personel1@sirket.com` … `personel5@sirket.com` | `Employee` | `mudur1@sirket.com` | Yalnızca kendi izin taleplerini görür ve yeni talep oluşturur |
| `personel6@sirket.com` … `personel10@sirket.com` | `Employee` | `mudur2@sirket.com` | Yalnızca kendi izin taleplerini görür ve yeni talep oluşturur |

---

## Temel API Uç Noktaları

| Metod | Yol | Yetki | Açıklama |
| --- | --- | --- | --- |
| `GET` | `/health` | Herkese açık | PostgreSQL, RabbitMQ ve bellek sağlık kontrolü |
| `POST` | `/api/auth/login` | Herkese açık | E-posta/şifre ile JWT token alma |
| `GET` | `/api/auth/me` | Bearer Token | Giriş yapan kullanıcı bilgisi |
| `GET` | `/api/leaves` | Bearer Token | Role göre izin taleplerini listeleme (`?page=&pageSize=`) |
| `GET` | `/api/leaves/audit-logs` | Bearer Token | Role göre kalıcı işlem geçmişi (`?page=&pageSize=`) |
| `GET` | `/api/leaves/{id}` | Bearer Token | İzin talebi detayı |
| `POST` | `/api/leaves` | Bearer Token | Yeni izin talebi oluşturma + Audit Log + SignalR |
| `PUT` | `/api/leaves/{id}/approve` | `Manager` / `Owner` | Onaylama + Audit Log + SignalR + RabbitMQ e-posta kuyruğu |
| `PUT` | `/api/leaves/{id}/reject` | `Manager` / `Owner` | Reddetme + Audit Log + SignalR + RabbitMQ e-posta kuyruğu |
| `WS` | `/hubs/leaves` | JWT (`?access_token=`) | Gerçek zamanlı SignalR bildirim hub'ı |

Örnek HTTP istekleri için [backend/IzinYonetim.Api/IzinYonetim.Api.http](backend/IzinYonetim.Api/IzinYonetim.Api.http) dosyasına bakabilirsiniz.

---

## CI (GitHub Actions)

`.github/workflows/ci.yml` her `push` ve `pull_request` işleminde aşağıdaki adımları otomatik doğrular:

1. **Backend Build:** `.NET 10` ile `dotnet restore` ve `Release` modunda `dotnet build`
2. **Frontend Build:** `Node.js 24` ile `npm ci`, `npm run lint` ve `npm run build`
3. **Docker Build Verification:** `docker compose config` doğrulaması + `backend/Dockerfile` ve `frontend/Dockerfile` imajlarının build testi
