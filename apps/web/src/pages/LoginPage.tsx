import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { VeloraApiError } from "@velora/api-client";
import type { DemoStatusResponse } from "@velora/shared-types";
import { extractFieldErrors, loginSchema } from "@velora/validation";
import { AuthLayout } from "../components/auth/AuthLayout";
import { AlertBanner } from "../components/ui/AlertBanner";
import { Button } from "../components/ui/Button";
import { FormField } from "../components/ui/FormField";
import { veloraApiClient } from "../lib/api";
import { useAuth } from "../lib/auth";

export function LoginPage() {
  const { login, loginDemo, sessionNotice, clearSessionNotice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = (location.state as { from?: string } | null)?.from || "/";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isStartingDemo, setIsStartingDemo] = useState(false);
  const [demoStatus, setDemoStatus] = useState<DemoStatusResponse | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    veloraApiClient
      .getDemoStatus(controller.signal)
      .then((status) => setDemoStatus(status))
      .catch(() => {
        // Silently omit demo section if backend is unavailable or disabled.
      });
    return () => controller.abort();
  }, []);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setApiError(null);
    clearSessionNotice();

    const validation = loginSchema.safeParse({ email, password });
    if (!validation.success) {
      setFieldErrors(extractFieldErrors(validation.error));
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);
    try {
      await login(validation.data);
      navigate(redirectTo, { replace: true });
    } catch (error) {
      setApiError(
        error instanceof VeloraApiError
          ? error.message
          : "Unable to sign in right now. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDemoLogin = async () => {
    setApiError(null);
    clearSessionNotice();
    setFieldErrors({});
    setIsStartingDemo(true);
    try {
      await loginDemo();
      navigate("/", { replace: true });
    } catch (error) {
      setApiError(
        error instanceof VeloraApiError
          ? error.message
          : "Unable to open the demo workspace right now. Please try again."
      );
    } finally {
      setIsStartingDemo(false);
    }
  };

  return (
    <AuthLayout
      title="Sign in to Velora"
      subtitle="Enter your email and password to continue."
      footer={
        <>
          New to Velora?{" "}
          <Link to="/register" className="font-medium text-sage hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={(event) => void handleSubmit(event)} noValidate className="space-y-4">
        {sessionNotice && !apiError && <AlertBanner variant="info" message={sessionNotice} />}
        {apiError && <AlertBanner variant="error" message={apiError} />}

        <FormField
          label="Email address"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldErrors.email}
        />

        <FormField
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="Enter your password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldErrors.password}
        />

        <Button
          type="submit"
          isLoading={isSubmitting}
          disabled={isStartingDemo}
          className="mt-1 w-full"
        >
          {isSubmitting ? "Signing in..." : "Sign in"}
        </Button>
      </form>

      {demoStatus?.enabled && (
        <div className="mt-6 rounded-xl border border-hairline bg-subtle/70 p-4">
          <div className="flex flex-col gap-3">
            <div>
              <p className="text-xs font-medium text-ink">Just exploring?</p>
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                Open a read-only demo workspace pre-loaded with sample transactions, budgets,
                recurring bills, insights, and AI previews.
              </p>
              {demoStatus.email && (
                <p className="mt-1.5 text-[11px] text-ink-muted">
                  Demo account: <span className="font-medium text-ink-secondary">{demoStatus.email}</span>
                </p>
              )}
            </div>
            <Button
              type="button"
              variant="secondary"
              isLoading={isStartingDemo}
              disabled={isSubmitting}
              onClick={() => void handleDemoLogin()}
              className="w-full"
            >
              {isStartingDemo ? "Opening demo..." : "Try live demo"}
            </Button>
          </div>
        </div>
      )}
    </AuthLayout>
  );
}
