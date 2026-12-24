namespace DgkEsd.Api.Models;

/// <summary>
/// ESD sənəd modulları üçün rəsmi kataloq dəyərləri.
/// </summary>
public static class DocumentConstants
{
    public static readonly string[] DocumentTypes =
    {
        "Əmr",
        "Məktub",
        "Protokol",
        "Müqavilə",
        "Akt"
    };

    public static readonly string[] Directions =
    {
        "Daxil olan",
        "Çıxan",
        "Daxili"
    };

    public static readonly string[] Statuses =
    {
        "Qaralama",
        "Razılaşdırmada",
        "İcrada",
        "Təsdiqlənmiş",
        "Təsdiqləndi / İmzalandı",
        "Arxiv"
    };

    public static readonly string[] Priorities =
    {
        "Adi",
        "Təcili",
        "Məxfi"
    };

    public static readonly IReadOnlyList<(string Code, string Name)> NomenclatureCatalog = new[]
    {
        ("01-01", "Rəhbərlik əmrləri və sərəncamları"),
        ("02-04", "Gömrük nəzarəti və bəyannamə yazışmaları"),
        ("03-02", "Tarif tənzimlənməsi və rüsum məsələləri"),
        ("04-05", "Hüquqi ekspertiza, protokollar və aktlar"),
        ("05-03", "Təsərrüfat və satınalma müqavilələri"),
        ("06-01", "İnformasiya texnologiyaları və rəqəmsallaşma"),
        ("07-08", "Vətəndaş və sahibkar müraciətləri")
    };

    public static class AuditActions
    {
        public const string Created = "Created";
        public const string Viewed = "Viewed";
        public const string Updated = "Updated";
        public const string StatusChanged = "StatusChanged";
        public const string WorkflowCreated = "WorkflowCreated";
        public const string WorkflowApproved = "WorkflowApproved";
        public const string WorkflowReviewed = "WorkflowReviewed";
        public const string WorkflowSigned = "WorkflowSigned";
        public const string WorkflowNotified = "WorkflowNotified";
        public const string WorkflowRejected = "WorkflowRejected";
        public const string WorkflowReturned = "WorkflowReturned";
        public const string WorkflowForwarded = "WorkflowForwarded";
        public const string WorkflowStepAdded = "WorkflowStepAdded";
        public const string WorkflowStepUpdated = "WorkflowStepUpdated";
        public const string TaskAssigned = "TaskAssigned";
        public const string TaskAccepted = "TaskAccepted";
        public const string TaskUpdated = "TaskUpdated";
        public const string TaskCompleted = "TaskCompleted";
        public const string AttachmentUploaded = "AttachmentUploaded";
        public const string AttachmentDeleted = "AttachmentDeleted";
        public const string DocumentArchived = "DocumentArchived";
        public const string DocumentRestored = "DocumentRestored";
        public const string ExternalIngested = "ExternalIngested";
        public const string PdfExported = "PdfExported";
        public const string QrPdfOpened = "QrPdfOpened";

        public static string GetDisplayName(string action) => action switch
        {
            Created => "Yaradıldı",
            Viewed => "Baxıldı",
            Updated => "Redaktə edildi",
            StatusChanged => "Status dəyişdirildi",
            WorkflowCreated => "Marşrut təyin edildi",
            WorkflowApproved => "Razılıq verildi",
            WorkflowReviewed => "Rəy / Məlumat təsdiqləndi",
            WorkflowSigned => "Elektron imza ilə imzalandı",
            WorkflowNotified => "Məlumatla tanış olundu",
            WorkflowRejected => "Geri qaytarıldı (Yaradana)",
            WorkflowReturned => "Əvvəlki mərhələyə geri qaytarıldı",
            WorkflowForwarded => "Başqa əməkdaşa yönləndirildi",
            WorkflowStepAdded => "Marşruta yeni mərhələ əlavə edildi",
            WorkflowStepUpdated => "Marşrut mərhələsi redaktə edildi",
            TaskAssigned => "Dərkənar / Tapşırıq təyin edildi",
            TaskAccepted => "Tapşırıq qəbul edildi",
            TaskUpdated => "İcra hesabatı yeniləndi",
            TaskCompleted => "Tapşırıq tamamlandı",
            AttachmentUploaded => "Fayl əlavə edildi",
            AttachmentDeleted => "Fayl silindi",
            DocumentArchived => "Elektron arxivə köçürüldü",
            DocumentRestored => "Arxivdən bərpa edildi",
            ExternalIngested => "Xarici sistemdən qəbul edildi",
            PdfExported => "PDF çıxarışı yaradıldı / baxıldı",
            QrPdfOpened => "QR kod ilə PDF açıldı",
            _ => action
        };
    }

    public static readonly string[] ApprovalActionTypes = { "Razılıq", "Rəy", "İmza", "Məlumatlandırma", "Viza", "Razılaşdırma", "Təsdiq" };
    public static readonly string[] DispatchActionTypes = { "Məlumatlandırma", "Razılıq", "Rəy" };
    public static readonly string[] WorkflowExecutionModes = { "Sequential", "Parallel" };
    public static readonly string[] SignatureProviders = { "SİMA", "Asan İmza" };
    public static readonly string[] TaskPriorities = { "Adi", "Yüksək", "Təcili" };
    public static readonly string[] TaskStatuses = { "Yeni", "Qəbul edilib", "İcradadır", "Tamamlandı" };
}
