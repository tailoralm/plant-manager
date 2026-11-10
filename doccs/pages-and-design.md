# Pages and design

## Navigation and workflows

| Route                 | Behavior                                                                                                       |
| --------------------- | -------------------------------------------------------------------------------------------------------------- |
| `/login`, `/register` | Labelled credentials, inline errors, password-manager support; registration explains when closed               |
| `/`                   | Active alerts first, totals, recent journal activity, navigation shortcuts and quick measurement action        |
| `/monitoring`         | Plant/space/type/time filters, numeric series, event markers, accessible table, alert rules and event history  |
| `/spaces`             | Space cards with plant counts and active-alert indicators; create/edit/remove actions                          |
| `/spaces/:id`         | Editable space, current plant cards, associated sensors and plant creation                                     |
| `/plants/:id`         | Editable plant, current space and move action; Overview, Measurements, Photos, Comments and Space history tabs |
| `/settings`           | Theme, profile/password, custom measurement types and logout                                                   |
| `/settings/sensors`   | Tuya connection, device discovery, mapping forms, active toggles, latest status and reading history            |

First use: register → create space → add plant → record care → inspect monitoring → add an alert. Sensor setup is optional and follows manual care setup.

## Visual system

Use a calm botanical dashboard: forest-green primary actions, warm neutral backgrounds, clear white cards and dark evergreen surfaces. Color roles use CSS variables. Typography uses local system fonts so the application does not rely on a font CDN. Use one consistent outline SVG icon family, clear headings, moderate rounded corners and minimal motion. Never imply telemetry is live: show observation time, offline/error and stale states.

At widths below 600px use four labelled bottom navigation items, single-column cards, full-width forms, and 44px minimum targets. At 600px and above use a sidebar; expand grids progressively through desktop. Keep bottom content clear of navigation and safe areas. Tabs can scroll horizontally without forcing page overflow. Images use local thumbnail derivatives and lazy loading.

## Accessibility and feedback

All controls support keyboard operation. Dialogs have focus management, Escape/close controls, and labelled content. Forms associate errors with fields; failed multi-field forms focus a linked error summary. Dynamic feedback uses live regions. Provide visible focus, a skip link, chart data tables, text status labels and WCAG AA contrast in each theme. Respect reduced motion. Theme choice is light, dark or system and is cached locally and saved to the account.

Every collection has loading, empty and error states with an action or retry. Confirm destructive changes. Keep submitted data on validation failures. Gallery swipe has previous/next button alternatives. Photo uploads accept camera capture or gallery selection. Password reset uses the documented server procedure rather than an inactive email-recovery link.
