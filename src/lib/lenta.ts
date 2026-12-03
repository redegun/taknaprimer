import { getCollection, type CollectionEntry } from 'astro:content';

export type LentaEntry = CollectionEntry<'lenta'>;

// Импортируется и в getStaticPaths (там переменные модуля страницы недоступны)
export const PAGE_SIZE = 36;

export async function getLenta(): Promise<LentaEntry[]> {
  const all = await getCollection('lenta', ({ data }) => !data.draft);
  return all.sort((a, b) => b.data.id - a.data.id);
}

export function fmtDate(d: Date, long = false): string {
  return d.toLocaleDateString('ru-RU', long ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'long' });
}

export function postTitle(e: LentaEntry): string {
  return e.data.title || `Из канала, ${fmtDate(e.data.date, true)}`;
}

// alt картинки поста (#5384): подпись поста; у буквенных постов («и», «Ё») и постов без подписи —
// с названием кейса, а не голая буква или «Из канала, <дата>»
export function postAlt(e: LentaEntry, caseTitle?: string): string {
  const t = (e.data.title ?? '').trim();
  if (t.length > 3) return t;
  if (t) return caseTitle ? `«${t}» — ${caseTitle}` : `«${t}»`;
  return caseTitle ? `${caseTitle} — фото из канала, ${fmtDate(e.data.date, true)}` : postTitle(e);
}

// alt обложки кейса (#5384): у кейса-буквы («Ё») — «Буква «Ё»», а не одна буква
export const caseCoverAlt = (d: { title: string; coverAlt?: string }) => d.coverAlt ?? (/^\p{L}$/u.test(d.title.trim()) ? `Буква «${d.title.trim()}»` : d.title);

// --- title и description постов (#5693): без хвоста «пост N», description — законченная фраза поста и кейс, а не повтор title.
// Страницы, которые на 01.12.2026 стояли в топ-10 Google, не меняем: у них прежний шаблон.
const KEEP_META = new Set([416, 424, 433, 447, 460, 503, 513, 522, 534]);
const shorten = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1).replace(/\s\S*$/, '').trim() + '…');
const upFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const mediaOf = (d: LentaEntry['data']) => [d.photos.length ? `${d.photos.length} фото` : '', d.videos.length ? `${d.videos.length} видео` : ''].filter(Boolean).join(', ');

// строки поста без счётчика «12/33», эмодзи, ссылок и строк из одной буквы
function cleanLines(text: string): string[] {
  return text.split(/\n+/)
    .map((l) => l.replace(/^\s*\d{1,2}\/(?:33|31)\s*[-—–]*\s*/, '').replace(/https?:\/\/\S+/g, '').replace(/\bU0026\b/g, '')
      .replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\u{FE0F}\u{200D}]/gu, '').replace(/\s*--\s*/g, ' — ').replace(/\s+/g, ' ').trim())
    .filter((l, i) => l.length > (i ? 5 : 0));
}
const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
// целые предложения до max знаков; если первое длиннее — обрыв по слову
function sentences(text: string, max: number): string {
  let out = '';
  for (const part of text.split(/(?<=[.!?…])\s+/)) {
    if (out && (out + ' ' + part).length > max) break;
    out = out ? `${out} ${part}` : part;
    if (out.length > max) break;
  }
  if (out.length <= max + 20) return out;
  return out.slice(0, max).replace(/\s\S*$/, '').replace(/[\s,;:—–-]+$/, '') + '…';
}
const dot = (s: string) => (/[.!?…]$/.test(s) ? s : `${s}.`);
// строки поста → связный текст: продолжение со строчной кириллицы или @упоминание — через пробел, остальное — новое предложение
const joinLines = (ls: string[]) => ls.reduce((out, l) => (!out ? l : /^(?:@|(?:на|в|и|с|из|для|по|к|от)\s)/.test(l) ? `${out} ${l}` : `${dot(out)} ${upFirst(l)}`), '');

