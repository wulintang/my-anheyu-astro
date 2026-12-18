import { unified, markdownConfigDefaults } from '@astrojs/markdown-remark';
import remarkMath from 'remark-math';
import remarkDirective from 'remark-directive';
import { remarkTabs } from './remark-tabs.mjs';
import rehypeKatex from 'rehype-katex';
import { rehypeHeadingAnchors } from './rehype-heading-anchors.mjs';
import { rehypeAlerts } from './rehype-alerts.mjs';
import { rehypeImageGroups } from './rehype-image-groups.mjs';
import { rehypeMermaid } from './rehype-mermaid.mjs';

const processor = unified({
  remarkPlugins: [remarkMath, remarkDirective, remarkTabs],
  rehypePlugins: [rehypeKatex, rehypeHeadingAnchors, rehypeAlerts, rehypeImageGroups, rehypeMermaid]
});

const HTML_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  hellip: '…', mdash: '—', ndash: '–', middot: '·', bull: '•',
  ldquo: '\u201c', rdquo: '\u201d', lsquo: '\u2018', rsquo: '\u2019'
};

function decodeHeadingText(text) {
  return text.replace(
    /&#(x[0-9a-f]+|[0-9]+);|&([a-z]+);/gi,
    (match, code, name) => {
      if (code) {
        const value = code[0].toLowerCase() === 'x'
          ? parseInt(code.slice(1), 16)
          : parseInt(code, 10);
        return Number.isFinite(value) && value > 0 && value <= 0x10ffff
          ? String.fromCodePoint(value)
          : match;
      }
      return HTML_ENTITIES[name.toLowerCase()] ?? match;
    }
  );
}

function withHeadingIds(html) {
  let index = 0;
  const headings = [];
  const out = html.replace(
    /<h([1-6])([^>]*)>([\s\S]*?)<\/h\1>/g,
    (_full, level, attrs, inner) => {
      index += 1;
      let slug = '';
      const idMatch = attrs.match(/\bid="([^"]*)"/);
      if (idMatch) {
        slug = idMatch[1];
      } else {
        slug = `post-heading-${index}`;
        attrs = `${attrs} id="${slug}"`;
      }
      const plain = inner.replace(/<a[^>]*class="[^"]*heading-anchor[^"]*"[^>]*>[\s\S]*?<\/a>/g, '');
      const text = decodeHeadingText(plain.replace(/<[^>]+>/g, '')).trim();
      if (text) headings.push({ depth: Number(level), slug, text });
      return `<h${level}${attrs}>${inner}</h${level}>`;
    }
  );
  return { html: out, headings };
}

let rendererPromise;
function getRenderer() {
  if (!rendererPromise) {
    rendererPromise = processor.createRenderer(markdownConfigDefaults);
  }
  return rendererPromise;
}

export async function renderMarkdown(content) {
  const renderer = await getRenderer();
  const result = await renderer.render(content ?? '');
  return withHeadingIds(result.code);
}
