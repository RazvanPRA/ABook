/**
 * @jest-environment node
 */
import {
  audit,
  parseDump,
  spokenLabel,
  summarize,
} from '../../scripts/a11y/audit';

// Density 480: 3 px per dp, as on the emulator
const DENSITY = 480;

const node = (attributes: Record<string, string>, inner = '') => {
  const all = {
    package: 'com.abook',
    class: 'android.view.ViewGroup',
    text: '',
    'content-desc': '',
    checkable: 'false',
    clickable: 'false',
    scrollable: 'false',
    bounds: '[0,0][300,300]',
    ...attributes,
  };
  const text = Object.entries(all)
    .map(([name, value]) => `${name}="${value}"`)
    .join(' ');
  return inner ? `<node ${text}>${inner}</node>` : `<node ${text} />`;
};

const dump = (inner: string) =>
  `<?xml version='1.0' encoding='UTF-8' standalone='yes' ?><hierarchy rotation="0">${inner}</hierarchy>`;

const rules = (xml: string) =>
  audit(dump(xml), { density: DENSITY }).map(({ rule, detail }) =>
    detail ? `${rule} ${detail}` : rule,
  );

describe('the accessibility audit', () => {
  it('reads the tree, labels and decoded text', () => {
    const tree = parseDump(
      dump(
        node({ clickable: 'true' }, node({ text: 'Șterge &quot;Ion&quot;' })),
      ),
    );
    const button = tree.children[0];
    expect(button?.children).toHaveLength(1);
    expect(button && spokenLabel(button)).toBe('Șterge "Ion"');
  });

  it('passes a labelled control of 48 dp', () => {
    expect(
      rules(node({ class: 'android.widget.Button', 'content-desc': 'Redă' })),
    ).toEqual([]);
  });

  it('finds a control TalkBack has nothing to read for', () => {
    expect(rules(node({ clickable: 'true' }, node({})))).toEqual(['no-label']);
    expect(rules(node({ class: 'android.widget.Button' }))).toEqual([
      'no-label',
    ]);
  });

  it('accepts the text inside a control as its label', () => {
    expect(
      rules(node({ clickable: 'true' }, node({ text: 'Salvează' }))),
    ).toEqual([]);
  });

  it('tells a target under 44 dp from one under Android’s 48 dp', () => {
    expect(
      rules(
        node({ clickable: 'true', text: 'a', bounds: '[0,0][132,132]' }) +
          node({ clickable: 'true', text: 'b', bounds: '[0,0][300,96]' }),
      ),
    ).toEqual(['under-48 44×44 dp', 'small-target 100×32 dp']);
  });

  it('skips the size of a control cut by a scroll view’s edge', () => {
    const list = node(
      { scrollable: 'true', bounds: '[0,0][900,900]' },
      node({ clickable: 'true', text: 'Carte', bounds: '[0,894][900,900]' }),
    );
    expect(rules(list)).toEqual([]);
  });

  it('wants a toggle to be checkable', () => {
    expect(
      rules(node({ class: 'android.widget.Switch', text: 'Redare în fundal' })),
    ).toEqual(['no-state a toggle that is not checkable']);
    expect(
      rules(
        node({
          class: 'android.widget.RadioButton',
          checkable: 'true',
          text: 'Toate',
        }),
      ),
    ).toEqual([]);
  });

  it('skips the nodes of other packages', () => {
    expect(
      rules(node({ package: 'com.android.systemui', clickable: 'true' })),
    ).toEqual([]);
  });

  it('counts the findings of several screens by rule', () => {
    const findings = audit(
      dump(node({ clickable: 'true', bounds: '[0,0][90,90]' })),
      { density: DENSITY },
    );
    expect(summarize([{ findings }, { findings }])).toEqual({
      'no-label': 2,
      'small-target': 2,
    });
  });
});
