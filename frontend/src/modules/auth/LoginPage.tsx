import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Globe, ShieldCheck, Wifi, WifiOff } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNetwork } from '../../context/NetworkContext';
import { useI18n } from '../../i18n';
import { ApiError } from '../../lib/apiClient';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { FormInput } from '../../components/ui/FormField';

export function LoginPage() {
  const { t, language, setLanguage } = useI18n();
  const { signIn, isAuthenticated, loading } = useAuth();
  const { apiReachable, apiHealth } = useNetwork();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!loading && isAuthenticated) {
    const redirectTo =
      (location.state as { from?: string } | null)?.from || '/';
    return <Navigate to={redirectTo} replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!email.includes('@') || password.length < 8) {
      setErrorMsg(
        'Enter a valid email address and a password of at least 8 characters.'
      );
      return;
    }

    setSubmitting(true);
    try {
      await signIn(email.trim(), password);
      const redirectTo =
        (location.state as { from?: string } | null)?.from || '/';
      navigate(redirectTo, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Unable to complete sign-in');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-between bg-gradient-to-br from-[#F6F7F4] via-[#EEF3EC] to-[#E5EDE4] px-4 py-6 sm:px-6">
      {/* Top Bar: Branding & Language Selector */}
      <div className="mx-auto flex w-full max-w-md items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1B4332] shadow-xs">
            <img
              src="/icons/icon-192.svg"
              alt="AGFMS logo"
              className="h-6 w-6"
            />
          </div>
          <div>
            <p className="text-sm font-bold text-[#132A1F]">{t.app.shortName}</p>
            <p className="text-[11px] text-[#54625A]">{t.app.locationBadge}</p>
          </div>
        </div>

        <div
          role="group"
          aria-label={t.topbar.languageLabel}
          className="inline-flex items-center rounded-xl border border-[#DCE2D7] bg-white p-0.5 shadow-2xs"
        >
          <Globe
            className="mx-1.5 h-3.5 w-3.5 text-[#54625A]"
            aria-hidden="true"
          />
          <button
            type="button"
            onClick={() => setLanguage('en')}
            className={`min-h-[30px] rounded-lg px-2 text-xs font-semibold cursor-pointer ${
              language === 'en'
                ? 'bg-[#1B4332] text-white'
                : 'text-[#54625A] hover:text-[#132A1F]'
            }`}
          >
            EN
          </button>
          <button
            type="button"
            onClick={() => setLanguage('am')}
            className={`min-h-[30px] rounded-lg px-2 text-xs font-semibold cursor-pointer ${
              language === 'am'
                ? 'bg-[#1B4332] text-white'
                : 'text-[#54625A] hover:text-[#132A1F]'
            }`}
          >
            አማ
          </button>
        </div>
      </div>

      {/* Login Card */}
      <div className="mx-auto my-8 w-full max-w-md">
        <Card padding="lg">
          <div className="mb-6 space-y-2 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#1B4332] text-[#FDE68A]">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="text-xl font-bold text-[#132A1F]">{t.auth.title}</h1>
            <p className="text-xs leading-relaxed text-[#54625A]">
              {t.auth.subtitle}
            </p>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <FormInput
              id="login-email"
              type="email"
              label={t.auth.emailLabel}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="manager@agarogoatfarm.et"
              autoComplete="email"
              required
            />

            <div className="relative">
              <FormInput
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                label={t.auth.passwordLabel}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
                className="pr-16"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-[34px] inline-flex min-h-[30px] items-center gap-1 rounded-md px-2 text-xs font-medium text-[#54625A] hover:bg-[#F6F7F4] hover:text-[#132A1F] cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {showPassword ? t.auth.hidePassword : t.auth.showPassword}
                </span>
              </button>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-[#FECACA] bg-[#FEE2E2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]"
              >
                {errorMsg}
              </div>
            )}

            <Button
              type="submit"
              variant="primary"
              className="w-full"
              loading={submitting}
            >
              {submitting ? t.auth.signingIn : t.auth.submitButton}
            </Button>
          </form>

          <div className="mt-5 space-y-2 rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-3 text-xs text-[#54625A]">
            <p>{t.auth.note}</p>
            <div className="flex items-center justify-between border-t border-[#ECEFE8] pt-2 text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-medium">
                {apiReachable ? (
                  <Wifi className="h-3.5 w-3.5 text-[#2D6A4F]" aria-hidden="true" />
                ) : (
                  <WifiOff className="h-3.5 w-3.5 text-[#B45309]" aria-hidden="true" />
                )}
                {apiReachable ? t.dashboard.reachable : t.dashboard.unreachable}
              </span>
              <span className="font-medium text-[#132A1F]">
                {apiHealth?.database.status === 'connected'
                  ? t.dashboard.connected
                  : t.dashboard.unconfigured}
              </span>
            </div>
          </div>
        </Card>
      </div>

      <p className="text-center text-[11px] text-[#64746A]">
        {t.app.fullName} • {t.app.foundationTag}
      </p>
    </div>
  );
}
