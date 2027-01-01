# Security Policy

Fall Line is a static, client-side web app published with GitHub Pages. All computation happens in the browser: there is no backend, no account system, and no analytics. That keeps the attack surface small, but we still welcome security reports.

## Supported versions

Security fixes go to the latest release line only.

| Version | Supported |
| ------- | --------- |
| 0.2.x   | ✅        |
| < 0.2   | ❌        |

The hosted demo at [1purecode1.github.io/fall-line](https://1purecode1.github.io/fall-line/) tracks the latest `main` build.

## Reporting a vulnerability

**Please do not report security issues in a public issue or pull request.**

Use GitHub Security Advisories to report privately:

1. Open the repository on GitHub and select the **Security** tab.
2. Choose **Report a vulnerability**.
3. Describe the issue, its impact, and how to reproduce it (with browser and operating system details if relevant).

The report is visible only to the maintainers as a private advisory. If the **Report a vulnerability** button is not available, contact a maintainer privately through the contact details on their GitHub profile and ask for a secure channel; don't include vulnerability details in a public issue.

## What to expect

Fall Line is maintained by volunteers on a best-effort basis. There is no bug bounty program and no guaranteed response or fix time.

- We aim to acknowledge reports within a few business days and will keep you updated while we investigate.
- We will agree on a disclosure timeline with you and ask that you give us a reasonable opportunity to ship a fix before going public.
- We are happy to credit you in the advisory or release notes unless you prefer to stay anonymous.

## Scope

Because there is no server, no accounts, and no server-side user data, classic server-side issues (SQL injection, authentication bypass, cross-tenant data access) do not apply. Reports that are in scope include:

- **Injection in rendered text:** XSS or HTML injection through values rendered by the app, such as anything taken from the URL or another untrusted source.
- **Dependency and supply-chain risk:** a known vulnerability in a package that ships in the production bundle, or in the build and deployment tooling (including the GitHub Actions workflows), that can affect users or contributors.
- **Denial of service:** a crafted input or URL that makes the page hang, crash, or consume excessive resources. With no backend, the impact is normally limited to the visitor's own tab, so these are generally low severity, but they are still worth reporting.
- **Leaked secrets or workflow weaknesses** in the repository or deployment configuration.

Out of scope:

- Issues that require a modified local copy, browser extensions, developer tools, or physical access to the visitor's device.
- Vulnerabilities in the browser, GitHub Pages, or other third-party services; please report those to the relevant provider.
- Automated scanner findings without a reproducible, concrete impact.

Not sure whether something counts? Report it privately and we will work it out together.
