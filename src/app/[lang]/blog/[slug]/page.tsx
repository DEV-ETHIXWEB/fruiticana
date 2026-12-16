import type { Metadata } from "next";
import Image from "next/image";
import Link from "@/i18n/Link";
import { notFound } from "next/navigation";
import { Reveal, SplitHeading } from "@/components/motion/primitives";
import { Breadcrumbs } from "@/components/page/Breadcrumbs";
import { PostCard } from "@/components/page/PostCard";
import { formatDate } from "@/i18n/format";
import { getLocale, getT } from "@/i18n/server";
import { RichText } from "@/components/page/RichText";
import { BrandIcon } from "@/components/ui/Icon";
import { ProductShot } from "@/components/ui/ProductShot";
import { JsonLd } from "@/components/ui/JsonLd";
import { getPost, getPosts } from "@/lib/content";
import { articleLd, pageMetadata } from "@/lib/seo";
import { localizePath } from "@/i18n/config";
import { absoluteUrl } from "@/lib/site";

export async function generateStaticParams() {
  return (await getPosts()).map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/blog/[slug]">): Promise<Metadata> {
  const [post, lang] = await Promise.all([getPost((await params).slug), getLocale()]);
  if (!post) return {};
  const meta = pageMetadata({ title: post.seoTitle || post.title, description: post.seoDescription || post.excerpt, path: `/blog/${post.slug}`, image: post.image?.src, lang });
  return { ...meta, openGraph: { ...meta.openGraph, type: "article", publishedTime: post.date } };
}

export default async function PostPage({ params }: PageProps<"/[lang]/blog/[slug]">) {
  const { slug } = await params;
  const [post, t, lang] = await Promise.all([getPost(slug), getT(), getLocale()]);
  if (!post) notFound();
  const others = (await getPosts()).filter((p) => p.slug !== slug).slice(0, 2);
  const url = absoluteUrl(localizePath(`/blog/${post.slug}`, lang));

  return (
    <article>
      <JsonLd data={articleLd(post, lang)} />
      <header className="container-x max-w-5xl pt-32 lg:pt-40">
        <Breadcrumbs items={[{ name: t.nav.community, path: "/blog" }, { name: post.title, path: `/blog/${post.slug}` }]} />
        <p className="mt-10 text-sm text-muted">
          <time dateTime={post.date}>{formatDate(post.date, lang)}</time> · <span className="text-leaf">{post.category}</span>
        </p>
        <SplitHeading as="h1" immediate text={post.title} className="mt-4 font-display text-[clamp(2.25rem,1.3rem+3vw,4.25rem)] leading-[1.02] tracking-[-0.03em] text-forest" />
      </header>
      {post.image && (
        <Reveal className="container-x mt-12 max-w-5xl">
          <div className={`relative overflow-hidden rounded-[var(--radius-card)] ${post.image.width < 400 ? "aspect-[16/7] bg-white ring-1 ring-ink/[0.06]" : "bg-paper"}`}>
            {post.image.width < 400 ? (
              <ProductShot image={post.image} preload />
            ) : (
              <Image src={post.image.src} alt={post.image.alt} width={post.image.width} height={post.image.height} preload sizes="(min-width: 1024px) 64rem, 100vw" className="h-auto w-full" />
            )}
          </div>
        </Reveal>
      )}
      <div className="container-x grid max-w-5xl gap-10 py-12 sm:gap-12 sm:py-16 lg:grid-cols-[1fr_12rem] lg:py-24">
        <Reveal>
          <RichText value={post.body} className="dropcap" />
        </Reveal>
        <aside className="flex gap-3 lg:flex-col lg:pt-2">
          <p className="hidden text-[0.75rem] font-semibold tracking-[0.18em] text-muted uppercase lg:block">{t.pages.share}</p>
          <a
            className="grid size-11 place-items-center rounded-full ring-1 ring-ink/15 transition hover:bg-forest hover:text-cream"
            href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(post.title)}&url=${encodeURIComponent(url)}`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t.pages.shareX}
          >
            <BrandIcon name="x" className="size-[1.1rem]" />
          </a>
          <a
            className="grid size-11 place-items-center rounded-full ring-1 ring-ink/15 transition hover:bg-forest hover:text-cream"
            href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t.pages.shareFacebook}
          >
            <BrandIcon name="facebook" className="size-[1.15rem]" />
          </a>
        </aside>
      </div>
      {others.length > 0 && (
        <section className="container-x max-w-5xl pb-16 sm:pb-24">
          <div className="flex items-baseline justify-between gap-4 border-t border-ink/10 pt-10">
            <h2 className="font-display text-title text-forest">{t.pages.moreFromCommunity}</h2>
            <Link href="/blog" className="shrink-0 text-sm font-semibold whitespace-nowrap text-leaf">{t.home.allStories}</Link>
          </div>
          <div className={`mt-8 grid gap-5 ${others.length > 1 ? "md:grid-cols-2" : ""}`}>
            {others.map((p) => (
              <PostCard key={p.slug} post={p} large={others.length === 1} />
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
