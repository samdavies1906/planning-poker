import { DECKS } from "@/lib/decks";
import { MAX_PLAYERS, MAX_ROLES } from "@/lib/limits";
import { REPO_URL, SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";
import { HomeStart } from "./home-start";

// Structured data so search engines know this page is a free web app
const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: SITE_NAME,
  alternateName: ["Scrum Poker", "Planning Poker with Roles", "Pointing Poker"],
  url: SITE_URL,
  description: SITE_DESCRIPTION,
  applicationCategory: "BusinessApplication",
  operatingSystem: "Any (runs in the browser)",
  isAccessibleForFree: true,
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  featureList: [
    "Planning poker with roles and results per role",
    "Fibonacci, modified Fibonacci, T-shirt and powers of 2 decks",
    "Hidden votes until the host reveals",
    "Spectators",
    "No sign-up",
  ],
  codeRepository: REPO_URL,
};

const FEATURES = [
  {
    title: "Planning poker with roles",
    body: `Each player picks a role, such as Dev or QA. The host can add up to ${MAX_ROLES} roles of their own, like Design or Data.`,
  },
  {
    title: "Results by role",
    body: "When the cards are revealed you see each role's average and spread, plus a total, so Dev and QA effort never get mixed into one number.",
  },
  {
    title: "Free, with no sign-up",
    body: `No accounts and no ads. Up to ${MAX_PLAYERS} people per room. Create a room, share the link and start estimating.`,
  },
  {
    title: "The decks teams use",
    body: `${Object.values(DECKS)
      .map((d) => d.label)
      .join(", ")}.`,
  },
  {
    title: "Hidden votes, fair reveals",
    body: "Everyone sees who has voted but not what they picked until the host reveals, so nobody anchors on the first number.",
  },
  {
    title: "Spectators welcome",
    body: "Product owners and stakeholders can watch the session without voting.",
  },
];

const FAQ = [
  {
    q: "What is planning poker?",
    a: "Planning poker, also called scrum poker or pointing poker, is an agile estimation technique. Each team member privately picks a card for how big a user story is, usually in story points, then everyone reveals at once and talks through any differences.",
  },
  {
    q: "Is this planning poker tool free?",
    a: "Yes. It's completely free, with no sign-up, no ads and no paid tier. The code is public on GitHub.",
  },
  {
    q: "What does planning poker with roles mean?",
    a: "Each player votes as a role, such as developer or tester. Results are averaged per role, so you can see how much work each discipline expects, then add them up for the story's total.",
  },
  {
    q: "Do I need an account to join?",
    a: "No. Share the room link or code and people join by typing a name. Rooms close automatically after 6 hours.",
  },
];

export default function Home() {
  return (
    <main className="flex flex-1 flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <HomeStart />

      <section aria-labelledby="about" className="mx-auto w-full max-w-3xl px-4 pb-16">
        <h2 id="about" data-ui="title" className="mb-2 text-center text-2xl font-bold tracking-tight">
          Free planning poker with roles
        </h2>
        <p className="mx-auto mb-8 max-w-xl text-center text-zinc-500">
          An online planning poker (scrum poker) tool for remote and in-person agile teams. Estimate
          story points together in real time, with separate results for each role.
        </p>
        <ul className="grid gap-4 sm:grid-cols-2">
          {FEATURES.map((f) => (
            <li
              key={f.title}
              data-ui="panel"
              className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
            >
              <h3 className="mb-1 font-semibold">{f.title}</h3>
              <p className="text-sm text-zinc-500">{f.body}</p>
            </li>
          ))}
        </ul>

        <h2 className="mt-12 mb-4 text-center text-xl font-bold tracking-tight">Questions</h2>
        <dl className="space-y-4">
          {FAQ.map((f) => (
            <div key={f.q}>
              <dt className="font-semibold">{f.q}</dt>
              <dd className="mt-1 text-sm text-zinc-500">{f.a}</dd>
            </div>
          ))}
        </dl>
      </section>
    </main>
  );
}
