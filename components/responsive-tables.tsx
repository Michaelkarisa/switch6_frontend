'use client';

import { useEffect } from 'react';

/**
 * Wide tables on a phone: show only the important columns and pin the first two so you always know which row you are on.
 *
 *  • Pinned: columns 1 and 2 stay put while the rest scrolls sideways. The pinned part may take at most HALF of the table's
 *            visible width, whether it is two columns or one. If two columns would take more than half, only column 1 is
 *            pinned; if column 1 alone is wider than half it is cut off with an ellipsis. The scrolling columns always keep
 *            at least half of the width.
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

      const rows = Array.from(table.rows).filter(r => r.cells.length === n);   // empty-state and spanning rows are left alone
      rows.forEach(row => Array.from(row.cells).forEach((cell, i) => {
        cell.classList.toggle('m-hide', hideExtra && !keep.has(i + 1));
        cell.classList.toggle('m-nw', i < 2);                   // one line each, so their width is real and measurable
      }));

      if (pin) {
        // Start from the natural widths: undo any earlier pin and cap.
        rows.forEach(r => [0, 1].forEach(i => r.cells[i].classList.remove('m-pin1', 'm-pin2', 'm-cap')));
        heads[0].style.width = heads[0].style.minWidth = heads[0].style.maxWidth = '';

        if (window.innerWidth < 768) {
          // The limit is half of the TABLE'S visible width (the scroll area it sits in), for one pinned column or two.
          const wrap = table.closest('.overflow-x-auto') ?? table.parentElement;
          const avail = wrap?.clientWidth || window.innerWidth;
          const half = avail / 2;
          const w1 = heads[0].getBoundingClientRect().width;
          const w2 = heads[1].getBoundingClientRect().width;
          const both = w1 + w2 <= half;                          // pin both only while together they fit in half

          rows.forEach(r => { r.cells[0].classList.add('m-pin1'); if (both) r.cells[1].classList.add('m-pin2'); });
          if (!both && w1 > half) {                              // the first column alone may take at most half
            // The header cell holds the width (fixed, so the column can't collapse); the body cells then truncate to it.
            heads[0].style.width = heads[0].style.minWidth = heads[0].style.maxWidth = `${half}px`;
            rows.forEach(r => { if (r !== headRow) r.cells[0].classList.add('m-cap'); });
          }
          table.style.setProperty('--m-pin2-left', `${heads[0].getBoundingClientRect().width}px`);
        }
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
