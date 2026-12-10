import PublicLayout from "./(public)/layout";
import Section from "@/components/ui/section";
import Button from "@/components/ui/button";

// Root not-found: covers unknown URLs and notFound() calls from the public, dashboard and admin trees.
export default function NotFound() {
  return (
    <PublicLayout>
      <Section tone="page" first label="Error 404" heading="This page ran off." level={1}>
        <p className="max-w-[65ch] text-lg font-medium leading-8 text-ink">
          We could not find what you were looking for. It may have moved, or the link may be wrong.
        </p>
        <div className="mt-8 flex flex-wrap gap-4">
          <Button href="/">Go home</Button>
          <Button href="/dogs" variant="secondary">Browse dogs</Button>
        </div>
      </Section>
    </PublicLayout>
  );
}
