// The dev gallery's forced states: a copy of every hover, keyboard-focus and pressed style rule that also applies inside a cell marked data-force, so one picture shows every state at once.

const FOCUSABLE = 'a[href], button, input, select, textarea, [tabindex]'

/** Each pseudo-class the gallery forces, and what stands in for it: being inside a cell marked with that state. */
const STAND_IN = {
  hover: ':is([data-force="hover"] *)',
  active: ':is([data-force="pressed"] *)',
  'focus-within': ':is([data-force="focus"] *)',
  // only the control takes focus, not every element inside the cell
  focus: `:is([data-force="focus"] :is(${FOCUSABLE}))`,
  'focus-visible': `:is([data-force="focus"] :is(${FOCUSABLE}))`,
} as const

/** `selector` with each forced pseudo-class replaced by its stand-in, or null when it has none. */
export function forcedSelector(selector: string): string | null {
  const out = selector.replace(/:(hover|active|focus-within|focus-visible|focus)(?![\w-])/g, (_, p: keyof typeof STAND_IN) => STAND_IN[p])
  return out === selector ? null : out
}

const copied = new WeakSet<CSSRule>()

/** Adds the forced copy right after every rule of the page's style sheets that has one; each rule once, so calling again adds nothing. */
export function forceStates(doc: Document): void {
  for (const sheet of Array.from(doc.styleSheets)) {
    let rules: CSSRuleList
    try {
      rules = sheet.cssRules
    } catch {
      continue // a sheet from another origin cannot be read
    }
    addCopies(sheet, rules)
  }
}

function addCopies(parent: CSSStyleSheet | CSSGroupingRule, rules: CSSRuleList): void {
  // backwards, so a copy inserted after rule i moves no rule still to be read
  for (let i = rules.length - 1; i >= 0; i--) {
    const rule = rules[i]
    if (rule instanceof CSSStyleRule) {
      if (copied.has(rule)) continue
      copied.add(rule)
      const selector = forcedSelector(rule.selectorText)
      try {
        if (selector) parent.insertRule(`${selector}{${rule.style.cssText}}`, i + 1)
      } catch {
        // a copy the browser refuses is left out; the other rules still get theirs
      }
      // no style sheet here nests rules (`&:hover`), so a style rule's own children are not walked
    } else if (rule instanceof CSSGroupingRule) addCopies(rule, rule.cssRules)
  }
}
