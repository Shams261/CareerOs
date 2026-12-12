/**
 * A page's own top row, drawn inside the header's band (2026-12-05): on a wide screen it is
 * pulled up beside the streak and the bell, so the page starts in one line; it scrolls away
 * with the page while the header stays. The header is 56px and the content's top padding 20px.
 */
export const BAR_TITLE =
  'relative z-[21] mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 min-[1000px]:-mt-[76px] min-[1000px]:mb-5 min-[1000px]:h-14 min-[1000px]:w-fit min-[1000px]:max-w-[calc(100%-15rem)] min-[1000px]:flex-nowrap';

/**
 * Every page's title in one look (WI-166, the final audit's UX-3): Cormorant 32/600, 28 on a
 * phone, as Practice, Progress, Roadmap, Jobs and Settings already drew it by hand.
 */
export const PAGE_TITLE =
  'm-0 font-display text-[32px] leading-none font-semibold tracking-[-0.01em] phone:text-[28px]';
/** The same title when it is a long name that may wrap (a problem, a lesson, an application). */
export const PAGE_TITLE_LONG =
  'm-0 font-display text-[32px] leading-[1.15] font-semibold tracking-[-0.01em] [overflow-wrap:anywhere] phone:text-[28px]';
