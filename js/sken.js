// Čtení čárových a QR kódů z kamery. Android má čtečku v systému, jinde nastoupí přibalená knihovna ZBar.
const FORMATY = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'qr_code'];
let proud = null, bezi = false;

async function ctecka() {
  if ('BarcodeDetector' in window) {
    try {
      const umi = await BarcodeDetector.getSupportedFormats();
      if (umi.includes('ean_13') && umi.includes('qr_code')) {
        const d = new BarcodeDetector({ formats: FORMATY.filter((f) => umi.includes(f)) });
        return async (video) => (await d.detect(video)).map((k) => k.rawValue);
      }
    } catch { /* použije se náhradní čtečka */ }
  }
  if (!window.zbarWasm) {
    await new Promise((ok, ne) => {
      const s = document.createElement('script');
      s.src = 'vendor/zbar.js'; s.onload = ok; s.onerror = () => ne(new Error('Čtečku kódů se nepodařilo načíst.'));
      document.head.append(s);
    });
  }
  const platno = document.createElement('canvas'), c = platno.getContext('2d', { willReadFrequently: true });
  return async (video) => {
    const m = Math.min(1, 960 / video.videoWidth);
    platno.width = video.videoWidth * m; platno.height = video.videoHeight * m;
    c.drawImage(video, 0, 0, platno.width, platno.height);
    return (await zbarWasm.scanImageData(c.getImageData(0, 0, platno.width, platno.height))).map((s) => s.decode());
  };
}

export async function spust(video, priKodu) {
  zastav();
  bezi = true;
  const muj = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
  if (!bezi) { muj.getTracks().forEach((t) => t.stop()); return {}; }
  proud = muj;
  video.srcObject = muj;
  await video.play();
  const stopa = muj.getVideoTracks()[0], umi = stopa.getCapabilities?.() || {};
  if (umi.focusMode?.includes('continuous')) stopa.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
  const cti = await ctecka();
  let minuly = '';
  (async function smycka() {
    while (bezi && proud === muj) {
      if (video.readyState >= 2) {
        try {
          for (const kod of await cti(video)) {
            if (!bezi) return;
            // Dvě shodná čtení po sobě, ať špatně přečtený kód nezaloží cizí výrobek.
            if (kod === minuly) { zastav(); navigator.vibrate?.(60); priKodu(kod); return; }
            minuly = kod;
          }
        } catch { /* rozmazaný snímek, zkusí se další */ }
      }
      await new Promise((r) => setTimeout(r, 90));
    }
  })();
  return { svetlo: umi.torch ? (z) => stopa.applyConstraints({ advanced: [{ torch: z }] }) : null };
}
export function zastav() {
  bezi = false;
  proud?.getTracks().forEach((t) => t.stop());
  proud = null;
}
