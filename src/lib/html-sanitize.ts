// Cleans AI-written site HTML before it is stored or shown. The generator writes whole pages, so the
// output is untrusted: scripts, iframes, forms and inline event handlers are removed, and only https
// images, links and Google Fonts stylesheets are allowed through.
import sanitizeHtml from 'sanitize-html'

const FONT_HOSTS = ['https://fonts.googleapis.com/', 'https://fonts.gstatic.com/']

export function sanitizeSiteHtml(html: string): string {
  const cleaned = sanitizeHtml(html, {
    allowedTags: [
      'html', 'head', 'body', 'meta', 'title', 'style', 'link',
      'header', 'nav', 'main', 'section', 'article', 'aside', 'footer',
      'div', 'span', 'p', 'a', 'img', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'ul', 'ol', 'li', 'strong', 'em', 'b', 'i', 'small', 'br', 'hr',
      'button', 'input', 'label', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
      'svg', 'path', 'g', 'circle', 'rect', 'line', 'polyline', 'polygon', 'ellipse', 'defs', 'linearGradient', 'stop',
    ],
    allowedAttributes: {
      '*': ['class', 'id', 'style', 'title', 'role', 'aria-*', 'data-*'],
      a: ['href', 'target', 'rel'],
      img: ['src', 'alt', 'width', 'height', 'loading'],
      meta: ['charset', 'name', 'content'],
      link: ['rel', 'href', 'crossorigin'],
      input: ['type', 'value', 'readonly', 'placeholder', 'aria-label'],
      button: ['type'],
      svg: ['viewBox', 'width', 'height', 'fill', 'stroke', 'xmlns'],
      path: ['d', 'fill', 'stroke', 'stroke-width'],
      circle: ['cx', 'cy', 'r', 'fill', 'stroke'],
      rect: ['x', 'y', 'width', 'height', 'rx', 'fill', 'stroke'],
      line: ['x1', 'y1', 'x2', 'y2', 'stroke'],
      polyline: ['points', 'fill', 'stroke'],
      polygon: ['points', 'fill', 'stroke'],
      ellipse: ['cx', 'cy', 'rx', 'ry', 'fill'],
      g: ['fill', 'stroke', 'transform'],
      stop: ['offset', 'stop-color'],
      linearGradient: ['id', 'x1', 'y1', 'x2', 'y2'],
    },
    allowedSchemes: ['https', 'mailto'],
    allowedSchemesByTag: { img: ['https'], a: ['https', 'mailto'] },
    allowProtocolRelative: false,
    // Keep CSS text inside <style>; everything else in this list is dropped with its contents.
    nonTextTags: ['script', 'textarea', 'option', 'noscript', 'iframe', 'object', 'embed', 'template'],
    // <style> is allowed on purpose: CSS is cleaned below. Scripts, frames and handlers are removed above.
    allowVulnerableTags: true,
    exclusiveFilter: (frame) => {
      // Stylesheet links are only allowed to Google Fonts.
      if (frame.tag === 'link') {
        const href = frame.attribs.href ?? ''
        return !FONT_HOSTS.some((host) => href.startsWith(host))
      }
      if (frame.tag === 'meta') {
        // Block http-equiv refresh and any other meta that could redirect.
        return Boolean(frame.attribs['http-equiv'])
      }
      return false
    },
  })

  // Strip CSS that can load remote code or run old-style expressions.
  return cleaned
    .replace(/@import[^;]*;?/gi, '')
    .replace(/expression\s*\(/gi, '(')
    .replace(/javascript\s*:/gi, '')
    .replace(/url\(\s*(['"]?)(?!https:\/\/|data:image\/)[^)]*\)/gi, 'none')
}
