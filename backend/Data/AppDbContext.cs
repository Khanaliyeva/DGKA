using DgkEsd.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace DgkEsd.Api.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
    {
    }

    public DbSet<Department> Departments => Set<Department>();
    public DbSet<Role> Roles => Set<Role>();
    public DbSet<User> Users => Set<User>();
    public DbSet<Document> Documents => Set<Document>();
    public DbSet<DocumentVersion> DocumentVersions => Set<DocumentVersion>();
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();
    public DbSet<DocumentApprovalStep> DocumentApprovalSteps => Set<DocumentApprovalStep>();
    public DbSet<DocumentTask> DocumentTasks => Set<DocumentTask>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<DocumentAttachment> DocumentAttachments => Set<DocumentAttachment>();
    public DbSet<RolePermission> RolePermissions => Set<RolePermission>();
    public DbSet<SystemSetting> SystemSettings => Set<SystemSetting>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.HasCharSet("utf8mb4");

        // Department
        modelBuilder.Entity<Department>(entity =>
        {
            entity.ToTable("departments");
            entity.HasKey(d => d.Id);
            entity.HasIndex(d => d.Code).IsUnique();
            entity.Property(d => d.Code).IsRequired().HasMaxLength(20);
            entity.Property(d => d.Name).IsRequired().HasMaxLength(200);
            entity.Property(d => d.Description).HasMaxLength(500);
            entity.Property(d => d.IsActive).HasDefaultValue(true);
        });

        // Role
        modelBuilder.Entity<Role>(entity =>
        {
            entity.ToTable("roles");
            entity.HasKey(r => r.Id);
            entity.HasIndex(r => r.Name).IsUnique();
            entity.Property(r => r.Name).IsRequired().HasMaxLength(50);
            entity.Property(r => r.DisplayName).IsRequired().HasMaxLength(120);
            entity.Property(r => r.Description).HasMaxLength(300);
        });

        // User
        modelBuilder.Entity<User>(entity =>
        {
            entity.ToTable("users");
            entity.HasKey(u => u.Id);
            entity.HasIndex(u => u.Email).IsUnique();

            entity.Property(u => u.FirstName).IsRequired().HasMaxLength(100);
            entity.Property(u => u.LastName).IsRequired().HasMaxLength(100);
            entity.Property(u => u.FatherName).HasMaxLength(100);
            entity.Property(u => u.Email).IsRequired().HasMaxLength(255);
            entity.Property(u => u.PasswordHash).IsRequired().HasMaxLength(255);
            entity.Property(u => u.Position).HasMaxLength(150);
            entity.Property(u => u.PhoneNumber).HasMaxLength(30);
            entity.Property(u => u.IsActive).HasDefaultValue(true);
            entity.Ignore(u => u.FullName);

            entity.HasOne(u => u.Role)
                .WithMany(r => r.Users)
                .HasForeignKey(u => u.RoleId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(u => u.Department)
                .WithMany(d => d.Users)
                .HasForeignKey(u => u.DepartmentId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // Document
        modelBuilder.Entity<Document>(entity =>
        {
            entity.ToTable("documents");
            entity.HasKey(d => d.Id);
            entity.HasIndex(d => d.RegistrationNumber).IsUnique();
            entity.HasIndex(d => d.BarcodeValue).IsUnique();
            entity.HasIndex(d => d.Status);
            entity.HasIndex(d => d.DocumentType);
            entity.HasIndex(d => d.Direction);
            entity.HasIndex(d => d.RegistrationDate);

            entity.Property(d => d.RegistrationNumber).IsRequired().HasMaxLength(50);
            entity.Property(d => d.Title).IsRequired().HasMaxLength(300);
            entity.Property(d => d.Description).HasMaxLength(2000);
            entity.Property(d => d.Content).IsRequired().HasColumnType("longtext");
            entity.Property(d => d.DocumentType).IsRequired().HasMaxLength(50);
            entity.Property(d => d.Direction).IsRequired().HasMaxLength(30).HasDefaultValue("Daxili");
            entity.Property(d => d.Category).HasMaxLength(100);
            entity.Property(d => d.NomenclatureCode).HasMaxLength(50);
            entity.Property(d => d.Status).IsRequired().HasMaxLength(50);
            entity.Property(d => d.Priority).IsRequired().HasMaxLength(30);
            entity.Property(d => d.ExternalSender).HasMaxLength(250);
            entity.Property(d => d.ExternalReceiver).HasMaxLength(250);
            entity.Property(d => d.CustomReceiverDepartment).HasMaxLength(250);
            entity.Property(d => d.DispatchActionType).HasMaxLength(50);
            entity.Property(d => d.BarcodeValue).IsRequired().HasMaxLength(120);
            entity.Property(d => d.QrCodeValue).IsRequired().HasMaxLength(500);
            entity.Property(d => d.CurrentVersion).HasDefaultValue(1);
            entity.Property(d => d.ArchiveFolderCode).HasMaxLength(50);
            entity.Property(d => d.ArchiveReason).HasMaxLength(500);
            entity.HasIndex(d => d.IsArchived);
            entity.HasIndex(d => d.ArchiveFolderCode);

            entity.HasOne(d => d.ArchivedByUser)
                .WithMany()
                .HasForeignKey(d => d.ArchivedByUserId)
                .OnDelete(DeleteBehavior.SetNull);

            entity.HasOne(d => d.SenderDepartment)
                .WithMany()
                .HasForeignKey(d => d.SenderDepartmentId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(d => d.ReceiverDepartment)
                .WithMany()
                .HasForeignKey(d => d.ReceiverDepartmentId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(d => d.CreatedByUser)
                .WithMany()
                .HasForeignKey(d => d.CreatedByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(d => d.AssignedToUser)
                .WithMany()
                .HasForeignKey(d => d.AssignedToUserId)
                .OnDelete(DeleteBehavior.SetNull);
        });

        // DocumentVersion
        modelBuilder.Entity<DocumentVersion>(entity =>
        {
            entity.ToTable("document_versions");
            entity.HasKey(v => v.Id);
            entity.HasIndex(v => new { v.DocumentId, v.VersionNumber }).IsUnique();

            entity.Property(v => v.Title).IsRequired().HasMaxLength(300);
            entity.Property(v => v.Content).IsRequired().HasColumnType("longtext");
            entity.Property(v => v.DocumentType).IsRequired().HasMaxLength(50);
            entity.Property(v => v.Direction).IsRequired().HasMaxLength(30);
            entity.Property(v => v.Category).HasMaxLength(100);
            entity.Property(v => v.NomenclatureCode).HasMaxLength(50);
            entity.Property(v => v.Status).IsRequired().HasMaxLength(50);
            entity.Property(v => v.Priority).IsRequired().HasMaxLength(30);
            entity.Property(v => v.ChangeNote).HasMaxLength(500);

            entity.HasOne(v => v.Document)
                .WithMany(d => d.Versions)
                .HasForeignKey(v => v.DocumentId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(v => v.CreatedByUser)
                .WithMany()
                .HasForeignKey(v => v.CreatedByUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // AuditLog
        modelBuilder.Entity<AuditLog>(entity =>
        {
            entity.ToTable("audit_logs");
            entity.HasKey(a => a.Id);
            entity.HasIndex(a => a.DocumentId);
            entity.HasIndex(a => a.UserId);
            entity.HasIndex(a => a.Action);
            entity.HasIndex(a => a.CreatedAt);

            entity.Property(a => a.Action).IsRequired().HasMaxLength(50);
            entity.Property(a => a.ActionDisplayName).IsRequired().HasMaxLength(100);
            entity.Property(a => a.OldStatus).HasMaxLength(50);
            entity.Property(a => a.NewStatus).HasMaxLength(50);
            entity.Property(a => a.Details).HasMaxLength(1000);
            entity.Property(a => a.IpAddress).HasMaxLength(64);

            entity.HasOne(a => a.Document)
                .WithMany(d => d.AuditLogs)
                .HasForeignKey(a => a.DocumentId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(a => a.User)
                .WithMany()
                .HasForeignKey(a => a.UserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // DocumentApprovalStep
        modelBuilder.Entity<DocumentApprovalStep>(entity =>
        {
            entity.ToTable("document_approval_steps");
            entity.HasKey(s => s.Id);
            entity.HasIndex(s => new { s.DocumentId, s.StepOrder }).IsUnique();
            entity.HasIndex(s => new { s.DocumentId, s.StageNumber });
            entity.HasIndex(s => s.ApproverUserId);
            entity.HasIndex(s => s.Status);

            entity.Property(s => s.StageNumber).HasDefaultValue(1);
            entity.Property(s => s.ExecutionMode).IsRequired().HasMaxLength(20).HasDefaultValue("Sequential");
            entity.Property(s => s.StepTitle).IsRequired().HasMaxLength(150);
            entity.Property(s => s.ActionType).IsRequired().HasMaxLength(50);
            entity.Property(s => s.Status).IsRequired().HasMaxLength(40);
            entity.Property(s => s.Comment).HasMaxLength(1500);
            entity.Property(s => s.ReturnTarget).HasMaxLength(30);
            entity.Property(s => s.SignatureProvider).HasMaxLength(40);
            entity.Property(s => s.SignerIdentifier).HasMaxLength(80);
            entity.Property(s => s.CertificateSerial).HasMaxLength(100);
            entity.Property(s => s.SignatureHash).HasMaxLength(128);

            entity.HasOne(s => s.Document)
                .WithMany(d => d.ApprovalSteps)
                .HasForeignKey(s => s.DocumentId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(s => s.ApproverUser)
                .WithMany()
                .HasForeignKey(s => s.ApproverUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(s => s.CreatedByUser)
                .WithMany()
                .HasForeignKey(s => s.CreatedByUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // DocumentTask
        modelBuilder.Entity<DocumentTask>(entity =>
        {
            entity.ToTable("document_tasks");
            entity.HasKey(t => t.Id);
            entity.HasIndex(t => t.DocumentId);
            entity.HasIndex(t => t.AssignedToUserId);
            entity.HasIndex(t => t.Status);
            entity.HasIndex(t => t.DueDate);

            entity.Property(t => t.ResolutionText).IsRequired().HasMaxLength(2000);
            entity.Property(t => t.Priority).IsRequired().HasMaxLength(30);
            entity.Property(t => t.Status).IsRequired().HasMaxLength(40);
            entity.Property(t => t.ExecutionReport).HasMaxLength(4000);

            entity.HasOne(t => t.Document)
                .WithMany(d => d.Tasks)
                .HasForeignKey(t => t.DocumentId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(t => t.AssignedToUser)
                .WithMany()
                .HasForeignKey(t => t.AssignedToUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(t => t.AssignedByUser)
                .WithMany()
                .HasForeignKey(t => t.AssignedByUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // Notification
        modelBuilder.Entity<Notification>(entity =>
        {
            entity.ToTable("notifications");
            entity.HasKey(n => n.Id);
            entity.HasIndex(n => new { n.UserId, n.IsRead });
            entity.HasIndex(n => n.CreatedAt);

            entity.Property(n => n.Title).IsRequired().HasMaxLength(200);
            entity.Property(n => n.Message).IsRequired().HasMaxLength(1000);
            entity.Property(n => n.Type).IsRequired().HasMaxLength(40);
            entity.Property(n => n.ActionUrl).HasMaxLength(250);

            entity.HasOne(n => n.User)
                .WithMany()
                .HasForeignKey(n => n.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        // DocumentAttachment
        modelBuilder.Entity<DocumentAttachment>(entity =>
        {
            entity.ToTable("document_attachments");
            entity.HasKey(a => a.Id);
            entity.HasIndex(a => a.DocumentId);

            entity.Property(a => a.OriginalFileName).IsRequired().HasMaxLength(260);
            entity.Property(a => a.StoredFileName).IsRequired().HasMaxLength(260);
            entity.Property(a => a.RelativePath).IsRequired().HasMaxLength(500);
            entity.Property(a => a.ContentType).IsRequired().HasMaxLength(150);
            entity.Property(a => a.FileExtension).IsRequired().HasMaxLength(20);
            entity.Property(a => a.Sha256Hash).IsRequired().HasMaxLength(64);

            entity.HasOne(a => a.Document)
                .WithMany(d => d.Attachments)
                .HasForeignKey(a => a.DocumentId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(a => a.UploadedByUser)
                .WithMany()
                .HasForeignKey(a => a.UploadedByUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // RolePermission
        modelBuilder.Entity<RolePermission>(entity =>
        {
            entity.ToTable("role_permissions");
            entity.HasKey(rp => rp.Id);
            entity.HasIndex(rp => new { rp.RoleId, rp.Permission }).IsUnique();
            entity.Property(rp => rp.Permission).IsRequired().HasMaxLength(50);

            entity.HasOne(rp => rp.Role)
                .WithMany(r => r.RolePermissions)
                .HasForeignKey(rp => rp.RoleId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        // SystemSetting
        modelBuilder.Entity<SystemSetting>(entity =>
        {
            entity.ToTable("system_settings");
            entity.HasKey(s => s.Key);
            entity.Property(s => s.Key).IsRequired().HasMaxLength(100);
            entity.Property(s => s.Value).IsRequired().HasMaxLength(500);
            entity.Property(s => s.Description).HasMaxLength(300);
        });

        // Seed Data: Roles
        modelBuilder.Entity<Role>().HasData(
            new Role
            {
                Id = 1,
                Name = "Admin",
                DisplayName = "Sistem Administratoru",
                Description = "Sistem ayarları, istifadəçilər, rollar və struktur bölmələrinin tam idarəedilməsi."
            },
            new Role
            {
                Id = 2,
                Name = "Rəhbərlik",
                DisplayName = "Komitə və İdarə Rəhbərliyi",
                Description = "Sənədlərə dərkənar qoyulması, imzalanması, təsdiqi və icraya nəzarət."
            },
            new Role
            {
                Id = 3,
                Name = "İcraçı",
                DisplayName = "Gömrük Əməkdaşı (İcraçı)",
                Description = "Təyin olunmuş sənədlərin icrası, cavab layihələrinin hazırlanması və göndərilməsi."
            },
            new Role
            {
                Id = 4,
                Name = "Kargüzar",
                DisplayName = "Kargüzarlıq Mütəxəssisi",
                Description = "Daxil olan və xaric olan sənədlərin qeydiyyatı, yönləndirilməsi və arxivləşdirilməsi."
            }
        );

        // Seed Data: DGK Struktur Bölmələri
        var seedDate = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc);

        modelBuilder.Entity<Department>().HasData(
            new Department
            {
                Id = 1,
                Code = "DGK-RH",
                Name = "Rəhbərlik və Katiblik",
                Description = "Dövlət Gömrük Komitəsinin rəhbərliyi və komitə katibliyi.",
                IsActive = true,
                CreatedAt = seedDate
            },
            new Department
            {
                Id = 2,
                Code = "DGK-KG",
                Name = "Ümumi işlər və Kargüzarlıq İdarəsi",
                Description = "Daxil olan və xaric olan rəsmi sənədlərin qeydiyyatı və kargüzarlıq nəzarəti.",
                IsActive = true,
                CreatedAt = seedDate
            },
            new Department
            {
                Id = 3,
                Code = "DGK-GM",
                Name = "Gömrük Nəzarətinin Təşkili Baş İdarəsi",
                Description = "Gömrük nəzarəti, sərhəd-keçid prosedurları və risklərin idarə edilməsi.",
                IsActive = true,
                CreatedAt = seedDate
            },
            new Department
            {
                Id = 4,
                Code = "DGK-TF",
                Name = "Tarif və Gömrük Dəyəri Baş İdarəsi",
                Description = "Gömrük rüsumları, tarif tənzimlənməsi və mal nomenklaturası.",
                IsActive = true,
                CreatedAt = seedDate
            },
            new Department
            {
                Id = 5,
                Code = "DGK-HT",
                Name = "Hüquq və Təhqiqat Baş İdarəsi",
                Description = "Hüquqi təminat, normativ aktların ekspertizası və gömrük hüquqpozmaları.",
                IsActive = true,
                CreatedAt = seedDate
            },
            new Department
            {
                Id = 6,
                Code = "DGK-IT",
                Name = "İnformasiya Texnologiyaları və Rəqəmsallaşma Baş İdarəsi",
                Description = "Elektron gömrük xidmətləri, ESD infrastrukturu və informasiya təhlükəsizliyi.",
                IsActive = true,
                CreatedAt = seedDate
            },
            new Department
            {
                Id = 7,
                Code = "DGK-BG",
                Name = "Bakı Baş Gömrük İdarəsi",
                Description = "Bakı şəhəri üzrə gömrük rəsmiləşdirilməsi və nəzarət əməliyyatları.",
                IsActive = true,
                CreatedAt = seedDate
            },
            new Department
            {
                Id = 8,
                Code = "DGK-HG",
                Name = "Hava Nəqliyyatında Baş Gömrük İdarəsi",
                Description = "Beynəlxalq hava limanlarında gömrük nəzarəti və sərnişin/yük rəsmiləşdirilməsi.",
                IsActive = true,
                CreatedAt = seedDate
            }
        );
    }
}
