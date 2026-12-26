import QRCode from 'qrcode';
import { Asset } from '../types';

/**
 * Generates a base64 Data URL for a given asset code string
 */
export async function generateQrDataUrl(
  code: string,
  options?: { width?: number; margin?: number }
): Promise<string> {
  const width = options?.width || 280;
  const margin = options?.margin ?? 2;
  return QRCode.toDataURL(code, {
    width,
    margin,
    errorCorrectionLevel: 'H',
    color: {
      dark: '#0f172a',
      light: '#ffffff'
    }
  });
}

/**
 * Downloads a single crisp, high-resolution QR sticker label as PNG
 * File name format: '자산코드_자산명_QR코드.png'
 */
export async function downloadSingleQrLabel(asset: Asset): Promise<void> {
  const qrDataUrl = await generateQrDataUrl(asset.자산코드, { width: 360, margin: 2 });

  return new Promise((resolve, reject) => {
    const qrImg = new Image();
    qrImg.crossOrigin = 'anonymous';
    qrImg.onload = () => {
      try {
        // High-DPI canvas (2x scaling for crisp printing)
        const canvas = document.createElement('canvas');
        const width = 500;
        const height = 580;
        canvas.width = width * 2;
        canvas.height = height * 2;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context unavailable');

        ctx.scale(2, 2);

        // White background with rounded border
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);

        // Outer border
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2;
        ctx.strokeRect(10, 10, width - 20, height - 20);

        // Inner header bar
        ctx.fillStyle = '#1e3a8a'; // Deep blue
        ctx.fillRect(10, 10, width - 20, 48);

        // Header Title
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 18px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('사회복지관 비품 식별표 (QR)', width / 2, 40);

        // Draw QR Image centered
        const qrSize = 260;
        const qrX = (width - qrSize) / 2;
        const qrY = 70;
        ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

        // Asset Code (Bold Monospace)
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 22px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(asset.자산코드, width / 2, 360);

        // Asset Name
        ctx.fillStyle = '#1e293b';
        ctx.font = 'bold 20px "Noto Sans KR", sans-serif';
        const truncatedName =
          asset.자산명.length > 18 ? asset.자산명.slice(0, 17) + '…' : asset.자산명;
        ctx.fillText(truncatedName, width / 2, 395);

        // Divider
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(30, 415);
        ctx.lineTo(width - 30, 415);
        ctx.stroke();

        // Metadata grid (Classification, Location, Department, Acquired)
        ctx.textAlign = 'left';
        ctx.fillStyle = '#64748b';
        ctx.font = '13px "Noto Sans KR", sans-serif';

        // Row 1: 분류 & 상태
        ctx.fillText('자산분류', 40, 440);
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 13px "Noto Sans KR", sans-serif';
        ctx.fillText(asset.자산분류 || '-', 110, 440);

        ctx.fillStyle = '#64748b';
        ctx.font = '13px "Noto Sans KR", sans-serif';
        ctx.fillText('상태', 280, 440);
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 13px "Noto Sans KR", sans-serif';
        ctx.fillText(asset.자산상태 || '정상', 330, 440);

        // Row 2: 위치 & 부서
        ctx.fillStyle = '#64748b';
        ctx.font = '13px "Noto Sans KR", sans-serif';
        ctx.fillText('자산위치', 40, 470);
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 13px "Noto Sans KR", sans-serif';
        ctx.fillText(asset.자산위치 || '-', 110, 470);

        ctx.fillStyle = '#64748b';
        ctx.font = '13px "Noto Sans KR", sans-serif';
        ctx.fillText('부서', 280, 470);
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 13px "Noto Sans KR", sans-serif';
        ctx.fillText(asset.운영부서 || '-', 330, 470);

        // Row 3: 취득일자
        ctx.fillStyle = '#64748b';
        ctx.font = '13px "Noto Sans KR", sans-serif';
        ctx.fillText('취득일자', 40, 500);
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 13px "Noto Sans KR", sans-serif';
        ctx.fillText(asset.취득일자 || '-', 110, 500);

        // Footer small notice
        ctx.fillStyle = '#94a3b8';
        ctx.font = '11px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('* 카메라로 QR코드를 스캔하면 재물조사 화면이 바로 연결됩니다.', width / 2, 545);

        // Convert to Blob and Download
        canvas.toBlob((blob) => {
          if (!blob) {
            reject(new Error('Canvas blob generation failed'));
            return;
          }
          const sanitizedName = asset.자산명.replace(/[\\/:*?"<>|]/g, '_');
          const sanitizedCode = asset.자산코드.replace(/[\\/:*?"<>|]/g, '_');
          const fileName = `${sanitizedCode}_${sanitizedName}_QR코드.png`;

          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = fileName;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          URL.revokeObjectURL(url);
          resolve();
        }, 'image/png');
      } catch (err) {
        reject(err);
      }
    };
    qrImg.onerror = () => reject(new Error('QR Code Image loading failed'));
    qrImg.src = qrDataUrl;
  });
}
