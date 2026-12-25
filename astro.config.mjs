import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';

import tailwind from "@astrojs/tailwind";

// Wraps each markdown table in a named, keyboard-scrollable region, so the table keeps display: table.
function rehypeTableScroll() {
  return (tree) => {
    let heading = '';
    const text = (n) => n.value ?? (n.children ?? []).map(text).join('');
    const walk = (node) => {
      node.children?.forEach((child, i) => {
        if (/^h[2-4]$/.test(child.tagName)) heading = text(child);
        if (child.tagName !== 'table') return walk(child);
        node.children[i] = {
          type: 'element',
          tagName: 'div',
          properties: { className: ['table-scroll'], role: 'region', tabIndex: 0, ariaLabel: heading ? `Table: ${heading}` : 'Table' },
          children: [child],
        };
      });
    };
    walk(tree);
  };
}

export default defineConfig({
  site: 'https://pranjal0207.github.io',
  integrations: [mdx(), sitemap(), tailwind()],
  markdown: {
    rehypePlugins: [rehypeTableScroll],
    syntaxHighlight: 'shiki',
    shikiConfig: {
      themes: {
        light: 'catppuccin-mocha',
        dark: 'catppuccin-latte',
      },
    }
  },
});


