// Web addition: whether the player shows the phone control strip and the phone subtitle minimum size (a finger-sized row of the essential buttons, the rest behind "More").
import { useMediaQuery } from '../../../lib/media'

/**
 * A touch screen that is narrow (a phone in portrait, a split screen) or low (a phone in landscape). Tablets and
 * every mouse screen keep the full strip. PlayerView.module.css and Controller.module.css use the same condition
 * (CSS cannot import it): keep them equal.
 */
export const PHONE_STRIP_QUERY = '(pointer: coarse) and (max-width: 699px), (pointer: coarse) and (max-height: 500px)'

export const usePhoneStrip = (): boolean => useMediaQuery(PHONE_STRIP_QUERY)
