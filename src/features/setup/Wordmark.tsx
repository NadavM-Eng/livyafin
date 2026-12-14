// The top row of the sign-in, sign-up and reset pages: the whale mark and the app's name at the start, the language switch and the clock at the end (on phones the switch alone); all scroll away with the page.
import { Clock } from '../../app/shell/Clock'
import { APP_NAME } from '../../lib/buildInfo'
import { usePrefs } from '../../stores/preferences'
import { HelpLink } from '../../app/shell/HelpLink'
import { PageLanguageSwitch } from '../../ui/inputs/PageLanguageSwitch'
import { AppLogo } from '../../ui/icons/AppLogo'
import styles from './Wordmark.module.css'

/**
 * Boards SI-*, SU-*: the clock sits in this row, never fixed over the page (flow test F01: on a phone the fixed clock
 * covered circles once the page scrolled).
 */
export function Wordmark() {
  const showClock = usePrefs('showClock')
  return (
    <div className={styles.top}>
      {/* the mark and name read left to right in every page (the whale swims toward the name); their box follows the
          page, so it keeps to the page's start. Board d21 C1 colours the name's "fin" in the theme's colour: a span
          inside the one name, so screen readers still read a single word. */}
      <span className={styles.wordmark}>
        <bdi dir="ltr" className={styles.lockup}>
          <AppLogo className={styles.mark} />
          <span>
            {APP_NAME.slice(0, -3)}
            <span className={styles.fin}>{APP_NAME.slice(-3)}</span>
          </span>
        </bdi>
      </span>
      {/* decision: a prominent עברית | English switch on the sign-in, sign-up and reset pages, just before the clock; on
          phones it takes the clock's place (designer: no clock is needed before sign-in) */}
      {/* the picture guides for new users */}
      <HelpLink placement="top" />
      <PageLanguageSwitch />
      {showClock && (
        <span className={styles.clock}>
          <Clock placement="inline" />
        </span>
      )}
    </div>
  )
}
