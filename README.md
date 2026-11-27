# Azərbaycan Respublikası Dövlət Gömrük Komitəsi (DGK) — Elektron Sənəd Dövriyyəsi (ESD) Sistemi

Azərbaycan Respublikası Dövlət Gömrük Komitəsinin struktur bölmələri arasında rəsmi sənədlərin yaradılması, qeydiyyatı, ardıcıl razılaşdırılması, elektron imzalanması, dərkənar və icra nəzarəti, elektron arxivləşdirilməsi və analitik hesabatlılığı üçün hazırlanmış **Elektron Sənəd Dövriyyəsi (ESD)** sisteminin MVP versiyası.

---

## Əsas Funksionallıqlar

- **Autentifikasiya və RBAC Təhlükəsizliyi:** JWT Bearer autentifikasiya, `@customs.gov.az` xidməti e-poçt qeydiyyatı, güclü şifrə siyasəti (BCrypt hash), rol-icazə matrisi (`Read`, `Create`, `Edit`, `Approve`, `Delete`, `Archive`, `ManageUsers`, `ManageSystem`).
- **Sənəd İdarəetməsi:** Növlər (`Əmr`, `Məktub`, `Protokol`, `Müqavilə`, `Akt`), istiqamətlər (`Daxil olan`, `Çıxan`, `Daxili`), avtomatik unikal qeydiyyat nömrəsi (`DGK-2026-00001`), barkod və SHA-256 doğrulamalı QR kod generasiyası, çoxparametrli axtarış və filtrləmə.
- **Versiya Nəzarəti və Audit Jurnalı:** Hər yaradılma, baxış, redaktə, status dəyişikliyi, imza, dərkənar və fayl əməliyyatının `DocumentVersions` və `AuditLogs` cədvəllərində qeydiyyatı.
- **Marşrutlaşdırma və Elektron İmza:** Ardıcıl razılaşdırma/vizalama/təsdiq addımları və **SİMA / Asan İmza** (simulyasiya) ilə SHA-256 imza sertifikatı generasiyası.
- **Dərkənar, İcra Nəzarəti və Bildirişlər:** Dərkənar mətni, icraçı, son tarix, prioritet, icra faizi/hesabatı, gecikən tapşırıq xəbərdarlıqları və üst paneldə canlı oxunmamış bildiriş sayğacı.
- **Fayl Əlavələri:** PDF, DOC/DOCX, XLS/XLSX və şəkil yükləmə/açma/endirmə/silmə (`backend/uploads` + SHA-256 hash).
- **Elektron Arxiv, Analitika, İnteqrasiya və Backup:** Nomenklatura qovluqları üzrə arxiv reyestri, şöbə yükü və dövriyyə sürəti analitikası, xarici sistemlər üçün `X-API-Key` webhook (`/api/integrations/external-documents`), çap/kopyalama/ixrac mühafizə rejimi və Admin üçün JSON/SQL backup ixracı.

---

## Texnologiyalar

- **Backend:** C# `.NET 8 Web API`, `Entity Framework Core 8`, `Pomelo.EntityFrameworkCore.MySql`, `JWT Bearer`, `BCrypt.Net-Next`, `Swagger / OpenAPI`
- **Frontend:** `React` (`Vite`), `Tailwind CSS v4`, `Axios`, `React Router DOM`, `lucide-react`, `qrcode.react`
- **Verilənlər Bazası:** `MySQL 8.x` (`utf8mb4`)

---

## Tələb Olunan Proqramlar

Layihəni lokal kompüterdə işə salmaq üçün aşağıdakılar quraşdırılmış olmalıdır:

