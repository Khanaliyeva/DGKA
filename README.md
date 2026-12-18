# Azərbaycan Respublikası Dövlət Gömrük Komitəsi (DGK) — Elektron Sənəd Dövrüyyəsi (ESD) MVP

## Layihə Strukturu

- `/backend` — C# .NET 8 Web API, Entity Framework Core, Pomelo MySQL, JWT Authentication, BCrypt şifrə hash-ləmə
- `/frontend` — React (Vite), Tailwind CSS v4, Axios, React Router DOM

## İlkin Quraşdırma və İşə Salma

### 1. MySQL Verilənlər Bazası
`backend/appsettings.json` faylındakı `ConnectionStrings:DefaultConnection` sətrini öz MySQL server məlumatlarınıza uyğun yeniləyin:
```json
"DefaultConnection": "Server=localhost;Port=3306;Database=dgk_esd_db;User=root;Password=root;CharSet=utf8mb4;TreatTinyAsBoolean=true;"
```

### 2. Backend (.NET 8 Web API)
```powershell
cd backend
dotnet restore
dotnet ef database update
dotnet run
```
> Qeyd: `appsettings.json` faylında `Database:AutoMigrateOnStartup: true` aktiv olduğu üçün `dotnet run` zamanı miqrasiyalar və test istifadəçiləri avtomatik tətbiq olunur.
> Swagger UI: `http://localhost:5000/swagger`

### 3. Frontend (React + Vite)
```powershell
cd frontend
npm install
npm run dev
```
> PowerShell-də script icra məhdudiyyəti olarsa `npm.cmd install` və `npm.cmd run dev` istifadə edin.
> Frontend ünvanı: `http://localhost:5173`

## Test İstifadəçiləri (Seed Data)

| Rol | E-poçt | Şifrə | Struktur Bölməsi |
| --- | --- | --- | --- |
| Admin | `admin@customs.gov.az` | `Admin@2026!` | DGK-IT |
| Rəhbərlik | `rehber@customs.gov.az` | `Rehber@2026!` | DGK-RH |
| Kargüzar | `karguzar@customs.gov.az` | `Karguzar@2026!` | DGK-KG |
| İcraçı | `icraci@customs.gov.az` | `Icraci@2026!` | DGK-GM |



