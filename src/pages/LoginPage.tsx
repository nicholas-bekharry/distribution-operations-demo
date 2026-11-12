import { useState, type FormEvent } from "react";
import { LockKeyhole, Mail } from "lucide-react";
import demoLogo from "../assets/demo-logo.svg";
import { isSupabaseConfigured, supabase } from "../lib/supabase";

export function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setError("");
    setSubmitting(true);
    const { error: authError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (authError) setError(authError.message);
    setSubmitting(false);
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="sign-in-heading">
        <img className="auth-logo" src={demoLogo} alt="Distribution Operations Demo" />
        <div className="auth-heading">
          <span>Enterprise Management</span>
          <h1 id="sign-in-heading">Welcome back</h1>
          <p>Sign in to access customers, orders, and inventory.</p>
        </div>

        {!isSupabaseConfigured ? (
          <div className="auth-alert" role="alert">
            Supabase is not configured. Add your project URL and publishable key
            to <code>.env</code>.
          </div>
        ) : (
          <form className="auth-form" onSubmit={handleSubmit}>
            <label>
              Email address
              <span className="auth-input">
                <Mail aria-hidden="true" />
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.invalid"
                  required
                  autoFocus
                />
              </span>
            </label>
            <label>
              Password
              <span className="auth-input">
                <LockKeyhole aria-hidden="true" />
                <input
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter your password"
                  required
                />
              </span>
            </label>
            {error && (
              <div className="auth-alert" role="alert">
                {error}
              </div>
            )}
            <button className="auth-submit" type="submit" disabled={submitting}>
              {submitting ? "Signing in…" : "Sign in"}
            </button>
          </form>
        )}
        <small className="auth-footnote">
          Authorized Distribution Operations Demo personnel only · <a href="/privacy">Privacy</a>{" "}
          · <a href="/eula">EULA</a>
        </small>
      </section>
    </main>
  );
}