1. **[.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0)** (`8.0.x`)
2. **[Node.js](https://nodejs.org/)** (`v18+` və ya `v20+` tövsiyə olunur) və `npm`
3. **[MySQL Server 8.x](https://dev.mysql.com/downloads/)** (və ya XAMPP / Laragon / Docker MySQL)

---

## Addım-Addım Quraşdırma və İşə Salma

### 1. Layihəni klonlayın
```bash
git clone <repository-url>
cd dgka
```

### 2. MySQL bağlantı sətrini tənzimləyin
[backend/appsettings.json](backend/appsettings.json) faylını açın və `ConnectionStrings:DefaultConnection` dəyərini öz MySQL istifadəçi adı və şifrənizə uyğunlaşdırın:

```json
"ConnectionStrings": {
  "DefaultConnection": "Server=localhost;Port=3306;Database=dgk_esd_db;User=root;Password=SIZIN_SIFRE;CharSet=utf8mb4;TreatTinyAsBoolean=true;"
}
```
> **Qeyd:** `Database:AutoMigrateOnStartup: true` aktiv olduğu üçün backend ilk dəfə işə düşəndə `dgk_esd_db` bazasını avtomatik yaradacaq, bütün EF Core miqrasiyalarını tətbiq edəcək və ilkin seed məlumatlarını (DGK struktur bölmələri, rollar, icazələr, test istifadəçiləri və nümunə sənədlər) yükləyəcək.

### 3. Frontend mühit faylını (`.env`) yaradın
`frontend/.env.example` faylını `frontend/.env` olaraq kopyalayın:

**Windows (PowerShell):**
```powershell
Copy-Item frontend\.env.example frontend\.env
```

**macOS / Linux:**
```bash
cp frontend/.env.example frontend/.env
```

`frontend/.env` məzmunu (backend-in standart `5000` portuna uyğundur):
```env
VITE_API_BASE_URL=http://localhost:5000/api
```

### 4. Backend-i işə salın (.NET 8 Web API)
```bash
cd backend
dotnet restore
dotnet run
```
- Backend API: `http://localhost:5000`
- Swagger UI: `http://localhost:5000/swagger`

*(İxtiyari: miqrasiyaları əl ilə tətbiq etmək istəsəniz `dotnet ef database update` əmrindən istifadə edə bilərsiniz.)*

### 5. Frontend-i işə salın (React + Vite)
Yeni terminal açın və icra edin:
```bash
cd frontend
npm install
npm run dev
```
> **Windows PowerShell qeydi:** PowerShell-də script icra siyasəti (`ExecutionPolicy`) məhdudiyyəti olarsa `npm` əvəzinə `npm.cmd install` və `npm.cmd run dev` istifadə edin.

- Frontend tətbiqi: `http://localhost:5173`

---

## İlkin Test / Demo Giriş Hesabları

Backend ilk dəfə işə düşdükdə `DbInitializer` tərəfindən bütün 4 rol üçün test istifadəçiləri avtomatik yaradılır:

| Rol | E-poçt ünvanı | Şifrə | Struktur Bölməsi |
| --- | --- | --- | --- |
| **Admin** | `admin@customs.gov.az` | `Admin@2026!` | `DGK-IT` — İT və Rəqəmsallaşma Baş İdarəsi |
| **Rəhbərlik** | `rehber@customs.gov.az` | `Rehber@2026!` | `DGK-RH` — Rəhbərlik və Katiblik |
| **Kargüzar** | `karguzar@customs.gov.az` | `Karguzar@2026!` | `DGK-KG` — Ümumi işlər və Kargüzarlıq İdarəsi |
| **İcraçı** | `icraci@customs.gov.az` | `Icraci@2026!` | `DGK-GM` — Gömrük Nəzarətinin Təşkili Baş İdarəsi |

---

## Layihə Qovluq Strukturu

```text
dgka/
├── backend/                  # .NET 8 Web API, EF Core, MySQL, JWT, RBAC
│   ├── Controllers/          # Auth, Documents, Workflow, Tasks, Archive, Admin, Integrations...
│   ├── Data/                 # AppDbContext və DbInitializer (seed data)
│   ├── DTOs/                 # Request/Response DTO modelləri
│   ├── Migrations/           # EF Core MySQL miqrasiyaları
│   ├── Models/               # Domain entity modelləri
│   ├── Security/             # Permissions (RBAC) və ApiKeyAuthAttribute
│   ├── Services/             # Auth, JWT, Document, Workflow, Task, Notification, Attachment
│   ├── scripts/              # backup-mysql.ps1 avtomatik backup skripti
│   └── uploads/              # Yüklənmiş fayl əlavələri (.gitkeep ilə qorunur)
├── frontend/                 # React (Vite) + Tailwind CSS v4
│   ├── src/api/              # Axios client və endpoint modulları
│   ├── src/components/       # DGK emblemi, QR/Barkod, SİMA/Asan İmza modalı, Bildirişlər...
│   ├── src/context/          # AuthContext (JWT, RBAC hasPermission, SecurityPolicy)
│   ├── src/layouts/          # JWT qorunan responsiv layout
│   ├── src/pages/            # Login, Register, Dashboard, Documents, Tasks, Archive, Admin...
│   └── .env.example          # Mühit dəyişənləri şablonu
├── .gitignore                # Git istisna qaydaları
└── README.md                 # Quraşdırma və istifadə təlimatı
```

---

## Xarici İnteqrasiya və Backup

- **Xarici Sistem Webhook-u:** `POST http://localhost:5000/api/integrations/external-documents` (`X-API-Key` başlığı ilə — açarlar `backend/appsettings.json` -> `Integrations:ApiKeys` bölməsində yerləşir).
- **Verilənlər Bazasının Ehtiyat Nüsxəsi (Admin):** Admin paneldən (`İdarəetmə və RBAC` → `Təhlükəsizlik, İnteqrasiya və Backup`) 1 kliklə **JSON** və ya **SQL** backup yükləmək, yaxud `backend/scripts/backup-mysql.ps1` skriptini çalışdırmaq mümkündür.
