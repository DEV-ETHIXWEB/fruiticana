"use client";

import { Icon } from "@/components/ui/Icon";
import { useI18n } from "@/i18n/I18nProvider";
import { prefersStill } from "@/lib/a11y";

export function BackToTop() {
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={() => {
        window.scrollTo({ top: 0, behavior: prefersStill() ? "instant" : "smooth" });
      }}
      className="group inline-flex items-center gap-1.5 hover:text-ink hover:underline"
    >
      {t.footer.backToTop}
      <Icon name="chevron" className="size-3.5 -rotate-90 transition-transform group-hover:-translate-y-0.5" strokeWidth={2} />
    </button>
  );
}
