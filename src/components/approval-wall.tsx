import SignOutButton from '@/components/sign-out-button'
import { ADMIN_EMAIL } from '@/lib/constants'
import PageHeader from '@/components/ui/page-header'

interface Org {
  name: string
  approval_status: string
}

export default function ApprovalWall({ org }: { org: Org }) {
  const isRejected = org.approval_status === 'rejected'

  return (
    <div className="min-h-screen bg-cream text-ink">
      <div className="bg-ink px-5 py-2 sm:px-8">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-widest text-deep-text">{org.name}</span>
          <SignOutButton className="py-2 text-xs font-bold uppercase tracking-widest text-deep-text transition-colors hover:text-amber" />
        </div>
      </div>

      <PageHeader title={org.name} sub="Portal" />

      <main className="mx-auto max-w-7xl px-5 py-20 sm:px-8 flex justify-center">
        <div className="max-w-md w-full border border-line/40 bg-card p-10 text-center">
          <div className={`mx-auto mb-6 flex h-14 w-14 items-center justify-center rounded-full ${isRejected ? 'bg-card-alt' : 'bg-amber'}`}>
            {isRejected ? (
              <svg xmlns="http://www.w3.org/2000/svg" className="h-7 w-7 text-rust" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            ) : (
              <svg xmlns="http://www.w3.org/2000/svg" className="h-7 w-7 text-ink" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            )}
          </div>
          <h2 className="text-2xl font-black text-ink mb-3">
            {isRejected ? 'Application Not Approved' : 'Application Under Review'}
          </h2>
          <p className="text-muted mb-8 leading-7">
            {isRejected
              ? "We weren't able to verify your 501(c)(3) status. Please contact us to resubmit your documentation."
              : "Your 501(c)(3) documentation is being reviewed by our team. You'll receive an email once you're approved."}
          </p>
          {isRejected && (
            <a
              href={`mailto:${ADMIN_EMAIL}`}
              className="inline-flex items-center justify-center bg-amber px-6 py-3 text-sm font-black uppercase tracking-[0.16em] text-ink transition hover:brightness-95"
            >
              Contact Us
            </a>
          )}
        </div>
      </main>
    </div>
  )
}
