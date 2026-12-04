import { UserRound } from "lucide-react";
import { useAuth } from "../auth";
import { Button, Card, PageHeader } from "../components/ui";
import { useFiscalYearStart } from "../hooks/use-data";

export function SettingsPage() {
  const { displayName, roleLabel, user } = useAuth();
  const {
    data: fiscalYearStart = "2026-08-17",
    save,
    isSaving,
    saveError,
  } = useFiscalYearStart();
  const initials = displayName
    .split(/\s|@/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
  return (
    <div className="page settings-page">
      <PageHeader
        eyebrow="Workspace"
        title="Settings"
        description="Manage your profile, company, and connected services."
      />
      <div className="settings-layout">
        <nav>
          <a className="active">
            <UserRound /> Profile
          </a>
        </nav>
        <div className="settings-content">
          <Card>
            <div className="settings-head">
              <div>
                <h2>User profile</h2>
                <p>Your personal information and account preferences.</p>
              </div>
            </div>
            <div className="profile-row">
              <span>{initials}</span>
              <div>
                <b>{displayName}</b>
                <p>{user?.email}</p>
              </div>
            </div>
            <div className="form-grid">
              <label>
                Full name
                <input value={displayName} disabled readOnly />
              </label>
              <label>
                Email address
                <input value={user?.email || ""} disabled readOnly />
              </label>
              <label>
                Role
                <input value={roleLabel} disabled readOnly />
              </label>
            </div>
          </Card>
          <Card>
            <div className="settings-head">
              <div>
                <h2>Fiscal year</h2>
                <p>Analytics will include data from this date forward.</p>
              </div>
            </div>
            <form
              className="form-grid"
              key={fiscalYearStart}
              onSubmit={(event) => {
                event.preventDefault();
                void save(
                  new FormData(event.currentTarget).get(
                    "fiscalYearStart",
                  ) as string,
                );
              }}
            >
              <label>
                Fiscal year start date
                <input
                  name="fiscalYearStart"
                  type="date"
                  defaultValue={fiscalYearStart}
                  required
                />
              </label>
              <div className="form-actions">
                <Button type="submit" disabled={isSaving}>
                  {isSaving ? "Saving…" : "Save date"}
                </Button>
              </div>
              {saveError && (
                <div className="form-error">
                  Unable to save fiscal year start date: {saveError.message}
                </div>
              )}
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
