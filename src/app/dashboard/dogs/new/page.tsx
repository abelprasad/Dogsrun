import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireAuthContext } from '@/lib/auth-context'
import PageHeader from '@/components/ui/page-header'
import NewDogForm from './new-dog-form'

export default async function NewDogPage() {
  const { org } = await requireAuthContext()

  if (!org || org.type !== 'shelter') redirect('/dashboard')

  // Unapproved shelters cannot post dogs (the database and /api/dogs/create enforce it too).
  if (org.approval_status !== 'approved') {
    const rejected = org.approval_status === 'rejected'
    return (
      <div className="min-h-screen bg-cream">
        <PageHeader eyebrow="Shelter" title="Add a Dog" sub="Help this dog find the perfect rescue match." />
        <main className="max-w-3xl mx-auto py-10 px-8">
          <div role="status" className="bg-card border-2 border-ink p-8">
            <h2 className="text-lg font-black uppercase tracking-tight text-ink">
              {rejected ? 'Your shelter account was not approved' : 'Your shelter account is awaiting approval'}
            </h2>
            <p className="mt-3 text-sm leading-6 text-ink">
              {rejected
                ? 'You cannot add dogs. Contact us if you think this is a mistake.'
                : 'You can add dogs as soon as we have reviewed your documents. We will email you when it is done.'}
            </p>
            <Link href="/dashboard" className="mt-5 inline-block text-sm font-black uppercase tracking-[0.18em] text-ink underline">
              Back to dashboard
            </Link>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-cream">
      <PageHeader eyebrow="Shelter" title="Add a Dog" sub="Help this dog find the perfect rescue match." />
      <NewDogForm />
    </div>
  )
}
