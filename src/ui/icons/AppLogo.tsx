// The app's mark, the Livyafin whale (the owner's icon C1, d21), drawn inline so it takes the text colour.
/**
 * The same whale as `tools/livyafin-icon.svg`, without the tile. The caller's class sets its height (the width follows)
 * and its colour; it is hidden from screen readers, because the name or heading beside it says what it is.
 */
export function AppLogo({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="85 113 342 286" fill="currentColor" aria-hidden="true">
      <path
        fillRule="evenodd"
        d="M151 343c-1-8 3-28 5-44 2-16 2-34 7-52 4-19 9-42 20-59 11-17 26-34 44-44 17-11 41-18 61-21 20-4 41-2 60 3 19 4 42 15 52 19 11 4 7 3 10 5 3 2 7 4 9 8 2 3 2 7 1 12 0 5-4 11-6 16-3 5-6 10-8 14-3 4-6 8-9 11-4 2-8 4-12 5-4 2-9 3-13 4-4 0-2 1-10-1-7-1-22-10-32-12-10-2-20-3-31-1-10 1-20 5-31 10-10 4-21 10-33 18-11 8-24 20-34 32-10 12-19 26-25 39-7 13-9 34-12 39-5 7-11 6-13-1ZM392 210c-4-2-17-6-28-10-11-4-30-10-37-12-6-2-9-1-4 1 6 3 28 11 39 15 11 3 22 7 27 8 6 1 7 0 3-2ZM169 303c0 0 24-39 37-53 14-15 30-24 44-33 14-8 26-15 40-18 15-2 47 3 47 2 0 0-33-7-47-5-15 2-29 8-43 17-14 9-31 20-44 35-13 15-35 55-34 55ZM342 179a5 5 0 1 0 10 0a5 5 0 1 0 -10 0Z"
      />
      <path d="M156 324c-3 2-3 10-8 14-4 3-13 3-20 7-7 3-15 7-22 11-5 5-15 17-15 17 0 0 18 0 26 0 8-1 18 0 24-1 6 0 13-5 13-5 0 0 5 6 10 9 6 3 15 5 23 8 8 3 25 9 25 9 0 0-5-15-10-21-4-7-11-13-16-18-6-5-14-8-17-13-4-5-1-13-3-16-2-2-8-3-10-1ZM310 199c2 3-6 13-9 18-5 6-11 14-14 17-4 2-7 1-7-3 0-2 5-11 7-16 1-6-1-10 3-13 3-2 18-5 20-3Z" />
    </svg>
  )
}
