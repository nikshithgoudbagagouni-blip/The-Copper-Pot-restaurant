import QRCode from 'qrcode';

const QR_OPTIONS = {
  width: 512,
  margin: 2,
  errorCorrectionLevel: 'H',
  color: {
    dark: '#000000',
    light: '#FFFFFF'
  }
};

export function buildTableQrUrl(baseUrl, qrCodeKey) {
  const cleanBase = String(baseUrl || '').trim().replace(/\/+$/, '');
  const cleanKey = encodeURIComponent(String(qrCodeKey || '').trim());
  return `${cleanBase}/table/${cleanKey}`;
}

export async function generateQrDataUrl(url, width = 512) {
  return QRCode.toDataURL(url, { ...QR_OPTIONS, width });
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = src;
  });
}

// Render a crisp, print-ready PNG card (640x860) containing the official Five Guyz logo & real QR image
export async function downloadTableQrPng(table, floorName, qrUrl) {
  const qrDataUrl = await generateQrDataUrl(qrUrl, 460);

  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 860;
  const ctx = canvas.getContext('2d');

  // Premium dark header + crisp white QR body framed with metallic gold border
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Dark luxury logo banner across top
  ctx.fillStyle = '#070708';
  ctx.fillRect(20, 20, canvas.width - 40, 152);

  // Outer gold decorative frame
  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 8;
  ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40);

  // Inner gold hairline under banner
  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(20, 172);
  ctx.lineTo(canvas.width - 20, 172);
  ctx.stroke();

  // Official extracted Five Guyz logo inside banner
  try {
    const logoImg = await loadImage('/five-guyz-logo.png');
    const maxW = 420;
    const maxH = 112;
    const scale = Math.min(maxW / logoImg.width, maxH / logoImg.height);
    const dw = Math.round(logoImg.width * scale);
    const dh = Math.round(logoImg.height * scale);
    ctx.drawImage(logoImg, Math.round((canvas.width - dw) / 2), Math.round(20 + (152 - dh) / 2), dw, dh);
  } catch {
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.font = 'bold 34px Georgia, serif';
    ctx.fillText('FIVE GUYZ', canvas.width / 2, 92);
    ctx.fillStyle = '#D4AF37';
    ctx.font = '600 15px sans-serif';
    ctx.fillText('MANDI & FAMILY RESTAURANT', canvas.width / 2, 124);
  }

  // Table & Floor identification (no internal DB IDs)
  ctx.textAlign = 'center';
  ctx.fillStyle = '#111111';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(table.name || `Table ${table.table_number}`, canvas.width / 2, 222);

  ctx.fillStyle = '#555555';
  ctx.font = '500 18px sans-serif';
  ctx.fillText(`${floorName || 'Dining Section'}  •  Table #${table.table_number}`, canvas.width / 2, 252);

  // Draw crisp QR code image
  const img = await loadImage(qrDataUrl);
  ctx.drawImage(img, 90, 272, 460, 460);

  // Footer instructions
  ctx.fillStyle = '#121215';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('Scan with your phone camera to view menu & order', canvas.width / 2, 774);

  ctx.fillStyle = '#666666';
  ctx.font = '14px monospace';
  ctx.fillText(qrUrl, canvas.width / 2, 806);

  const pngUrl = canvas.toDataURL('image/png');
  const safeNum = String(table.table_number || 'table').replace(/[^a-zA-Z0-9_-]/g, '');
  const safeKey = String(table.qr_code_key || 'qr').replace(/[^a-zA-Z0-9_-]/g, '');
  const link = document.createElement('a');
  link.href = pngUrl;
  link.download = `five-guyz-table-${safeNum}-${safeKey}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// Open a dedicated clean print window with a branded table tent card
export async function printTableQrCard(table, floorName, qrUrl) {
  const qrDataUrl = await generateQrDataUrl(qrUrl, 512);
  const printWin = window.open('', '_blank', 'width=560,height=780');
  if (!printWin) {
    throw new Error('Pop-up blocked. Please allow pop-ups to print the QR code.');
  }

  const safeTableName = escapeHtml(table.name || `Table ${table.table_number}`);
  const safeTableNum = escapeHtml(table.table_number);
  const safeFloor = escapeHtml(floorName || 'Dining Section');
  const safeUrl = escapeHtml(qrUrl);
  const logoBadgeUrl = escapeHtml(`${window.location.origin}/five-guyz-logo-badge.png`);

  printWin.document.open();
  printWin.document.write(`<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>QR Code — ${safeTableName} | Five Guyz – Mandi &amp; Family Restaurant</title>
  <style>
    @page { size: auto; margin: 12mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Segoe UI', Arial, sans-serif;
      background: #f5f5f5;
      color: #111;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      padding: 20px;
    }
    .tent-card {
      width: 380px;
      background: #ffffff;
      border: 3px solid #D4AF37;
      border-radius: 16px;
      padding: 24px 22px 26px 22px;
      text-align: center;
      box-shadow: 0 8px 30px rgba(0,0,0,0.12);
    }
    .brand-logo {
      width: 100%;
      max-width: 280px;
      height: auto;
      border-radius: 10px;
      display: block;
      margin: 0 auto 10px auto;
    }
    .divider {
      height: 1px;
      background: #E6D399;
      margin: 12px 24px 14px 24px;
    }
    .table-name {
      font-size: 24px;
      font-weight: 700;
      color: #111;
    }
    .floor-meta {
      font-size: 13px;
      color: #555;
      margin-top: 4px;
      margin-bottom: 16px;
    }
    .qr-box {
      display: inline-block;
      padding: 12px;
      border: 2px solid #D4AF37;
      border-radius: 12px;
      background: #fff;
    }
    .qr-box img {
      width: 240px;
      height: 240px;
      display: block;
    }
    .cta {
      margin-top: 16px;
      font-size: 14px;
      font-weight: 700;
      color: #111;
    }
    .hint {
      margin-top: 4px;
      font-size: 12px;
      color: #555;
    }
    .url {
      margin-top: 12px;
      font-family: Consolas, monospace;
      font-size: 10px;
      color: #666;
      word-break: break-all;
    }
    @media print {
      body { background: #fff; min-height: auto; padding: 0; }
      .tent-card { box-shadow: none; margin: 0 auto; }
    }
  </style>
</head>
<body>
  <div class="tent-card">
    <img class="brand-logo" src="${logoBadgeUrl}" alt="Five Guyz – Mandi &amp; Family Restaurant" />
    <div class="divider"></div>
    <div class="table-name">${safeTableName}</div>
    <div class="floor-meta">${safeFloor} &bull; Table #${safeTableNum}</div>
    <div class="qr-box">
      <img id="qrImg" src="${qrDataUrl}" alt="QR Code for ${safeTableName}" />
    </div>
    <div class="cta">Scan to View Digital Menu &amp; Order</div>
    <div class="hint">Connect to Restaurant Wi-Fi &bull; Point Camera Here</div>
    <div class="url">${safeUrl}</div>
  </div>
  <script>
    window.onload = function() {
      setTimeout(function() { window.print(); }, 250);
    };
  </script>
</body>
</html>`);
  printWin.document.close();
}
