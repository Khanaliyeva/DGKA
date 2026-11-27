import { CheckCircle2, Circle, ShieldCheck, ShieldAlert } from 'lucide-react'
import { evaluatePassword } from '../utils/passwordPolicy'

export default function PasswordStrengthIndicator({ password }) {
  const evaluation = evaluatePassword(password)
  const percentage = Math.round((evaluation.passedCount / evaluation.totalCount) * 100)

  return (
    <div className="mt-2.5 rounded-xl border border-slate-200 bg-slate-50/90 p-3.5">
      <div className="mb-2 flex items-center justify-between text-xs font-semibold">
        <span className="flex items-center gap-1.5 text-slate-700">
          {evaluation.isValid ? (
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
          ) : (
            <ShieldAlert className="h-4 w-4 text-slate-500" />
          )}
          Şifrə təhlükəsizlik tələbləri
        </span>
        <span className={evaluation.textColor}>
          {evaluation.strengthLabel} ({evaluation.passedCount}/{evaluation.totalCount})
        </span>
      </div>

      {/* Progress bar */}
      <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
        <div
          className={`h-full rounded-full transition-all duration-300 ${evaluation.strengthColor}`}
          style={{ width: `${percentage}%` }}
        />
      </div>

      {/* Live checklist */}
      <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        {evaluation.results.map((rule) => (
          <li
            key={rule.id}
            className={`flex items-center gap-2 text-xs transition-colors ${
              rule.passed ? 'font-medium text-emerald-700' : 'text-slate-500'
            }`}
          >
            {rule.passed ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            ) : (
              <Circle className="h-3.5 w-3.5 shrink-0 text-slate-300" />
            )}
            <span>{rule.label}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
