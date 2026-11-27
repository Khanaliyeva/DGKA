export const PASSWORD_RULES = [
  {
    id: 'minLength',
    label: 'Minimum 8 simvol',
    test: (pwd) => pwd.length >= 8,
  },
  {
    id: 'uppercase',
    label: 'Ən azı 1 böyük hərf (A–Z)',
    test: (pwd) => /[A-Z]/.test(pwd),
  },
  {
    id: 'lowercase',
    label: 'Ən azı 1 kiçik hərf (a–z)',
    test: (pwd) => /[a-z]/.test(pwd),
  },
  {
    id: 'digit',
    label: 'Ən azı 1 rəqəm (0–9)',
    test: (pwd) => /[0-9]/.test(pwd),
  },
  {
    id: 'special',
    label: 'Ən azı 1 xüsusi simvol (!@#$%^&* və s.)',
    test: (pwd) => /[^a-zA-Z0-9]/.test(pwd),
  },
]

export function evaluatePassword(password = '') {
  const results = PASSWORD_RULES.map((rule) => ({
    ...rule,
    passed: rule.test(password),
  }))

  const passedCount = results.filter((r) => r.passed).length
  const totalCount = results.length
  const isValid = passedCount === totalCount

  let strengthLabel = 'Zəif'
  let strengthColor = 'bg-rose-500'
  let textColor = 'text-rose-600'

  if (password.length === 0) {
    strengthLabel = 'Daxil edilməyib'
    strengthColor = 'bg-slate-200'
    textColor = 'text-slate-400'
  } else if (passedCount <= 2) {
    strengthLabel = 'Çox zəif'
    strengthColor = 'bg-rose-500'
    textColor = 'text-rose-600'
  } else if (passedCount === 3) {
    strengthLabel = 'Orta'
    strengthColor = 'bg-amber-500'
    textColor = 'text-amber-600'
  } else if (passedCount === 4) {
    strengthLabel = 'Yaxşı'
    strengthColor = 'bg-sky-500'
    textColor = 'text-sky-600'
  } else if (passedCount === 5) {
    strengthLabel = 'Güclü'
    strengthColor = 'bg-emerald-600'
    textColor = 'text-emerald-700'
  }

  return {
    results,
    passedCount,
    totalCount,
    isValid,
    strengthLabel,
    strengthColor,
    textColor,
  }
}
