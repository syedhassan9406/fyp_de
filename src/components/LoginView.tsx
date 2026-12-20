import { useState, type FormEvent } from "react";
import { loginAdmin } from "../api";

interface LoginViewProps {
  onSuccess: (email: string) => void;
}

export function LoginView({ onSuccess }: LoginViewProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await loginAdmin(email.trim(), password);
      onSuccess(res.email);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid email or password.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[420px] space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-ink">
          Admin sign in
        </h1>
        <p className="mt-1.5 text-base text-muted">
          Sign in with your administrator email and password to use EduAI Studio.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="admin-email" className="block text-sm font-semibold text-ink">
            Email
          </label>
          <input
            id="admin-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Enter admin email"
            className="w-full rounded-[4px] border border-line bg-white px-3.5 py-2.5 text-base text-ink placeholder:text-muted/60"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="admin-password" className="block text-sm font-semibold text-ink">
            Password
          </label>
          <input
            id="admin-password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter password"
            className="w-full rounded-[4px] border border-line bg-white px-3.5 py-2.5 text-base text-ink placeholder:text-muted/60"
          />
        </div>

        {error && (
          <p className="text-sm font-medium text-error">{error}</p>
        )}

        <div className="pt-1">
          <button
            type="submit"
            disabled={submitting}
            className="rounded-[4px] bg-accent px-6 py-2.5 text-base font-semibold text-ink transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {submitting ? "Signing in..." : "Sign in"}
          </button>
        </div>
      </form>
    </div>
  );
}
