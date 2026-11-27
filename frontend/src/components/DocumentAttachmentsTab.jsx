import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  File,
  FileImage,
  FileSpreadsheet,
  FileText,
  Paperclip,
  Trash2,
  UploadCloud,
} from 'lucide-react'
import {
  deleteDocumentAttachment,
  downloadDocumentAttachment,
  getDocumentAttachments,
  uploadDocumentAttachment,
} from '../api/workflow'
import { formatDateTime } from '../utils/documentBadges'
import { useAuth } from '../context/useAuth'

const ACCEPTED_EXTENSIONS = '.pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.webp'

function formatFileSize(bytes) {
  if (!bytes) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function getFileIcon(ext) {
  const lower = (ext || '').toLowerCase()
  if (['.png', '.jpg', '.jpeg', '.webp'].includes(lower)) {
    return { icon: FileImage, color: 'bg-purple-100 text-purple-700' }
  }
  if (['.xls', '.xlsx'].includes(lower)) {
    return { icon: FileSpreadsheet, color: 'bg-emerald-100 text-emerald-700' }
  }
  if (lower === '.pdf') {
    return { icon: FileText, color: 'bg-rose-100 text-rose-700' }
  }
  if (['.doc', '.docx'].includes(lower)) {
    return { icon: FileText, color: 'bg-sky-100 text-sky-700' }
  }
  return { icon: File, color: 'bg-slate-100 text-slate-600' }
}

function isPreviewable(ext) {
  return ['.pdf', '.png', '.jpg', '.jpeg', '.webp'].includes((ext || '').toLowerCase())
}

export default function DocumentAttachmentsTab({ documentId, exportRestricted = false, onChanged }) {
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('Create')
  const canDelete = hasPermission('Delete')
  const fileInputRef = useRef(null)
  const [attachments, setAttachments] = useState([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [uploadPercent, setUploadPercent] = useState(0)
  const [dragActive, setDragActive] = useState(false)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [busyId, setBusyId] = useState(null)

  useEffect(() => {
    let active = true
    getDocumentAttachments(documentId)
      .then((data) => {
        if (active) setAttachments(data || [])
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.message || 'Fayl əlavələri yüklənə bilmədi.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [documentId])

  const handleFileUpload = async (file) => {
    if (!file) return
    setError('')
    setSuccessMsg('')
    setUploading(true)
    setUploadPercent(0)

    try {
      const created = await uploadDocumentAttachment(documentId, file, (evt) => {
        if (evt.total) {
          setUploadPercent(Math.round((evt.loaded * 100) / evt.total))
        }
      })
      setAttachments((prev) => [created, ...prev])
      setSuccessMsg(`"${created.originalFileName}" uğurla yükləndi.`)
      onChanged?.()
    } catch (err) {
      setError(err.response?.data?.message || 'Fayl yüklənərkən xəta baş verdi.')
    } finally {
      setUploading(false)
      setUploadPercent(0)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleDrop = (e) => {
    e.preventDefault()
    setDragActive(false)
    const file = e.dataTransfer?.files?.[0]
    if (file) handleFileUpload(file)
  }

  const handleDownload = async (item, inline = false) => {
    setError('')
    setBusyId(item.id)
    try {
      await downloadDocumentAttachment(documentId, item.id, item.originalFileName, inline)
    } catch (err) {
      setError(err.response?.data?.message || 'Fayl açılarkən/yüklənərkən xəta baş verdi.')
    } finally {
      setBusyId(null)
    }
  }

  const handleDelete = async (item) => {
    if (!window.confirm(`"${item.originalFileName}" faylını silmək istədiyinizə əminsiniz?`)) {
      return
    }
    setError('')
    setSuccessMsg('')
    setBusyId(item.id)
    try {
      await deleteDocumentAttachment(documentId, item.id)
      setAttachments((prev) => prev.filter((a) => a.id !== item.id))
      setSuccessMsg(`"${item.originalFileName}" silindi.`)
      onChanged?.()
    } catch (err) {
      setError(err.response?.data?.message || 'Fayl silinərkən xəta baş verdi.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
      <div>
        <h3 className="flex items-center gap-2 text-base font-bold text-dgk-navy">
          <Paperclip className="h-4.5 w-4.5 text-dgk-gold" />
          Fayl Əlavələri
        </h3>
        <p className="text-xs text-slate-500">
          PDF, DOCX, XLSX və şəkil faylları (maks. 25 MB) • SHA-256 bütövlük nəzarəti
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-medium text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Drag & Drop Upload Zone */}
      {canCreate && (
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setDragActive(true)
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          onClick={() => !uploading && fileInputRef.current?.click()}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition ${
            dragActive
              ? 'border-dgk-accent bg-sky-50/70'
              : 'border-slate-300 bg-slate-50/60 hover:border-dgk-navy/50 hover:bg-slate-50'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_EXTENSIONS}
            onChange={(e) => handleFileUpload(e.target.files?.[0])}
            className="hidden"
          />
          <div className="mb-2.5 flex h-11 w-11 items-center justify-center rounded-2xl bg-dgk-navy/10 text-dgk-navy">
            <UploadCloud className="h-6 w-6" />
          </div>
          <p className="text-sm font-semibold text-dgk-navy">
            {uploading
              ? `Fayl yüklənir... (${uploadPercent}%)`
              : 'Faylı buraya sürükləyin və ya seçmək üçün klikləyin'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Dəstəklənən formatlar: PDF, DOC, DOCX, XLS, XLSX, PNG, JPG, WEBP (maksimum 25 MB)
          </p>
          {uploading && (
            <div className="mt-3 h-1.5 w-48 overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-dgk-navy transition-all"
                style={{ width: `${uploadPercent}%` }}
              />
            </div>
          )}
        </div>
      )}

      {/* Attachment List */}
      {loading ? (
        <div className="py-8 text-center text-xs text-slate-500">Fayl siyahısı yüklənir...</div>
      ) : attachments.length === 0 ? (
        <div className="rounded-xl bg-slate-50 py-8 text-center text-xs text-slate-500">
          Bu sənədə hələ fayl əlavə edilməyib.
        </div>
      ) : (
        <div className="space-y-2.5">
          {attachments.map((item) => {
            const { icon: Icon, color } = getFileIcon(item.fileExtension)
            const canPreview = isPreviewable(item.fileExtension)

            return (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${color}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {item.originalFileName}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatFileSize(item.fileSizeBytes)} • Yüklədi:{' '}
                      <strong>{item.uploadedByUserName}</strong> • {formatDateTime(item.uploadedAt)}
                    </p>
                    <p className="truncate font-mono text-[10px] text-slate-400">
                      SHA-256: {item.sha256Hash}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {canPreview && (
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleDownload(item, true)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-dgk-navy hover:border-dgk-accent hover:bg-sky-50"
                      title="Yeni tabda aç"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Aç
                    </button>
                  )}
                  {!exportRestricted && (
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleDownload(item, false)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      title="Yüklə"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Yüklə
                    </button>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleDelete(item)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                      title="Sil"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
