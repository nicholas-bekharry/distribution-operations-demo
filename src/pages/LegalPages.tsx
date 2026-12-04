import { isDemoMode } from "../demo/mode";
import "../index.css";

export function PrivacyPolicyPage() {
  return (
    <main className="page narrow">
      <h1>Demo privacy notice</h1>
      <p>
        Distribution Operations Demo is a fictional portfolio application. All
        seeded customers, suppliers, products, and transactions are fictional.
      </p>
      <p>
        {isDemoMode
          ? "This build simulates operations in your browser. Business data and edits use local storage; draft quotes and reminder dismissals use session storage. Reset demo clears the simulated business data and drafts. Theme preferences remain on this device."
          : "This build uses an explicitly configured Supabase backend. Authentication and business data are sent to that backend. Its operator must supply a deployment-specific privacy policy before accepting real users."}
      </p>
      <p>
        The default demo makes no requests to Supabase, accounting systems,
        automation services, or live exchange-rate services. Voice recognition
        is disabled in demo mode because browser speech services may send audio
        off-device. Downloads are generated locally.
      </p>
      <p>
        A host serving this application may record ordinary HTTP access logs.
        This repository does not define a hosting provider, retention policy, or
        company data controller.
      </p>
      <a href="/">Return to application</a>
    </main>
  );
}
export function EulaPage() {
  return (
    <main className="page narrow">
      <h1>About this demonstration</h1>
      <p>
        All operations and business records in demo mode are simulated. No
        orders are placed, payments processed, or accounting records
        synchronized.
      </p>
      <p>
        Browser role switching illustrates the interface. It is not
        authentication or a security boundary. Real installations use Supabase
        authentication and database access policies.
      </p>
      <p>
        This notice does not grant a software license or assert publication
        rights. The repository currently has no license. This fictional demo has
        no company affiliation.
      </p>
      <a href="/privacy">Privacy notice</a> ·{" "}
      <a href="/">Return to application</a>
    </main>
  );
}
