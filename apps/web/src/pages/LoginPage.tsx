import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { VeloraApiError } from "@velora/api-client";
import { extractFieldErrors, loginSchema } from "@velora/validation";
import { AuthLayout } from "../components/auth/AuthLayout";
import { AlertBanner } from "../components/ui/AlertBanner";
import { Button } from "../components/ui/Button";
import { FormField } from "../components/ui/FormField";
import { useAuth } from "../lib/auth";

export function LoginPage() {
  const { login, sessionNotice, clearSessionNotice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = (location.state as { from?: string } | null)?.from || "/";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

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
      if (error instanceof VeloraApiError) {
        setApiError(error.message);
      } else {
        setApiError("Unable to sign in right now. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Sign in to Velora"
      subtitle="Enter your email and password to access your account."
      footer={
        <>
          New to Velora?{" "}
          <Link
            to="/register"
            className="font-semibold text-velora-teal hover:underline dark:text-velora-teal-light"
          >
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

        <Button type="submit" isLoading={isSubmitting} className="w-full">
          {isSubmitting ? "Signing in..." : "Sign in"}
        </Button>
      </form>
    </AuthLayout>
  );
}
