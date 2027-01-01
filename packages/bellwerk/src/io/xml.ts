import { en, type Messages } from '../locales/en.js';
import { fillIn } from '../locales/index.js';
/** A small XML reader for data files. No namespaces, no DTDs, so nothing external is ever loaded. */
export interface XmlNode {
  name: string;
  attributes: Record<string, string>;
  children: XmlNode[];
  text: string;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (s: string): string =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (all, e: string) => {
    if (e[0] === '#') {
      const code = e[1]!.toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return code <= 0x10ffff ? String.fromCodePoint(code) : all;
    }
    return ENTITIES[e] ?? all;
  });

export function parseXml(source: string, msg: Messages = en): XmlNode {
  const root: XmlNode = { name: '', attributes: {}, children: [], text: '' };
  const stack = [root];
  const token = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<!DOCTYPE[^>]*>|<\/([^\s>]+)\s*>|<([^\s/>!?]+)((?:\s+[^\s=>/]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let end = 0;
  for (let m = token.exec(source); m; m = token.exec(source)) {
    if (m.index !== end) throw new Error(fillIn(msg.file.xmlNear, { position: end }));
    end = token.lastIndex;
    const top = stack[stack.length - 1]!;
    if (m[6] !== undefined) top.text += decode(m[6]);
    else if (m[1] !== undefined) top.text += m[1];
    else if (m[2] !== undefined) {
      if (stack.length < 2 || top.name !== m[2]) throw new Error(fillIn(msg.file.xmlClose, { close: m[2], open: top.name }));
      stack.pop();
    } else if (m[3] !== undefined) {
      const node: XmlNode = { name: m[3], attributes: {}, children: [], text: '' };
      for (const a of (m[4] ?? '').matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) node.attributes[a[1]!] = decode(a[2] ?? a[3] ?? '');
      top.children.push(node);
      if (!m[5]) stack.push(node);
    }
  }
  if (end !== source.length) throw new Error(fillIn(msg.file.xmlNear, { position: end }));
  if (stack.length > 1) throw new Error(fillIn(msg.file.xmlOpen, { name: stack[stack.length - 1]!.name }));
  const first = root.children[0];
  if (!first) throw new Error(msg.file.xmlEmpty);
  return first;
}

export const child = (n: XmlNode | undefined, name: string): XmlNode | undefined => n?.children.find((c) => c.name === name);
export const children = (n: XmlNode | undefined, name: string): XmlNode[] => n?.children.filter((c) => c.name === name) ?? [];
/** A name can consist of spaces only, which is not the same as no name. */
const plain = (n: XmlNode): string => n.text.trim() || (/^ +$/.test(n.text) ? n.text : '');
export const text = (n: XmlNode | undefined, name: string): string => {
  const c = child(n, name);
  return c ? plain(c) : '';
};
export const texts = (n: XmlNode | undefined, name: string): string[] => children(n, name).map(plain);
