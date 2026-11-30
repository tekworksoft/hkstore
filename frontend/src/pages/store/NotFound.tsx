import { Seo } from '@/components/Seo';
import { ButtonLink } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/Feedback';

export function NotFound() {
  return (
    <div className="container section">
      <Seo title="Page not found" noindex />
      <EmptyState icon="search" title="This page could not be found" action={<div className="cluster"><ButtonLink to="/">Go home</ButtonLink><ButtonLink to="/shop" variant="outline">Shop all</ButtonLink></div>}>
        The link may be broken or the page may have moved.
      </EmptyState>
    </div>
  );
}
