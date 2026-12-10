// DRAFT, needs owner review. Plain-English terms of use drafted from a standard nonprofit-website template.
// Abel decides on legal review before this is relied on.
import type { Metadata } from "next";
import Link from "next/link";
import Section from "@/components/ui/section";
import Card from "@/components/ui/card";
import { ADMIN_EMAIL } from "@/lib/constants";
import { ORG } from "@/lib/site-content";

export const metadata: Metadata = { title: "Terms of Use | DOGSRUN" };

const UPDATED = "December 10, 2026";

const SECTIONS: Array<{ heading: string; body: React.ReactNode[] }> = [
  {
    heading: "Who we are",
    body: [
      <>
        DOGSRUN is run by {ORG.legalName}, a nonprofit. The site helps shelters tell vetted rescues about dogs that need
        placement, especially dogs on a clock. By using dogsrun.org you agree to these terms.
      </>,
    ],
  },
  {
    heading: "Browsing",
    body: [<>Anyone can browse public dog listings. Please use them to help dogs, not to spam shelters or resell the data.</>],
  },
  {
    heading: "Shelter and rescue accounts",
    body: [
      <>
        Accounts are for real shelters and rescue organizations and are approved by us after we review the information
        and tax document you submit. You promise the details you give are true, you will keep your login private, and you
        are authorized to act for your organization. We may refuse, suspend or remove an account, for example if the
        information is false or the account is misused.
      </>,
    ],
  },
  {
    heading: "Listings and content",
    body: [
      <>
        Shelters are responsible for the accuracy of the dogs, photos and dates they post, and must have the right to
        post them. You give us permission to display that content on the site and in alert emails. We may edit or hide
        a listing that is inaccurate, unsafe or off-mission.
      </>,
      <>
        Some listings are copied from public shelter pages and shown as unclaimed profiles. Shelters can ask us to
        correct, claim or remove them at {ADMIN_EMAIL}.
      </>,
    ],
  },
  {
    heading: "No guarantees",
    body: [
      <>
        DOGSRUN is a matching and notification tool. We do not own, evaluate or transport any dog, we do not run
        adoptions, and we cannot guarantee a dog will be placed, that an alert will arrive in time, or that a listing is
        current. Shelters and rescues make their own decisions and agreements with each other. Always confirm details
        directly with the other organization.
      </>,
    ],
  },
  {
    heading: "Acceptable use",
    body: [
      <>
        Do not misuse the site: no scraping that overloads it, no attempts to break into accounts or systems, no false
        responses to alerts, and no harassment of other users.
      </>,
    ],
  },
  {
    heading: "Liability",
    body: [
      <>
        The site is provided &ldquo;as is&rdquo;. To the extent the law allows, DOGSRUN is not liable for losses that
        come from using it or from dealings between organizations. Nothing here limits rights the law does not allow
        us to limit.
      </>,
    ],
  },
  {
    heading: "Changes and contact",
    body: [
      <>
        We may update these terms and will change the date above when we do. Continuing to use the site after a change
        means you accept it. Questions:{" "}
        <a href={`mailto:${ADMIN_EMAIL}`} className="font-black text-link underline hover:text-ink-strong">{ADMIN_EMAIL}</a>.
      </>,
    ],
  },
];

export default function TermsPage() {
  return (
    <div className="bg-cream text-ink">
      <Section tone="page" first label="Legal" heading="Terms of Use" level={1}>
        <p className="max-w-[65ch] text-lg font-medium leading-8 text-ink">
          The ground rules for using dogsrun.org. Last updated {UPDATED}. See also our <Link href="/privacy" className="font-black text-link underline hover:text-ink-strong">Privacy Policy</Link>.
        </p>
      </Section>
      <Section tone="band">
        <div className="mx-auto max-w-3xl space-y-6">
          {SECTIONS.map((s) => (
            <Card key={s.heading}>
              <h2 className="mb-4 text-[11px] font-black uppercase tracking-[0.24em] text-amber-text">{s.heading}</h2>
              <div className="space-y-4 text-base leading-8 text-ink">
                {s.body.map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </div>
            </Card>
          ))}
        </div>
      </Section>
    </div>
  );
}
