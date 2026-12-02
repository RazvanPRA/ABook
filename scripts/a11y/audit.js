// Accessibility rules over a `uiautomator dump` (M8 step 8). Pure functions, tested in
// __tests__/scripts/a11yAudit.test.ts. The dump also lists views hidden from TalkBack (M4 pitfall),
// and a `hitSlop` doesn't show in the bounds: each finding is checked against the code.

/** PROMPT §8's target (44 pt); Android's guideline is 48 dp, reported apart. */
const MIN_TARGET_DP = 44;
const ANDROID_TARGET_DP = 48;

/** Roles RN maps to these classes; they must say whether they are on. */
const TOGGLE_CLASSES = [
  'android.widget.Switch',
  'android.widget.CheckBox',
  'android.widget.RadioButton',
  'android.widget.ToggleButton',
];

/** Classes TalkBack treats as controls, whether or not the dump calls them clickable. */
const CONTROL_CLASSES = [
  'android.widget.Button',
  'android.widget.ImageButton',
  'android.widget.EditText',
  'android.widget.SeekBar',
  ...TOGGLE_CLASSES,
];

const decode = value =>
  value
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#10;/g, '\n')
    .replace(/&amp;/g, '&');

function attributesOf(tag) {
  const attributes = {};
  for (const [, name, value] of tag.matchAll(/([\w-]+)="([^"]*)"/g)) {
    attributes[name] = decode(value);
  }
  return attributes;
}

function boundsOf(text) {
  const match = /\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]/.exec(text ?? '');
  if (!match) {
    return null;
  }
  const [left, top, right, bottom] = match.slice(1).map(Number);
  return { left, top, right, bottom };
}

/** The dump as a tree of `{ attributes, bounds, children }`, under a root without attributes. */
function parseDump(xml) {
  const root = { attributes: {}, bounds: null, children: [] };
  const stack = [root];
  for (const [tag] of xml.matchAll(/<\/?node\b[^>]*>/g)) {
    if (tag.startsWith('</')) {
      stack.pop();
      continue;
    }
    const attributes = attributesOf(tag);
    const node = {
      attributes,
      bounds: boundsOf(attributes.bounds),
      children: [],
    };
    stack[stack.length - 1].children.push(node);
    if (!tag.endsWith('/>')) {
      stack.push(node);
    }
  }
  return root;
}

/** Every node under `node`, with the scrollable views around it. */
function* walk(node, scrollers = []) {
  for (const child of node.children) {
    yield { node: child, scrollers };
    const inner =
      child.attributes.scrollable === 'true'
        ? [...scrollers, child]
        : scrollers;
    yield* walk(child, inner);
  }
}

/** Cut by a scrollable view's edge: its size on screen says nothing. */
const clippedBy = (bounds, scrollers) =>
  scrollers.some(
    ({ bounds: edge }) =>
      edge !== null &&
      (bounds.top <= edge.top ||
        bounds.bottom >= edge.bottom ||
        bounds.left <= edge.left ||
        bounds.right >= edge.right),
  );

const isTrue = (node, name) => node.attributes[name] === 'true';
const ownLabel = node =>
  (node.attributes['content-desc'] || node.attributes.text || '').trim();

/** What TalkBack can read for a node: its own label, or the text inside it. */
function spokenLabel(node) {
  const own = ownLabel(node);
  if (own) {
    return own;
  }
  for (const { node: inner } of walk(node)) {
    const label = ownLabel(inner);
    if (label) {
      return label;
    }
  }
  return '';
}

const isControl = node =>
  isTrue(node, 'clickable') ||
  isTrue(node, 'checkable') ||
  CONTROL_CLASSES.includes(node.attributes.class);

/** A short name for a node in a finding. */
function describe(node) {
  const kind = (node.attributes.class || '').split('.').pop();
  const label = spokenLabel(node);
  return `${kind}${label ? ` "${label.slice(0, 60)}"` : ''} ${node.attributes.bounds ?? ''}`;
}

/**
 * The findings of one screen. `density` is the screen's dpi (`wm density`), for sizes in dp.
 * Only the app's own nodes count (`package`); the system bars are skipped.
 */
function audit(xml, { density, appPackage = 'com.abook' }) {
  const scale = density / 160;
  const findings = [];
  const add = (rule, node, detail) =>
    findings.push({
      rule,
      node: describe(node),
      ...(detail ? { detail } : {}),
    });
  for (const { node, scrollers } of walk(parseDump(xml))) {
    if (node.attributes.package !== appPackage || !isControl(node)) {
      continue;
    }
    if (!spokenLabel(node)) {
      add('no-label', node);
    }
    const { bounds } = node;
    if (bounds && !clippedBy(bounds, scrollers)) {
      const width = Math.round((bounds.right - bounds.left) / scale);
      const height = Math.round((bounds.bottom - bounds.top) / scale);
      const smallest = Math.min(width, height);
      if (smallest < ANDROID_TARGET_DP) {
        const rule = smallest < MIN_TARGET_DP ? 'small-target' : 'under-48';
        add(rule, node, `${width}×${height} dp`);
      }
    }
    if (
      TOGGLE_CLASSES.includes(node.attributes.class) &&
      !isTrue(node, 'checkable')
    ) {
      add('no-state', node, 'a toggle that is not checkable');
    }
  }
  return findings;
}

/** Findings of several screens, the same node listed once per screen. */
function summarize(screens) {
  const byRule = {};
  for (const { findings } of screens) {
    for (const { rule } of findings) {
      byRule[rule] = (byRule[rule] ?? 0) + 1;
    }
  }
  return byRule;
}

module.exports = {
  ANDROID_TARGET_DP,
  MIN_TARGET_DP,
  audit,
  parseDump,
  spokenLabel,
  summarize,
};
