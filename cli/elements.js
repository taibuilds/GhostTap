import { CliError } from './client.js';

export const centerOf = (node) => [node.x + node.width / 2, node.y + node.height / 2];

export function blockedReason(node, keyboard) {
  const [x, y] = centerOf(node);
  if (
    keyboard &&
    x >= keyboard.screenX &&
    x <= keyboard.screenX + keyboard.width &&
    y >= keyboard.screenY &&
    y <= keyboard.screenY + keyboard.height
  ) {
    return 'under the keyboard (ghosttap hide-keyboard)';
  }
  if (!node.hittable) return 'covered by another element, or not accepting touches';
  if (!node.enabled) return 'disabled';
  return null;
}

export function findElements(nodes, { id, text }) {
  if (id !== undefined) return withoutNested(nodes, (node) => node.id === id);

  const wanted = text.trim().toLowerCase();
  const texts = (node) => [node.label, node.value].filter(Boolean).map((item) => item.trim().toLowerCase());
  const exact = withoutNested(nodes, (node) => texts(node).includes(wanted));
  if (exact.length > 0) return exact;
  return withoutNested(nodes, (node) => texts(node).some((item) => item.includes(wanted)));
}

function withoutNested(nodes, matches) {
  return nodes.filter((node) => {
    if (!matches(node)) return false;
    for (let parent = node.parent; parent != null; parent = nodes[parent].parent) {
      if (matches(nodes[parent])) return false;
    }
    return true;
  });
}

export function pickElement(tree, selector, { nth, force } = {}) {
  const name = describeSelector(selector);
  const found = findElements(tree.nodes, selector);
  if (found.length === 0) {
    throw new CliError(`Nothing on screen matches ${name}. It may need scrolling to; see: ghosttap tree`);
  }
  if (nth !== undefined) {
    if (!found[nth - 1]) throw new CliError(`${name} has ${found.length} match(es), so there is no --nth ${nth}`);
    found.splice(0, found.length, found[nth - 1]);
  }
  const reachable = force ? found : found.filter((node) => !blockedReason(node, tree.keyboard));
  if (reachable.length === 0) {
    throw new CliError(
      `${name} is on screen but ${blockedReason(found[0], tree.keyboard)}. Use --force to touch that spot anyway.`
    );
  }
  if (reachable.length > 1) {
    const list = reachable.map((node) => `  --nth ${found.indexOf(node) + 1}: ${formatNode(node)}`).join('\n');
    throw new CliError(`${name} matches ${reachable.length} elements:\n${list}`);
  }
  return reachable[0];
}

export function describeSelector({ id, text }) {
  return id !== undefined ? `id "${id}"` : `text "${text}"`;
}

export function formatNode(node, keyboard) {
  const [x, y] = centerOf(node).map(Math.round);
  const parts = [node.role];
  if (node.label) parts.push(JSON.stringify(node.label));
  if (node.id) parts.push(`#${node.id}`);
  if (node.value) parts.push(`value=${JSON.stringify(node.value)}`);
  parts.push(`@${x},${y}`, `${Math.round(node.width)}x${Math.round(node.height)}`);
  if (node.selected) parts.push('[selected]');
  if (node.focused) parts.push('[focused]');
  const blocked = blockedReason(node, keyboard);
  if (blocked) parts.push(`[${blocked}]`);
  return parts.join(' ');
}

export function formatTree({ nodes, keyboard }) {
  const depths = [];
  const lines = nodes.map((node, index) => {
    depths[index] = node.parent == null ? 0 : depths[node.parent] + 1;
    return '  '.repeat(depths[index]) + formatNode(node, keyboard);
  });
  return lines.join('\n') || '(nothing with text, an id or a role is on screen)';
}
