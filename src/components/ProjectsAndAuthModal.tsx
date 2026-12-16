import { Cloud, FolderOpen, HardDrive, KeyRound, LogOut, Plus, Save, Trash2, User } from 'lucide-react';
import { useState } from 'react';
import type { AuthUser, Language, ProjectRecord } from '../types/studio';

interface CloudProjectSummary {
  id: string;
  localId: string;
  name: string;
  updatedAt: string;
  settingsJson: unknown;
}

interface ProjectsAndAuthPanelProps {
  lang: Language;
  currentProjectName: string;
  onChangeProjectName: (name: string) => void;
  localProjects: ProjectRecord[];
  onSaveLocal: () => void;
  onLoadLocal: (projectId: string) => void;
  onDeleteLocal: (projectId: string) => void;
  onNewProject: () => void;
  authUser: AuthUser | null;
  authToken: string | null;
  cloudProjects: CloudProjectSummary[];
  onAuthSuccess: (user: AuthUser, token: string) => void;
  onLogout: () => void;
  onSyncCurrentToCloud: () => Promise<void>;
  onApplyCloudSettings: (proj: CloudProjectSummary) => void;
}

export function ProjectsAndAuthPanel({
  lang,
  currentProjectName,
  onChangeProjectName,
  localProjects,
  onSaveLocal,
  onLoadLocal,
  onDeleteLocal,
  onNewProject,
  authUser,
  cloudProjects,
  onAuthSuccess,
  onLogout,
  onSyncCurrentToCloud,
  onApplyCloudSettings,
}: ProjectsAndAuthPanelProps) {
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [recoveryKeyInput, setRecoveryKeyInput] = useState('');
  const [issuedRecoveryKey, setIssuedRecoveryKey] = useState<string | null>(null);
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmitAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthMsg(null);
    setBusy(true);

    try {
      if (authMode === 'register') {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, name, password }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Registration failed');
        setIssuedRecoveryKey(data.recoveryKey);
        onAuthSuccess(data.user, data.token);
      } else if (authMode === 'login') {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Login failed');
        onAuthSuccess(data.user, data.token);
      } else {
        const res = await fetch('/api/auth/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email,
            recoveryKey: recoveryKeyInput,
            newPassword: password,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Password reset failed');
        setAuthMsg(
          lang === 'ar'
            ? 'تم تحديث كلمة المرور بنجاح. يمكنك تسجيل الدخول الآن.'
            : 'Password updated successfully. You can now log in.'
        );
        setAuthMode('login');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
      {/* Local Projects (IndexedDB) */}
      <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#22242A] p-3.5 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 pb-3 border-b border-slate-200 dark:border-white/10">
          <div className="flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-cyan-600 dark:text-[#1AE1EE]" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'مشاريعك المحفوظة محلياً (IndexedDB)' : 'Local Projects (IndexedDB)'}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onNewProject}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#282A30] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-[#32353E]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'مشروع جديد' : 'New Project'}</span>
            </button>
            <button
              type="button"
              onClick={onSaveLocal}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-cyan-600 dark:bg-[#1AE1EE] px-3 py-1.5 text-xs font-bold text-white dark:text-[#05080D] hover:bg-cyan-500 dark:hover:bg-[#3CEBF6]"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'حفظ المشروع الحالي' : 'Save Current'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3">
          <label htmlFor="project-name-input" className="text-xs text-slate-600 dark:text-slate-400 shrink-0">
            {lang === 'ar' ? 'اسم المشروع:' : 'Project Name:'}
          </label>
          <input
            id="project-name-input"
            type="text"
            value={currentProjectName}
            onChange={(e) => onChangeProjectName(e.target.value)}
            className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-[#263042] bg-slate-50 dark:bg-[#0B0E14] px-3 py-2 sm:py-1.5 text-base sm:text-xs text-slate-900 dark:text-slate-100 focus:border-cyan-600 dark:focus:border-sky-500 focus:outline-none"
          />
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-400">
          {lang === 'ar'
            ? 'جميع الملفات الصوتية والفيديو تبقى داخل جهازك فقط ولا يتم رفعها للخادم تلقائياً.'
            : 'All audio and video files stay strictly inside your browser IndexedDB and are never uploaded automatically.'}
        </p>

        {localProjects.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 dark:border-[#263042] p-5 sm:p-6 text-center text-xs text-slate-500 dark:text-slate-400">
            {lang === 'ar'
              ? 'لا توجد مشاريع محفوظة محلياً حتى الآن. اضغط "حفظ المشروع الحالي" لحفظ عملك.'
              : 'No locally saved projects yet. Click "Save Current" to store your timeline and audio files.'}
          </div>
        ) : (
          <div className="space-y-2">
            {localProjects.map((proj) => (
              <div
                key={proj.id}
                className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-3 rounded-lg border border-slate-200 dark:border-[#263042] bg-slate-50 dark:bg-[#0F141D] px-3 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{proj.name}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {proj.clips.length} {lang === 'ar' ? 'مقاطع' : 'clips'} ·{' '}
                    {new Date(proj.updatedAt).toLocaleString(lang === 'ar' ? 'ar' : 'en')}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onLoadLocal(proj.id)}
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700"
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-cyan-600 dark:text-sky-400" />
                    <span>{lang === 'ar' ? 'فتح' : 'Open'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteLocal(proj.id)}
                    aria-label={`Delete project ${proj.name}`}
                    className="flex h-[38px] w-[38px] items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-red-500 hover:border-red-500/40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Optional Account & PostgreSQL Settings Sync */}
      <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#22242A] p-3.5 sm:p-5 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-white/10">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-cyan-600 dark:text-[#1AE1EE]" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'حساب اختياري ومزامنة الإعدادات' : 'Optional Account & Settings Sync'}
            </h2>
          </div>
          {authUser && (
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'خروج' : 'Logout'}</span>
            </button>
          )}
        </div>

        {issuedRecoveryKey && (
          <div className="rounded-lg border border-amber-500/50 bg-amber-50 dark:bg-amber-950/40 p-3 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
              <KeyRound className="w-3.5 h-3.5" />
              <span>
                {lang === 'ar'
                  ? 'مفتاح استعادة كلمة المرور (احفظه الآن):'
                  : 'Password Recovery Key (save this once):'}
              </span>
            </div>
            <div className="font-mono text-sm font-bold text-slate-900 dark:text-white select-all">{issuedRecoveryKey}</div>
          </div>
        )}

        {authUser ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-slate-200 dark:border-[#263042] bg-slate-50 dark:bg-[#0F141D] p-3 text-xs">
              <div className="font-semibold text-slate-900 dark:text-slate-100">{authUser.name}</div>
              <div className="text-slate-500 dark:text-slate-400 mt-0.5">{authUser.email}</div>
            </div>

            <button
              type="button"
              onClick={onSyncCurrentToCloud}
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-600 dark:bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-500 dark:hover:bg-sky-500"
            >
              <Cloud className="w-4 h-4" />
              <span>
                {lang === 'ar'
                  ? 'حفظ إعدادات المشروع الحالي على الحساب'
                  : 'Sync Current Project Settings to Account'}
              </span>
            </button>

            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {lang === 'ar' ? 'المشاريع المحفوظة في الحساب:' : 'Synced Account Projects:'}
              </div>
              {cloudProjects.length === 0 ? (
                <div className="text-xs text-slate-500">
                  {lang === 'ar' ? 'لا توجد إعدادات مشاريع محفوظة في الحساب بعد.' : 'No synced projects yet.'}
                </div>
              ) : (
                cloudProjects.map((cp) => (
                  <div
                    key={cp.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-[#263042] bg-slate-50 dark:bg-[#0F141D] px-3 py-2 text-xs"
                  >
                    <span className="text-slate-800 dark:text-slate-200 truncate">{cp.name}</span>
                    <button
                      type="button"
                      onClick={() => onApplyCloudSettings(cp)}
                      className="rounded bg-slate-200 dark:bg-slate-800 px-2.5 py-1 text-cyan-700 dark:text-sky-300 hover:bg-slate-300 dark:hover:bg-slate-700 shrink-0"
                    >
                      {lang === 'ar' ? 'استعادة الإعدادات' : 'Restore'}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmitAuth} className="space-y-3">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-[#0B0E14] p-1 border border-slate-200 dark:border-[#263042]">
              {(
                [
                  { id: 'login', ar: 'دخول', en: 'Login' },
                  { id: 'register', ar: 'حساب جديد', en: 'Register' },
                  { id: 'reset', ar: 'استعادة', en: 'Recover' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setAuthMode(tab.id);
                    setAuthError(null);
                    setAuthMsg(null);
                  }}
                  className={`flex-1 min-h-[36px] rounded-md py-1.5 text-xs font-medium transition-colors ${
                    authMode === tab.id
                      ? 'bg-cyan-600 dark:bg-[#1AE1EE] text-white dark:text-[#05080D] font-bold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {lang === 'ar' ? tab.ar : tab.en}
                </button>
              ))}
            </div>

            {authMode === 'register' && (
              <label className="block space-y-1">
                <span className="text-xs text-slate-700 dark:text-slate-300">{lang === 'ar' ? 'الاسم' : 'Name'}</span>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-[#18191D] px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-slate-100"
                />
              </label>
            )}

            <label className="block space-y-1">
              <span className="text-xs text-slate-700 dark:text-slate-300">{lang === 'ar' ? 'البريد الإلكتروني' : 'Email'}</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-[#18191D] px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-slate-100"
              />
            </label>

            {authMode === 'reset' && (
              <label className="block space-y-1">
                <span className="text-xs text-slate-700 dark:text-slate-300">
                  {lang === 'ar' ? 'مفتاح الاستعادة (ASP-...)' : 'Recovery Key (ASP-...)'}
                </span>
                <input
                  type="text"
                  required
                  value={recoveryKeyInput}
                  onChange={(e) => setRecoveryKeyInput(e.target.value)}
                  placeholder="ASP-XXXX-XXXX-XXXX"
                  className="w-full rounded-lg border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-[#18191D] px-3 py-2 text-base sm:text-xs font-mono text-slate-900 dark:text-slate-100"
                />
              </label>
            )}

            <label className="block space-y-1">
              <span className="text-xs text-slate-700 dark:text-slate-300">
                {authMode === 'reset'
                  ? lang === 'ar'
                    ? 'كلمة المرور الجديدة'
                    : 'New Password'
                  : lang === 'ar'
                    ? 'كلمة المرور'
                    : 'Password'}
              </span>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-[#18191D] px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-slate-100"
              />
            </label>

            {authError && (
              <div role="alert" className="rounded-lg border border-red-500/40 bg-red-50 dark:bg-red-950/40 p-2.5 text-xs text-red-700 dark:text-red-200">
                {authError}
              </div>
            )}
            {authMsg && (
              <div className="rounded-lg border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 p-2.5 text-xs text-emerald-700 dark:text-emerald-200">
                {authMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[42px] rounded-lg bg-cyan-600 dark:bg-[#1AE1EE] py-2 text-xs font-bold text-white dark:text-[#05080D] hover:bg-cyan-500 dark:hover:bg-[#3CEBF6] disabled:opacity-50"
            >
              {busy
                ? lang === 'ar'
                  ? 'جاري المعالجة...'
                  : 'Working...'
                : authMode === 'register'
                  ? lang === 'ar'
                    ? 'إنشاء حساب مجاني'
                    : 'Create Free Account'
                  : authMode === 'reset'
                    ? lang === 'ar'
                      ? 'تغيير كلمة المرور'
                      : 'Reset Password'
                    : lang === 'ar'
                      ? 'تسجيل الدخول'
                      : 'Sign In'}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
