'use client';

import { useEffect } from 'react';

/**
 * Wide tables on a phone: show only the important columns and pin the first two so you always know which row you are on.
 *
 *  • Pinned: columns 1 and 2 stay put while the rest scrolls sideways, but only while together they take at most HALF the
 *            screen width. If they would take more, only column 1 is pinned (and capped at half), so the scrolling
 *            columns always have room.
 *  • Shown:  the pinned columns, an "Actions" column, and the ones the table lists in data-keep="3,7" (1-based; "last" works too).
 *            Tables of 5 columns or fewer show everything.
 *  • A small "Show all columns" button on the table brings the hidden ones back.
 *  • data-pin="off" leaves a table's own sticky columns alone.
 *
 * Done once, here, by looking at the table, so no table needs its own mobile layout. Hiding and pinning only apply under 768px (see globals.css).
 */
export function ResponsiveTables() {
  useEffect(() => {
    const main = document.querySelector('main');
    if (!main) return;

    let run2: () => void = () => {};
    const enhance = (table: HTMLTableElement) => {
      const headRow = table.tHead?.rows[0] ?? table.rows[0];
      if (!headRow) return;
      const heads = Array.from(headRow.cells);
      const n = heads.length;
      if (n < 4) return;

      const pin = table.dataset.pin !== 'off';
      const hideExtra = n > 5;
      const keep = new Set<number>([1, 2]);
      (table.dataset.keep ?? '').split(',').map(t => t.trim()).filter(Boolean).forEach(t => keep.add(t === 'last' ? n : Number(t)));
      heads.forEach((h, i) => { if (/^actions?$/i.test((h.textContent ?? '').trim())) keep.add(i + 1); });

      Array.from(table.rows).forEach(row => {
        if (row.cells.length !== n) return;            // empty-state and spanning rows are left alone
        Array.from(row.cells).forEach((cell, i) => {
          cell.classList.toggle('m-hide', hideExtra && !keep.has(i + 1));
          cell.classList.toggle('m-nw', i < 2);                 // one line each, so their width is stable and measurable
          if (pin) cell.classList.toggle('m-pin1', i === 0);
        });
      });

      if (pin) {
        // Both pinned columns fit in half the screen? Then pin both. If not, pin only the first so the rest has room.
        const w1 = heads[0].getBoundingClientRect().width;
        const w2 = heads[1].getBoundingClientRect().width;
        const both = window.innerWidth >= 768 || w1 + w2 <= window.innerWidth * 0.5;
        Array.from(table.rows).forEach(row => { if (row.cells.length === n) row.cells[1].classList.toggle('m-pin2', both); });
        table.style.setProperty('--m-pin2-left', `${w1}px`);
      }

      // The way back to the hidden columns.
      if (hideExtra) {
        const wrap = table.closest('.overflow-x-auto') ?? table.parentElement;
        if (wrap && !wrap.previousElementSibling?.classList.contains('m-cols-toggle')) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'm-cols-toggle';
          btn.textContent = 'Show all columns';
          btn.addEventListener('click', () => {
            const all = table.dataset.all === '1';
            if (all) delete table.dataset.all; else table.dataset.all = '1';
            btn.textContent = all ? 'Show all columns' : 'Show key columns';
            requestAnimationFrame(run2);
          });
          wrap.parentElement?.insertBefore(btn, wrap);
        }
      }
    };

    let frame = 0;
    const run = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => main.querySelectorAll('table').forEach(t => enhance(t as HTMLTableElement))); };
    run2 = run;
    run();
    const mo = new MutationObserver(run);              // rows arrive after the data loads
    mo.observe(main, { childList: true, subtree: true });
    window.addEventListener('resize', run);
    return () => { mo.disconnect(); cancelAnimationFrame(frame); window.removeEventListener('resize', run); };
  }, []);

  return null;
}
