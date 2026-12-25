import { Component, computed, inject, resource, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronRight, lucideX } from '@ng-icons/lucide';
import { phosphorMegaphoneFill } from '@ng-icons/phosphor-icons/fill';
import { ApiClient } from '../../core/api/api-client';
import { clubNewsApi } from '../../core/api/generated';
import { FLAVOR } from '../../core/flavor/flavor';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { realBrowserLink } from '../../shared/real-browser';

/** Address of the news post the member last opened or dismissed on this device. */
export const NEWS_SEEN_KEY = 'tp.clubNews.seen';

/**
 * Start page: the newest post of the club's news page (El Faro, flavor.json `newsUrl`) as a banner. A tap opens it
 * in the browser (the real one in the installed app) and hides the banner until a newer post is on top; "×" hides it
 * too. "Seen" is remembered per device (localStorage), so guests get it as well. Nothing while loading, on errors or
 * for flavours without a news page.
 */
@Component({
  selector: 'app-club-news-banner',
  imports: [NgIcon, TranslatePipe],
  providers: [provideIcons({ phosphorMegaphoneFill, lucideChevronRight, lucideX })],
  template: `
    @if (shown(); as news) {
      @let link = linkFor(news.url);
      <div data-club-news class="flex items-stretch overflow-hidden rounded-xl bg-card shadow-[0_1px_3px_rgb(30_40_10/0.08),0_6px_20px_rgb(30_40_10/0.08)] ring-1 ring-foreground/5">
        <a
          data-club-news-link
          class="flex min-w-0 flex-1 items-center gap-3 p-3 hover:bg-muted/50 focus-visible:bg-muted focus-visible:outline-none"
          [href]="link.href"
          [attr.target]="link.target"
          rel="noopener"
          (click)="markSeen(news.url)"
        >
          <span class="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <ng-icon name="phosphorMegaphoneFill" size="22" aria-hidden="true" />
          </span>
          <span class="flex min-w-0 flex-1 flex-col pt-[0.2em]">
            <span class="text-sm text-muted-foreground">{{ 'calendar.club_news' | t }}</span>
            <span data-club-news-title class="font-semibold break-words">{{ news.title }}</span>
          </span>
          <ng-icon name="lucideChevronRight" size="22" aria-hidden="true" class="shrink-0 text-muted-foreground" />
        </a>
        <button
          type="button"
          data-club-news-dismiss
          class="flex w-12 shrink-0 items-center justify-center border-l border-border text-muted-foreground hover:bg-muted/50 focus-visible:bg-muted focus-visible:outline-none"
          [attr.aria-label]="'calendar.club_news_dismiss' | t"
          (click)="markSeen(news.url)"
        >
          <ng-icon name="lucideX" size="22" aria-hidden="true" />
        </button>
      </div>
    }
  `,
})
export class ClubNewsBanner {
  private readonly api = inject(ApiClient);
  private readonly flavor = inject(FLAVOR);
  private readonly seen = signal(readSeen());

  private readonly news = resource({
    params: () => (this.flavor.newsUrl ? true : undefined),
    loader: ({ abortSignal }) =>
      clubNewsApi(this.api)
        .latest({ signal: abortSignal })
        .then((r) => r.latest)
        .catch(() => null),
  });

  protected readonly shown = computed(() => {
    const latest = this.news.hasValue() ? this.news.value() : null;
    return latest && latest.url !== this.seen() ? latest : null;
  });

  protected linkFor(url: string) {
    return realBrowserLink(url);
  }

  protected markSeen(url: string): void {
    try {
      localStorage.setItem(NEWS_SEEN_KEY, url);
    } catch {
      // private mode: hidden for this visit only
    }
    this.seen.set(url);
  }
}

function readSeen(): string | null {
  try {
    return localStorage.getItem(NEWS_SEEN_KEY);
  } catch {
    return null;
  }
}
