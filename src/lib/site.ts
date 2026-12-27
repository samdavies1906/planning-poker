/** Public facts about the site, shared by the metadata, sitemap, robots and structured data. */

// Vercel sets VERCEL_PROJECT_PRODUCTION_URL to the production domain (custom domain if one is
// added), so canonical URLs follow the domain without a code change.
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? "planning-poker-eight-nu.vercel.app";

export const SITE_URL = `https://${host}`;
export const SITE_NAME = "Planning Poker";
export const SITE_TITLE = "Free Planning Poker with Roles: No Sign-up Scrum Poker";
export const SITE_DESCRIPTION =
  "Free online planning poker with roles for agile teams. Estimate story points by role (Dev, QA, Design and your own), see averages per role, and share a link. No sign-up, no ads.";
export const REPO_URL = "https://github.com/samdavies1906/planning-poker";

export const KEYWORDS = [
  "planning poker",
  "free planning poker",
  "planning poker with roles",
  "planning poker roles",
  "online planning poker",
  "planning poker online free",
  "scrum poker",
  "agile poker",
  "estimation poker",
  "pointing poker",
  "sprint poker",
  "story points estimation",
  "story point poker",
  "agile estimation tool",
  "fibonacci estimation",
  "t-shirt sizing",
  "remote planning poker",
  "planning poker no sign up",
];
