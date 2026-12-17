import { getAuthToken } from '@/lib/api';
import { BASE_URL } from '@/lib/api/core';
import { toast } from '@/lib/toast';

/** Fetch a PDF made by the API and open it in a new tab, where it can be printed or saved. */
export async function openPdf(path: string): Promise<void> {
  const tab = window.open('', '_blank');   // opened at once, so pop-up blockers allow it
  try {
    const token = getAuthToken();
    const res = await fetch(`${BASE_URL}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!res.ok) throw new Error();
    const url = URL.createObjectURL(await res.blob());
    if (tab) tab.location.href = url;
    else window.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch {
    tab?.close();
    toast.error('Could not open the PDF. Please try again.');
  }
}

/** Save a PDF made by the API straight to the device, the same way reports download. */
export async function downloadPdf(path: string, name: string): Promise<void> {
  try {
    const res = await fetch(`${BASE_URL}${path}`, { headers: { Accept: 'application/pdf' } });
    if (!res.ok) throw new Error();
    const blob = await res.blob();
    if (!(await blob.slice(0, 5).text()).startsWith('%PDF-')) throw new Error();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  } catch {
    toast.error('Could not download the PDF. Please try again.');
  }
}
