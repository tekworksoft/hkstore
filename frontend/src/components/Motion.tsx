import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router';

export function AnimatedOutlet() {
  const location = useLocation();
  return (
    <div className="page-anim" key={location.pathname}>
      <Outlet />
    </div>
  );
}

const REVEAL = '[data-reveal], .section, .pf-band, .pf-cta, .home-section';

export function useReveal() {
  const location = useLocation();
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const seen = new WeakSet<Element>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add('is-revealed');
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: '0px 0px -4% 0px', threshold: 0 },
    );
    const scan = () => {
      document.querySelectorAll(REVEAL).forEach((el) => {
        if (seen.has(el)) return;
        seen.add(el);
        const rect = el.getBoundingClientRect();
        if (rect.top < window.innerHeight * 0.92 || rect.height > window.innerHeight * 1.4) return;
        el.classList.add('reveal');
        observer.observe(el);
      });
    };
    scan();
    const safety = window.setTimeout(() => document.querySelectorAll('.reveal:not(.is-revealed)').forEach((el) => el.classList.add('is-revealed')), 4000);
    const onScrollEnd = () => {
      if (window.innerHeight + window.scrollY >= document.body.scrollHeight - 40) document.querySelectorAll('.reveal:not(.is-revealed)').forEach((el) => el.classList.add('is-revealed'));
    };
    window.addEventListener('scroll', onScrollEnd, { passive: true });
    const mutations = new MutationObserver(scan);
    mutations.observe(document.getElementById('main') ?? document.body, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      mutations.disconnect();
      window.clearTimeout(safety);
      window.removeEventListener('scroll', onScrollEnd);
    };
  }, [location.pathname]);
}
