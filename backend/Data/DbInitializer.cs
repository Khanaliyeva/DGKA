using DgkEsd.Api.Controllers;
using DgkEsd.Api.Models;
using DgkEsd.Api.Security;
using DgkEsd.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace DgkEsd.Api.Data;

/// <summary>
/// İlk işə düşmə zamanı miqrasiyaları tətbiq edir, test istifadəçilərini və nümunə ESD sənədlərini (versiyalar və audit loglarla) yaradır.
/// </summary>
public static class DbInitializer
{
    public static async Task SeedAsync(AppDbContext db, IConfiguration configuration, ILogger logger)
    {
        var autoMigrate = configuration.GetValue("Database:AutoMigrateOnStartup", true);

        if (autoMigrate)
        {
            await db.Database.MigrateAsync();
        }

        var testUsers = new[]
        {
            new
            {
                FirstName = "Kamran",
                LastName = "Əliyev",
                FatherName = "Rəşid",
                Email = "admin@customs.gov.az",
                Password = "Admin@2026!",
                Position = "Sistem Administratoru",
                PhoneNumber = "+994 12 404 22 01",
                RoleName = "Admin",
                DepartmentCode = "DGK-IT"
            },
            new
            {
                FirstName = "Elçin",
                LastName = "Məmmədov",
                FatherName = "Vaqif",
                Email = "rehber@customs.gov.az",
                Password = "Rehber@2026!",
                Position = "Baş İdarə Rəisi",
                PhoneNumber = "+994 12 404 22 02",
                RoleName = "Rəhbərlik",
                DepartmentCode = "DGK-RH"
            },
            new
            {
                FirstName = "Aynur",
                LastName = "Həsənova",
                FatherName = "Fəxrəddin",
                Email = "karguzar@customs.gov.az",
                Password = "Karguzar@2026!",
                Position = "Böyük Kargüzar",
                PhoneNumber = "+994 12 404 22 03",
                RoleName = "Kargüzar",
                DepartmentCode = "DGK-KG"
            },
            new
            {
                FirstName = "Tural",
                LastName = "Quliyev",
                FatherName = "Namiq",
                Email = "icraci@customs.gov.az",
                Password = "Icraci@2026!",
                Position = "Baş Gömrük Müfəttişi",
                PhoneNumber = "+994 12 404 22 04",
                RoleName = "İcraçı",
                DepartmentCode = "DGK-GM"
            }
        };

        var roles = await db.Roles.ToDictionaryAsync(r => r.Name, r => r.Id);
        var departments = await db.Departments.ToDictionaryAsync(d => d.Code, d => d.Id);

        var addedUsers = false;
        foreach (var item in testUsers)
        {
            var normalizedEmail = item.Email.Trim().ToLowerInvariant();
            if (await db.Users.AnyAsync(u => u.Email == normalizedEmail))
            {
                continue;
            }

            if (!roles.TryGetValue(item.RoleName, out var roleId) ||
                !departments.TryGetValue(item.DepartmentCode, out var departmentId))
            {
                continue;
            }

            db.Users.Add(new User
            {
                FirstName = item.FirstName,
                LastName = item.LastName,
                FatherName = item.FatherName,
                Email = normalizedEmail,
                PasswordHash = BCrypt.Net.BCrypt.HashPassword(item.Password, workFactor: 11),
                Position = item.Position,
                PhoneNumber = item.PhoneNumber,
                RoleId = roleId,
                DepartmentId = departmentId,
                IsActive = true,
                CreatedAt = DateTime.UtcNow
            });
            addedUsers = true;
        }

        if (addedUsers)
        {
            await db.SaveChangesAsync();
            logger.LogInformation("DGK ESD test istifadəçiləri uğurla əlavə edildi.");
        }

        // Idempotent repair: ensure primary admin@customs.gov.az always holds Admin role and stays active
        if (roles.TryGetValue("Admin", out var adminRoleId))
        {
            var primaryAdmin = await db.Users
                .FirstOrDefaultAsync(u => u.Email == "admin@customs.gov.az");

            if (primaryAdmin is not null && (primaryAdmin.RoleId != adminRoleId || !primaryAdmin.IsActive))
            {
                primaryAdmin.RoleId = adminRoleId;
                primaryAdmin.IsActive = true;
                await db.SaveChangesAsync();
                logger.LogWarning(
                    "admin@customs.gov.az hesabının rolu/statusu bərpa edildi -> Admin (RoleId={RoleId}, IsActive=true).",
                    adminRoleId);
            }
        }

        // Seed Role Permissions Matrix (idempotent)
        if (!await db.RolePermissions.AnyAsync())
        {
            var allRoles = await db.Roles.ToListAsync();
            foreach (var role in allRoles)
            {
                if (!Permissions.DefaultRolePermissions.TryGetValue(role.Name, out var perms))
                {
                    perms = new[] { Permissions.Read };
                }

                foreach (var perm in perms)
                {
                    db.RolePermissions.Add(new RolePermission
                    {
                        RoleId = role.Id,
                        Permission = perm
                    });
                }
            }
            await db.SaveChangesAsync();
            logger.LogInformation("DGK ESD rol-icazə (RBAC) matrisi uğurla yaradıldı.");
        }
        else if (roles.TryGetValue("Admin", out var existingAdminRoleId))
        {
            // Self-heal: guarantee Admin role always retains every system permission
            var existingAdminPerms = await db.RolePermissions
                .Where(rp => rp.RoleId == existingAdminRoleId)
                .Select(rp => rp.Permission)
                .ToListAsync();

            var missingAdminPerms = Permissions.All
                .Where(p => !existingAdminPerms.Contains(p, StringComparer.OrdinalIgnoreCase))
                .ToList();

            if (missingAdminPerms.Count > 0)
            {
                foreach (var perm in missingAdminPerms)
                {
                    db.RolePermissions.Add(new RolePermission
                    {
                        RoleId = existingAdminRoleId,
                        Permission = perm
                    });
                }
                await db.SaveChangesAsync();
                logger.LogInformation("Admin rolunun çatışmayan RBAC icazələri bərpa edildi.");
            }
        }

        // Seed Default System Security Settings
        if (!await db.SystemSettings.AnyAsync())
        {
            var nowSettings = DateTime.UtcNow;
            db.SystemSettings.AddRange(
                new SystemSetting
                {
                    Key = AdminController.RestrictPrintCopyKey,
                    Value = "false",
                    Description = "Sənəd baxış ekranında çap, kopyalama və ixrac məhdudiyyəti",
                    UpdatedAt = nowSettings
                },
                new SystemSetting
                {
                    Key = AdminController.WatermarkEnabledKey,
                    Value = "true",
                    Description = "Məhdudiyyətli sənədlərdə istifadəçi su nişanı (watermark)",
                    UpdatedAt = nowSettings
                }
            );
            await db.SaveChangesAsync();
        }

        // Seed sample ESD documents covering all 5 types, 3 directions, and 5 statuses
        if (!await db.Documents.AnyAsync())
        {
            var admin = await db.Users.FirstOrDefaultAsync(u => u.Email == "admin@customs.gov.az");
            var rehber = await db.Users.FirstOrDefaultAsync(u => u.Email == "rehber@customs.gov.az");
            var karguzar = await db.Users.FirstOrDefaultAsync(u => u.Email == "karguzar@customs.gov.az");
            var icraci = await db.Users.FirstOrDefaultAsync(u => u.Email == "icraci@customs.gov.az");

            if (admin != null && rehber != null && karguzar != null && icraci != null &&
                departments.TryGetValue("DGK-RH", out var rhId) &&
                departments.TryGetValue("DGK-KG", out var kgId) &&
                departments.TryGetValue("DGK-GM", out var gmId) &&
                departments.TryGetValue("DGK-TF", out var tfId) &&
                departments.TryGetValue("DGK-HT", out var htId) &&
                departments.TryGetValue("DGK-IT", out var itId) &&
                departments.TryGetValue("DGK-BG", out var bgId))
            {
                var now = DateTime.UtcNow;

                var seedDocs = new[]
                {
                    new Document
                    {
                        RegistrationNumber = "DGK-2026-00001",
                        RegistrationDate = now.AddDays(-5),
                        Title = "Elektron gömrük bəyannamələrinin sürətləndirilmiş yoxlanılması barədə Əmr",
                        Description = "Sərhəd-keçid məntəqələrində risk əsaslı yoxlama qaydalarının tətbiqi.",
                        Content = "Azərbaycan Respublikası Dövlət Gömrük Komitəsinin struktur bölmələrində elektron bəyannamələrin emal müddətlərinin azaldılması, yaşıl dəhliz buraxılış sisteminin genişləndirilməsi və nəzarət mexanizmlərinin təkmilləşdirilməsi məqsədilə bütün baş gömrük idarələrinə müvafiq tapşırıqlar verilsin.",
                        DocumentType = "Əmr",
                        Direction = "Daxili",
                        Category = "Rəhbərlik əmrləri",
                        NomenclatureCode = "01-01",
                        Status = "Təsdiqlənmiş",
                        Priority = "Təcili",
                        SenderDepartmentId = rhId,
                        ReceiverDepartmentId = gmId,
                        BarcodeValue = "DGK202600001",
                        QrCodeValue = DocumentService.BuildQrCodePayload("DGK-2026-00001", now.AddDays(-5), "Əmr", "Daxili", "Təsdiqlənmiş", 1),
                        CurrentVersion = 1,
                        CreatedByUserId = rehber.Id,
                        AssignedToUserId = icraci.Id,
                        DueDate = now.AddDays(5),
                        CreatedAt = now.AddDays(-5),
                        UpdatedAt = now.AddDays(-4)
                    },
                    new Document
                    {
                        RegistrationNumber = "DGK-2026-00002",
                        RegistrationDate = now.AddDays(-3),
                        Title = "XİFMN kodları üzrə tarif güzəştlərinin tətbiqi ilə bağlı rəsmi sorğu məktubu",
                        Description = "İqtisadiyyat Nazirliyindən daxil olmuş rəsmi məktub.",
                        Content = "Sənaye parklarının rezidentləri tərəfindən idxal olunan texnoloji avadanlıqların gömrük rüsumundan azad edilməsi üzrə sənədlərin vahid elektron reyestrə inteqrasiyası barədə rəy və təkliflərin təqdim edilməsi xahiş olunur.",
                        DocumentType = "Məktub",
                        Direction = "Daxil olan",
                        Category = "Tarif tənzimlənməsi",
                        NomenclatureCode = "03-02",
                        Status = "İcrada",
                        Priority = "Təcili",
                        SenderDepartmentId = kgId,
                        ReceiverDepartmentId = tfId,
                        ExternalSender = "Azərbaycan Respublikasının İqtisadiyyat Nazirliyi",
                        BarcodeValue = "DGK202600002",
                        QrCodeValue = DocumentService.BuildQrCodePayload("DGK-2026-00002", now.AddDays(-3), "Məktub", "Daxil olan", "İcrada", 1),
                        CurrentVersion = 1,
                        CreatedByUserId = karguzar.Id,
                        AssignedToUserId = icraci.Id,
                        DueDate = now.AddDays(4),
                        CreatedAt = now.AddDays(-3),
                        UpdatedAt = now.AddDays(-2)
                    },
                    new Document
                    {
                        RegistrationNumber = "DGK-2026-00003",
                        RegistrationDate = now.AddDays(-2),
                        Title = "ESD informasiya təhlükəsizliyi standartları üzrə komissiya iclasının Protokolu",
                        Description = "İdarələrarası işçi qrupun növbəti iclas protokolu.",
                        Content = "İclasda Elektron Sənəd Dövrüyyəsi sistemində elektron imza (ASAN İmza / SİMA) inteqrasiyası, versiya nəzarəti qaydaları və audit jurnallarının saxlanma müddətləri müzakirə edildi və razılaşdırmaya təqdim olunması qərara alındı.",
                        DocumentType = "Protokol",
                        Direction = "Daxili",
                        Category = "Rəqəmsallaşma",
                        NomenclatureCode = "06-01",
                        Status = "Razılaşdırmada",
                        Priority = "Adi",
                        SenderDepartmentId = itId,
                        ReceiverDepartmentId = rhId,
                        BarcodeValue = "DGK202600003",
                        QrCodeValue = DocumentService.BuildQrCodePayload("DGK-2026-00003", now.AddDays(-2), "Protokol", "Daxili", "Razılaşdırmada", 1),
                        CurrentVersion = 1,
                        CreatedByUserId = admin.Id,
                        AssignedToUserId = rehber.Id,
                        DueDate = now.AddDays(7),
                        CreatedAt = now.AddDays(-2),
                        UpdatedAt = now.AddDays(-1)
                    },
                    new Document
                    {
                        RegistrationNumber = "DGK-2026-00004",
                        RegistrationDate = now.AddDays(-1),
                        Title = "Sərhəd-keçid məntəqələri üçün rentgen-skaner avadanlıqlarına texniki xidmət Müqaviləsi",
                        Description = "2026-cı il üzrə planlı texniki dəstək müqavilə layihəsi.",
                        Content = "Bakı Baş Gömrük İdarəsi və sərhəd gömrük postlarında quraşdırılmış yük skanerlərinin illik profilaktik baxışı, ehtiyat hissələrinin təchizatı və 24/7 texniki dəstək şərtlərini müəyyən edən xidmət müqaviləsi layihəsi.",
                        DocumentType = "Müqavilə",
                        Direction = "Çıxan",
                        Category = "Satınalma və müqavilələr",
                        NomenclatureCode = "05-03",
                        Status = "Qaralama",
                        Priority = "Adi",
                        SenderDepartmentId = htId,
                        ReceiverDepartmentId = kgId,
                        ExternalReceiver = "AzTech Inspection Systems MMC",
                        BarcodeValue = "DGK202600004",
                        QrCodeValue = DocumentService.BuildQrCodePayload("DGK-2026-00004", now.AddDays(-1), "Müqavilə", "Çıxan", "Qaralama", 1),
                        CurrentVersion = 1,
                        CreatedByUserId = icraci.Id,
                        AssignedToUserId = rehber.Id,
                        DueDate = now.AddDays(12),
                        CreatedAt = now.AddDays(-1),
                        UpdatedAt = now.AddDays(-1)
                    },
                    new Document
                    {
                        RegistrationNumber = "DGK-2026-00005",
                        RegistrationDate = now.AddDays(-10),
                        Title = "Bakı Baş Gömrük İdarəsində inventarizasiya və təhvil-təslim Aktı",
                        Description = "Rüblük inventarizasiya nəticələrinin rəsmi təsdiq aktı.",
                        Content = "Komissiya tərəfindən Bakı Baş Gömrük İdarəsinin anbar və rəsmiləşdirmə bölmələrində aparılmış yoxlama nəticəsində bütün sənəd qovluqlarının və maddi dəyərlərin tam uyğunluğu təsdiq edilmiş və akt arxivə qəbul olunmuşdur.",
                        DocumentType = "Akt",
                        Direction = "Daxili",
                        Category = "Hüquqi aktlar",
                        NomenclatureCode = "04-05",
                        Status = "Arxiv",
                        Priority = "Adi",
                        SenderDepartmentId = bgId,
                        ReceiverDepartmentId = kgId,
                        BarcodeValue = "DGK202600005",
                        QrCodeValue = DocumentService.BuildQrCodePayload("DGK-2026-00005", now.AddDays(-10), "Akt", "Daxili", "Arxiv", 1),
                        CurrentVersion = 1,
                        CreatedByUserId = karguzar.Id,
                        AssignedToUserId = icraci.Id,
                        IsArchived = true,
                        ArchivedAt = now.AddDays(-8),
                        ArchivedByUserId = karguzar.Id,
                        ArchiveFolderCode = "04-05",
                        ArchiveReason = "İcra olunmuş rüblük inventarizasiya aktı",
                        RetentionYears = 10,
                        CreatedAt = now.AddDays(-10),
                        UpdatedAt = now.AddDays(-8)
                    }
                };

                foreach (var doc in seedDocs)
                {
                    doc.Versions.Add(new DocumentVersion
                    {
                        VersionNumber = 1,
                        Title = doc.Title,
                        Content = doc.Content,
                        DocumentType = doc.DocumentType,
                        Direction = doc.Direction,
                        Category = doc.Category,
                        NomenclatureCode = doc.NomenclatureCode,
                        Status = doc.Status,
                        Priority = doc.Priority,
                        ChangeNote = "İlkin sənəd qeydiyyatı (Seed)",
                        CreatedByUserId = doc.CreatedByUserId,
                        CreatedAt = doc.CreatedAt
                    });

                    doc.AuditLogs.Add(new AuditLog
                    {
                        UserId = doc.CreatedByUserId,
                        Action = DocumentConstants.AuditActions.Created,
                        ActionDisplayName = DocumentConstants.AuditActions.GetDisplayName(DocumentConstants.AuditActions.Created),
                        VersionNumber = 1,
                        NewStatus = doc.Status,
                        Details = $"Sənəd qeydiyyata alındı: {doc.RegistrationNumber} ({doc.DocumentType} / {doc.Direction}).",
                        IpAddress = "127.0.0.1",
                        CreatedAt = doc.CreatedAt
                    });
                }

                db.Documents.AddRange(seedDocs);
                await db.SaveChangesAsync();
                logger.LogInformation("DGK ESD nümunə sənədləri, versiyaları və audit qeydləri uğurla əlavə edildi.");
            }
        }

        // Seed Phase 3 demo workflow steps, tasks, and notifications (idempotent)
        var adminUser = await db.Users.FirstOrDefaultAsync(u => u.Email == "admin@customs.gov.az");
        var rehberUser = await db.Users.FirstOrDefaultAsync(u => u.Email == "rehber@customs.gov.az");
        var karguzarUser = await db.Users.FirstOrDefaultAsync(u => u.Email == "karguzar@customs.gov.az");
        var icraciUser = await db.Users.FirstOrDefaultAsync(u => u.Email == "icraci@customs.gov.az");

        if (adminUser != null && rehberUser != null && karguzarUser != null && icraciUser != null)
        {
            var protocolDoc = await db.Documents.FirstOrDefaultAsync(d => d.RegistrationNumber == "DGK-2026-00003");
            var letterDoc = await db.Documents.FirstOrDefaultAsync(d => d.RegistrationNumber == "DGK-2026-00002");
            var orderDoc = await db.Documents.FirstOrDefaultAsync(d => d.RegistrationNumber == "DGK-2026-00001");

            if (protocolDoc != null && !await db.DocumentApprovalSteps.AnyAsync())
            {
                var signedAt = DateTime.UtcNow.AddHours(-6);
                var step1 = new DocumentApprovalStep
                {
                    DocumentId = protocolDoc.Id,
                    StepOrder = 1,
                    StageNumber = 1,
                    ExecutionMode = "Sequential",
                    StepTitle = "Hazırlayan / İcraçı",
                    ActionType = "Rəy",
                    ApproverUserId = icraciUser.Id,
                    Status = "İmzalandı",
                    Comment = "Texniki tələblərə uyğundur, ilkin rəy verildi və SİMA ilə imzalandı.",
                    DecisionAt = signedAt,
                    IsDigitallySigned = true,
                    SignatureProvider = "SİMA",
                    SignerIdentifier = "FİN: 5DGK7A1",
                    SignedAt = signedAt,
                    CreatedByUserId = adminUser.Id,
                    CreatedAt = signedAt.AddHours(-2)
                };
                var (cert, hash) = WorkflowService.GenerateMockDigitalSignature(
                    protocolDoc, step1, icraciUser.Id, "SİMA", step1.SignerIdentifier, signedAt);
                step1.CertificateSerial = cert;
                step1.SignatureHash = hash;

                var step2 = new DocumentApprovalStep
                {
                    DocumentId = protocolDoc.Id,
                    StepOrder = 2,
                    StageNumber = 2,
                    ExecutionMode = "Sequential",
                    StepTitle = "Şöbə müdiri / İdarə rəisi",
                    ActionType = "Razılıq",
                    ApproverUserId = rehberUser.Id,
                    Status = "Aktiv",
                    CreatedByUserId = adminUser.Id,
                    CreatedAt = signedAt.AddHours(-2)
                };

                var step3 = new DocumentApprovalStep
                {
                    DocumentId = protocolDoc.Id,
                    StepOrder = 3,
                    StageNumber = 3,
                    ExecutionMode = "Sequential",
                    StepTitle = "Rəhbərlik (Yekun İmza)",
                    ActionType = "İmza",
                    ApproverUserId = adminUser.Id,
                    Status = "Gözləyir",
                    CreatedByUserId = adminUser.Id,
                    CreatedAt = signedAt.AddHours(-2)
                };

                db.DocumentApprovalSteps.AddRange(step1, step2, step3);
                await db.SaveChangesAsync();
            }

            if (letterDoc != null && orderDoc != null && !await db.DocumentTasks.AnyAsync())
            {
                var now = DateTime.UtcNow;
                db.DocumentTasks.AddRange(
                    new DocumentTask
                    {
                        DocumentId = letterDoc.Id,
                        ResolutionText = "XİFMN kodları üzrə tarif güzəştləri sorğusuna hüquqi və tarif rəyi hazırlanıb təqdim edilsin.",
                        AssignedToUserId = icraciUser.Id,
                        AssignedByUserId = rehberUser.Id,
                        Priority = "Təcili",
                        Status = "İcradadır",
                        ProgressPercent = 65,
                        ExecutionReport = "Tarif şöbəsi ilə ilkin cədvəl razılaşdırıldı, yekun rəy layihəsi hazırlanır.",
                        DueDate = now.AddDays(1), // Müddəti yaxınlaşan
                        AcceptedAt = now.AddDays(-1),
                        CreatedAt = now.AddDays(-2),
                        UpdatedAt = now.AddHours(-4)
                    },
                    new DocumentTask
                    {
                        DocumentId = orderDoc.Id,
                        ResolutionText = "Yaşıl dəhliz buraxılış sistemi üzrə sərhəd postlarının həftəlik statistikası toplanıb rəhbərliyə məruzə edilsin.",
                        AssignedToUserId = icraciUser.Id,
                        AssignedByUserId = rehberUser.Id,
                        Priority = "Yüksək",
                        Status = "Yeni",
                        ProgressPercent = 0,
                        DueDate = now.AddDays(-1), // Vaxtı keçmiş
                        CreatedAt = now.AddDays(-5),
                        UpdatedAt = now.AddDays(-5)
                    },
                    new DocumentTask
                    {
                        DocumentId = orderDoc.Id,
                        ResolutionText = "Əmrin icrası barədə bütün baş gömrük idarələrinə rəsmi bildiriş göndərilsin.",
                        AssignedToUserId = karguzarUser.Id,
                        AssignedByUserId = rehberUser.Id,
                        Priority = "Adi",
                        Status = "Tamamlandı",
                        ProgressPercent = 100,
                        ExecutionReport = "Bütün 8 struktur bölməsinə elektron bildiriş göndərildi və qeydiyyata alındı.",
                        DueDate = now.AddDays(2),
                        AcceptedAt = now.AddDays(-3),
                        CompletedAt = now.AddDays(-1),
                        CreatedAt = now.AddDays(-4),
                        UpdatedAt = now.AddDays(-1)
                    }
                );
                await db.SaveChangesAsync();
            }

            if (!await db.Notifications.AnyAsync() && protocolDoc != null && letterDoc != null)
            {
                var now = DateTime.UtcNow;
                db.Notifications.AddRange(
                    new Notification
                    {
                        UserId = rehberUser.Id,
                        Title = $"Təsdiq sırası: {protocolDoc.RegistrationNumber}",
                        Message = $"\"{protocolDoc.Title}\" sənədi üzrə 'Hüquq / İdarə rəisi' mərhələsində təsdiqiniz gözlənilir.",
                        Type = "Approval",
                        DocumentId = protocolDoc.Id,
                        ActionUrl = $"/documents/{protocolDoc.Id}",
                        IsRead = false,
                        CreatedAt = now.AddHours(-3)
                    },
                    new Notification
                    {
                        UserId = icraciUser.Id,
                        Title = $"Yeni tapşırıq / Dərkənar: {letterDoc.RegistrationNumber}",
                        Message = "Tarif güzəştləri sorğusu üzrə təcili icra tapşırığının son tarixi yaxınlaşır.",
                        Type = "Task",
                        DocumentId = letterDoc.Id,
                        ActionUrl = "/tasks",
                        IsRead = false,
                        CreatedAt = now.AddHours(-2)
                    },
                    new Notification
                    {
                        UserId = adminUser.Id,
                        Title = $"SİMA İmza qeydə alındı: {protocolDoc.RegistrationNumber}",
                        Message = "Şöbə müdiri mərhələsi SİMA elektron imzası ilə təsdiqləndi.",
                        Type = "Signature",
                        DocumentId = protocolDoc.Id,
                        ActionUrl = $"/documents/{protocolDoc.Id}",
                        IsRead = false,
                        CreatedAt = now.AddHours(-1)
                    }
                );
                await db.SaveChangesAsync();
            }
        }
    }
}
