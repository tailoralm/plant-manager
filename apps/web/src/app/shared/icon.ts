import { Component, input } from '@angular/core';
const paths: Record<string, string> = {
  leaf: 'M20 4c-8-1-15 2-15 9a6 6 0 0 0 6 6c7 0 10-7 9-15ZM4 21 15 10',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  chart: 'M4 3v17h17M7 14l4-5 4 3 5-7',
  spaces: 'M3 10l9-7 9 7v10H3zM9 20v-7h6v7',
  settings:
    'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM9 3h6l1 3 3 1 2 5-2 5-3 1-1 3H9l-1-3-3-1-2-5 2-5 3-1z',
  plus: 'M12 5v14M5 12h14',
  arrow: 'M5 12h14M14 7l5 5-5 5',
  drop: 'M12 3C9 8 5 11 5 15a7 7 0 0 0 14 0c0-4-4-7-7-12Z',
  alert: 'M12 3 2 21h20ZM12 9v5M12 17v1',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v2M12 20v2M2 12h2M20 12h2M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2',
  sensor: 'M8 12a4 4 0 0 1 8 0M4 12a8 8 0 0 1 16 0M12 12v8M8 20h8',
  camera: 'M3 7h4l2-3h6l2 3h4v14H3ZM8 13a4 4 0 1 0 8 0 4 4 0 0 0-8 0',
  close: 'M6 6l12 12M6 18 18 6',
  back: 'M19 12H5M10 7l-5 5 5 5',
  check: 'M4 12l5 5L20 6',
  edit: 'm4 16 12-12 4 4L8 20H4zM13 7l4 4',
  trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',
  clock: 'M12 8v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
  logout: 'M9 4H4v16h5M10 12h11M16 7l5 5-5 5',
};
@Component({
  selector: 'pm-icon',
  standalone: true,
  template: `<svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.65"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path [attr.d]="path()" />
  </svg>`,
  styles: [
    `
      :host {
        display: inline-flex;
        width: 22px;
        height: 22px;
        flex-shrink: 0;
      }
      svg {
        width: 100%;
        height: 100%;
      }
    `,
  ],
})
export class Icon {
  name = input('leaf');
  path() {
    return paths[this.name()] ?? paths['leaf'];
  }
}
