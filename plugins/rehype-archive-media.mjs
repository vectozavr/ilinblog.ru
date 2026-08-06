/**
 * Adds progressive-loading attributes to legacy media without changing the
 * article source. This runs at build time and adds no browser JavaScript.
 */
export default function rehypeArchiveMedia({ base = '/' } = {}) {
  const normalizedBase = base === '/' ? '' : `/${base.replace(/^\/+|\/+$/g, '')}`;
  return (tree) => {
    walk(tree, normalizedBase);
  };
}

function walk(node, base) {
  if (!node || typeof node !== 'object') return;

  if (node.type === 'element') {
    node.properties ??= {};

    for (const property of ['src', 'href', 'poster']) {
      const value = node.properties[property];
      if (typeof value === 'string' && value.startsWith('/archive-media/')) {
        node.properties[property] = `${base}${value}`;
      }
    }

    if (node.tagName === 'img') {
      node.properties.loading ??= 'lazy';
      node.properties.decoding ??= 'async';
    }

    if (node.tagName === 'iframe') {
      node.properties.loading ??= 'lazy';
      node.properties.title ??= 'Встроенное видео из оригинальной статьи';
    }
  }

  if (Array.isArray(node.children)) {
    for (const child of node.children) walk(child, base);
  }
}
