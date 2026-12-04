# Portfolio verification — 2026-12-04

## Local checks

- `npm test`: passed all seven test files (the five existing regression files plus demo store and mode isolation tests).
- `npm run lint`: passed.
- `npm run build`: TypeScript and Vite production build passed. Vite reports a bundle-size warning: the main JavaScript bundle is about 1 MB before gzip. Code splitting remains a performance improvement for future work.
- `npm audit fix --ignore-scripts`: compatible locked dependency updates applied; the resulting audit reported zero vulnerabilities. No major-version force update was used.
- `git diff --check`: passed before commit.

## Browser verification

Used the production preview on loopback in headless Chromium with a fresh browser context, no environment file, and America/Toronto time zone. Request monitoring covered startup and these interactions:

- Administrator → Sales → Warehouse → Administrator; expected navigation and route restrictions, Sales search, and Warehouse receiving access.
- Warehouse receipt creation; quantity and local persistence checked.
- Administrator freight update; order cost/net profit checked, including after reload.
- Historical receipt cost edit; saved FIFO allocation costs checked.
- Inventory CSV/printable reports, product profitability spreadsheet, order CSV/HTML, and freight CSV downloads; contents checked against fictional products/orders.
- Customer note and calendar event saved into browser-local state; expected reminder dismissed.
- Reset removed saved business data and quote drafts; original order totals returned.
- Final focused browser check: the order-draft link opens the existing builder, and the order-detail Download button exports the selected order.
- Mobile inventory rendered at 390 × 844; desktop inspected at 1440 × 1000. Wide data tables retain horizontal scrolling.

The complete interaction run recorded **zero external requests and zero uncaught browser runtime errors**. The mode-isolation test also supplies placeholder backend settings in unset/demo/unrecognized modes and confirms no Supabase client is constructed. Explicit backend mode is separately checked with a stub client. These checks cover the exercised paths; they are not a proof against every possible future code change or browser extension.

## History and source protection

The independent destination imported only source `main`. All 25 original commits remain, preserving author/committer identities, original email attribution, timestamps, messages, and linear history. Commit hashes were rewritten to replace company branding, logo/favicon artwork, historical sample contacts/suppliers, and company-specific legal text. The generic hero illustration was visually inspected and retained; the company logo was replaced by an original code-generated SVG. Only `refs/heads/main` is reviewed for publication; source checkpoint and remote-tracking refs were excluded.

A pattern and path audit scanned every reachable historical blob, deleted-file versions, commit messages and ref names, plus the final tracked portfolio files. It checked credential-token/private-key/JWT patterns, embedded authenticated URLs, concrete Supabase project URLs, company identifiers, non-placeholder content email domains, and excluded local/credential/export paths. No matches requiring remediation remained. This is a targeted audit, not a guarantee that every possible secret format can be detected. The original author email is intentionally preserved in commit metadata. No discovered credential required a rotation recommendation. Source `.env` and local credential/tool directories were never copied or printed.

All SQL migrations compare byte-for-byte with the source. The source and destination resolve to different Git and Git common directories; the destination has no linked-worktree common directory or object alternates. Before/after SHA-256 snapshots of 827 source files, including Git objects/refs/configuration and application files, matched. The snapshot excludes dependency and build directories, which were never used as write targets. No source files, commits, refs, remotes, or configuration were changed.

## Limits and publication status

No live Supabase project, RLS policy deployment, QuickBooks account, or n8n workflow was exercised. Browser simulation does not provide server concurrency, database transactions, RLS enforcement, or accounting synchronization. Demo role switching is not real authentication. Voice APIs are disabled in demo mode; existing voice lifecycle regression tests remain.

The owner chose to leave the repository unlicensed. No deployment was performed. GitHub creation/push could not proceed because no authenticated GitHub account is available to this session: the host has no GitHub CLI authentication, Git credential helper, or GitHub token environment variable, and the GitHub integration has not been connected. No GitHub repository URL or visibility is asserted, and no remote was configured. After authentication, inspect whether `distribution-operations-demo` already exists before creating it, create it **private**, push only reviewed `main`, and verify the owner, visibility and remote commit. Public visibility still requires the owner’s explicit authorization.
