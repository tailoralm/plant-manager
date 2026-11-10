import { Component, ElementRef, viewChild, input, effect, inject, OnDestroy } from '@angular/core';
import { Api } from '../core/api';
import { DatePipe, DecimalPipe } from '@angular/common';
import { Chart, registerables } from 'chart.js';
Chart.register(...registerables);
@Component({
  selector: 'pm-chart',
  standalone: true,
  imports: [DatePipe, DecimalPipe],
  template: `@if (points().length) {
      <div class="chart-wrap">
        <canvas
          #canvas
          role="img"
          aria-label="Measurement trends. Exact values are available in the data table below."
        ></canvas>
      </div>
      <details class="chart-data">
        <summary>View chart data ({{ points().length }} observations)</summary>
        <div class="table-scroll">
          <table>
            <caption class="sr-only">
              Aggregated measurements
            </caption>
            <thead>
              <tr>
                <th scope="col">Plant</th>
                <th scope="col">Measurement</th>
                <th scope="col">Time</th>
                <th scope="col">Average</th>
                <th scope="col">Min / max</th>
                <th scope="col">Count</th>
              </tr>
            </thead>
            <tbody>
              @for (point of points(); track $index) {
                <tr>
                  <td>{{ point.plant_title }}</td>
                  <td>{{ point.label }}</td>
                  <td>{{ point.bucket | date: 'short' }}</td>
                  <td>{{ point.average | number: '1.0-2' }} {{ point.unit }}</td>
                  <td>
                    {{ point.minimum | number: '1.0-2' }} / {{ point.maximum | number: '1.0-2' }}
                  </td>
                  <td>{{ point.count }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </details>
    } @else {
      <div class="chart-empty">
        <p>No numeric readings in this period.</p>
        <span>Record a measurement or choose another date range.</span>
      </div>
    }`,
})
export class MeasurementChart implements OnDestroy {
  api = inject(Api);
  points = input<any[]>([]);
  events = input<any[]>([]);
  granularity = input<'hour' | 'day'>('day');
  canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
  chart?: Chart;
  constructor() {
    effect(() => {
      const points = this.points();
      const events = this.events();
      this.api.effectiveTheme();
      const duration = this.granularity() === 'hour' ? 3600000 : 86400000;
      const canvas = this.canvas();
      this.chart?.destroy();
      if (!canvas || !points.length) return;
      const style = getComputedStyle(document.documentElement);
      const colors = Array.from({ length: 6 }, (_, index) =>
        style.getPropertyValue('--chart-' + (index + 1)).trim(),
      );
      const groups = new Map<string, any[]>();
      for (const p of points) {
        const key = `${p.plant_id}:${p.measurement_type_id}`;
        groups.set(key, [...(groups.get(key) ?? []), p]);
      }
      const buckets = [...new Set(points.map((p) => p.bucket))].sort();
      const datasets = [...groups.values()].map((values, index) => ({
        label: `${values[0].plant_title} · ${values[0].label} (${values[0].unit})`,
        data: buckets.map((b) => values.find((v) => v.bucket === b)?.average ?? null),
        borderColor: colors[index % colors.length],
        backgroundColor: colors[index % colors.length],
        borderDash: index > 5 ? [6, 3] : [],
        borderWidth: 2,
        pointRadius: 3,
        tension: 0.25,
        spanGaps: false,
      }));
      if (events.length)
        datasets.push({
          label: 'Care / photo event',
          data: buckets.map((bucket) =>
            events.some((e) => {
              const d = new Date(e.at),
                b = new Date(bucket);
              return d >= b && d.getTime() < b.getTime() + duration;
            })
              ? (points.find((p) => p.bucket === bucket)?.average ?? null)
              : null,
          ),
          borderColor: colors[1],
          backgroundColor: colors[1],
          borderDash: [],
          borderWidth: 0,
          pointRadius: 6,
          tension: 0,
          spanGaps: false,
        });
      this.chart = new Chart(canvas.nativeElement, {
        type: 'line',
        data: {
          labels: buckets.map((b) =>
            new Date(b).toLocaleString('en', {
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            }),
          ),
          datasets,
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: matchMedia('(prefers-reduced-motion: reduce)').matches ? false : undefined,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: {
              position: 'bottom',
              labels: {
                color: style.getPropertyValue('--muted').trim(),
                usePointStyle: true,
                padding: 20,
              },
            },
            tooltip: {
              callbacks: {
                afterBody: (items) =>
                  events
                    .filter(
                      (e) =>
                        new Date(e.at) >= new Date(buckets[items[0]?.dataIndex]) &&
                        new Date(e.at).getTime() <
                          new Date(buckets[items[0]?.dataIndex]).getTime() + duration,
                    )
                    .map((e) => `${e.plant_title}: ${e.label}`),
              },
            },
          },
          scales: {
            x: {
              ticks: { maxTicksLimit: 6, color: style.getPropertyValue('--muted').trim() },
              grid: { display: false },
            },
            y: {
              ticks: { color: style.getPropertyValue('--muted').trim() },
              grid: { color: style.getPropertyValue('--border').trim() },
            },
          },
        },
      });
    });
  }
  ngOnDestroy() {
    this.chart?.destroy();
  }
}
