import 'server-only';
import { plural } from '@/lib/copy';
import {
  datesWords,
  reportFacts,
  timeWords,
  type SprintReport,
} from './domain';

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ]!,
  );

/**
 * A kept sprint as one self-contained HTML file (WI-169): no script, no outside file, the
 * system's fonts. Everything the owner typed is escaped.
 */
export function sprintReportHtml(s: {
  name: string;
  note: string | null;
  report: SprintReport;
}) {
  const r = s.report;
  const facts = reportFacts(r)
    .map(
      ([k, v]) =>
        `<div class="fact"><span>${esc(k)}</span><b>${esc(v)}</b></div>`,
    )
    .join('');
  const kinds = r.byKind
    .map(
      (k) =>
        `<li><span>${esc(k.kind)}</span><b>${esc(timeWords(k.minutes))}</b><i style="width:${Math.max(2, Math.round((k.minutes / Math.max(1, r.minutes)) * 100))}%"></i></li>`,
    )
    .join('');
  const goals = r.goalsDone.map((g) => `<li>${esc(g)}</li>`).join('');
  const more = r.goals.done - r.goalsDone.length;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(s.name)} · Silsila</title>
<style>
:root{--bg:#f4f1ea;--card:#fff;--ink:#1b1a16;--ink2:#4f4b44;--meta:#716c63;--teal:#1e6b5b;--soft:#e4efea;--line:#e6e1d7}
@media (prefers-color-scheme:dark){:root{--bg:#14130f;--card:#1f1e19;--ink:#f4f1ea;--ink2:#cfc9bd;--meta:#a39d92;--teal:#4fb59f;--soft:#1f3a33;--line:#2e2c26}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Inter,sans-serif}
main{max-width:760px;margin:0 auto;padding:40px max(16px,4vw) 64px}
.brand{color:var(--teal);font-weight:700;letter-spacing:.08em;text-transform:uppercase;font-size:12px}
h1{font-family:Georgia,"Times New Roman",serif;font-weight:500;font-size:clamp(30px,6vw,44px);line-height:1.1;margin:8px 0 6px}
.dates{color:var(--ink2);margin:0 0 20px}
.note{background:var(--soft);border-radius:12px;padding:14px 18px;margin:0 0 24px;font-style:italic}
.facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:28px}
.fact{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px 16px;display:grid;gap:4px}
.fact span{color:var(--meta);font-size:12.5px}.fact b{font-size:22px;font-weight:650}
h2{font-size:17px;margin:28px 0 10px}
ul{list-style:none;margin:0;padding:0}
.kinds li{position:relative;display:flex;justify-content:space-between;padding:8px 12px;margin-bottom:6px;background:var(--card);border:1px solid var(--line);border-radius:10px;overflow:hidden}
.kinds li i{position:absolute;left:0;bottom:0;height:3px;background:var(--teal)}
.goals li{padding:8px 0;border-top:1px solid var(--line)}.goals li:first-child{border-top:0}
footer{margin-top:40px;color:var(--meta);font-size:12.5px}
</style></head><body><main>
<div class="brand">Silsila · sprint</div>
<h1>${esc(s.name)}</h1>
<p class="dates">${esc(datesWords(r))} · ${esc(plural(r.days, 'day'))}${r.targets.length ? ` · ${esc(r.targets.join(', '))}` : ''}</p>
${s.note ? `<p class="note">${esc(s.note)}</p>` : ''}
${facts ? `<div class="facts">${facts}</div>` : '<p>Nothing was recorded in this sprint.</p>'}
${kinds ? `<h2>Time by kind</h2><ul class="kinds">${kinds}</ul>` : ''}
${goals ? `<h2>Goals done</h2><ul class="goals">${goals}${more > 0 ? `<li>and ${esc(plural(more, 'more goal'))}</li>` : ''}</ul>` : ''}
<footer>Kept with Silsila · usesilsila.me · Plan once. Show up daily.</footer>
</main></body></html>`;
}
