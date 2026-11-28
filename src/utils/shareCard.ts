import { formatHijriDate } from './prayerAndHijri';

const GOLD = '#E8B930';
const DATE_FMT = new Intl.DateTimeFormat('id-ID', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const TIME_FMT = new Intl.DateTimeFormat('id-ID', {
  hour: '2-digit',
  minute: '2-digit',
});

export interface ShareCardInput {
  title: string;
  bothDone: boolean;
  bacaan: number;
  hitungan: number;
  streak: number;
  challengeDay: number | null;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function loadLogo(): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = '/logo.svg';
  });
}

async function generateAchievementImage(input: ShareCardInput): Promise<string> {
  const w = 1080;
  const h = 1350;
  await document.fonts.load("500 150px 'Noto Naskh Arabic'").catch(() => undefined);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
  bgGrad.addColorStop(0, '#0D1A2C');
  bgGrad.addColorStop(0.55, '#1E3A5F');
  bgGrad.addColorStop(1, '#24466E');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  const radGrad = ctx.createRadialGradient(w / 2, 560, 60, w / 2, 560, 560);
  radGrad.addColorStop(0, 'rgba(232,185,48,0.14)');
  radGrad.addColorStop(1, 'rgba(232,185,48,0)');
  ctx.fillStyle = radGrad;
  ctx.fillRect(0, 0, w, h);

  // Mihrab arch motif
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(120, 1210);
  ctx.lineTo(120, 560);
  ctx.bezierCurveTo(120, 330, 320, 260, 480, 185);
  ctx.quadraticCurveTo(522, 160, 540, 120);
  ctx.quadraticCurveTo(558, 160, 600, 185);
  ctx.bezierCurveTo(760, 260, 960, 330, 960, 560);
  ctx.lineTo(960, 1210);
  ctx.stroke();

  roundRectPath(ctx, 36, 36, 1008, 1278, 28);
  ctx.strokeStyle = 'rgba(232,185,48,0.30)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const logo = await loadLogo();
  if (logo) ctx.drawImage(logo, w / 2 - 54, 86, 108, 108);

  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText('P E N G I N G A T   D Z I K I R', w / 2, 248);

  ctx.fillStyle = 'rgba(255,255,255,0.70)';
  ctx.font = 'bold 32px system-ui, sans-serif';
  const subtitle = input.bothDone
    ? 'DZIKIR PAGI & PETANG LENGKAP'
    : `${input.title.toUpperCase()} SELESAI`;
  ctx.fillText(subtitle.split('').join('\u200a'), w / 2, 330);

  ctx.fillStyle = GOLD;
  ctx.font = "500 150px 'Noto Naskh Arabic', serif";
  ctx.fillText('ٱلْحَمْدُ لِلَّهِ', w / 2, 580);

  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '600 34px system-ui, sans-serif';
  ctx.fillText(`${DATE_FMT.format(new Date())} · ${TIME_FMT.format(new Date())}`, w / 2, 700);

  ctx.fillStyle = 'rgba(232,185,48,0.85)';
  ctx.font = '600 30px system-ui, sans-serif';
  ctx.fillText(formatHijriDate(new Date()), w / 2, 748);

  const stats = [
    { v: String(input.bacaan), l: 'BACAAN' },
    { v: String(input.hitungan), l: 'HITUNGAN' },
    { v: String(input.streak), l: 'HARI BERUNTUN' },
  ];

  roundRectPath(ctx, 120, 820, 840, 190, 30);
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(232,185,48,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  stats.forEach((s, idx) => {
    const cx = 120 + 280 * idx + 140;
    if (idx > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.moveTo(120 + 280 * idx, 854);
      ctx.lineTo(120 + 280 * idx, 976);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 64px system-ui, sans-serif';
    ctx.fillText(s.v, cx, 912);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(s.l, cx, 960);
  });

  if (input.challengeDay !== null) {
    ctx.fillStyle = 'rgba(232,185,48,0.90)';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(`Tantangan dzikir hari ke-${input.challengeDay} tercatat`, w / 2, 1082);
  }

  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = 'bold 38px system-ui, sans-serif';
  ctx.fillText('Pengingat Dzikir', w / 2, 1222);

  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.font = '600 25px system-ui, sans-serif';
  ctx.fillText('Jurnal & Pengingat Ibadah Harian Muslim', w / 2, 1268);

  return canvas.toDataURL('image/png');
}

function buildCaption(input: ShareCardInput): string {
  const headline = input.bothDone
    ? 'Dzikir pagi & petang hari ini lengkap'
    : `${input.title} hari ini selesai`;
  return `*Alhamdulillah, ${headline}*\n${DATE_FMT.format(new Date())} · ${formatHijriDate(new Date())}\n\n${input.bacaan} bacaan · ${input.hitungan} hitungan · ${input.streak} hari beruntun\n\nJaga dzikir pagi & petangmu dengan Pengingat Dzikir.`;
}

export async function shareAchievement(input: ShareCardInput): Promise<boolean> {
  const dataUrl = await generateAchievementImage(input);
  const text = buildCaption(input);

  try {
    const blob = await (await fetch(dataUrl)).blob();
    const file = new File([blob], 'pengingat-dzikir.png', { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], text, title: 'Pengingat Dzikir' });
      return true;
    }
  } catch {
    // fallback below
  }

  await navigator.clipboard?.writeText(text).catch(() => undefined);
  return false;
}
