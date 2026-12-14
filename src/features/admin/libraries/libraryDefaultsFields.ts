// "Defaults for all libraries" settings as field lists, by section of the page's draft (system = server configuration, nfo = xbmcmetadata); the page adds the date-added and NFO-user rows and the drop-downs whose choices come from the server.
import type { Field } from '../ui/fieldList'

const sw = (path: [string, string], label: string): Field => ({ path, kind: 'switch', label })

export const DISPLAY_FIELDS: readonly Field[] = [
  sw(['system', 'EnableFolderView'], 'web_admin_defaults_folder_view'),
  sw(['system', 'DisplaySpecialsWithinSeasons'], 'web_admin_defaults_specials'),
  sw(['system', 'EnableGroupingMoviesIntoCollections'], 'web_admin_defaults_group_movies'),
  sw(['system', 'EnableGroupingShowsIntoCollections'], 'web_admin_defaults_group_shows'),
  sw(['system', 'EnableExternalContentInSuggestions'], 'web_admin_defaults_external'),
]

export const CHAPTER_INTERVAL: Field = { path: ['system', 'DummyChapterDuration'], kind: 'number', label: 'web_admin_defaults_interval', help: true, min: 0, max: 36000, unitKey: 'web_admin_defaults_seconds' }

export const NFO_FIELDS: readonly Field[] = [
  sw(['nfo', 'SaveImagePathsInNfo'], 'web_admin_defaults_nfo_image_paths'),
  sw(['nfo', 'EnablePathSubstitution'], 'web_admin_defaults_nfo_substitution'),
  sw(['nfo', 'EnableExtraThumbsDuplication'], 'web_admin_defaults_nfo_extrathumbs'),
]