function describe(e: LentaEntry, c?: CollectionEntry<'cases'>): string {
  const d = e.data;
  const date = fmtDate(d.date, true).replace(/\s*г\.$/, '');
  const media = mediaOf(d) || 'фото';
  const upMedia = media === '1 фото' ? 'Фото' : media === '1 видео' ? 'Видео' : upFirst(media);
  const src = c ? `${upMedia} из кейса «${c.data.title}» Татьяны Кочневой` : `${upMedia} Татьяны Кочневой`;
  const tail = `${src} — «Так, например» (taknaprimer), ${date}.`;
  const t = d.title.trim();
  const lines = cleanLines(d.text).filter((l, i, a) => a.findIndex((x) => norm(x) === norm(l)) === i);
  // первая строка = заголовок → в описание идёт то, что после неё, если там есть что сказать
  const rest = t && lines[0] && norm(lines[0]) === norm(cleanLines(t)[0] ?? t) ? lines.slice(1) : lines;
  const restText = joinLines(rest);
  if (/^\p{L}$/u.test(t)) {
    const isAlphabet = c?.data.tags.includes('Алфавиты');
    const lead = `Буква «${t.toUpperCase()}»${c ? ` из ${isAlphabet ? 'алфавита' : 'кейса'} «${c.data.title}»` : ''}.`;
    const extra = restText.length >= 20 ? ` ${dot(upFirst(sentences(restText, 110)))}` : '';
    return `${lead}${extra} ${c ? `${upMedia} работы Татьяны Кочневой` : src} — «Так, например» (taknaprimer), ${date}.`;
  }
  const body = rest.some((l) => l.length >= 60) ? restText : joinLines(lines);
  const lead = body ? upFirst(sentences(body, 150)) : '';
  return lead ? `${dot(lead)} ${tail}` : tail;
}

export type PostSeo = { title: string; description: string };
export function postSeo(all: LentaEntry[], cases: CollectionEntry<'cases'>[]): Map<number, PostSeo> {
  const byId = new Map(cases.map((c) => [c.id, c]));
  const dateOf = (e: LentaEntry) => fmtDate(e.data.date, true).replace(/\s*г\.$/, '');
  const base = (e: LentaEntry) => {
    const t = e.data.title.replace(/\s*U0026/g, '').trim(), c = e.data.case ? byId.get(e.data.case) : undefined;
    if (!t) return `${mediaOf(e.data) || 'Фото'} из канала, ${dateOf(e)}`;
    return /^\p{L}$/u.test(t) ? `Буква «${t.toUpperCase()}»${c ? ` — ${c.data.title}` : ''}` : shorten(t, 44);
  };
  const count = (xs: string[]) => xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>());
  const n1 = count(all.map(base));
  const dated = (e: LentaEntry) => (n1.get(base(e))! > 1 && e.data.title ? `${base(e)}, ${dateOf(e)}` : base(e));
  const n2 = count(all.map(dated));
  const descs = new Map(all.map((e) => [e.data.id, describe(e, e.data.case ? byId.get(e.data.case) : undefined)]));
  const nd = count([...descs.values()]);
  return new Map(all.map((e) => {
    const d = e.data, c = d.case ? byId.get(d.case) : undefined;
    if (KEEP_META.has(d.id)) {
      const excerpt = d.text.replace(/^\s*\d{1,2}\/\d{2}\s*[-—–]*\s*/, '').replace(/\s+/g, ' ').trim();
      return [d.id, {
        title: `${shorten(d.title, 44)} — пост ${d.id}`,
        description: `${shorten(excerpt, 150)} — пост ${d.id} из канала «Так, например» (taknaprimer)${c ? `, кейс «${c.data.title}»` : ''}, ${dateOf(e)}.`,
      }];
    }
    const title = n2.get(dated(e))! > 1 ? `${base(e)}, пост ${d.id}` : dated(e);
    const desc = descs.get(d.id)!;
    return [d.id, { title, description: nd.get(desc)! > 1 ? desc.replace(/\.$/, `, пост ${d.id}.`) : desc }];
  }));
}

export const postUrl = (e: LentaEntry) => `/lenta/${e.data.id}/`;

// Голые ссылки в тексте поста → кликабельные (текст экранируется)
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
export function linkify(text: string): string {
  return esc(text).replace(/(https?:\/\/[^\s<]+)/g, (m) => `<a href="${m}" target="_blank" rel="noopener" class="underline decoration-line underline-offset-4 hover:text-accent break-all">${m}</a>`);
}
